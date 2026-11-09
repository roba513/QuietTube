const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const bundle = require("../tools/bundle-resources.js");

const root = path.resolve(__dirname, "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "QuietTubeExtension/Resources/manifest.json"), "utf8"));
const popup = fs.readFileSync(path.join(root, "QuietTubeExtension/Resources/popup.html"), "utf8");

test("manifest references are bundle files, not permissions", () => {
  const files = bundle.collectManifestResourcePaths(manifest);
  for (const name of [
    "icon-48.png",
    "icon-96.png",
    "icon-128.png",
    "browser-api.js",
    "settings.js",
    "storage.js",
    "background.js",
    "filters.js",
    "content.js",
    "content.css",
    "popup.html"
  ]) {
    assert.ok(files.includes(name), name);
  }
  assert.equal(files.some((file) => file.includes("youtube.com")), false);
  assert.equal(files.includes("storage"), false);
});

test("popup links and host permissions stay separate", () => {
  const files = bundle.collectPopupResourcePaths(popup + '<script src="https://example.com/x.js"></script><link href="//cdn.example/a.css">');
  assert.deepEqual(files, ["browser-api.js", "popup.css", "popup.js", "settings.js", "storage.js"]);
});

test("extension bundle paths include privacy and report omissions", () => {
  const required = bundle.extensionBundlePaths(manifest, popup);
  assert.ok(required.includes("manifest.json"));
  assert.ok(required.includes("PrivacyInfo.xcprivacy"));
  assert.ok(required.includes("Info.plist"));
  assert.equal(required.filter((file) => file === "icon-48.png").length, 1);
  assert.deepEqual(bundle.missingPaths(required, ["Info.plist", "popup.html"]), required.filter((file) => file !== "Info.plist" && file !== "popup.html"));
});
