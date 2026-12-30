import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  familyPickerItem,
  filterSlideshowPickerItems,
  findSlideshowPickerItem,
  slideshowPickerItems,
  usersPickerItem,
} from "../frontend/slideshowPicker.js";

test("family and user slideshows share one picker list", () => {
  const items = slideshowPickerItems(
    ["Bob", "root"],
    [{ id: "abc-123/christmas2026", title: "Christmas2026", ownerLabel: "ltm893" }],
  );
  assert.deepEqual(items.map((item) => item.label), [
    "Bob",
    "Photos (root)",
    "Christmas2026 · ltm893",
  ]);
  assert.equal(items[0].kind, "family");
  assert.equal(items[2].kind, "users");
  assert.equal(items[2].id, "abc-123/christmas2026");
});

test("search finds a slideshow by name or owner", () => {
  const items = slideshowPickerItems(
    ["Bob", "camping2006"],
    [{ id: "abc-123/christmas2026", title: "Christmas2026", ownerLabel: "ltm893" }],
  );
  assert.deepEqual(filterSlideshowPickerItems(items, "bob").map((item) => item.label), ["Bob"]);
  assert.deepEqual(filterSlideshowPickerItems(items, "CHRIST").map((item) => item.label), [
    "Christmas2026 · ltm893",
  ]);
  assert.deepEqual(filterSlideshowPickerItems(items, "ltm").map((item) => item.label), [
    "Christmas2026 · ltm893",
  ]);
  assert.equal(filterSlideshowPickerItems(items, "").length, 3);
  assert.deepEqual(filterSlideshowPickerItems(items, "missing"), []);
});

test("a share link can find the matching picker row", () => {
  const items = slideshowPickerItems(
    ["Bob"],
    [{ id: "abc-123/christmas2026", title: "Christmas2026", ownerLabel: "ltm893" }],
  );
  assert.equal(findSlideshowPickerItem(items, "family", "Bob")?.label, "Bob");
  assert.equal(findSlideshowPickerItem(items, "users", "abc-123/christmas2026")?.title, "Christmas2026");
  assert.equal(findSlideshowPickerItem(items, "family", "missing"), null);
  assert.equal(familyPickerItem(""), null);
  assert.equal(usersPickerItem({ title: "No id" }), null);
});

test("the slideshow page uses one searchable picker", () => {
  const index = readFileSync(new URL("../frontend/index.html", import.meta.url), "utf8");
  const player = readFileSync(new URL("../frontend/albumSlideShow.js", import.meta.url), "utf8");
  assert.match(index, /id="slideshowSearch"/);
  assert.match(index, /id="slideshowSearchList"/);
  assert.doesNotMatch(index, /id="selectAlbum"/);
  assert.doesNotMatch(index, /id="selectSharedAlbum"/);
  assert.match(player, /filterSlideshowPickerItems/);
  assert.match(player, /slideshowPickerItems/);
});
