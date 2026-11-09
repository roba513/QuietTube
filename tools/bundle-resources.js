"use strict";

function addRelative(paths, value) {
  if (typeof value !== "string") {
    return;
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed.includes("://") || trimmed.startsWith("//") || trimmed.startsWith("/")) {
    return;
  }
  const normalized = trimmed.replace(/^\.\//, "");
  if (!normalized || normalized.split("/").includes("..")) {
    return;
  }
  paths.add(normalized);
}

function addAll(paths, values) {
  if (Array.isArray(values)) {
    values.forEach((value) => addRelative(paths, value));
    return;
  }
  if (values && typeof values === "object") {
    Object.values(values).forEach((value) => addRelative(paths, value));
    return;
  }
  addRelative(paths, values);
}

function collectManifestResourcePaths(manifest) {
  const paths = new Set();
  if (!manifest || typeof manifest !== "object") {
    return [];
  }
  addAll(paths, manifest.icons);
  const background = manifest.background || {};
  addAll(paths, background.scripts);
  addRelative(paths, background.page);
  (manifest.content_scripts || []).forEach((script) => {
    addAll(paths, script && script.js);
    addAll(paths, script && script.css);
  });
  const action = manifest.browser_action || manifest.action || {};
  addRelative(paths, action.default_popup);
  addAll(paths, action.default_icon);
  return [...paths].sort();
}

function collectPopupResourcePaths(html) {
  const paths = new Set();
  const source = typeof html === "string" ? html : "";
  const pattern = /<(?:link|script)\b[^>]*\b(?:href|src)\s*=\s*["']([^"']+)["'][^>]*>/gi;
  let match = pattern.exec(source);
  while (match) {
    addRelative(paths, match[1]);
    match = pattern.exec(source);
  }
  return [...paths].sort();
}

function extensionBundlePaths(manifest, popupHtml) {
  const paths = new Set(collectManifestResourcePaths(manifest));
  collectPopupResourcePaths(popupHtml).forEach((file) => paths.add(file));
  paths.add("manifest.json");
  paths.add("PrivacyInfo.xcprivacy");
  paths.add("Info.plist");
  return [...paths].sort();
}

function missingPaths(required, present) {
  const have = new Set(present);
  return required.filter((file) => !have.has(file));
}

module.exports = {
  collectManifestResourcePaths,
  collectPopupResourcePaths,
  extensionBundlePaths,
  missingPaths
};
