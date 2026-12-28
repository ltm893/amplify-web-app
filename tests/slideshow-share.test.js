import test from "node:test";
import assert from "node:assert/strict";
import {
  parseSlideshowHash,
  slideshowNavState,
  slideshowPageHash,
  slideshowPageUrl,
  slideshowShareClipboardHtml,
  slideshowShareClipboardText,
  slideshowShareLabel,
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

test("a slideshow URL is the absolute shareable link", () => {
  assert.equal(
    slideshowPageUrl({ kind: "family", album: "Bob" }, "https://dev.dliv.com/index.html#demos"),
    "https://dev.dliv.com/index.html#slideshows/Bob",
  );
  assert.equal(
    slideshowPageUrl(
      { kind: "users", owner: "abc-123", slug: "reunion" },
      "https://dev.dliv.com/",
    ),
    "https://dev.dliv.com/#slideshows/users/abc-123/reunion",
  );
  assert.equal(slideshowPageUrl({ kind: "family", album: "Bob" }, ""), "");
});

test("the share label is the slideshow name plus \"on Dliv.com\"", () => {
  assert.equal(slideshowShareLabel("camping2006"), "camping2006 \"on Dliv.com\"");
  assert.equal(slideshowShareLabel("  Reunion  "), "Reunion \"on Dliv.com\"");
  assert.equal(slideshowShareLabel(""), "Slideshow \"on Dliv.com\"");
});

test("the copied share text is just the slideshow name", () => {
  assert.equal(slideshowShareClipboardText("camping2006"), "camping2006");
  assert.equal(slideshowShareClipboardText("  Reunion  "), "Reunion");
  assert.equal(slideshowShareClipboardText(""), "Slideshow");
});

test("the copied share name is a link to the slideshow", () => {
  assert.equal(
    slideshowShareClipboardHtml("camping2006", "https://dev.dliv.com/#slideshows/camping2006"),
    "<a href=\"https://dev.dliv.com/#slideshows/camping2006\">camping2006</a>",
  );
});

test("the share button says Share, then Link copied to Clipboard", () => {
  assert.equal(SLIDESHOW_SHARE_ACTION, "Share");
  assert.equal(SLIDESHOW_COPIED_ACTION, "Link copied to Clipboard");
});

test("previous is off on the first photo and next is off on the last", () => {
  assert.deepEqual(slideshowNavState(0, 4), { prevDisabled: true, nextDisabled: false });
  assert.deepEqual(slideshowNavState(1, 4), { prevDisabled: false, nextDisabled: false });
  assert.deepEqual(slideshowNavState(3, 4), { prevDisabled: false, nextDisabled: true });
  assert.deepEqual(slideshowNavState(0, 1), { prevDisabled: true, nextDisabled: true });
  assert.deepEqual(slideshowNavState(0, 0), { prevDisabled: true, nextDisabled: true });
});
