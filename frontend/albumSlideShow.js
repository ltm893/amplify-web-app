// albumSlideShow.js — reads API URL from dliv_outputs.json (dropbox-893 /albums API)

import {
  parseSlideshowLocation,
  slideshowNavState,
  slideshowLocationHref,
  slideshowPageUrl,
  writeSlideshowShareClipboard,
  fillSlideshowShareButton,
} from './slideshowShare.js';
import {
  familyDisplayName,
  filterSlideshowPickerItems,
  findSlideshowPickerItem,
  slideshowPickerItems,
  usersPickerItem,
} from './slideshowPicker.js';

let ALBUMS_URL = '';
let PHOTOS_URL_BASE = '';
let SHARED_ALBUMS_URL = '';
let currentShareTarget = null;
let applyingSlideshowHash = false;
let slideshowsReady = false;
let pickerItems = [];
let pickerMatches = [];
let pickerActiveIndex = -1;
let pickerOpen = false;
let familyAlbumNames = [];
let sharedAlbumRows = [];

function normalizeApiBase(url) {
  if (!url || typeof url !== 'string') return '';
  const t = url.trim();
  return t.endsWith('/') ? t : `${t}/`;
}

function loadingHtml(label) {
  const text = String(label || "Loading")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return `<div class="apple-progress" role="status" aria-live="polite">
    <p class="apple-progress-label">${text}</p>
    <div class="apple-progress-track"><div class="apple-progress-bar"></div></div>
  </div>`;
}

async function loadConfig() {
  const confRes = await fetch(`/dliv_outputs.json?_=${Date.now()}`, {
    cache: 'no-store',
  });
  if (!confRes.ok) {
    throw new Error(`Could not load dliv_outputs.json (${confRes.status})`);
  }
  const outputs = await confRes.json();
  const rawUrl =
    outputs.slideshow?.api_url || outputs.dropbox?.api_url || '';
  const base = normalizeApiBase(rawUrl);
  if (!base || !/^https?:\/\//i.test(base)) {
    throw new Error(
      'slideshow.api_url / dropbox.api_url missing or not absolute. Set DROPBOX_API_URL (and optionally SLIDESHOW_API_URL) on the Amplify app environment variables, then redeploy.'
    );
  }
  ALBUMS_URL = `${base}albums`;
  PHOTOS_URL_BASE = `${base}albums/`;
  SHARED_ALBUMS_URL = `${base}shared-albums`;
}

/** Unwrap only API Gateway Lambda-proxy JSON (`statusCode` + string `body`). Avoid replacing `{ albums }` when an unrelated string `body` exists alongside valid albums. */
function unwrapLambdaProxyEnvelope(parsed) {
  if (
    parsed &&
    typeof parsed === 'object' &&
    typeof parsed.statusCode === 'number' &&
    typeof parsed.body === 'string'
  ) {
    try {
      const inner = JSON.parse(parsed.body);
      return inner && typeof inner === 'object' ? inner : parsed;
    } catch {
      return parsed;
    }
  }
  /* Rare: proxy-shaped body without statusCode — peel inner only if top-level has no albums[] / photos[]. */
  if (
    parsed &&
    typeof parsed === 'object' &&
    typeof parsed.body === 'string' &&
    !Array.isArray(parsed.albums) &&
    !Array.isArray(parsed.photos)
  ) {
    try {
      const inner = JSON.parse(parsed.body);
      if (
        inner &&
        typeof inner === 'object' &&
        (Array.isArray(inner.albums) || Array.isArray(inner.photos))
      ) {
        return inner;
      }
    } catch {
      /* ignore */
    }
  }
  return parsed;
}

/** Supports dropbox-893 shape `{ albums: [{ name, prefix }, ...] }` and legacy string[]. */
function parseAlbumNames(json) {
  if (Array.isArray(json)) {
    if (json.length === 0) return [];
    if (typeof json[0] === 'string') {
      return json.filter((x) => typeof x === 'string' && x);
    }
    return json
      .map((a) => {
        if (typeof a === 'string') return a;
        if (a && typeof a.name === 'string') return a.name;
        if (a && typeof a.prefix === 'string') {
          const parts = a.prefix.replace(/\/$/, '').split('/').filter(Boolean);
          return parts.length ? parts[parts.length - 1] : '';
        }
        return '';
      })
      .filter(Boolean);
  }
  if (json && Array.isArray(json.albums)) {
    return json.albums
      .map((a) => {
        if (typeof a === 'string') return a;
        if (a && typeof a.name === 'string') return a.name;
        if (a && typeof a.prefix === 'string') {
          const parts = a.prefix.replace(/\/$/, '').split('/').filter(Boolean);
          return parts.length ? parts[parts.length - 1] : '';
        }
        return '';
      })
      .filter(Boolean);
  }
  return [];
}

/** Supports `{ photos: [{ url, caption }, ...] }` and legacy string[]. */
function parsePhotos(json) {
  const rows = Array.isArray(json) ? json : json && Array.isArray(json.photos) ? json.photos : [];
  return rows
    .map((p) => {
      if (typeof p === 'string') return { url: p, caption: '', filename: '' };
      const url = p?.url || '';
      if (!url) return null;
      return {
        url,
        caption: typeof p.caption === 'string' ? p.caption.trim() : '',
        filename: typeof p.filename === 'string' ? p.filename : '',
      };
    })
    .filter(Boolean);
}

let allPhotos = [];
let currentIndex = 0;
let isPlaying = false;
let intervalId = null;
let slideHasShownOnce = false;
let slideLoadTicket = 0;
const SLIDE_INTERVAL_MS = 3000;

function resetSlideElement() {
  const el = document.getElementById('slide');
  if (!el) return;
  slideHasShownOnce = false;
  slideLoadTicket++;
  el.hidden = true;
  el.removeAttribute('src');
  el.style.width = '';
  el.style.height = '';
  delete el.dataset.slideTicket;
  setCaption('');
}

function parsePhotosResponse(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Photos response was not JSON');
  }
  parsed = unwrapLambdaProxyEnvelope(parsed);
  if (parsed && typeof parsed.error === 'string') {
    throw new Error(parsed.error);
  }
  return parsePhotos(parsed);
}

const photoAlbums = async () => {
  const url = `${ALBUMS_URL}${ALBUMS_URL.includes('?') ? '&' : '?'}_cb=${Date.now()}`;
  const response = await fetch(url, {
    mode: 'cors',
    credentials: 'omit',
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(`Albums request failed (${response.status})`);
  }
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    const ct = response.headers.get('content-type') || '';
    throw new Error(
      `Albums response was not JSON (${ct}). Start: ${text.slice(0, 160)}`
    );
  }
};

function pickerStatusEl() {
  return document.getElementById('slideshowPickerStatus');
}

function pickerInput() {
  return document.getElementById('slideshowSearch');
}

function pickerList() {
  return document.getElementById('slideshowSearchList');
}

function setPickerStatus(text, loading) {
  const status = pickerStatusEl();
  if (!status) return;
  if (loading) status.innerHTML = loadingHtml(text);
  else status.textContent = text || '';
}

function rebuildPickerItems() {
  pickerItems = slideshowPickerItems(familyAlbumNames, sharedAlbumRows);
}

function currentPickerQuery() {
  return pickerInput()?.value || '';
}

function renderPickerList() {
  const list = pickerList();
  const input = pickerInput();
  if (!list || !input) return;
  const query = currentPickerQuery();
  const selectedLabel = currentShareTarget
    ? (findSlideshowPickerItem(pickerItems, currentShareTarget.kind, currentShareTarget.kind === 'family' ? currentShareTarget.album : currentShareTarget.id)?.label || currentShareTarget.name || '')
    : '';
  const searching = Boolean(query.trim()) && query !== selectedLabel;
  pickerMatches = filterSlideshowPickerItems(pickerItems, searching ? query : '');
  list.innerHTML = '';
  if (!searching) {
    const stop = document.createElement('li');
    stop.className = 'slideshow-search-option';
    stop.setAttribute('role', 'option');
    stop.dataset.stop = '1';
    stop.textContent = 'Pick or Stop';
    list.appendChild(stop);
  }
  if (!pickerMatches.length) {
    const empty = document.createElement('li');
    empty.className = 'slideshow-search-empty';
    empty.textContent = searching ? 'No matching slideshows' : 'No slideshows';
    list.appendChild(empty);
  } else {
    pickerMatches.forEach((item, index) => {
      const row = document.createElement('li');
      row.className = 'slideshow-search-option';
      row.setAttribute('role', 'option');
      row.dataset.key = item.key;
      row.textContent = item.label;
      if (index === pickerActiveIndex) row.classList.add('is-active');
      list.appendChild(row);
    });
  }
}

function setPickerOpen(open) {
  const list = pickerList();
  const input = pickerInput();
  pickerOpen = Boolean(open);
  if (list) list.hidden = !pickerOpen;
  if (input) input.setAttribute('aria-expanded', pickerOpen ? 'true' : 'false');
  if (pickerOpen) renderPickerList();
}

function syncPickerInput() {
  const input = pickerInput();
  if (!input) return;
  if (!currentShareTarget) {
    if (!pickerOpen) input.value = '';
    return;
  }
  const item = findSlideshowPickerItem(
    pickerItems,
    currentShareTarget.kind,
    currentShareTarget.kind === 'family' ? currentShareTarget.album : currentShareTarget.id,
  );
  input.value = item?.label || currentShareTarget.name || '';
}

function stopSlideshowPicker() {
  const headerMessage = document.getElementById('headerMessage');
  stopSlideshow();
  if (headerMessage) headerMessage.innerText = '';
  resetSlideElement();
  setCaption('');
  setControlsVisible(false);
  setShareTarget(null);
  const input = pickerInput();
  if (input) input.value = '';
  pickerActiveIndex = -1;
  setPickerOpen(false);
}

async function openFamilySlideshow(albumName) {
  const headerMessage = document.getElementById('headerMessage');
  stopSlideshow();
  if (!albumName) {
    stopSlideshowPicker();
    return;
  }
  headerMessage.innerHTML = loadingHtml(`Getting pics in ${familyDisplayName(albumName)}`);
  resetSlideElement();
  setCaption('');
  try {
    const url = PHOTOS_URL_BASE + encodeURIComponent(albumName);
    const response = await fetch(url, {
      mode: 'cors',
      credentials: 'omit',
      cache: 'no-store',
    });
    if (!response.ok) {
      throw new Error(`Photos request failed (${response.status})`);
    }
    const slides = parsePhotosResponse(await response.text());
    if (!slides.length) {
      headerMessage.innerText = 'No photos in this album';
      resetSlideElement();
      setControlsVisible(false);
      setShareTarget(null);
      return;
    }
    startSlideshow(slides);
    setShareTarget({
      kind: 'family',
      album: albumName,
      name: familyDisplayName(albumName),
    });
    syncPickerInput();
    setPickerOpen(false);
  } catch (e) {
    console.error(e);
    headerMessage.innerText =
      e.message || 'Could not load photos for this album';
    setControlsVisible(false);
    setShareTarget(null);
  }
}

async function openUsersSlideshow(item) {
  const headerMessage = document.getElementById('headerMessage');
  stopSlideshow();
  const id = item?.id || '';
  if (!id) {
    stopSlideshowPicker();
    return;
  }
  headerMessage.innerHTML = loadingHtml('Getting shared pics');
  resetSlideElement();
  setCaption('');
  try {
    const owner = item.owner;
    const slug = item.slug;
    const url = `${SHARED_ALBUMS_URL}/${encodeURIComponent(owner)}/${encodeURIComponent(slug)}`;
    const response = await fetch(url, {
      mode: 'cors',
      credentials: 'omit',
      cache: 'no-store',
    });
    if (!response.ok) {
      throw new Error(`Shared photos request failed (${response.status})`);
    }
    const slides = parsePhotosResponse(await response.text());
    if (!slides.length) {
      headerMessage.innerText = 'No photos in this slideshow';
      resetSlideElement();
      setControlsVisible(false);
      setShareTarget(null);
      return;
    }
    startSlideshow(slides);
    setShareTarget({ kind: 'users', owner, slug, id, name: item.title || 'Slideshow' });
    syncPickerInput();
    setPickerOpen(false);
  } catch (e) {
    console.error(e);
    headerMessage.innerText =
      e.message || 'Could not load this shared slideshow';
    setControlsVisible(false);
    setShareTarget(null);
  }
}

async function choosePickerItem(item) {
  if (!item) {
    stopSlideshowPicker();
    return;
  }
  if (item.kind === 'family') await openFamilySlideshow(item.album);
  else await openUsersSlideshow(item);
}

async function loadFamilyAlbums() {
  const raw = await photoAlbums();
  if (raw && typeof raw.error === 'string') throw new Error(raw.error);
  const payload = unwrapLambdaProxyEnvelope(raw);
  familyAlbumNames = parseAlbumNames(payload);
  if (!familyAlbumNames.length) {
    console.warn('Slideshow /albums payload (empty album list):', payload);
  }
}

async function loadSharedAlbums() {
  const url = `${SHARED_ALBUMS_URL}${SHARED_ALBUMS_URL.includes('?') ? '&' : '?'}_cb=${Date.now()}`;
  const response = await fetch(url, {
    mode: 'cors',
    credentials: 'omit',
    cache: 'no-store',
  });
  if (!response.ok) {
    if (response.status === 403 || response.status === 404) {
      sharedAlbumRows = [];
      return;
    }
    throw new Error(`Shared slideshows request failed (${response.status})`);
  }
  const raw = unwrapLambdaProxyEnvelope(JSON.parse(await response.text()));
  if (raw && typeof raw.error === 'string') throw new Error(raw.error);
  sharedAlbumRows = Array.isArray(raw?.albums) ? raw.albums : [];
}

async function loadSlideshowPicker() {
  setPickerStatus('Getting albums', true);
  const errors = [];
  try {
    await loadFamilyAlbums();
  } catch (e) {
    console.error(e);
    familyAlbumNames = [];
    errors.push(e.message || 'Could not load albums — check slideshow API URL');
  }
  try {
    await loadSharedAlbums();
  } catch (e) {
    console.error(e);
    sharedAlbumRows = [];
    errors.push(e.message || 'Could not load shared slideshows');
  }
  rebuildPickerItems();
  if (errors.length) setPickerStatus(errors.join(' '));
  else if (!pickerItems.length) setPickerStatus('No slideshows returned.');
  else setPickerStatus('');
  renderPickerList();
}

function bindSlideshowPicker() {
  const input = pickerInput();
  const list = pickerList();
  if (!input || !list) return;
  input.addEventListener('focus', () => {
    pickerActiveIndex = -1;
    setPickerOpen(true);
    input.select();
  });
  input.addEventListener('input', () => {
    pickerActiveIndex = -1;
    setPickerOpen(true);
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!pickerOpen) setPickerOpen(true);
      pickerActiveIndex = Math.min(pickerMatches.length - 1, pickerActiveIndex + 1);
      renderPickerList();
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      pickerActiveIndex = Math.max(0, pickerActiveIndex - 1);
      renderPickerList();
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (pickerActiveIndex >= 0 && pickerMatches[pickerActiveIndex]) {
        choosePickerItem(pickerMatches[pickerActiveIndex]).catch((err) => console.error(err));
        return;
      }
      if (pickerMatches.length === 1) {
        choosePickerItem(pickerMatches[0]).catch((err) => console.error(err));
        return;
      }
      if (!currentPickerQuery().trim()) stopSlideshowPicker();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      syncPickerInput();
      setPickerOpen(false);
    }
  });
  list.addEventListener('mousedown', (event) => {
    event.preventDefault();
    const row = event.target.closest?.('.slideshow-search-option');
    if (!row) return;
    if (row.dataset.stop) {
      stopSlideshowPicker();
      return;
    }
    const item = pickerItems.find((entry) => entry.key === row.dataset.key);
    choosePickerItem(item).catch((err) => console.error(err));
  });
  document.addEventListener('click', (event) => {
    if (!pickerOpen) return;
    if (event.target === input || list.contains(event.target)) return;
    syncPickerInput();
    setPickerOpen(false);
  });
}

function writeSlideshowLocation(target) {
  if (applyingSlideshowHash) return;
  if (target) {
    const share = slideshowLocationHref(target, location.href);
    if (share && location.href !== share) history.replaceState(history.state, '', share);
    return;
  }
  const url = new URL(location.href);
  url.hash = '';
  url.searchParams.delete('s');
  url.searchParams.delete('u');
  if (url.pathname.startsWith('/s/') || url.pathname.startsWith('/u/')) url.pathname = '/';
  const next = `${url.pathname}${url.search}` || '/';
  const current = `${location.pathname}${location.search}${location.hash}`;
  if (current !== next) history.replaceState(history.state, '', next);
}

function setShareTarget(target) {
  currentShareTarget = target;
  const btn = document.getElementById('slideshowCopyLink');
  const status = document.getElementById('slideshowCopyStatus');
  const fallback = document.getElementById('slideshowCopyUrl');
  if (btn) {
    btn.hidden = !target;
    fillSlideshowShareButton(btn, target ? target.name : '');
  }
  if (status) status.textContent = '';
  if (fallback) {
    fallback.hidden = true;
    fallback.value = '';
  }
  writeSlideshowLocation(target);
  fitSlide();
}

function familyAlbumListed(name) {
  return familyAlbumNames.includes(name);
}

function ensureSharedAlbumOption(id, label) {
  if (!id || findSlideshowPickerItem(pickerItems, 'users', id)) return;
  const item = usersPickerItem({ id, title: label || 'Slideshow' });
  if (!item) return;
  sharedAlbumRows = [...sharedAlbumRows, { id, title: label || 'Slideshow' }];
  rebuildPickerItems();
}

function stopSharedSlideshowView() {
  stopSlideshowPicker();
  currentShareTarget = null;
  const btn = document.getElementById('slideshowCopyLink');
  if (btn) {
    btn.hidden = true;
    fillSlideshowShareButton(btn, '');
  }
}

async function applySlideshowHash() {
  if (!slideshowsReady) return;
  const parsed = parseSlideshowLocation(location.href);
  if (!parsed) return;
  applyingSlideshowHash = true;
  try {
    if (parsed.kind === 'none') {
      if (currentShareTarget) stopSharedSlideshowView();
      return;
    }
    if (parsed.kind === 'family') {
      if (!(currentShareTarget?.kind === 'family' && currentShareTarget.album === parsed.album)) {
        if (!familyAlbumListed(parsed.album)) {
          stopSharedSlideshowView();
          const headerMessage = document.getElementById('headerMessage');
          if (headerMessage) headerMessage.innerText = 'That slideshow is not on this page.';
          return;
        }
        await openFamilySlideshow(parsed.album);
      }
    } else if (!(currentShareTarget?.kind === 'users' && currentShareTarget.id === parsed.id)) {
      ensureSharedAlbumOption(parsed.id, 'Slideshow');
      const item = findSlideshowPickerItem(pickerItems, 'users', parsed.id);
      if (!item) return;
      await openUsersSlideshow(item);
    }
  } finally {
    applyingSlideshowHash = false;
    if (currentShareTarget) writeSlideshowLocation(currentShareTarget);
  }
}

async function copySlideshowLink() {
  const btn = document.getElementById('slideshowCopyLink');
  const status = document.getElementById('slideshowCopyStatus');
  const fallback = document.getElementById('slideshowCopyUrl');
  const url = slideshowPageUrl(currentShareTarget, location.href);
  if (!url) return;
  try {
    await writeSlideshowShareClipboard(currentShareTarget?.name, url);
    fillSlideshowShareButton(btn, currentShareTarget?.name, true);
    if (status) status.textContent = '';
    if (fallback) {
      fallback.hidden = true;
      fallback.value = '';
    }
  } catch {
    fillSlideshowShareButton(btn, currentShareTarget?.name);
    if (status) status.textContent = '';
    if (fallback) {
      fallback.hidden = true;
      fallback.value = '';
    }
  }
}

function setCaption(text) {
  const el = document.getElementById('slideCaption');
  if (el) el.textContent = text || '';
}

const startSlideshow = (slides) => {
  allPhotos = slides;
  currentIndex = 0;
  isPlaying = false;
  showPhoto(currentIndex);
  const headerMessage = document.getElementById('headerMessage');
  headerMessage.innerText = '';
  setControlsVisible(true);
  updatePlayPauseButton();
  updateNavButtons();
};

const scheduleNextSlide = () => {
  clearInterval(intervalId);
  if (isPlaying) {
    intervalId = setInterval(() => {
      if (currentIndex < allPhotos.length - 1) {
        currentIndex++;
        showPhoto(currentIndex);
      } else {
        stopSlideshow();
        updateNavButtons();
      }
    }, SLIDE_INTERVAL_MS);
  }
};

const showPhoto = (index) => {
  const el = document.getElementById('slide');
  const slide = allPhotos[index];
  const url = typeof slide === 'string' ? slide : slide?.url;
  if (!el || !url) return;
  const caption = typeof slide === 'string' ? '' : (slide.caption || '');
  setCaption(caption);

  const ticket = String(++slideLoadTicket);
  el.dataset.slideTicket = ticket;

  el.onerror = () => {
    if (el.dataset.slideTicket !== ticket) return;
    el.hidden = true;
    el.removeAttribute('src');
    const hm = document.getElementById('headerMessage');
    if (hm) {
      hm.innerText =
        'Photo failed to load. Common causes: S3 bucket blocks public reads, or the image URL is wrong — check DevTools → Network on the failed image request.';
    }
  };

  el.onload = () => {
    if (el.dataset.slideTicket !== ticket) return;
    el.hidden = false;
    slideHasShownOnce = true;
    fitSlide();
  };

  if (!slideHasShownOnce) el.hidden = true;
  el.alt = caption || (typeof slide === 'object' ? slide.filename : '') || '';
  el.src = url;
  updateNavButtons();
};

const stopSlideshow = () => {
  clearInterval(intervalId);
  isPlaying = false;
  updatePlayPauseButton();
};

const fitSlide = () => {
  const el = document.getElementById('slide');
  const box = document.getElementById('slideshow');
  if (!el || el.hidden || !el.naturalWidth || !el.naturalHeight) return;
  const controls = document.getElementById('controls');
  const caption = document.getElementById('slideCaption');
  const share = document.querySelector('.slideshow-share-row');
  const maxW = box?.clientWidth || window.innerWidth;
  const top = el.getBoundingClientRect().top;
  const below = (caption && caption.textContent ? caption.offsetHeight + 8 : 0)
    + (controls ? controls.offsetHeight : 0)
    + (share && share.offsetHeight ? share.offsetHeight + 8 : 0)
    + 12;
  const maxH = Math.max(160, window.innerHeight - top - below);
  const scale = Math.min(maxW / el.naturalWidth, maxH / el.naturalHeight);
  el.style.width = `${Math.round(el.naturalWidth * scale)}px`;
  el.style.height = `${Math.round(el.naturalHeight * scale)}px`;
};

const setControlsVisible = (visible) => {
  const controls = document.getElementById('controls');
  if (!controls) return;
  controls.classList.toggle('is-visible', visible);
  controls.setAttribute('aria-hidden', visible ? 'false' : 'true');
  fitSlide();
};

const updatePlayPauseButton = () => {
  const btn = document.getElementById('playPauseBtn');
  btn.textContent = isPlaying ? '⏸' : '▶';
  btn.title = isPlaying ? 'Pause' : 'Play';
};

const updateNavButtons = () => {
  const state = slideshowNavState(currentIndex, allPhotos.length);
  const prev = document.getElementById('prevBtn');
  const next = document.getElementById('nextBtn');
  if (prev) prev.disabled = state.prevDisabled;
  if (next) next.disabled = state.nextDisabled;
};

document.addEventListener('DOMContentLoaded', async function () {
  setControlsVisible(false);
  resetSlideElement();
  try {
    await loadConfig();
    bindSlideshowPicker();
    await loadSlideshowPicker();
    slideshowsReady = true;
    await applySlideshowHash();
  } catch (e) {
    console.error(e);
    const el = document.getElementById('headerMessage');
    if (el) el.innerText = e.message || String(e);
  }
  window.addEventListener('hashchange', () => {
    applySlideshowHash().catch((err) => console.error(err));
  });
  window.addEventListener('popstate', () => {
    applySlideshowHash().catch((err) => console.error(err));
  });
  window.addEventListener('resize', fitSlide);
  document.getElementById('slideshowCopyLink')?.addEventListener('click', () => {
    copySlideshowLink().catch((err) => console.error(err));
  });

  document.getElementById('playPauseBtn').addEventListener('click', () => {
    if (allPhotos.length === 0) return;
    if (!isPlaying && currentIndex >= allPhotos.length - 1) {
      currentIndex = 0;
      showPhoto(currentIndex);
    }
    isPlaying = !isPlaying;
    updatePlayPauseButton();
    if (isPlaying) scheduleNextSlide();
    else clearInterval(intervalId);
  });

  document.getElementById('prevBtn').addEventListener('click', () => {
    if (allPhotos.length === 0 || currentIndex <= 0) return;
    clearInterval(intervalId);
    currentIndex--;
    showPhoto(currentIndex);
    if (isPlaying) scheduleNextSlide();
  });

  document.getElementById('nextBtn').addEventListener('click', () => {
    if (allPhotos.length === 0 || currentIndex >= allPhotos.length - 1) return;
    clearInterval(intervalId);
    currentIndex++;
    showPhoto(currentIndex);
    if (isPlaying) scheduleNextSlide();
  });
});
