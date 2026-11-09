(function () {
  "use strict";

  var Browser = globalThis.QuietTubeBrowser;
  var Settings = globalThis.QuietTubeSettings;
  var Storage = globalThis.QuietTubeStorage;

  var form = document.getElementById("settings-form");
  var errors = document.getElementById("errors");
  var status = document.getElementById("status");
  var fields = {
    hideShortsSearch: document.getElementById("hide-shorts-search"),
    hideShortsChannel: document.getElementById("hide-shorts-channel"),
    hideShortsHome: document.getElementById("hide-shorts-home"),
    hideShortsSubscriptions: document.getElementById("hide-shorts-subscriptions"),
    hideShortsNavigation: document.getElementById("hide-shorts-navigation"),
    hideHomeRecommendations: document.getElementById("hide-home"),
    hideRelated: document.getElementById("hide-related"),
    hideComments: document.getElementById("hide-comments"),
    thumbnailMode: document.getElementById("thumbnail-mode"),
    blockedKeywords: document.getElementById("blocked-keywords"),
    blockedChannels: document.getElementById("blocked-channels")
  };

  function readForm() {
    return {
      schemaVersion: Settings.SCHEMA_VERSION,
      hideShortsSearch: fields.hideShortsSearch.checked,
      hideShortsChannel: fields.hideShortsChannel.checked,
      hideShortsHome: fields.hideShortsHome.checked,
      hideShortsSubscriptions: fields.hideShortsSubscriptions.checked,
      hideShortsNavigation: fields.hideShortsNavigation.checked,
      hideHomeRecommendations: fields.hideHomeRecommendations.checked,
      hideRelated: fields.hideRelated.checked,
      hideComments: fields.hideComments.checked,
      thumbnailMode: fields.thumbnailMode.value,
      blockedKeywords: fields.blockedKeywords.value.split("\n"),
      blockedChannels: fields.blockedChannels.value.split("\n")
    };
  }

  function fillForm(settings) {
    fields.hideShortsSearch.checked = settings.hideShortsSearch;
    fields.hideShortsChannel.checked = settings.hideShortsChannel;
    fields.hideShortsHome.checked = settings.hideShortsHome;
    fields.hideShortsSubscriptions.checked = settings.hideShortsSubscriptions;
    fields.hideShortsNavigation.checked = settings.hideShortsNavigation;
    fields.hideHomeRecommendations.checked = settings.hideHomeRecommendations;
    fields.hideRelated.checked = settings.hideRelated;
    fields.hideComments.checked = settings.hideComments;
    fields.thumbnailMode.value = settings.thumbnailMode;
    fields.blockedKeywords.value = settings.blockedKeywords.join("\n");
    fields.blockedChannels.value = settings.blockedChannels.join("\n");
  }

  function renderErrors(list) {
    errors.textContent = "";
    if (!list || !list.length) {
      errors.hidden = true;
      return;
    }
    errors.hidden = false;
    list.forEach(function (message) {
      var item = document.createElement("li");
      item.textContent = message;
      errors.appendChild(item);
    });
  }

  function showStatus(message) {
    status.textContent = message;
  }

  function applySaveResult(result) {
    fillForm(result.settings);
    renderErrors(result.errors);
    showStatus(result.errors.length ? "일부 항목을 제외하고 저장했습니다." : "저장했습니다.");
  }

  function directWrite(raw) {
    var platform = Browser.platform(globalThis);
    return Storage.createStorage(platform).write(raw).then(applySaveResult);
  }

  function save(event) {
    event.preventDefault();
    var raw = readForm();
    var finished = false;
    renderErrors(Settings.validateSettings(raw).errors);
    var platform = Browser.platform(globalThis);
    if (!platform || !platform.runtime || !platform.runtime.sendMessage) {
      directWrite(raw);
      return;
    }
    var timer = window.setTimeout(function () {
      if (finished) {
        return;
      }
      finished = true;
      directWrite(raw);
    }, 800);
    Browser.callWithCallback(platform.runtime.sendMessage.bind(platform.runtime), [{
      type: "quiettube-save-settings",
      settings: raw
    }]).then(function (response) {
      if (finished) {
        return;
      }
      finished = true;
      window.clearTimeout(timer);
      if (!response || !response.settings) {
        directWrite(raw);
        return;
      }
      applySaveResult({
        ok: response.ok,
        errors: response.errors || [],
        settings: response.settings
      });
    });
  }

  function load() {
    var platform = Browser.platform(globalThis);
    Storage.createStorage(platform).read().then(function (result) {
      fillForm(result.settings);
      renderErrors(result.errors);
      if (result.errors.length) {
        showStatus("저장된 값 일부를 현재 형식으로 맞췄습니다.");
      }
    });
  }

  form.addEventListener("submit", save);
  form.addEventListener("input", function () {
    renderErrors(Settings.validateSettings(readForm()).errors);
  });
  load();
})();
