import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  compactSlideshowOwner,
  expandSlideshowOwner,
  parseSlideshowHash,
  parseSlideshowLocation,
  slideshowNavState,
  slideshowLocationHref,
  slideshowPageHash,
  slideshowPageUrl,
  slideshowShareClipboardText,
  slideshowSharePhotoFilename,
  SLIDESHOW_COPIED_ACTION,
  SLIDESHOW_SHARE_ACTION,
  usersShareTarget,
} from "../frontend/slideshowShare.js";

test("a family slideshow link is the page address for that album", () => {
  assert.equal(slideshowPageHash({ kind: "family", album: "camping2006" }), "#slideshows/camping2006");
  assert.equal(slideshowPageHash({ kind: "family", album: "Lewis Clark" }), "#slideshows/Lewis%20Clark");
  assert.equal(slideshowPageHash({ kind: "family", album: "" }), "#slideshows");
  assert.equal(slideshowPageHash(null), "#slideshows");
  assert.deepEqual(parseSlideshowHash("#slideshows/camping2006"), { kind: "family", album: "camping2006" });
  assert.deepEqual(parseSlideshowHash("#slideshows/Lewis%20Clark"), { kind: "family", album: "Lewis Clark" });
  assert.deepEqual(parseSlideshowHash("#slideshows"), { kind: "none" });
  assert.deepEqual(parseSlideshowHash(""), { kind: "none" });
  assert.equal(parseSlideshowHash("#demos/notes.pdf"), null);
  assert.deepEqual(parseSlideshowHash("#slideshows/%"), { kind: "none" });
});

test("a user slideshow link names the owner and the slug", () => {
  assert.equal(
    slideshowPageHash({ kind: "users", owner: "abc-123", slug: "reunion" }),
    "#slideshows/users/abc-123/reunion",
  );
  assert.deepEqual(parseSlideshowHash("#slideshows/users/abc-123/reunion"), {
    kind: "users",
    owner: "abc-123",
    slug: "reunion",
    id: "abc-123/reunion",
  });
  assert.deepEqual(parseSlideshowHash("#slideshows/users/abc-123"), { kind: "none" });
  assert.deepEqual(usersShareTarget({ id: "abc-123/reunion", slug: "reunion", ownerId: "abc-123" }), {
    kind: "users",
    owner: "abc-123",
    slug: "reunion",
    id: "abc-123/reunion",
  });
  assert.equal(usersShareTarget({ id: "broken" }), null);
});

test("a slideshow URL is the short shareable link", () => {
  assert.equal(
    slideshowPageUrl({ kind: "family", album: "Bob" }, "https://dev.dliv.com/index.html#demos"),
    "https://dev.dliv.com/s/Bob",
  );
  assert.equal(
    slideshowPageUrl(
      { kind: "users", owner: "abc-123", slug: "reunion" },
      "https://dev.dliv.com/",
    ),
    "https://dev.dliv.com/u/abc-123/reunion",
  );
  assert.equal(slideshowPageUrl({ kind: "family", album: "Bob" }, ""), "");
});

test("a user owner id is shortened in the share link", () => {
  const owner = "a4a874d8-3041-70ff-13ad-37f9674ffb64";
  const compact = compactSlideshowOwner(owner);
  assert.equal(compact.length, 22);
  assert.equal(expandSlideshowOwner(compact), owner);
  assert.equal(
    slideshowPageUrl({ kind: "users", owner, slug: "christmas2026" }, "https://dev.dliv.com/"),
    `https://dev.dliv.com/u/${compact}/christmas2026`,
  );
  assert.deepEqual(
    parseSlideshowLocation(`https://dev.dliv.com/u/${compact}/christmas2026`),
    { kind: "users", owner, slug: "christmas2026", id: `${owner}/christmas2026` },
  );
  assert.deepEqual(
    parseSlideshowLocation(`https://dev.dliv.com/?u=${compact}/christmas2026`),
    { kind: "users", owner, slug: "christmas2026", id: `${owner}/christmas2026` },
  );
});

test("short links and old hash links both open the slideshow", () => {
  assert.deepEqual(parseSlideshowLocation("https://dev.dliv.com/s/camping2006"), {
    kind: "family",
    album: "camping2006",
  });
  assert.deepEqual(parseSlideshowLocation("https://dev.dliv.com/?s=camping2006"), {
    kind: "family",
    album: "camping2006",
  });
  assert.deepEqual(parseSlideshowLocation("https://dev.dliv.com/?s=Lewis%20Clark"), {
    kind: "family",
    album: "Lewis Clark",
  });
  assert.deepEqual(parseSlideshowLocation("https://dev.dliv.com/#slideshows/Bob"), {
    kind: "family",
    album: "Bob",
  });
  assert.deepEqual(parseSlideshowLocation("https://dev.dliv.com/"), { kind: "none" });
});

test("an add-on hash stays on the slideshow page address", () => {
  const family = { kind: "family", album: "Bob" };
  const users = { kind: "users", owner: "abc-123", slug: "christmas2026" };
  const hashes = [
    "#ancestry?doc=docs/BOX1/test.pdf&page=1",
    "#pdfsearch?doc=docs/BOX1/test.pdf&page=2",
    "#demos/My%20Clip.mp4",
    "#demos",
    "#friends",
    "#dropbox",
  ];
  for (const hash of hashes) {
    assert.equal(
      slideshowLocationHref(family, `https://dev.dliv.com/s/Bob${hash}`),
      `https://dev.dliv.com/s/Bob${hash}`,
    );
    assert.equal(
      slideshowLocationHref(users, `https://dev.dliv.com/u/abc-123/christmas2026${hash}`),
      `https://dev.dliv.com/u/abc-123/christmas2026${hash}`,
    );
  }
  assert.equal(
    slideshowLocationHref(family, "https://dev.dliv.com/#slideshows/Bob"),
    "https://dev.dliv.com/s/Bob",
  );
  assert.equal(
    slideshowPageUrl(family, "https://dev.dliv.com/s/Bob#ancestry?doc=docs/BOX1/test.pdf&page=1"),
    "https://dev.dliv.com/s/Bob",
  );
});

test("the slideshow player keeps add-on hashes when it rewrites the page address", () => {
  const player = readFileSync(new URL("../frontend/albumSlideShow.js", import.meta.url), "utf8");
  assert.match(player, /slideshowLocationHref\(target, location\.href\)/);
  assert.doesNotMatch(player, /slideshowPageUrl\(target, location\.href\)/);
});

test("the page still opens Ancestry, PDF Search, and Dropbox from their hashes", () => {
  const index = readFileSync(new URL("../frontend/index.html", import.meta.url), "utf8");
  assert.match(index, /panel === 'friends' \|\| panel === 'dropbox'/);
  assert.match(index, /panel === 'pdfsearch' \|\| panel === 'ancestry'/);
  assert.match(index, /showPanel\('pdfsearch'/);
  assert.match(index, /showPanel\('friends'/);
});

test("Calendar stays on its own page after a slideshow rewrites the address", () => {
  const index = readFileSync(new URL("../frontend/index.html", import.meta.url), "utf8");
  assert.match(index, /data-nav="calendar" hidden href="\/calendar.html"/);
  assert.doesNotMatch(index, /data-nav="calendar" hidden href="\.\/calendar.html"/);
});

test("the copied share text is the short slideshow link", () => {
  assert.equal(slideshowShareClipboardText("camping2006", "https://dev.dliv.com/s/camping2006"), "https://dev.dliv.com/s/camping2006");
  assert.equal(slideshowShareClipboardText("  Reunion  ", "  https://dev.dliv.com/s/Reunion  "), "https://dev.dliv.com/s/Reunion");
  assert.equal(slideshowShareClipboardText("", ""), "");
});

test("the share button says Share, then Link copied to Clipboard", () => {
  assert.equal(SLIDESHOW_SHARE_ACTION, "Share");
  assert.equal(SLIDESHOW_COPIED_ACTION, "Link copied to Clipboard");
});

test("the share photo is the chosen picture, or the first photo", () => {
  const photos = [{ filename: "one.jpeg" }, { filename: "two.jpeg" }];
  assert.equal(slideshowSharePhotoFilename(photos, "two.jpeg"), "two.jpeg");
  assert.equal(slideshowSharePhotoFilename(photos, "missing.jpeg"), "one.jpeg");
  assert.equal(slideshowSharePhotoFilename(photos, ""), "one.jpeg");
  assert.equal(slideshowSharePhotoFilename([], "two.jpeg"), "");
});

test("previous is off on the first photo and next is off on the last", () => {
  assert.deepEqual(slideshowNavState(0, 4), { prevDisabled: true, nextDisabled: false });
  assert.deepEqual(slideshowNavState(1, 4), { prevDisabled: false, nextDisabled: false });
  assert.deepEqual(slideshowNavState(3, 4), { prevDisabled: false, nextDisabled: true });
  assert.deepEqual(slideshowNavState(0, 1), { prevDisabled: true, nextDisabled: true });
  assert.deepEqual(slideshowNavState(0, 0), { prevDisabled: true, nextDisabled: true });
});
