// Shareable page links for public slideshows.
// Family albums: #slideshows/<album>
// User slideshows: #slideshows/users/<owner>/<slug>

function decodePart(value) {
  try {
    return decodeURIComponent(String(value || ""));
  } catch {
    return "";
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

export function slideshowPageUrl(target, pageHref) {
  const base = String(pageHref || "").split("#")[0];
  if (!base) return "";
  return `${base}${slideshowPageHash(target)}`;
}

export function slideshowShareLabel(name) {
  const title = String(name || "").trim() || "Slideshow";
  return `${title} "on dliv.com"`;
}

export function slideshowShareClipboardText(name, url) {
  const link = String(url || "").trim();
  const label = slideshowShareLabel(name);
  return link ? `${label}\n${link}` : label;
}

export const SLIDESHOW_SHARE_ACTION = "share link";
export const SLIDESHOW_COPIED_ACTION = "Copied link to clipboard";

export function fillSlideshowShareButton(button, name, copied = false) {
  if (!button) return;
  const doc = button.ownerDocument;
  if (copied) {
    const action = doc.createElement("span");
    action.className = "slideshow-share-action";
    action.textContent = SLIDESHOW_COPIED_ACTION;
    button.replaceChildren(action);
    button.setAttribute("aria-label", SLIDESHOW_COPIED_ACTION);
    return;
  }
  const label = slideshowShareLabel(name);
  const action = doc.createElement("span");
  action.className = "slideshow-share-action";
  action.textContent = SLIDESHOW_SHARE_ACTION;
  const title = doc.createElement("span");
  title.className = "slideshow-share-name";
  title.textContent = label;
  button.replaceChildren(action, title);
  button.setAttribute("aria-label", `${SLIDESHOW_SHARE_ACTION} ${label}`);
}

export function slideshowNavState(index, count) {
  const total = Math.max(0, Math.floor(Number(count) || 0));
  const current = Math.floor(Number(index) || 0);
  return {
    prevDisabled: total < 1 || current <= 0,
    nextDisabled: total < 1 || current >= total - 1,
  };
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
