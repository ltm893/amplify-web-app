// Shareable page links for public slideshows.
// Family albums: /s/<album>
// User slideshows: /u/<owner>/<slug>
// The player also opens ?s=, ?u=, and older #slideshows links.

function decodePart(value) {
  try {
    return decodeURIComponent(String(value || ""));
  } catch {
    return "";
  }
}

function pageOrigin(pageHref) {
  try {
    return new URL(pageHref).origin;
  } catch {
    return "";
  }
}

function uuidHex(owner) {
  const hex = String(owner || "").trim().replaceAll("-", "");
  return /^[0-9a-fA-F]{32}$/.test(hex) ? hex.toLowerCase() : "";
}

function bytesToBase64Url(bytes) {
  let bin = "";
  for (const byte of bytes) bin += String.fromCharCode(byte);
  return btoa(bin).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function base64UrlToBytes(text) {
  const padded = String(text || "").replaceAll("-", "+").replaceAll("_", "/") + "===".slice((String(text || "").length + 3) % 4);
  const bin = atob(padded);
  return Uint8Array.from(bin, (char) => char.charCodeAt(0));
}

export function compactSlideshowOwner(owner) {
  const hex = uuidHex(owner);
  if (!hex) return String(owner || "").trim();
  const bytes = hex.match(/../g).map((pair) => Number.parseInt(pair, 16));
  return bytesToBase64Url(bytes);
}

export function expandSlideshowOwner(owner) {
  const raw = String(owner || "").trim();
  if (uuidHex(raw)) {
    const hex = uuidHex(raw);
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  if (!/^[A-Za-z0-9_-]{22}$/.test(raw)) return raw;
  try {
    const bytes = base64UrlToBytes(raw);
    if (bytes.length !== 16) return raw;
    const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  } catch {
    return raw;
  }
}

export function slideshowPageHash(target) {
  if (!target || typeof target !== "object") return "#slideshows";
  if (target.kind === "users") {
    const owner = String(target.owner || "").trim();
    const slug = String(target.slug || "").trim();
    if (!owner || !slug) return "#slideshows";
    return `#slideshows/users/${encodeURIComponent(owner)}/${encodeURIComponent(slug)}`;
  }
  const album = String(target.album || "").trim();
  if (!album) return "#slideshows";
  return `#slideshows/${encodeURIComponent(album)}`;
}

export function parseSlideshowHash(hash) {
  const path = String(hash || "").replace(/^#/, "").split("?")[0];
  if (!path) return { kind: "none" };
  const parts = path.split("/");
  if (parts[0] !== "slideshows") return null;
  if (parts.length === 1 || (parts.length === 2 && !parts[1])) return { kind: "none" };
  if (parts[1] === "users") {
    const owner = decodePart(parts[2]);
    const slug = decodePart(parts.slice(3).join("/"));
    if (!owner || !slug) return { kind: "none" };
    return { kind: "users", owner, slug, id: `${owner}/${slug}` };
  }
  const album = decodePart(parts.slice(1).join("/"));
  if (!album) return { kind: "none" };
  return { kind: "family", album };
}

export function parseSlideshowLocation(pageHref) {
  let url;
  try {
    url = new URL(pageHref);
  } catch {
    return parseSlideshowHash(pageHref);
  }
  const family = String(url.searchParams.get("s") || "").trim();
  if (family) return { kind: "family", album: family };
  const users = String(url.searchParams.get("u") || "").trim();
  if (users) {
    const slash = users.indexOf("/");
    const owner = expandSlideshowOwner(slash > 0 ? users.slice(0, slash) : "");
    const slug = slash > 0 ? users.slice(slash + 1) : "";
    if (!owner || !slug) return { kind: "none" };
    return { kind: "users", owner, slug, id: `${owner}/${slug}` };
  }
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts[0] === "s" && parts[1]) {
    const album = decodePart(parts.slice(1).join("/"));
    if (album) return { kind: "family", album };
  }
  if (parts[0] === "u" && parts[1] && parts[2]) {
    const owner = expandSlideshowOwner(decodePart(parts[1]));
    const slug = decodePart(parts.slice(2).join("/"));
    if (owner && slug) return { kind: "users", owner, slug, id: `${owner}/${slug}` };
  }
  return parseSlideshowHash(url.hash);
}

export function slideshowPageUrl(target, pageHref) {
  const origin = pageOrigin(pageHref);
  if (!origin || !target || typeof target !== "object") return "";
  if (target.kind === "users") {
    const owner = compactSlideshowOwner(target.owner);
    const slug = String(target.slug || "").trim();
    if (!owner || !slug) return "";
    return `${origin}/u/${encodeURIComponent(owner)}/${encodeURIComponent(slug)}`;
  }
  const album = String(target.album || "").trim();
  if (!album) return "";
  return `${origin}/s/${encodeURIComponent(album)}`;
}

export function slideshowLocationHref(target, pageHref) {
  const share = slideshowPageUrl(target, pageHref);
  if (!share) return "";
  let hash = "";
  try {
    hash = new URL(pageHref).hash || "";
  } catch {
    hash = "";
  }
  if (hash && !hash.startsWith("#slideshows")) return `${share}${hash}`;
  return share;
}

export function slideshowShareClipboardText(_name, url) {
  return String(url || "").trim();
}

export async function writeSlideshowShareClipboard(_name, url) {
  const text = slideshowShareClipboardText(_name, url);
  if (!text) throw new Error("copy");
  if (!navigator.clipboard?.writeText) throw new Error("copy");
  await navigator.clipboard.writeText(text);
}

export const SLIDESHOW_SHARE_ACTION = "Share";
export const SLIDESHOW_COPIED_ACTION = "Link copied to Clipboard";

export function fillSlideshowShareButton(button, _name, copied = false) {
  if (!button) return;
  const text = copied ? SLIDESHOW_COPIED_ACTION : SLIDESHOW_SHARE_ACTION;
  button.replaceChildren();
  button.textContent = text;
  button.setAttribute("aria-label", text);
}

export function slideshowNavState(index, count) {
  const total = Math.max(0, Math.floor(Number(count) || 0));
  const current = Math.floor(Number(index) || 0);
  return {
    prevDisabled: total < 1 || current <= 0,
    nextDisabled: total < 1 || current >= total - 1,
  };
}

export function slideshowSharePhotoFilename(photos, coverPhoto) {
  const names = (Array.isArray(photos) ? photos : [])
    .map((photo) => String(photo?.filename || "").trim())
    .filter(Boolean);
  const cover = String(coverPhoto || "").trim();
  if (cover && names.includes(cover)) return cover;
  return names[0] || "";
}

export function usersShareTarget(album) {
  const id = String(album?.id || "");
  const slash = id.indexOf("/");
  const ownerFromId = slash > 0 ? id.slice(0, slash) : "";
  const slugFromId = slash > 0 ? id.slice(slash + 1) : "";
  const owner = String(album?.ownerId || ownerFromId).trim();
  const slug = String(album?.slug || slugFromId).trim();
  if (!owner || !slug) return null;
  return { kind: "users", owner, slug, id: `${owner}/${slug}` };
}
