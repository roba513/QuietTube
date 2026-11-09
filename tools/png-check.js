"use strict";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function readPng(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 33 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return { error: "not a PNG" };
  }
  const length = buffer.readUInt32BE(8);
  const type = buffer.subarray(12, 16).toString("ascii");
  if (type !== "IHDR" || length < 13) {
    return { error: "missing IHDR" };
  }
  const data = buffer.subarray(16, 16 + length);
  let offset = 8;
  let hasTrns = false;
  while (offset + 12 <= buffer.length) {
    const chunkLength = buffer.readUInt32BE(offset);
    const kind = buffer.subarray(offset + 4, offset + 8).toString("ascii");
    if (kind === "tRNS") {
      hasTrns = true;
    }
    if (kind === "IEND") {
      break;
    }
    offset += 12 + chunkLength;
  }
  return {
    width: data.readUInt32BE(0),
    height: data.readUInt32BE(4),
    bitDepth: data[8],
    colorType: data[9],
    hasTrns
  };
}

function opaqueRgbErrors(buffer, size) {
  const info = readPng(buffer);
  if (info.error) {
    return [info.error];
  }
  const errors = [];
  if (info.width !== size || info.height !== size) {
    errors.push(`size is ${info.width}x${info.height}`);
  }
  if (info.bitDepth !== 8 || info.colorType !== 2) {
    errors.push(`expected opaque RGB (color type 2), got bit depth ${info.bitDepth} color type ${info.colorType}`);
  }
  if (info.hasTrns) {
    errors.push("PNG contains a tRNS alpha chunk");
  }
  return errors;
}

module.exports = {
  readPng,
  opaqueRgbErrors
};
