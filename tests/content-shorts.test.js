"use strict";

// Runs the real QuietTubeExtension/Resources/content.js in node:vm.
// The page is tests/mini-dom.js, a fixture, not a live YouTube document and not jsdom.
// tests/filters.test.js covers decide() without this DOM adapter.
// Limitation: one mobile tree stays mounted while location.href changes, so this checks
// route handling rather than YouTube replacing the document. Closed shadow roots,
// layout, and the real m.youtube.com markup are not represented.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createHarness } = require("./mini-dom.js");

const root = path.resolve(__dirname, "..");
const resources = path.join(root, "QuietTubeExtension/Resources");

function hidden(el) {
  return !!el && el.getAttribute("data-quiettube-hidden") === "1";
}

function settings(partial) {
  return Object.assign({
    schemaVersion: 2,
    hideShortsSearch: false,
    hideShortsChannel: false,
    hideShortsHome: false,
    hideShortsSubscriptions: false,
    hideShortsNavigation: false,
    hideHomeRecommendations: false,
    hideRelated: false,
    hideComments: false,
    thumbnailMode: "normal",
    blockedKeywords: [],
    blockedChannels: []
  }, partial);
}

function el(document, tag, attrs, children) {
  const node = document.createElement(tag);
  const values = attrs || {};
  for (const [name, value] of Object.entries(values)) {
    if (name === "text") {
      node.textContent = value;
    } else {
      node.setAttribute(name, value);
    }
  }
  for (const child of children || []) {
    node.appendChild(child);
  }
  return node;
}

function mountMobile(document) {
  const longA = el(document, "ytm-video-with-context-renderer", { id: "long-a" }, [
    el(document, "a", { id: "video-title", href: "/watch?v=longA", text: "긴 고양이 영상" })
  ]);
  const longB = el(document, "ytm-video-with-context-renderer", { id: "long-b" }, [
    el(document, "a", { id: "thumbnail", href: "/watch?v=longB", text: "다른 긴 영상" })
  ]);
  const lockA = el(document, "ytm-shorts-lockup-view-model", { id: "lock-a" }, [
    el(document, "a", { class: "shortsLockupViewModelHostEndpoint", href: "/shorts/aaa", text: "숏츠 A" })
  ]);
  const lockB = el(document, "ytm-shorts-lockup-view-model-v2", { id: "lock-b" }, [
    el(document, "a", { href: "/shorts/bbb", text: "숏츠 B" })
  ]);
  const shelf = el(document, "grid-shelf-view-model", { id: "shorts-shelf" }, [lockA, lockB]);
  const singleton = el(document, "ytm-video-with-context-renderer", { id: "singleton" }, [
    el(document, "a", { href: "/shorts/ccc", text: "숏츠 하나" }),
    el(document, "ytm-thumbnail-overlay-time-status-renderer", { "data-style": "SHORTS" })
  ]);
  const mixed = el(document, "ytm-item-section-renderer", { id: "mixed" }, [longA, shelf, longB, singleton]);
  const search = el(document, "ytm-search", { id: "search-root" }, [mixed]);
  const tabHome = el(document, "ytm-pivot-bar-item-renderer", { id: "tab-home" }, [
    el(document, "a", { href: "/", text: "홈" })
  ]);
  const tabShorts = el(document, "ytm-pivot-bar-item-renderer", { id: "tab-shorts" }, [
    el(document, "div", { class: "pivot-bar-item-tab pivot-shorts" }, [
      el(document, "a", { href: "/shorts", text: "숏츠" })
    ])
  ]);
  const tabSubs = el(document, "ytm-pivot-bar-item-renderer", { id: "tab-subs" }, [
    el(document, "a", { href: "/feed/subscriptions", text: "구독" })
  ]);
  const pivot = el(document, "ytm-pivot-bar-renderer", { id: "pivot" }, [tabHome, tabShorts, tabSubs]);
  const player = el(document, "ytm-player", { id: "movie_player", class: "html5-video-player" });
  document.documentElement.appendChild(search);
  document.documentElement.appendChild(pivot);
  document.documentElement.appendChild(player);
  return { longA, longB, lockA, lockB, shelf, singleton, mixed, tabHome, tabShorts, tabSubs, player };
}

function boot(href, stored) {
  const harness = createHarness(href);
  harness.setStored(stored);
  const page = mountMobile(harness.document);
  const context = vm.createContext(harness.sandbox);
  for (const name of ["browser-api.js", "settings.js", "storage.js", "filters.js", "content.js"]) {
    const source = fs.readFileSync(path.join(resources, name), "utf8");
    vm.runInContext(source, context, { filename: name });
  }
  return { harness, page };
}

async function settle(harness) {
  for (let i = 0; i < 8; i += 1) {
    await Promise.resolve();
    harness.flushTimers();
  }
}

test("mobile search hides the two-column shorts shelf and cards, not ordinary videos", async () => {
  const { harness, page } = boot("https://m.youtube.com/results?search_query=cat", settings({
    hideShortsSearch: true,
    hideShortsNavigation: true
  }));
  await settle(harness);
  assert.equal(hidden(page.shelf), true);
  assert.equal(page.shelf.getAttribute("data-quiettube-reason"), "shorts-search");
  assert.equal(hidden(page.lockA), true);
  assert.equal(hidden(page.lockB), true);
  assert.equal(hidden(page.singleton), true);
  assert.equal(hidden(page.longA), false);
  assert.equal(hidden(page.longB), false);
  assert.equal(hidden(page.mixed), false);
  assert.equal(hidden(page.tabShorts), true);
  assert.equal(page.tabShorts.getAttribute("data-quiettube-reason"), "shorts-nav");
  assert.equal(hidden(page.tabHome), false);
  assert.equal(hidden(page.tabSubs), false);
  assert.equal(hidden(page.player), false);
});

test("late shorts cards, href edits, and storage restore stay on one control", async () => {
  const initial = settings({ hideShortsSearch: true, hideShortsNavigation: true });
  const { harness, page } = boot("https://m.youtube.com/results?search_query=cat", initial);
  await settle(harness);
  const before = harness.mutationCount();
  page.longA.setAttribute("data-probe", "1");
  assert.equal(harness.mutationCount(), before);

  const lateShort = el(harness.document, "ytm-shorts-lockup-view-model", { id: "lock-late" }, [
    el(harness.document, "a", { href: "/shorts/late", text: "새 숏츠" })
  ]);
  page.shelf.appendChild(lateShort);
  const lateLong = el(harness.document, "ytm-video-with-context-renderer", { id: "long-late" }, [
    el(harness.document, "a", { href: "/watch?v=late", text: "새 긴 영상" })
  ]);
  page.mixed.appendChild(lateLong);
  await settle(harness);
  assert.equal(hidden(lateShort), true);
  assert.equal(hidden(lateLong), false);

  page.longB.querySelectorAll("a")[0].setAttribute("href", "/shorts/from-long");
  await settle(harness);
  assert.equal(hidden(page.longB), true);
  page.longB.querySelectorAll("a")[0].setAttribute("href", "/watch?v=longB");
  await settle(harness);
  assert.equal(hidden(page.longB), false);

  harness.emitStorage(settings({ hideShortsSearch: false, hideShortsNavigation: true }));
  await settle(harness);
  assert.equal(hidden(page.shelf), false);
  assert.equal(hidden(page.lockA), false);
  assert.equal(hidden(lateShort), false);
  assert.equal(hidden(page.singleton), false);
  assert.equal(hidden(page.tabShorts), true);
  assert.equal(hidden(page.longA), false);

  harness.emitStorage(settings({ hideShortsSearch: false, hideShortsNavigation: false }));
  await settle(harness);
  assert.equal(hidden(page.tabShorts), false);
  assert.equal(hidden(page.tabHome), false);
});

test("SPA route changes apply search, channel, home, and subscriptions separately", async () => {
  const stored = settings({
    hideShortsSearch: true,
    hideShortsChannel: false,
    hideShortsHome: true,
    hideShortsSubscriptions: true
  });
  const { harness, page } = boot("https://m.youtube.com/results?search_query=cat", stored);
  await settle(harness);
  assert.equal(hidden(page.shelf), true);
  assert.equal(hidden(page.longA), false);

  harness.history.pushState({}, "", "https://m.youtube.com/@maker");
  await settle(harness);
  assert.equal(harness.location.href, "https://m.youtube.com/@maker");
  assert.equal(hidden(page.shelf), false);
  assert.equal(hidden(page.lockA), false);
  assert.equal(hidden(page.longA), false);

  harness.history.pushState({}, "", "https://m.youtube.com/");
  await settle(harness);
  assert.equal(hidden(page.shelf), true);
  assert.equal(page.shelf.getAttribute("data-quiettube-reason"), "shorts-home");
  assert.equal(hidden(page.longA), false);
  assert.equal(hidden(page.player), false);

  harness.history.pushState({}, "", "https://m.youtube.com/feed/subscriptions");
  await settle(harness);
  assert.equal(hidden(page.shelf), true);
  assert.equal(page.shelf.getAttribute("data-quiettube-reason"), "shorts-subscriptions");
  assert.equal(hidden(page.longB), false);

  harness.history.pushState({}, "", "https://m.youtube.com/results?search_query=cat");
  await settle(harness);
  assert.equal(hidden(page.shelf), true);
  assert.equal(page.shelf.getAttribute("data-quiettube-reason"), "shorts-search");
});

test("legacy hideShorts leaves search and the bottom tab alone", async () => {
  const { harness, page } = boot("https://m.youtube.com/results?search_query=cat", {
    hideShorts: true,
    hideHomeRecommendations: false
  });
  await settle(harness);
  assert.equal(hidden(page.shelf), false);
  assert.equal(hidden(page.lockA), false);
  assert.equal(hidden(page.tabShorts), false);
  assert.equal(hidden(page.longA), false);

  harness.history.pushState({}, "", "https://m.youtube.com/@maker/shorts");
  await settle(harness);
  assert.equal(hidden(page.shelf), true);
  assert.equal(page.shelf.getAttribute("data-quiettube-reason"), "shorts-channel");
  assert.equal(hidden(page.player), false);
});

test("a directly opened shorts player stays visible while the tab can hide", async () => {
  const { harness, page } = boot("https://m.youtube.com/shorts/abc", settings({
    hideShortsSearch: true,
    hideShortsChannel: true,
    hideShortsHome: true,
    hideShortsSubscriptions: true,
    hideShortsNavigation: true
  }));
  await settle(harness);
  assert.equal(hidden(page.player), false);
  assert.equal(page.player.style.display, "");
  assert.equal(hidden(page.tabShorts), true);
  assert.equal(hidden(page.tabHome), false);
  assert.equal(hidden(page.shelf), false);
});
