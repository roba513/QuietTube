(function (root, factory) {
  "use strict";
  var settingsApi;
  var browserApi;
  if (typeof module === "object" && module.exports && typeof require === "function") {
    settingsApi = require("./settings.js");
    browserApi = require("./browser-api.js");
  } else if (root) {
    settingsApi = root.QuietTubeSettings;
    browserApi = root.QuietTubeBrowser;
  }
  var api = factory(settingsApi, browserApi);
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.QuietTubeStorage = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : self, function (Settings, Browser) {
  "use strict";

  function createStorage(platformApi) {
    function read() {
      if (!platformApi || !platformApi.storage || !platformApi.storage.local) {
        return Promise.resolve(Settings.migrateSettings(null));
      }
      return Browser.callWithCallback(
        platformApi.storage.local.get.bind(platformApi.storage.local),
        [Settings.STORAGE_KEY]
      ).then(function (data) {
        var stored = data && Object.prototype.hasOwnProperty.call(data, Settings.STORAGE_KEY)
          ? data[Settings.STORAGE_KEY]
          : null;
        return Settings.migrateSettings(stored);
      });
    }

    function write(raw) {
      var validated = Settings.validateSettings(raw);
      if (!platformApi || !platformApi.storage || !platformApi.storage.local) {
        return Promise.resolve(validated);
      }
      var payload = {};
      payload[Settings.STORAGE_KEY] = validated.settings;
      return Browser.callWithCallback(
        platformApi.storage.local.set.bind(platformApi.storage.local),
        [payload]
      ).then(function () {
        return validated;
      });
    }

    return {
      read: read,
      write: write
    };
  }

  return {
    createStorage: createStorage
  };
});
