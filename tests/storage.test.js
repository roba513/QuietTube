const test = require("node:test");
const assert = require("node:assert/strict");
const Browser = require("../QuietTubeExtension/Resources/browser-api.js");
const Settings = require("../QuietTubeExtension/Resources/settings.js");
const Storage = require("../QuietTubeExtension/Resources/storage.js");

function memory(initial) {
  const data = {};
  if (initial !== undefined) {
    data.settings = initial;
  }
  return {
    storage: {
      local: {
        get(key, callback) {
          const result = {};
          if (Object.prototype.hasOwnProperty.call(data, key)) {
            result[key] = data[key];
          }
          callback(result);
        },
        set(payload, callback) {
          Object.assign(data, payload);
          callback();
        }
      }
    },
    dump() {
      return data;
    }
  };
}

test("callback and promise browser calls both resolve once", async () => {
  const callbackValue = await Browser.callWithCallback((key, callback) => {
    callback({ key });
    return Promise.resolve({ ignored: true });
  }, ["settings"]);
  assert.deepEqual(callbackValue, { key: "settings" });

  const promiseValue = await Browser.callWithCallback((key) => Promise.resolve(key), ["settings"]);
  assert.equal(promiseValue, "settings");
  assert.equal(Browser.platform({}), null);
  assert.equal(Browser.platform({ browser: { storage: {} } }).storage != null, true);
});

test("storage read migrates and write keeps normalized settings", async () => {
  const missing = memory();
  const created = Storage.createStorage(missing);
  const empty = await created.read();
  assert.deepEqual(empty.settings, Settings.defaultSettings());

  const broken = memory("nope");
  const repaired = await Storage.createStorage(broken).read();
  assert.deepEqual(repaired.settings, Settings.defaultSettings());
  assert.ok(repaired.errors.length > 0);

  const saved = await Storage.createStorage(missing).write({
    hideShorts: true,
    hideShortsSearch: false,
    hideShortsChannel: false,
    hideShortsHome: true,
    hideShortsSubscriptions: false,
    hideShortsNavigation: true,
    hideHomeRecommendations: false,
    thumbnailMode: "blur",
    blockedKeywords: [" spoiler ", "x".repeat(81), "spoiler"],
    blockedChannels: ["@Quiet Channel"]
  });
  assert.equal(saved.ok, false);
  assert.equal(saved.settings.hideShortsSearch, false);
  assert.equal(saved.settings.hideShortsChannel, false);
  assert.equal(saved.settings.hideShortsHome, true);
  assert.equal(saved.settings.hideShortsSubscriptions, false);
  assert.equal(saved.settings.hideShortsNavigation, true);
  assert.equal(Object.hasOwn(saved.settings, "hideShorts"), false);
  assert.equal(saved.settings.hideHomeRecommendations, false);
  assert.equal(saved.settings.hideRelated, false);
  assert.equal(saved.settings.hideComments, false);
  assert.equal(saved.settings.thumbnailMode, "blur");
  assert.deepEqual(saved.settings.blockedKeywords, ["spoiler"]);
  assert.deepEqual(saved.settings.blockedChannels, ["@Quiet Channel"]);
  assert.deepEqual(missing.dump().settings, saved.settings);

  const roundTrip = await Storage.createStorage(missing).read();
  assert.deepEqual(roundTrip.settings, saved.settings);
  assert.deepEqual(roundTrip.errors, []);
});

test("missing platform still validates without throwing", async () => {
  const result = await Storage.createStorage(null).write({ thumbnailMode: "nope" });
  assert.equal(result.settings.thumbnailMode, "normal");
  assert.equal(result.ok, false);
});
