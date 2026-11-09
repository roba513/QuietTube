const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const { readPng, opaqueRgbErrors } = require("../tools/png-check.js");

const root = path.resolve(__dirname, "..");
const appIcon = fs.readFileSync(path.join(root, "QuietTube/Assets.xcassets/AppIcon.appiconset/AppIcon.png"));

function rgbaPng() {
  const row = Buffer.concat([Buffer.from([0]), Buffer.from([1, 2, 3, 0])]);
  const idat = zlib.deflateSync(row);
  const chunk = (tag, data) => {
    const body = Buffer.concat([Buffer.from(tag), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(body) >>> 0);
    return Buffer.concat([length, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(1, 0);
  ihdr.writeUInt32BE(1, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

test("AppIcon.png is a 1024 opaque RGB PNG", () => {
  assert.deepEqual(opaqueRgbErrors(appIcon, 1024), []);
  assert.equal(readPng(appIcon).colorType, 2);
});

test("an RGBA PNG fails the large app icon check", () => {
  const errors = opaqueRgbErrors(rgbaPng(), 1);
  assert.ok(errors.some((error) => error.includes("color type 6")));
});

test("extension icons are not required to be opaque", () => {
  const extension = fs.readFileSync(path.join(root, "QuietTubeExtension/Resources/icon-48.png"));
  assert.equal(readPng(extension).colorType, 6);
});
