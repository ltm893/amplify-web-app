const FAMILY_NAME_ALIASES = [
  [/christmass/gi, "christmas"],
];

export function familyDisplayName(name) {
  const album = String(name || "").trim();
  if (!album) return "";
  if (album === "root") return "Photos (root)";
  return FAMILY_NAME_ALIASES.reduce(
    (label, [pattern, replacement]) => label.replace(pattern, replacement),
    album,
  );
}

function familyLabel(name) {
  return familyDisplayName(name);
}

function usersLabel(album) {
  const title = String(album?.title || "Slideshow").trim() || "Slideshow";
  const who = String(album?.ownerLabel || "").trim();
  return who ? `${title} · ${who}` : title;
}

function searchText(parts) {
  return parts
    .map((part) => String(part || "").trim().toLowerCase())
    .filter(Boolean)
    .join(" ");
}

export function familyPickerItem(name) {
  const album = String(name || "").trim();
  if (!album) return null;
  const label = familyLabel(album);
  return {
    kind: "family",
    key: `family:${album}`,
    album,
    label,
    search: searchText([label, album, "family"]),
  };
}

export function usersPickerItem(album) {
  const id = String(album?.id || "").trim();
  if (!id) return null;
  const slash = id.indexOf("/");
  const owner = slash > 0 ? id.slice(0, slash) : "";
  const slug = slash > 0 ? id.slice(slash + 1) : "";
  if (!owner || !slug) return null;
  const title = String(album?.title || "Slideshow").trim() || "Slideshow";
  const ownerLabel = String(album?.ownerLabel || "").trim();
  const label = usersLabel(album);
  return {
    kind: "users",
    key: `users:${id}`,
    id,
    owner,
    slug,
    title,
    ownerLabel,
    label,
    search: searchText([label, title, ownerLabel, slug, "users"]),
  };
}

export function slideshowPickerItems(familyNames, sharedAlbums) {
  const family = (Array.isArray(familyNames) ? familyNames : [])
    .map(familyPickerItem)
    .filter(Boolean);
  const users = (Array.isArray(sharedAlbums) ? sharedAlbums : [])
    .map(usersPickerItem)
    .filter(Boolean);
  return [...family, ...users];
}

export function filterSlideshowPickerItems(items, query) {
  const list = Array.isArray(items) ? items : [];
  const q = String(query || "").trim().toLowerCase();
  if (!q) return list.slice();
  return list.filter((item) => String(item?.search || "").includes(q));
}

export function findSlideshowPickerItem(items, kind, id) {
  const list = Array.isArray(items) ? items : [];
  if (kind === "family") {
    return list.find((item) => item.kind === "family" && item.album === id) || null;
  }
  if (kind === "users") {
    return list.find((item) => item.kind === "users" && item.id === id) || null;
  }
  return null;
}
