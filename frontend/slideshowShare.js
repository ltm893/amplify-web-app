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

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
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
  return `${title} "on Dliv.com"`;
}

export function slideshowShareClipboardText(name) {
  return String(name || "").trim() || "Slideshow";
}

export function slideshowShareClipboardHtml(name, url) {
  const label = escapeHtml(slideshowShareClipboardText(name));
  const href = escapeHtml(String(url || "").trim());
  return href ? `<a href="${href}">${label}</a>` : label;
}

function copyNamedLinkFromPage(html) {
  if (typeof document === "undefined") return false;
  const host = document.createElement("div");
  host.setAttribute("contenteditable", "true");
  host.innerHTML = html;
  host.style.position = "fixed";
  host.style.left = "-9999px";
  host.style.top = "0";
  document.body.appendChild(host);
  const selection = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(host);
  selection.removeAllRanges();
  selection.addRange(range);
  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  }
  selection.removeAllRanges();
  host.remove();
  return copied;
}

export async function writeSlideshowShareClipboard(name, url) {
  const text = slideshowShareClipboardText(name);
  const html = slideshowShareClipboardHtml(name, url);
  if (navigator.clipboard?.write && typeof ClipboardItem === "function") {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([text], { type: "text/plain" }),
        }),
      ]);
      return;
    } catch {
      // Keep the visible copy as the slideshow name.
    }
  }
  if (copyNamedLinkFromPage(html)) return;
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
