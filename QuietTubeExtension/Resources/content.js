(function () {
  "use strict";

  var Browser = globalThis.QuietTubeBrowser;
  var Settings = globalThis.QuietTubeSettings;
  var Storage = globalThis.QuietTubeStorage;
  var Filters = globalThis.QuietTubeFilters;

  var settings = Settings.defaultSettings();
  var ready = false;
  var applying = false;
  var pending = false;
  var timer = 0;
  var loadId = 0;
  var observer = null;
  var touched = new Set();

  function queue() {
    if (!ready) {
      return;
    }
    if (timer) {
      pending = true;
      return;
    }
    timer = window.setTimeout(function () {
      timer = 0;
      applyNow();
      if (pending) {
        pending = false;
        queue();
      }
    }, 120);
  }

  function parentAcross(node) {
    if (!node) {
      return null;
    }
    if (node.parentElement) {
      return node.parentElement;
    }
    var root = node.getRootNode ? node.getRootNode() : null;
    if (root && root.host) {
      return root.host;
    }
    return null;
  }

  function isPlayerElement(el) {
    if (!el || !el.tagName) {
      return false;
    }
    var tag = el.tagName.toLowerCase();
    if (tag === "ytd-player" || tag === "ytm-player") {
      return true;
    }
    if (el.id === "movie_player") {
      return true;
    }
    return !!(el.classList && el.classList.contains("html5-video-player"));
  }

  function inside(el, predicate) {
    var node = parentAcross(el);
    var guard = 0;
    while (node && guard < 40) {
      if (predicate(node)) {
        return true;
      }
      node = parentAcross(node);
      guard += 1;
    }
    return false;
  }

  function shadowList(start, depthLimit, nodeLimit) {
    var roots = [];
    var stack = [{ node: start, depth: 0 }];
    var seen = 0;
    while (stack.length && seen < nodeLimit) {
      var item = stack.pop();
      var node = item.node;
      if (!node || typeof node.querySelectorAll !== "function") {
        continue;
      }
      roots.push(node);
      if (item.depth >= depthLimit) {
        continue;
      }
      if (node.shadowRoot) {
        stack.push({ node: node.shadowRoot, depth: item.depth + 1 });
      }
      var all;
      try {
        all = node.querySelectorAll("*");
      } catch (error) {
        continue;
      }
      for (var i = 0; i < all.length && seen < nodeLimit; i += 1) {
        seen += 1;
        var el = all[i];
        if (isPlayerElement(el) || !el.shadowRoot) {
          continue;
        }
        stack.push({ node: el.shadowRoot, depth: item.depth + 1 });
      }
    }
    return roots;
  }

  function queryAll(roots, selectors) {
    var out = [];
    for (var i = 0; i < roots.length; i += 1) {
      for (var s = 0; s < selectors.length; s += 1) {
        var list;
        try {
          list = roots[i].querySelectorAll(selectors[s]);
        } catch (error) {
          continue;
        }
        for (var n = 0; n < list.length; n += 1) {
          out.push(list[n]);
        }
      }
    }
    return out;
  }

  function firstText(el, selectors) {
    var roots = shadowList(el, 4, 400);
    for (var i = 0; i < roots.length; i += 1) {
      for (var s = 0; s < selectors.length; s += 1) {
        var list;
        try {
          list = roots[i].querySelectorAll(selectors[s]);
        } catch (error) {
          continue;
        }
        for (var n = 0; n < list.length; n += 1) {
          var text = (list[n].textContent || "").replace(/\s+/g, " ").trim();
          if (text) {
            return text.slice(0, 200);
          }
        }
      }
    }
    return "";
  }

  var SHORTS_RENDERER = {
    "ytm-shorts-lockup-view-model": true,
    "ytm-shorts-lockup-view-model-v2": true,
    "shorts-lockup-view-model": true,
    "ytd-reel-item-renderer": true,
    "ytm-reel-item-renderer": true,
    "ytd-reel-shelf-renderer": true,
    "ytm-reel-shelf-renderer": true
  };
  var SHORTS_CARD_SELECTORS = [
    "ytm-shorts-lockup-view-model",
    "ytm-shorts-lockup-view-model-v2",
    "shorts-lockup-view-model",
    "ytd-reel-item-renderer",
    "ytm-reel-item-renderer"
  ];

  function endpointPath(href) {
    if (typeof href !== "string") {
      return "";
    }
    var value = href.trim();
    if (!value || value.charAt(0) === "#") {
      return "";
    }
    var path = value;
    var schemeMark = "://";
    var schemeAt = value.toLowerCase().indexOf(schemeMark);
    if (schemeAt !== -1) {
      var start = value.indexOf("/", schemeAt + schemeMark.length);
      path = start === -1 ? "/" : value.slice(start);
    } else if (value.charAt(0) !== "/") {
      return "";
    }
    var hash = path.indexOf("#");
    if (hash !== -1) {
      path = path.slice(0, hash);
    }
    var query = path.indexOf("?");
    if (query !== -1) {
      path = path.slice(0, query);
    }
    if (path.charAt(0) !== "/") {
      return "";
    }
    if (path.length > 1 && path.charAt(path.length - 1) === "/") {
      path = path.slice(0, -1);
    }
    return path;
  }

  function isShortsVideoPath(path) {
    return path === "/shorts" || path.indexOf("/shorts/") === 0;
  }

  function isWatchPath(path) {
    return path === "/watch" || path.indexOf("/watch/") === 0;
  }

  function anchorPreferred(el) {
    if (!el || !el.tagName || el.tagName.toLowerCase() !== "a") {
      return false;
    }
    var id = el.id || "";
    if (id === "thumbnail" || id === "video-title" || id === "video-title-link") {
      return true;
    }
    var classAttr = (el.getAttribute && el.getAttribute("class")) || "";
    return classAttr.indexOf("reel-item-endpoint") !== -1 || classAttr.indexOf("shortsLockup") !== -1;
  }

  function primaryVideoPath(el) {
    var roots = shadowList(el, 4, 400);
    var links = queryAll(roots, ["a[href]"]);
    var preferred = "";
    var watch = "";
    var shorts = "";
    for (var i = 0; i < links.length; i += 1) {
      var path = endpointPath(links[i].getAttribute("href") || "");
      var watchLike = isWatchPath(path);
      var shortLike = isShortsVideoPath(path);
      if (!watchLike && !shortLike) {
        continue;
      }
      if (!preferred && anchorPreferred(links[i])) {
        preferred = path;
      }
      if (!watch && watchLike) {
        watch = path;
      }
      if (!shorts && shortLike) {
        shorts = path;
      }
    }
    if (preferred) {
      return preferred;
    }
    if (watch) {
      return watch;
    }
    return shorts;
  }

  function hasShortsOverlay(el) {
    var roots = shadowList(el, 4, 200);
    return queryAll(roots, ["[overlay-style=\"SHORTS\"]", "[data-style=\"SHORTS\"]"]).length > 0;
  }

  function hasPivotShorts(el) {
    var classAttr = (el.getAttribute && el.getAttribute("class")) || "";
    if (classAttr.indexOf("pivot-shorts") !== -1) {
      return true;
    }
    var roots = shadowList(el, 3, 80);
    return queryAll(roots, [".pivot-shorts"]).length > 0;
  }

  function hasShortsTabLink(el) {
    var roots = shadowList(el, 3, 80);
    var links = queryAll(roots, ["a[href]"]);
    for (var i = 0; i < links.length; i += 1) {
      if (endpointPath(links[i].getAttribute("href") || "") === "/shorts") {
        return true;
      }
    }
    return false;
  }

  function cardIsShort(el) {
    var tag = el.tagName ? el.tagName.toLowerCase() : "";
    if (SHORTS_RENDERER[tag] === true && tag.indexOf("shelf") === -1) {
      return true;
    }
    if (el.hasAttribute && el.hasAttribute("is-shorts")) {
      return true;
    }
    if (hasShortsOverlay(el)) {
      return true;
    }
    if (isShortsVideoPath(primaryVideoPath(el))) {
      return true;
    }
    var roots = shadowList(el, 3, 120);
    var inner = queryAll(roots, SHORTS_CARD_SELECTORS);
    for (var i = 0; i < inner.length; i += 1) {
      if (inner[i] !== el) {
        return true;
      }
    }
    return false;
  }

  function describeShelf(el) {
    var roots = shadowList(el, 4, 500);
    var cards = queryAll(roots, Filters.SELECTORS.cards);
    var containsLongForm = false;
    var containsShorts = false;
    for (var i = 0; i < cards.length; i += 1) {
      if (cards[i] === el) {
        continue;
      }
      if (cardIsShort(cards[i])) {
        containsShorts = true;
      } else {
        containsLongForm = true;
      }
    }
    return { containsLongForm: containsLongForm, containsShorts: containsShorts };
  }

  function emptyFlags() {
    return {
      playerLike: false,
      searchLike: false,
      commentsLike: false,
      relatedLike: false,
      homeFeedLike: false,
      shortsShelfLike: false,
      cardLike: false,
      thumbnailLike: false,
      shortsNavCandidate: false,
      inPlayer: false,
      inRelated: false,
      containsSearch: false,
      containsPlayer: false,
      isShortsAttr: false,
      shortsRenderer: false,
      shortsOverlay: false,
      shortsHref: false,
      shortsNavLike: false,
      containsLongForm: false,
      containsShorts: false
    };
  }

  function mark(map, nodes, key) {
    for (var i = 0; i < nodes.length; i += 1) {
      var el = nodes[i];
      if (!el || el.nodeType !== 1) {
        continue;
      }
      if (el.id === "quiettube-banner") {
        continue;
      }
      var flags = map.get(el);
      if (!flags) {
        flags = emptyFlags();
        map.set(el, flags);
      }
      flags[key] = true;
    }
  }

  function collect(page) {
    var roots = shadowList(document, 8, 8000);
    var map = new Map();
    mark(map, queryAll(roots, Filters.SELECTORS.player), "playerLike");
    mark(map, queryAll(roots, Filters.SELECTORS.search), "searchLike");
    mark(map, queryAll(roots, Filters.SELECTORS.comments), "commentsLike");
    mark(map, queryAll(roots, Filters.SELECTORS.related), "relatedLike");
    mark(map, queryAll(roots, Filters.SELECTORS.homeFeed), "homeFeedLike");
    mark(map, queryAll(roots, Filters.SELECTORS.shortsShelf), "shortsShelfLike");
    mark(map, queryAll(roots, Filters.SELECTORS.cards), "cardLike");
    mark(map, queryAll(roots, Filters.SELECTORS.shortsNav), "shortsNavCandidate");
    mark(map, queryAll(roots, Filters.SELECTORS.thumbnails), "thumbnailLike");

    var items = [];
    map.forEach(function (flags, el) {
      flags.inPlayer = flags.playerLike || inside(el, isPlayerElement);
      flags.inRelated = flags.relatedLike || inside(el, function (node) {
        return node.id === "related" || (node.tagName && (
          node.tagName.toLowerCase() === "ytd-watch-next-secondary-results-renderer" ||
          node.tagName.toLowerCase() === "ytm-single-column-watch-next-results-renderer"
        ));
      });
      var tag = el.tagName ? el.tagName.toLowerCase() : "";
      flags.shortsRenderer = SHORTS_RENDERER[tag] === true;
      flags.isShortsAttr = el.hasAttribute("is-shorts");
      if (flags.shortsNavCandidate) {
        flags.shortsNavLike = hasPivotShorts(el) || hasShortsTabLink(el);
      }
      if (page.kind !== "home") {
        flags.homeFeedLike = false;
      }
      if (page.kind !== "watch") {
        flags.relatedLike = false;
        flags.inRelated = false;
      }
      if (page.kind !== "watch" && page.kind !== "shorts") {
        flags.commentsLike = false;
      }
      if (flags.homeFeedLike) {
        var localRoots = shadowList(el, 3, 200);
        flags.containsSearch = queryAll(localRoots, Filters.SELECTORS.search).length > 0;
        flags.containsPlayer = queryAll(localRoots, Filters.SELECTORS.player).length > 0;
      }
      if (flags.shortsShelfLike || flags.cardLike) {
        flags.shortsHref = isShortsVideoPath(primaryVideoPath(el));
        flags.shortsOverlay = hasShortsOverlay(el);
      }
      if ((flags.shortsShelfLike || flags.cardLike) && !flags.containsPlayer) {
        var mediaRoots = shadowList(el, 3, 200);
        flags.containsPlayer = queryAll(mediaRoots, Filters.SELECTORS.player).length > 0;
      }
      if (flags.shortsShelfLike) {
        var described = describeShelf(el);
        flags.containsLongForm = described.containsLongForm;
        flags.containsShorts = described.containsShorts;
      }
      var title = "";
      var channel = "";
      if (flags.cardLike || flags.relatedLike) {
        title = firstText(el, Filters.TEXT_SELECTORS.title);
        channel = firstText(el, Filters.TEXT_SELECTORS.channel);
      }
      items.push({ element: el, flags: flags, title: title, channel: channel });
    });
    return items;
  }

  function canStyle(el) {
    return !!(el && el.style && el.setAttribute && el.removeAttribute);
  }

  function setHidden(el, hidden, reason) {
    if (!canStyle(el)) {
      return;
    }
    var marked = el.getAttribute("data-quiettube-hidden") === "1";
    if (hidden) {
      if (!marked) {
        el.setAttribute("data-quiettube-prev-display", el.style.display || "");
        el.style.setProperty("display", "none", "important");
        el.setAttribute("data-quiettube-hidden", "1");
      }
      if (reason) {
        el.setAttribute("data-quiettube-reason", reason);
      }
      return;
    }
    if (!marked) {
      return;
    }
    var prev = el.getAttribute("data-quiettube-prev-display") || "";
    el.style.removeProperty("display");
    if (prev) {
      el.style.display = prev;
    }
    el.removeAttribute("data-quiettube-hidden");
    el.removeAttribute("data-quiettube-reason");
    el.removeAttribute("data-quiettube-prev-display");
  }

  function setThumb(el, mode) {
    if (!canStyle(el)) {
      return;
    }
    var current = el.getAttribute("data-quiettube-thumb");
    if (mode === "normal") {
      if (!current) {
        return;
      }
      var prev = el.getAttribute("data-quiettube-prev-filter") || "";
      el.style.removeProperty("filter");
      if (prev) {
        el.style.filter = prev;
      }
      el.removeAttribute("data-quiettube-thumb");
      el.removeAttribute("data-quiettube-prev-filter");
      return;
    }
    if (current === mode) {
      return;
    }
    if (!current) {
      el.setAttribute("data-quiettube-prev-filter", el.style.filter || "");
    }
    var filter = mode === "grayscale" ? "grayscale(1)" : "blur(12px)";
    el.style.setProperty("filter", filter, "important");
    el.setAttribute("data-quiettube-thumb", mode);
  }

  function render(el, decision) {
    if (decision.effect === "hide") {
      setHidden(el, true, decision.reason);
      setThumb(el, "normal");
      touched.add(el);
      return;
    }
    if (decision.effect === "grayscale" || decision.effect === "blur") {
      setHidden(el, false);
      setThumb(el, decision.effect);
      touched.add(el);
      return;
    }
    if (decision.effect === "show" || decision.effect === "none") {
      setHidden(el, false);
      setThumb(el, "normal");
      touched.delete(el);
    }
  }

  function syncBanner(page) {
    var existing = document.getElementById("quiettube-banner");
    var show = page.kind === "home" && settings.hideHomeRecommendations;
    if (!show) {
      if (existing) {
        existing.remove();
      }
      return;
    }
    if (existing) {
      return;
    }
    var banner = document.createElement("div");
    banner.id = "quiettube-banner";
    banner.setAttribute("data-quiettube-owned", "1");
    banner.textContent = "QuietTube가 홈 추천을 숨기고 있습니다. 검색과 구독은 그대로입니다.";
    document.documentElement.appendChild(banner);
  }

  function applyNow() {
    if (applying || !document.documentElement) {
      return;
    }
    applying = true;
    try {
      var page = Filters.classifyPage(location.href);
      var items = collect(page);
      var seen = new Set();
      for (var i = 0; i < items.length; i += 1) {
        var item = items[i];
        seen.add(item.element);
        var role = Filters.classifyCandidate(item.flags);
        var decision = Filters.decide(settings, page, {
          role: role,
          title: item.title,
          channel: item.channel,
          isShort: role === "shorts-entry" || role === "shorts-shelf"
        });
        render(item.element, decision);
      }
      touched.forEach(function (el) {
        if (seen.has(el)) {
          return;
        }
        if (!el.isConnected) {
          touched.delete(el);
          return;
        }
        setHidden(el, false);
        setThumb(el, "normal");
        touched.delete(el);
      });
      syncBanner(page);
      observeRoots();
    } finally {
      applying = false;
    }
  }

  function ownedList(nodeList) {
    for (var i = 0; i < nodeList.length; i += 1) {
      var node = nodeList[i];
      if (node.nodeType !== 1) {
        return false;
      }
      if (node.id === "quiettube-banner" || node.getAttribute("data-quiettube-owned") === "1") {
        continue;
      }
      return false;
    }
    return true;
  }

  function isIgnorable(records) {
    for (var i = 0; i < records.length; i += 1) {
      var record = records[i];
      if (record.type === "attributes") {
        if (record.attributeName === "href") {
          return false;
        }
        continue;
      }
      if (!ownedList(record.addedNodes || []) || !ownedList(record.removedNodes || [])) {
        return false;
      }
    }
    return true;
  }

  function observeRoots() {
    if (!observer) {
      return;
    }
    var roots = shadowList(document, 8, 8000);
    for (var i = 0; i < roots.length; i += 1) {
      try {
        // href only, so our own data attributes and inline styles do not requeue.
        observer.observe(roots[i], {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ["href"]
        });
      } catch (error) {
        continue;
      }
    }
  }

  function startObserver() {
    if (observer) {
      return;
    }
    observer = new MutationObserver(function (records) {
      if (isIgnorable(records)) {
        return;
      }
      if (applying) {
        pending = true;
        return;
      }
      queue();
    });
    observeRoots();
  }

  function hookHistory() {
    if (!window.history || history.__quiettubeHooked) {
      return;
    }
    ["pushState", "replaceState"].forEach(function (name) {
      var original = history[name];
      if (typeof original !== "function" || original.__quiettubeHooked) {
        return;
      }
      var wrapped = function () {
        var result = original.apply(history, arguments);
        queue();
        return result;
      };
      wrapped.__quiettubeHooked = true;
      history[name] = wrapped;
    });
    try {
      history.__quiettubeHooked = true;
    } catch (error) {
      return;
    }
  }

  function bindNavigation() {
    ["yt-navigate-finish", "yt-navigate-start", "yt-page-data-updated", "popstate", "DOMContentLoaded", "load"].forEach(function (name) {
      window.addEventListener(name, queue, true);
    });
    hookHistory();
  }

  function acceptSettings(next, id) {
    if (id !== loadId) {
      return;
    }
    settings = next;
    ready = true;
    queue();
  }

  function reloadFromStorage() {
    var id = loadId + 1;
    loadId = id;
    var platform = Browser.platform(globalThis);
    Storage.createStorage(platform).read().then(function (result) {
      acceptSettings(result.settings, id);
    });
  }

  function bindStorage() {
    var platform = Browser.platform(globalThis);
    if (platform && platform.storage && platform.storage.onChanged) {
      platform.storage.onChanged.addListener(function (changes, area) {
        if (area !== "local" || !changes || !changes[Settings.STORAGE_KEY]) {
          return;
        }
        var id = loadId + 1;
        loadId = id;
        acceptSettings(Settings.migrateSettings(changes[Settings.STORAGE_KEY].newValue).settings, id);
      });
    }
    if (platform && platform.runtime && platform.runtime.onMessage) {
      platform.runtime.onMessage.addListener(function (message) {
        if (!message || message.type !== "quiettube-settings") {
          return;
        }
        var id = loadId + 1;
        loadId = id;
        acceptSettings(Settings.migrateSettings(message.settings).settings, id);
      });
    }
  }

  bindNavigation();
  startObserver();
  bindStorage();
  reloadFromStorage();
})();
