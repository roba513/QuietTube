(function () {
  "use strict";

  var Browser = globalThis.QuietTubeBrowser;
  var Settings = globalThis.QuietTubeSettings;
  var Storage = globalThis.QuietTubeStorage;
  var api = Browser.platform(globalThis);
  var store = Storage.createStorage(api);
  var hostPatterns = ["*://youtube.com/*", "*://www.youtube.com/*", "*://m.youtube.com/*"];

  function broadcast(settings) {
    if (!api || !api.tabs || !api.tabs.query || !api.tabs.sendMessage) {
      return;
    }
    Browser.callWithCallback(api.tabs.query.bind(api.tabs), [{ url: hostPatterns }]).then(function (tabs) {
      if (!Array.isArray(tabs)) {
        return;
      }
      tabs.forEach(function (tab) {
        if (!tab || typeof tab.id !== "number") {
          return;
        }
        Browser.callWithCallback(api.tabs.sendMessage.bind(api.tabs), [
          tab.id,
          { type: "quiettube-settings", settings: settings }
        ]);
      });
    });
  }

  function ensureStored() {
    if (!api || !api.storage || !api.storage.local) {
      return Promise.resolve();
    }
    return Browser.callWithCallback(api.storage.local.get.bind(api.storage.local), [Settings.STORAGE_KEY]).then(function (data) {
      var missing = !data || !Object.prototype.hasOwnProperty.call(data, Settings.STORAGE_KEY);
      if (missing) {
        return store.write(Settings.defaultSettings());
      }
      return store.write(data[Settings.STORAGE_KEY]);
    });
  }

  if (api && api.runtime && api.runtime.onInstalled) {
    api.runtime.onInstalled.addListener(function () {
      ensureStored();
    });
  }

  if (api && api.runtime && api.runtime.onMessage) {
    api.runtime.onMessage.addListener(function (message, sender, sendResponse) {
      if (!message || message.type !== "quiettube-save-settings") {
        return;
      }
      var pending = store.write(message.settings).then(function (result) {
        broadcast(result.settings);
        var payload = {
          ok: result.errors.length === 0,
          errors: result.errors,
          settings: result.settings
        };
        try {
          sendResponse(payload);
        } catch (error) {
          return payload;
        }
        return payload;
      });
      return pending;
    });
  }
})();
