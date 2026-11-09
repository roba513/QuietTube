const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const errors = [];

function fail(message) {
  errors.push(message);
}

function abs(rel) {
  return path.join(root, rel);
}

function read(rel) {
  return fs.readFileSync(abs(rel), "utf8");
}

const required = [
  "project.yml",
  "README.ko.md",
  "README.en.md",
  "QuietTube/Info.plist",
  "QuietTube/PrivacyInfo.xcprivacy",
  "QuietTube/QuietTubeApp.swift",
  "QuietTube/SetupView.swift",
  "QuietTube/Assets.xcassets/Contents.json",
  "QuietTube/Assets.xcassets/AppIcon.appiconset/Contents.json",
  "QuietTube/Assets.xcassets/AppIcon.appiconset/AppIcon.png",
  "QuietTube/Assets.xcassets/AccentColor.colorset/Contents.json",
  "QuietTube/Assets.xcassets/LaunchBackground.colorset/Contents.json",
  "QuietTubeExtension/Info.plist",
  "QuietTubeExtension/PrivacyInfo.xcprivacy",
  "QuietTubeExtension/SafariWebExtensionHandler.swift",
  "QuietTubeExtension/Resources/manifest.json",
  "QuietTubeExtension/Resources/browser-api.js",
  "QuietTubeExtension/Resources/settings.js",
  "QuietTubeExtension/Resources/storage.js",
  "QuietTubeExtension/Resources/filters.js",
  "QuietTubeExtension/Resources/background.js",
  "QuietTubeExtension/Resources/content.js",
  "QuietTubeExtension/Resources/content.css",
  "QuietTubeExtension/Resources/popup.html",
  "QuietTubeExtension/Resources/popup.css",
  "QuietTubeExtension/Resources/popup.js",
  "QuietTubeExtension/Resources/icon-48.png",
  "QuietTubeExtension/Resources/icon-96.png",
  "QuietTubeExtension/Resources/icon-128.png",
  "tests/settings.test.js",
  "tests/filters.test.js",
  "tests/storage.test.js",
  "tests/bundle-resources.test.js",
  "tests/app-icon.test.js",
  "tests/content-shorts.test.js",
  "tests/mini-dom.js",
  "tools/bundle-resources.js",
  "tools/png-check.js",
  "tools/make-icons.py"
];

for (const rel of required) {
  if (!fs.existsSync(abs(rel))) {
    fail(`missing ${rel}`);
  }
}

function parseJson(rel) {
  try {
    return JSON.parse(read(rel));
  } catch (error) {
    fail(`${rel} is not JSON: ${error.message}`);
    return null;
  }
}

const manifest = parseJson("QuietTubeExtension/Resources/manifest.json");
if (manifest) {
  if (manifest.manifest_version !== 2) {
    fail("manifest_version must be 2");
  }
  const hosts = ["*://youtube.com/*", "*://www.youtube.com/*", "*://m.youtube.com/*"];
  const permissions = manifest.permissions || [];
  const extraPermissions = permissions.filter((item) => item !== "storage" && !hosts.includes(item));
  if (!permissions.includes("storage") || extraPermissions.length || permissions.length !== 4) {
    fail(`permissions are not minimal: ${permissions.join(", ")}`);
  }
  const scripts = (manifest.content_scripts || [])[0] || {};
  const matches = scripts.matches || [];
  if (matches.length !== hosts.length || hosts.some((host) => !matches.includes(host))) {
    fail(`content script matches are not YouTube-only: ${matches.join(", ")}`);
  }
  if (scripts.all_frames !== false || scripts.run_at !== "document_start") {
    fail("content script must run at document_start in the top frame only");
  }
  if (!manifest.background || manifest.background.persistent !== false) {
    fail("background must be a non-persistent event page");
  }
  const referenced = []
    .concat(manifest.background.scripts || [], scripts.js || [], scripts.css || [])
    .concat(Object.values(manifest.icons || {}))
    .concat(Object.values((manifest.browser_action || {}).default_icon || []));
  if (manifest.browser_action && manifest.browser_action.default_popup) {
    referenced.push(manifest.browser_action.default_popup);
  }
  for (const file of referenced) {
    if (!fs.existsSync(abs(path.join("QuietTubeExtension/Resources", file)))) {
      fail(`manifest references missing resource ${file}`);
    }
  }
}

const popup = fs.existsSync(abs("QuietTubeExtension/Resources/popup.html"))
  ? read("QuietTubeExtension/Resources/popup.html")
  : "";
if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(popup) || /<script\b[^>]*>[^<]+<\/script>/i.test(popup)) {
  fail("popup.html has an inline script");
}
if (/\son[a-z]+\s*=/i.test(popup) || popup.toLowerCase().includes("javascript" + ":")) {
  fail("popup.html has an inline handler");
}
for (const id of ["hide-shorts-search", "hide-shorts-channel", "hide-shorts-home", "hide-shorts-subscriptions", "hide-shorts-navigation", "hide-home", "hide-related", "hide-comments", "thumbnail-mode", "blocked-keywords", "blocked-channels", "settings-form", "errors", "status"]) {
  if (!popup.includes(`id="${id}"`)) {
    fail(`popup.html missing #${id}`);
  }
}

const jsFiles = [
  "QuietTubeExtension/Resources/browser-api.js",
  "QuietTubeExtension/Resources/settings.js",
  "QuietTubeExtension/Resources/storage.js",
  "QuietTubeExtension/Resources/filters.js",
  "QuietTubeExtension/Resources/background.js",
  "QuietTubeExtension/Resources/content.js",
  "QuietTubeExtension/Resources/popup.js",
  "tests/settings.test.js",
  "tests/filters.test.js",
  "tests/storage.test.js",
  "tests/bundle-resources.test.js",
  "tools/bundle-resources.js",
  "tools/png-check.js",
  "tests/app-icon.test.js",
  "tests/content-shorts.test.js",
  "tests/mini-dom.js",
  "tools/validate.js"
];

for (const rel of jsFiles) {
  if (!fs.existsSync(abs(rel))) {
    continue;
  }
  const source = read(rel);
  const inlineScheme = "javascript" + ":";
  if (/\beval\s*\(/.test(source) || /\bnew\s+Function\s*\(/.test(source) || source.toLowerCase().includes(inlineScheme)) {
    fail(`${rel} contains eval or an inline script URL`);
  }
  if (rel.startsWith("QuietTubeExtension/") && /https?:\/\//i.test(source)) {
    fail(`${rel} contains a remote URL`);
  }
  if (rel.startsWith("QuietTubeExtension/") && rel.endsWith(".js") && /\.innerHTML\b/.test(source)) {
    fail(`${rel} writes innerHTML`);
  }
  const checked = spawnSync(process.execPath, ["--check", abs(rel)], { encoding: "utf8" });
  if (checked.status !== 0) {
    fail(`${rel} failed node --check\n${checked.stderr}`);
  }
}

const project = fs.existsSync(abs("project.yml")) ? read("project.yml") : "";
for (const token of ["iOS: \"17.0\"", "app.quiettube.ios", "app.quiettube.ios.extension", "QuietTubeExtension", "embed: true"]) {
  if (!project.includes(token)) {
    fail(`project.yml missing ${token}`);
  }
}
if (/DEVELOPMENT_TEAM:\s*["']?[A-Z0-9]{10}/.test(project)) {
  fail("project.yml contains a signing team id");
}
if (/^resources:/m.test(project)) {
  fail("project.yml uses a target-level resources key that XcodeGen 2.46 ignores");
}
if (!project.includes("buildPhase: resources")) {
  fail("project.yml does not mark Safari resources with buildPhase: resources");
}

const setup = fs.existsSync(abs("QuietTube/SetupView.swift")) ? read("QuietTube/SetupView.swift") : "";
if (!setup.includes("YouTube 네이티브 앱에는 적용되지 않습니다.")) {
  fail("host UI does not say the native YouTube app is out of scope");
}
if (!setup.includes("동기화하지 않습니다")) {
  fail("host UI does not say settings are not synchronized");
}

const handler = fs.existsSync(abs("QuietTubeExtension/SafariWebExtensionHandler.swift"))
  ? read("QuietTubeExtension/SafariWebExtensionHandler.swift")
  : "";
if (!handler.includes("setup-only") || !handler.includes("SFExtensionMessageKey")) {
  fail("SafariWebExtensionHandler does not stay setup-only");
}

const readmeTokens = [
  "xcodegen generate",
  "app.quiettube.ios.extension",
  "browser.storage.local",
  "DEVELOPMENT_TEAM",
  "MutationObserver",
  "youtube.com",
  "m.youtube.com",
  "node --test",
  "node tools/validate.js"
];
for (const name of ["README.ko.md", "README.en.md"]) {
  if (!fs.existsSync(abs(name))) {
    continue;
  }
  const text = read(name);
  for (const token of readmeTokens) {
    if (!text.includes(token)) {
      fail(`${name} missing ${token}`);
    }
  }
}
if (fs.existsSync(abs("README.ko.md")) && !read("README.ko.md").includes("네이티브")) {
  fail("README.ko.md does not mention the native app");
}
if (fs.existsSync(abs("README.en.md")) && !read("README.en.md").includes("native YouTube")) {
  fail("README.en.md does not mention the native YouTube app");
}

for (const rel of [
  "QuietTube/Assets.xcassets/Contents.json",
  "QuietTube/Assets.xcassets/AppIcon.appiconset/Contents.json",
  "QuietTube/Assets.xcassets/AccentColor.colorset/Contents.json",
  "QuietTube/Assets.xcassets/LaunchBackground.colorset/Contents.json"
]) {
  parseJson(rel);
}

const plists = [
  "QuietTube/Info.plist",
  "QuietTube/PrivacyInfo.xcprivacy",
  "QuietTubeExtension/Info.plist",
  "QuietTubeExtension/PrivacyInfo.xcprivacy"
];
const plutil = spawnSync("plutil", ["-lint", ...plists.map(abs)], { encoding: "utf8" });
if (plutil.error && plutil.error.code === "ENOENT") {
  console.log("plutil not available; trying python3 plistlib");
  const python = spawnSync("python3", ["-c", `
import plistlib, pathlib, sys
root = pathlib.Path(${JSON.stringify(root)})
for rel in ${JSON.stringify(plists)}:
    plistlib.loads((root / rel).read_bytes())
print("python plistlib ok")
`], { encoding: "utf8" });
  if (python.status !== 0) {
    fail(`could not parse plists\n${python.stderr}`);
  } else {
    console.log(python.stdout.trim());
  }
} else if (plutil.status !== 0) {
  fail(`plutil -lint failed\n${plutil.stdout}\n${plutil.stderr}`);
} else {
  console.log(plutil.stdout.trim());
}

const bundleResources = require("./bundle-resources.js");
const pngCheck = require("./png-check.js");
const appIconErrors = pngCheck.opaqueRgbErrors(
  fs.readFileSync(abs("QuietTube/Assets.xcassets/AppIcon.appiconset/AppIcon.png")),
  1024
);
if (appIconErrors.length) {
  fail(`AppIcon.png ${appIconErrors.join("; ")}`);
} else {
  console.log("AppIcon.png opaque RGB ok");
}

function resourceNames(proj, targetName) {
  const objects = proj.objects;
  const target = Object.values(objects).find((item) => item && item.isa === "PBXNativeTarget" && item.name === targetName);
  if (!target) {
    fail(`pbxproj has no target ${targetName}`);
    return [];
  }
  const names = [];
  for (const phaseId of target.buildPhases || []) {
    const phase = objects[phaseId];
    if (!phase || phase.isa !== "PBXResourcesBuildPhase") {
      continue;
    }
    for (const fileId of phase.files || []) {
      const buildFile = objects[fileId];
      const ref = buildFile && objects[buildFile.fileRef];
      if (!ref) {
        continue;
      }
      if (ref.lastKnownFileType === "folder") {
        fail(`${targetName} copies a folder reference (${ref.path}), which nests Safari files`);
      }
      names.push(path.basename(ref.path || ref.name || ""));
    }
  }
  return names;
}

function readPlist(plistPath) {
  const converted = spawnSync("plutil", ["-convert", "json", "-o", "-", plistPath], { encoding: "utf8" });
  if (converted.status !== 0) {
    fail(`could not read ${plistPath}`);
    return null;
  }
  return JSON.parse(converted.stdout);
}

const pbxPath = abs("QuietTube.xcodeproj/project.pbxproj");
if (!fs.existsSync(pbxPath)) {
  fail("QuietTube.xcodeproj is missing; run xcodegen generate");
} else {
  const converted = spawnSync("plutil", ["-convert", "json", "-o", "-", pbxPath], { encoding: "utf8" });
  if (converted.status !== 0) {
    fail(`could not parse project.pbxproj\n${converted.stderr}`);
  } else {
    const proj = JSON.parse(converted.stdout);
    const beforeProject = errors.length;
    const sourceManifest = parseJson("QuietTubeExtension/Resources/manifest.json");
    const sourcePopup = read("QuietTubeExtension/Resources/popup.html");
    const copied = bundleResources.extensionBundlePaths(sourceManifest, sourcePopup).filter((file) => file !== "Info.plist");
    const extensionNames = resourceNames(proj, "QuietTubeExtension");
    const hostNames = resourceNames(proj, "QuietTube");
    for (const file of copied) {
      if (!extensionNames.includes(file)) {
        fail(`QuietTubeExtension Copy Bundle Resources is missing ${file}`);
      }
    }
    if (!hostNames.includes("PrivacyInfo.xcprivacy")) {
      fail("QuietTube Copy Bundle Resources is missing PrivacyInfo.xcprivacy");
    }
    const projectConfig = Object.values(proj.objects).find((item) => item && item.isa === "XCConfigurationList" && item.buildConfigurations);
    const versions = new Set();
    const builds = new Set();
    for (const item of Object.values(proj.objects)) {
      if (!item || item.isa !== "XCBuildConfiguration") {
        continue;
      }
      const settings = item.buildSettings || {};
      if (settings.MARKETING_VERSION) {
        versions.add(String(settings.MARKETING_VERSION));
      }
      if (settings.CURRENT_PROJECT_VERSION) {
        builds.add(String(settings.CURRENT_PROJECT_VERSION));
      }
      if (settings.DEVELOPMENT_TEAM) {
        fail("project.pbxproj contains DEVELOPMENT_TEAM");
      }
    }
    if (projectConfig && (versions.size !== 1 || !versions.has("1.0.0") || builds.size !== 1 || !builds.has("1"))) {
      fail(`version drifted from 1.0.0 build 1 (${[...versions]} / ${[...builds]})`);
    }
    if (errors.length === beforeProject) {
      console.log("pbxproj resource phase ok");
    }
  }
}

function listFiles(dir) {
  if (!fs.existsSync(dir)) {
    return [];
  }
  return fs.readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => entry.name);
}

const archives = fs.existsSync(abs("artifacts"))
  ? fs.readdirSync(abs("artifacts")).filter((name) => name.endsWith(".xcarchive")).sort()
  : [];
if (!archives.length) {
  fail("no xcarchive under artifacts to check");
}
for (const archiveName of archives) {
  const app = abs(path.join("artifacts", archiveName, "Products/Applications/QuietTube.app"));
  const appex = path.join(app, "PlugIns/QuietTubeExtension.appex");
  const sourceManifest = JSON.parse(read("QuietTubeExtension/Resources/manifest.json"));
  const sourcePopup = read("QuietTubeExtension/Resources/popup.html");
  let manifest = sourceManifest;
  let popup = sourcePopup;
  const bundledManifest = path.join(appex, "manifest.json");
  const bundledPopup = path.join(appex, "popup.html");
  if (fs.existsSync(bundledManifest)) {
    manifest = JSON.parse(fs.readFileSync(bundledManifest, "utf8"));
  }
  if (fs.existsSync(bundledPopup)) {
    popup = fs.readFileSync(bundledPopup, "utf8");
  }
  const required = bundleResources.extensionBundlePaths(manifest, popup);
  const present = new Set(listFiles(appex));
  if (fs.existsSync(path.join(appex, "QuietTubeExtension"))) {
    present.add("QuietTubeExtension");
  }
  for (const file of required) {
    if (!present.has(file)) {
      fail(`${archiveName} QuietTubeExtension.appex is missing ${file}`);
    }
  }
  if (!present.has("QuietTubeExtension")) {
    fail(`${archiveName} QuietTubeExtension.appex is missing its executable`);
  }
  const extensionPlist = readPlist(path.join(appex, "Info.plist"));
  const appPlist = readPlist(path.join(app, "Info.plist"));
  if (extensionPlist) {
    if (extensionPlist.CFBundleIdentifier !== "app.quiettube.ios.extension") {
      fail(`${archiveName} extension bundle id is ${extensionPlist.CFBundleIdentifier}`);
    }
    if (extensionPlist.CFBundleShortVersionString !== "1.0.0" || String(extensionPlist.CFBundleVersion) !== "1") {
      fail(`${archiveName} extension version is not 1.0.0 build 1`);
    }
    const point = extensionPlist.NSExtension && extensionPlist.NSExtension.NSExtensionPointIdentifier;
    if (point !== "com.apple.Safari.web-extension") {
      fail(`${archiveName} extension point is ${point}`);
    }
  }
  if (appPlist) {
    if (appPlist.CFBundleIdentifier !== "app.quiettube.ios") {
      fail(`${archiveName} host bundle id is ${appPlist.CFBundleIdentifier}`);
    }
    if (appPlist.CFBundleShortVersionString !== "1.0.0" || String(appPlist.CFBundleVersion) !== "1") {
      fail(`${archiveName} host version is not 1.0.0 build 1`);
    }
  }
  if (!listFiles(app).includes("PrivacyInfo.xcprivacy")) {
    fail(`${archiveName} QuietTube.app is missing PrivacyInfo.xcprivacy`);
  }
}

const swiftFiles = ["QuietTube/QuietTubeApp.swift", "QuietTube/SetupView.swift", "QuietTubeExtension/SafariWebExtensionHandler.swift"];
const swiftc = spawnSync("xcrun", ["swiftc", "-parse", ...swiftFiles.map(abs)], { encoding: "utf8" });
if (swiftc.error) {
  console.log("swiftc not available; Swift files were not parsed");
} else if (swiftc.status !== 0) {
  fail(`swiftc -parse failed\n${swiftc.stderr}`);
} else {
  console.log("swiftc -parse ok");
}

if (errors.length) {
  for (const message of errors) {
    console.error(`FAIL ${message}`);
  }
  process.exit(1);
}
console.log("validate ok");
