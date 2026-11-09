(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.QuietTubeSettings = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : self, function () {
  "use strict";

  var SCHEMA_VERSION = 2;
  var MAX_ITEMS = 100;
  var MAX_ITEM_LENGTH = 80;
  var STORAGE_KEY = "settings";
  var THUMB_MODES = ["normal", "grayscale", "blur"];
  var SHORTS_KEYS = [
    "hideShortsSearch",
    "hideShortsChannel",
    "hideShortsHome",
    "hideShortsSubscriptions",
    "hideShortsNavigation"
  ];
  var BOOL_KEYS = ["hideHomeRecommendations", "hideRelated", "hideComments"].concat(SHORTS_KEYS);

  function defaultSettings() {
    return {
      schemaVersion: SCHEMA_VERSION,
      hideShortsSearch: false,
      hideShortsChannel: true,
      hideShortsHome: true,
      hideShortsSubscriptions: false,
      hideShortsNavigation: false,
      hideHomeRecommendations: true,
      hideRelated: false,
      hideComments: false,
      thumbnailMode: "normal",
      blockedKeywords: [],
      blockedChannels: []
    };
  }

  function isPlainObject(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
  }

  function normalizeLine(value) {
    if (typeof value !== "string") {
      return "";
    }
    return value.replace(/\s+/g, " ").trim();
  }

  function normalizeList(input) {
    var errors = [];
    var seen = Object.create(null);
    var items = [];
    var source;
    if (Array.isArray(input)) {
      source = input;
    } else if (typeof input === "string") {
      source = input.split(/\n/);
    } else if (input == null) {
      source = [];
    } else {
      return {
        items: [],
        errors: ["목록 형식이 올바르지 않아 비웠습니다."]
      };
    }
    for (var i = 0; i < source.length; i += 1) {
      var raw = source[i];
      if (typeof raw !== "string") {
        errors.push("문자열이 아닌 항목을 제외했습니다.");
        continue;
      }
      var line = normalizeLine(raw);
      if (!line) {
        continue;
      }
      if (line.length > MAX_ITEM_LENGTH) {
        errors.push(line.slice(0, 24) + "… 항목이 " + MAX_ITEM_LENGTH + "자를 넘겨 제외했습니다.");
        continue;
      }
      var key = line.toLowerCase();
      if (seen[key]) {
        continue;
      }
      if (items.length >= MAX_ITEMS) {
        errors.push("최대 " + MAX_ITEMS + "개까지만 저장합니다.");
        break;
      }
      seen[key] = true;
      items.push(line);
    }
    return { items: items, errors: errors };
  }

  function migrateSettings(raw) {
    var settings = defaultSettings();
    var errors = [];
    if (raw == null || raw === "") {
      return { settings: settings, errors: errors };
    }
    if (!isPlainObject(raw)) {
      return {
        settings: settings,
        errors: ["설정 형식이 올바르지 않아 기본값으로 되돌렸습니다."]
      };
    }
    // Legacy hideShorts is not stored. true hid channel and home Shorts only.
    if (typeof raw.hideShorts === "boolean") {
      settings.hideShortsSearch = false;
      settings.hideShortsChannel = raw.hideShorts;
      settings.hideShortsHome = raw.hideShorts;
      settings.hideShortsSubscriptions = false;
      settings.hideShortsNavigation = false;
    } else if (raw.hideShorts !== undefined) {
      errors.push("hideShorts 값이 불리언이 아니어서 기본값을 사용합니다.");
    }
    BOOL_KEYS.forEach(function (key) {
      if (raw[key] === undefined) {
        return;
      }
      if (typeof raw[key] === "boolean") {
        settings[key] = raw[key];
      } else {
        errors.push(key + " 값이 불리언이 아니어서 기본값을 사용합니다.");
      }
    });
    if (raw.thumbnailMode !== undefined) {
      if (typeof raw.thumbnailMode === "string" && THUMB_MODES.indexOf(raw.thumbnailMode) !== -1) {
        settings.thumbnailMode = raw.thumbnailMode;
      } else {
        errors.push("썸네일 모드가 올바르지 않아 보통으로 설정했습니다.");
      }
    }
    var keywords = normalizeList(raw.blockedKeywords === undefined ? [] : raw.blockedKeywords);
    var channels = normalizeList(raw.blockedChannels === undefined ? [] : raw.blockedChannels);
    settings.blockedKeywords = keywords.items;
    settings.blockedChannels = channels.items;
    errors = errors.concat(keywords.errors, channels.errors);
    if (raw.schemaVersion !== undefined && raw.schemaVersion !== SCHEMA_VERSION) {
      errors.push("저장된 스키마를 현재 설정으로 맞췄습니다.");
    }
    settings.schemaVersion = SCHEMA_VERSION;
    return { settings: settings, errors: errors };
  }

  function validateSettings(raw) {
    var migrated = migrateSettings(raw);
    return {
      ok: migrated.errors.length === 0,
      settings: migrated.settings,
      errors: migrated.errors
    };
  }

  function normalizeHandle(value) {
    var line = normalizeLine(value).toLowerCase();
    if (line.charAt(0) === "@") {
      line = line.slice(1);
    }
    return line;
  }

  function matchesKeyword(title, keywords) {
    var haystack = normalizeLine(title).toLowerCase();
    if (!haystack || !Array.isArray(keywords)) {
      return false;
    }
    for (var i = 0; i < keywords.length; i += 1) {
      var needle = normalizeLine(keywords[i]).toLowerCase();
      if (needle && haystack.indexOf(needle) !== -1) {
        return true;
      }
    }
    return false;
  }

  function matchesChannel(channel, channels) {
    var haystack = normalizeHandle(channel);
    if (!haystack || !Array.isArray(channels)) {
      return false;
    }
    for (var i = 0; i < channels.length; i += 1) {
      var needle = normalizeHandle(channels[i]);
      if (needle && needle === haystack) {
        return true;
      }
    }
    return false;
  }

  return {
    SCHEMA_VERSION: SCHEMA_VERSION,
    MAX_ITEMS: MAX_ITEMS,
    MAX_ITEM_LENGTH: MAX_ITEM_LENGTH,
    STORAGE_KEY: STORAGE_KEY,
    THUMB_MODES: THUMB_MODES,
    defaultSettings: defaultSettings,
    migrateSettings: migrateSettings,
    validateSettings: validateSettings,
    normalizeList: normalizeList,
    matchesKeyword: matchesKeyword,
    matchesChannel: matchesChannel
  };
});
