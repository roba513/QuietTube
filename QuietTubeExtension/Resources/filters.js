(function (root, factory) {
  "use strict";
  var settingsApi;
  if (typeof module === "object" && module.exports && typeof require === "function") {
    settingsApi = require("./settings.js");
  } else if (root) {
    settingsApi = root.QuietTubeSettings;
  }
  var api = factory(settingsApi);
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.QuietTubeFilters = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : self, function (Settings) {
  "use strict";

  // YouTube replaces these tags without notice. Update this list and the
  // descriptor flags in content.js together, then extend tests/filters.test.js.
  var SELECTORS = {
    player: ["#movie_player", "ytd-player", "ytm-player", ".html5-video-player"],
    search: ["ytd-searchbox", "ytm-searchbox", "form#search-form", "input#search", "input.searchbox-input"],
    comments: ["ytd-comments", "#comments", "ytm-comments-entry-point-renderer", "ytm-comment-section-renderer"],
    related: ["#related", "ytd-watch-next-secondary-results-renderer", "ytm-single-column-watch-next-results-renderer"],
    homeFeed: ["ytd-rich-grid-renderer", "ytm-rich-grid-renderer"],
    shortsShelf: [
      "ytd-rich-shelf-renderer",
      "ytd-reel-shelf-renderer",
      "ytm-reel-shelf-renderer",
      "ytd-rich-section-renderer",
      "ytm-rich-section-renderer",
      "grid-shelf-view-model"
    ],
    cards: [
      "ytd-rich-item-renderer",
      "ytd-grid-video-renderer",
      "ytd-video-renderer",
      "ytd-compact-video-renderer",
      "ytd-reel-item-renderer",
      "ytm-rich-item-renderer",
      "ytm-video-with-context-renderer",
      "ytm-compact-video-renderer",
      "ytm-reel-item-renderer",
      "ytm-shorts-lockup-view-model",
      "ytm-shorts-lockup-view-model-v2",
      "shorts-lockup-view-model"
    ],
    shortsNav: ["ytm-pivot-bar-item-renderer"],
    thumbnails: ["ytd-thumbnail img", "ytd-playlist-thumbnail img", "ytm-thumbnail-cover img", "a#thumbnail img"]
  };

  var TEXT_SELECTORS = {
    title: ["#video-title", "a#video-title-link", "#video-title-link", "h3 a", "h3"],
    channel: ["ytd-channel-name a", "#channel-name a", "#text.ytd-channel-name"],
    heading: ["#title", "h2", "yt-formatted-string#title"]
  };

  function classifyPage(urlString) {
    if (typeof urlString !== "string") {
      return { kind: "other", host: "" };
    }
    var url;
    try {
      url = new URL(urlString.trim());
    } catch (error) {
      return { kind: "other", host: "" };
    }
    var host = url.hostname.toLowerCase();
    if (host === "www.youtube.com") {
      host = "youtube.com";
    }
    if (host !== "youtube.com" && host !== "m.youtube.com") {
      return { kind: "other", host: host };
    }
    var path = url.pathname || "/";
    if (path.length > 1 && path.charAt(path.length - 1) === "/") {
      path = path.slice(0, -1);
    }
    if (path.indexOf("/embed") === 0 || path.indexOf("/live_chat") === 0) {
      return { kind: "embed", host: host };
    }
    if (path === "" || path === "/" || path === "/feed/recommended") {
      return { kind: "home", host: host };
    }
    if (path === "/results" || path.indexOf("/results/") === 0) {
      return { kind: "search", host: host };
    }
    if (path === "/feed/subscriptions" || path.indexOf("/feed/subscriptions/") === 0) {
      return { kind: "subscriptions", host: host };
    }
    if (path === "/watch" || path.indexOf("/watch/") === 0) {
      return { kind: "watch", host: host };
    }
    if (path === "/shorts" || path.indexOf("/shorts/") === 0) {
      return { kind: "shorts", host: host };
    }
    if (path.indexOf("/@") === 0 || path === "/channel" || path.indexOf("/channel/") === 0 ||
        path === "/c" || path.indexOf("/c/") === 0 || path === "/user" || path.indexOf("/user/") === 0) {
      return { kind: "channel", host: host };
    }
    return { kind: "other", host: host };
  }

  function classifyCandidate(input) {
    var flags = input || {};
    if (flags.inPlayer || flags.playerLike || flags.containsPlayer) {
      return "player";
    }
    if (flags.shortsNavLike) {
      return "shorts-nav";
    }
    if (flags.homeFeedLike && !flags.containsSearch && !flags.containsPlayer && !flags.cardLike) {
      return "home-feed";
    }
    if (flags.cardLike && (flags.shortsHref || flags.isShortsAttr || flags.shortsRenderer || flags.shortsOverlay)) {
      return "shorts-entry";
    }
    if (flags.cardLike && flags.inRelated) {
      return "related";
    }
    if (flags.cardLike) {
      return "video-card";
    }
    var shelfIdentity = flags.isShortsAttr || flags.shortsRenderer || flags.shortsHref || flags.containsShorts || flags.shortsOverlay;
    if (flags.shortsShelfLike && !flags.containsLongForm && shelfIdentity) {
      return "shorts-shelf";
    }
    if (flags.relatedLike) {
      return "related";
    }
    if (flags.commentsLike) {
      return "comments";
    }
    if (flags.searchLike) {
      return "search";
    }
    if (flags.thumbnailLike) {
      return "thumbnail";
    }
    return "other";
  }

  function effect(name, reason) {
    return { effect: name, reason: reason };
  }

  function decide(rawSettings, page, element) {
    var settings = Settings.validateSettings(rawSettings).settings;
    var current = page || { kind: "other", host: "" };
    var item = element || {};
    var role = item.role || "other";

    if (role === "player" || role === "search") {
      return effect("none", "essential");
    }
    if (current.kind === "embed") {
      return effect("none", "embed");
    }
    if (current.host !== "youtube.com" && current.host !== "m.youtube.com") {
      return effect("none", "offsite");
    }

    if (role === "video-card" || role === "shorts-entry" || role === "related") {
      if (Settings.matchesKeyword(item.title || "", settings.blockedKeywords) ||
          Settings.matchesChannel(item.channel || "", settings.blockedChannels)) {
        return effect("hide", "block");
      }
    }

    var shortsReason = "";
    if (role === "shorts-nav") {
      if (settings.hideShortsNavigation) {
        shortsReason = "shorts-nav";
      }
    } else if (role === "shorts-shelf" || role === "shorts-entry") {
      if (current.kind === "search" && settings.hideShortsSearch) {
        shortsReason = "shorts-search";
      } else if (current.kind === "channel" && settings.hideShortsChannel) {
        shortsReason = "shorts-channel";
      } else if (current.kind === "home" && settings.hideShortsHome) {
        shortsReason = "shorts-home";
      } else if (current.kind === "subscriptions" && settings.hideShortsSubscriptions) {
        shortsReason = "shorts-subscriptions";
      }
    }
    if (shortsReason) {
      return effect("hide", shortsReason);
    }

    var homeTarget = role === "home-feed" || role === "video-card" || role === "shorts-shelf" || role === "shorts-entry";
    if (settings.hideHomeRecommendations && current.kind === "home" && homeTarget) {
      return effect("hide", "home");
    }

    if (settings.hideRelated && current.kind === "watch" && role === "related") {
      return effect("hide", "related");
    }

    if (settings.hideComments && (current.kind === "watch" || current.kind === "shorts") && role === "comments") {
      return effect("hide", "comments");
    }

    if (role === "thumbnail") {
      if (settings.thumbnailMode === "grayscale") {
        return effect("grayscale", "thumbnail");
      }
      if (settings.thumbnailMode === "blur") {
        return effect("blur", "thumbnail");
      }
      return effect("show", "thumbnail");
    }

    if (role === "video-card" || role === "shorts-shelf" || role === "shorts-entry" || role === "shorts-nav" ||
        role === "related" || role === "comments" || role === "home-feed") {
      return effect("show", "restore");
    }
    return effect("none", "passthrough");
  }

  return {
    SELECTORS: SELECTORS,
    TEXT_SELECTORS: TEXT_SELECTORS,
    classifyPage: classifyPage,
    classifyCandidate: classifyCandidate,
    decide: decide
  };
});
