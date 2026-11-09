(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.QuietTubeBrowser = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : self, function () {
  "use strict";

  function platform(scope) {
    var target = scope || globalThis;
    if (target.browser && target.browser.storage) {
      return target.browser;
    }
    if (target.chrome && target.chrome.storage) {
      return target.chrome;
    }
    return null;
  }

  function callWithCallback(fn, args) {
    return new Promise(function (resolve) {
      var settled = false;
      function finish(value) {
        if (settled) {
          return;
        }
        settled = true;
        resolve(value);
      }
      var result;
      try {
        result = fn.apply(null, (args || []).concat([function (value) {
          finish(value);
        }]));
      } catch (error) {
        try {
          result = fn.apply(null, args || []);
        } catch (again) {
          finish(undefined);
          return;
        }
      }
      if (result && typeof result.then === "function") {
        result.then(finish, function () {
          finish(undefined);
        });
      }
    });
  }

  return {
    platform: platform,
    callWithCallback: callWithCallback
  };
});
