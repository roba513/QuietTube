const test = require("node:test");
const assert = require("node:assert/strict");
const Settings = require("../QuietTubeExtension/Resources/settings.js");

function longText(length) {
  return "가".repeat(length);
}

test("defaults are a fresh safe object", () => {
  const first = Settings.defaultSettings();
  const second = Settings.defaultSettings();
  assert.equal(first.schemaVersion, 2);
  assert.equal(first.hideShortsSearch, false);
  assert.equal(first.hideShortsChannel, true);
  assert.equal(first.hideShortsHome, true);
  assert.equal(first.hideShortsSubscriptions, false);
  assert.equal(first.hideShortsNavigation, false);
  assert.equal(Object.hasOwn(first, "hideShorts"), false);
  assert.equal(first.hideHomeRecommendations, true);
  assert.equal(first.hideRelated, false);
  assert.equal(first.hideComments, false);
  assert.equal(first.thumbnailMode, "normal");
  assert.deepEqual(first.blockedKeywords, []);
  assert.deepEqual(first.blockedChannels, []);
  first.blockedKeywords.push("spill");
  first.hideShortsHome = false;
  assert.deepEqual(second.blockedKeywords, []);
  assert.equal(second.hideShortsHome, true);
  assert.deepEqual(JSON.parse(JSON.stringify(second)), second);
});

test("null and broken storage migrate to defaults", () => {
  for (const raw of [null, undefined, "", 4, [], "nope"]) {
    const result = Settings.migrateSettings(raw);
    assert.deepEqual(result.settings, Settings.defaultSettings());
    if (raw != null && raw !== "") {
      assert.ok(result.errors.length > 0);
    }
  }
});

test("partial objects keep explicit false and fill the rest", () => {
  const result = Settings.migrateSettings({ hideShorts: false, hideComments: true });
  assert.equal(result.ok, undefined);
  assert.equal(result.settings.hideShortsSearch, false);
  assert.equal(result.settings.hideShortsChannel, false);
  assert.equal(result.settings.hideShortsHome, false);
  assert.equal(result.settings.hideShortsSubscriptions, false);
  assert.equal(result.settings.hideShortsNavigation, false);
  assert.equal(result.settings.hideComments, true);
  assert.equal(result.settings.hideHomeRecommendations, true);
  assert.equal(result.settings.hideRelated, false);
  assert.equal(result.settings.thumbnailMode, "normal");
  assert.equal(result.errors.length, 0);
});

test("legacy hideShorts true migrates to channel and home only", () => {
  const result = Settings.migrateSettings({
    schemaVersion: 1,
    hideShorts: true,
    hideRelated: true,
    thumbnailMode: "grayscale",
    blockedKeywords: ["quiet"]
  });
  assert.equal(result.settings.schemaVersion, 2);
  assert.equal(result.settings.hideShortsSearch, false);
  assert.equal(result.settings.hideShortsChannel, true);
  assert.equal(result.settings.hideShortsHome, true);
  assert.equal(result.settings.hideShortsSubscriptions, false);
  assert.equal(result.settings.hideShortsNavigation, false);
  assert.equal(Object.hasOwn(result.settings, "hideShorts"), false);
  assert.equal(result.settings.hideRelated, true);
  assert.equal(result.settings.hideHomeRecommendations, true);
  assert.equal(result.settings.hideComments, false);
  assert.equal(result.settings.thumbnailMode, "grayscale");
  assert.deepEqual(result.settings.blockedKeywords, ["quiet"]);
  assert.ok(result.errors.some((error) => error.includes("스키마")));
});

test("legacy hideShorts false migrates every shorts place off", () => {
  const result = Settings.migrateSettings({ hideShorts: false, hideHomeRecommendations: false });
  assert.equal(result.settings.hideShortsSearch, false);
  assert.equal(result.settings.hideShortsChannel, false);
  assert.equal(result.settings.hideShortsHome, false);
  assert.equal(result.settings.hideShortsSubscriptions, false);
  assert.equal(result.settings.hideShortsNavigation, false);
  assert.equal(result.settings.hideHomeRecommendations, false);
  assert.equal(result.errors.length, 0);
});

test("explicit shorts booleans override migrated defaults and round-trip", () => {
  const raw = {
    hideShorts: true,
    hideShortsSearch: true,
    hideShortsChannel: false,
    hideShortsHome: false,
    hideShortsSubscriptions: true,
    hideShortsNavigation: false,
    hideComments: true
  };
  const once = Settings.migrateSettings(raw);
  assert.equal(once.errors.length, 0);
  assert.equal(once.settings.hideShortsSearch, true);
  assert.equal(once.settings.hideShortsChannel, false);
  assert.equal(once.settings.hideShortsHome, false);
  assert.equal(once.settings.hideShortsSubscriptions, true);
  assert.equal(once.settings.hideShortsNavigation, false);
  assert.equal(once.settings.hideComments, true);
  assert.equal(once.settings.hideHomeRecommendations, true);
  assert.equal(once.settings.hideRelated, false);
  const twice = Settings.migrateSettings(once.settings);
  assert.deepEqual(twice.settings, once.settings);
  assert.deepEqual(twice.errors, []);
});

test("explicit false stays false without a legacy hideShorts value", () => {
  const result = Settings.migrateSettings({
    hideShortsHome: false,
    hideShortsNavigation: false,
    hideRelated: false
  });
  assert.equal(result.settings.hideShortsHome, false);
  assert.equal(result.settings.hideShortsNavigation, false);
  assert.equal(result.settings.hideShortsChannel, true);
  assert.equal(result.settings.hideShortsSearch, false);
  assert.equal(result.settings.hideShortsSubscriptions, false);
  assert.equal(result.settings.hideRelated, false);
  const again = Settings.validateSettings(result.settings);
  assert.equal(again.ok, true);
  assert.equal(again.settings.hideShortsHome, false);
  assert.equal(again.settings.hideShortsChannel, true);
});

test("invalid booleans and thumbnail mode fall back", () => {
  const result = Settings.validateSettings({
    hideShorts: "yes",
    hideRelated: 1,
    thumbnailMode: "sepia",
    unknown: true
  });
  assert.equal(result.ok, false);
  assert.equal(result.settings.hideShortsChannel, true);
  assert.equal(result.settings.hideShortsHome, true);
  assert.equal(result.settings.hideShortsSearch, false);
  assert.equal(Object.hasOwn(result.settings, "hideShorts"), false);
  assert.equal(Object.hasOwn(result.settings, "unknown"), false);
  assert.equal(result.settings.hideRelated, false);
  assert.equal(result.settings.thumbnailMode, "normal");
  assert.equal(result.settings.schemaVersion, Settings.SCHEMA_VERSION);
});

test("lists trim, dedupe, cap length, and cap count", () => {
  const items = [" Apple ", "apple", "", "  ", "Banana", longText(80)];
  items.push(longText(81));
  for (let i = 0; i < 120; i += 1) {
    items.push(`word${i}`);
  }
  const result = Settings.normalizeList(items);
  assert.equal(result.items[0], "Apple");
  assert.equal(result.items.filter((item) => item.toLowerCase() === "apple").length, 1);
  assert.equal(result.items.includes(longText(80)), true);
  assert.equal(result.items.includes(longText(81)), false);
  assert.equal(result.items.length, Settings.MAX_ITEMS);
  assert.ok(result.errors.some((error) => error.includes(String(Settings.MAX_ITEM_LENGTH))));
  assert.ok(result.errors.some((error) => error.includes(String(Settings.MAX_ITEMS))));
});

test("textarea strings and non-strings are validated", () => {
  const fromText = Settings.normalizeList("  cat \n\ndog\ncat ");
  assert.deepEqual(fromText.items, ["cat", "dog"]);
  assert.deepEqual(fromText.errors, []);
  const broken = Settings.validateSettings({
    blockedKeywords: [1, "keep"],
    blockedChannels: { name: "nope" }
  });
  assert.equal(broken.ok, false);
  assert.deepEqual(broken.settings.blockedKeywords, ["keep"]);
  assert.deepEqual(broken.settings.blockedChannels, []);
});

test("future schema keeps known fields only", () => {
  const result = Settings.migrateSettings({
    schemaVersion: 9,
    hideComments: true,
    extraFlag: true,
    thumbnailMode: "blur"
  });
  assert.equal(result.settings.schemaVersion, 2);
  assert.equal(result.settings.hideComments, true);
  assert.equal(result.settings.thumbnailMode, "blur");
  assert.equal(Object.hasOwn(result.settings, "extraFlag"), false);
  assert.ok(result.errors.length > 0);
});

test("keyword and channel matching", () => {
  assert.equal(Settings.matchesKeyword("Quiet Night", ["night"]), true);
  assert.equal(Settings.matchesKeyword("  QUIET ", ["quiet"]), true);
  assert.equal(Settings.matchesKeyword("", ["quiet"]), false);
  assert.equal(Settings.matchesKeyword("quiet", []), false);
  assert.equal(Settings.matchesChannel("@MKBHD", ["mkbhd"]), true);
  assert.equal(Settings.matchesChannel("MKBHD", ["@mkbhd"]), true);
  assert.equal(Settings.matchesChannel("MKBHD Extra", ["MKBHD"]), false);
  assert.equal(Settings.matchesChannel("  Some   Name ", ["some name"]), true);
});
