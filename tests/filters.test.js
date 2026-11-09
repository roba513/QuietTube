const test = require("node:test");
const assert = require("node:assert/strict");
const Settings = require("../QuietTubeExtension/Resources/settings.js");
const Filters = require("../QuietTubeExtension/Resources/filters.js");

function settings(partial) {
  return Object.assign(Settings.defaultSettings(), partial);
}

function decision(partial, url, element) {
  return Filters.decide(settings(partial), Filters.classifyPage(url), element);
}

test("page classification stays on the two YouTube hosts", () => {
  const cases = [
    ["https://www.youtube.com/", "home"],
    ["https://youtube.com/feed/recommended", "home"],
    ["https://m.youtube.com/?hl=ko", "home"],
    ["https://www.youtube.com/results?search_query=cat", "search"],
    ["https://m.youtube.com/feed/subscriptions", "subscriptions"],
    ["https://www.youtube.com/feed/subscriptions/", "subscriptions"],
    ["https://www.youtube.com/watch?v=abc", "watch"],
    ["https://m.youtube.com/shorts/abc", "shorts"],
    ["https://www.youtube.com/@channel", "channel"],
    ["https://m.youtube.com/@name/shorts", "channel"],
    ["https://www.youtube.com/channel/UCabc", "channel"],
    ["https://m.youtube.com/c/Name", "channel"],
    ["https://www.youtube.com/user/Name/videos", "channel"],
    ["https://www.youtube.com/embed/abc", "embed"],
    ["https://www.youtube.com/live_chat?v=abc", "embed"],
    ["https://www.youtube.com/playlist?list=abc", "other"],
    ["https://music.youtube.com/watch?v=abc", "other"],
    ["https://example.com/", "other"],
    ["not a url", "other"]
  ];
  for (const [url, kind] of cases) {
    assert.equal(Filters.classifyPage(url).kind, kind, url);
  }
  assert.equal(Filters.classifyPage("https://www.youtube.com/watch?v=abc").host, "youtube.com");
  assert.equal(Filters.classifyPage("https://m.youtube.com/").host, "m.youtube.com");
});

test("candidate precedence protects the player and search box", () => {
  assert.equal(Filters.classifyCandidate({ playerLike: true, cardLike: true, shortsHref: true }), "player");
  assert.equal(Filters.classifyCandidate({ inPlayer: true, thumbnailLike: true }), "player");
  assert.equal(Filters.classifyCandidate({ searchLike: true }), "search");
  assert.equal(Filters.classifyCandidate({ cardLike: true, shortsHref: true, inRelated: true }), "shorts-entry");
  assert.equal(Filters.classifyCandidate({ cardLike: true, shortsRenderer: true }), "shorts-entry");
  assert.equal(Filters.classifyCandidate({ cardLike: true, shortsOverlay: true }), "shorts-entry");
  assert.equal(Filters.classifyCandidate({ shortsNavLike: true, cardLike: true, shortsHref: true }), "shorts-nav");
  assert.equal(Filters.classifyCandidate({ cardLike: true, shortsHref: true, containsPlayer: true }), "player");
  assert.equal(Filters.classifyCandidate({ cardLike: true, inRelated: true }), "related");
  assert.equal(Filters.classifyCandidate({ cardLike: true }), "video-card");
  assert.equal(Filters.classifyCandidate({
    homeFeedLike: true,
    containsSearch: true
  }), "other");
  assert.equal(Filters.classifyCandidate({
    shortsShelfLike: true,
    containsShorts: true
  }), "shorts-shelf");
  assert.equal(Filters.classifyCandidate({
    shortsShelfLike: true,
    shortsRenderer: true
  }), "shorts-shelf");
  assert.equal(Filters.classifyCandidate({
    shortsShelfLike: true,
    shortsHref: true,
    containsLongForm: true,
    containsShorts: true
  }), "other");
  assert.equal(Filters.classifyCandidate({
    shortsShelfLike: true,
    shortsHeading: true
  }), "other");
  assert.equal(Filters.classifyCandidate({ shortsShelfLike: true }), "other");
  assert.equal(Filters.classifyCandidate({ commentsLike: true }), "comments");
  assert.equal(Filters.classifyCandidate({ thumbnailLike: true }), "thumbnail");
});

test("home recommendations do not hide search or subscriptions", () => {
  const home = "https://www.youtube.com/";
  const search = "https://www.youtube.com/results?search_query=cat";
  const subscriptions = "https://m.youtube.com/feed/subscriptions";
  assert.equal(decision({}, home, { role: "video-card" }).effect, "hide");
  assert.equal(decision({}, home, { role: "home-feed" }).reason, "home");
  assert.equal(decision({}, search, { role: "video-card" }).effect, "show");
  assert.equal(decision({}, subscriptions, { role: "video-card" }).effect, "show");
  assert.equal(decision({}, search, { role: "home-feed" }).effect, "show");
  assert.equal(decision({ hideHomeRecommendations: false }, home, { role: "video-card" }).effect, "show");
});

test("shorts places and navigation stay independent", () => {
  const shelf = { role: "shorts-shelf" };
  const entry = { role: "shorts-entry" };
  const video = { role: "video-card" };
  const nav = { role: "shorts-nav" };
  const search = "https://www.youtube.com/results?search_query=cat";
  const channel = "https://m.youtube.com/@name";
  const home = "https://www.youtube.com/";
  const subscriptions = "https://m.youtube.com/feed/subscriptions";
  const watch = "https://www.youtube.com/watch?v=abc";
  const player = "https://m.youtube.com/shorts/abc";
  assert.equal(decision({}, home, shelf).reason, "shorts-home");
  assert.equal(decision({}, channel, shelf).reason, "shorts-channel");
  assert.equal(decision({}, search, entry).effect, "show");
  assert.equal(decision({}, subscriptions, entry).effect, "show");
  assert.equal(decision({}, home, nav).effect, "show");
  assert.equal(decision({}, player, { role: "player" }).effect, "none");
  assert.equal(decision({}, player, entry).effect, "show");
  assert.equal(decision({}, watch, entry).effect, "show");
  assert.equal(decision({}, channel, video).effect, "show");
  assert.equal(decision({ hideShortsSearch: true }, search, entry).reason, "shorts-search");
  assert.equal(decision({ hideShortsSearch: true }, search, video).effect, "show");
  assert.equal(decision({ hideShortsSearch: true }, search, { role: "search" }).reason, "essential");
  assert.equal(decision({ hideShortsSearch: true }, search, { role: "player" }).effect, "none");
  assert.equal(decision({ hideShortsSearch: true }, subscriptions, entry).effect, "show");
  assert.equal(decision({ hideShortsSearch: true }, search, nav).effect, "show");
  assert.equal(decision({ hideShortsSubscriptions: true }, subscriptions, shelf).reason, "shorts-subscriptions");
  assert.equal(decision({ hideShortsSubscriptions: true }, search, shelf).effect, "show");
  assert.equal(decision({ hideShortsChannel: false }, channel, entry).effect, "show");
  assert.equal(decision({ hideShortsChannel: false }, home, shelf).reason, "shorts-home");
  assert.equal(decision({ hideShortsHome: false }, home, shelf).reason, "home");
  assert.equal(decision({ hideShortsHome: false, hideHomeRecommendations: false }, home, shelf).effect, "show");
  assert.equal(decision({ hideShortsNavigation: true }, watch, nav).reason, "shorts-nav");
  assert.equal(decision({ hideShortsNavigation: true }, player, nav).reason, "shorts-nav");
  assert.equal(decision({ hideShortsNavigation: true }, player, { role: "player" }).effect, "none");
  assert.equal(decision({ hideShortsNavigation: true }, search, video).effect, "show");
  assert.equal(decision({ hideShortsNavigation: false }, search, nav).reason, "restore");
  assert.equal(decision({ hideShortsSearch: true }, "https://www.youtube.com/embed/abc", entry).reason, "embed");
  assert.ok(Filters.SELECTORS.cards.indexOf("ytm-shorts-lockup-view-model") !== -1);
  assert.ok(Filters.SELECTORS.cards.indexOf("ytm-shorts-lockup-view-model-v2") !== -1);
  assert.ok(Filters.SELECTORS.shortsShelf.indexOf("grid-shelf-view-model") !== -1);
  assert.deepEqual(Filters.SELECTORS.shortsNav, ["ytm-pivot-bar-item-renderer"]);
  assert.equal(Filters.SELECTORS.shortsShelf.indexOf("ytm-item-section-renderer"), -1);
});

test("related videos and comments stay on their pages", () => {
  const watch = "https://www.youtube.com/watch?v=abc";
  const home = "https://www.youtube.com/";
  assert.equal(decision({ hideRelated: true }, watch, { role: "related" }).reason, "related");
  assert.equal(decision({ hideRelated: true }, home, { role: "related" }).effect, "show");
  assert.equal(decision({ hideRelated: false }, watch, { role: "related" }).effect, "show");
  assert.equal(decision({ hideComments: true }, watch, { role: "comments" }).reason, "comments");
  assert.equal(decision({ hideComments: true }, "https://m.youtube.com/shorts/abc", { role: "comments" }).effect, "hide");
  assert.equal(decision({ hideComments: true }, home, { role: "comments" }).effect, "show");
  assert.equal(decision({ hideComments: false }, watch, { role: "comments" }).reason, "restore");
});

test("blocklists apply on search without hiding the player or search box", () => {
  const blocked = {
    hideShortsSearch: false,
    hideShortsChannel: false,
    hideShortsHome: false,
    hideShortsSubscriptions: false,
    hideShortsNavigation: false,
    hideHomeRecommendations: false,
    blockedKeywords: ["spoiler"],
    blockedChannels: ["@noisy"]
  };
  const search = "https://www.youtube.com/results?search_query=cat";
  assert.equal(decision(blocked, search, { role: "video-card", title: "A spoiler clip", channel: "Other" }).reason, "block");
  assert.equal(decision(blocked, search, { role: "video-card", title: "Calm", channel: "Noisy" }).reason, "block");
  assert.equal(decision(blocked, search, { role: "video-card", title: "Calm", channel: "Noisy Extra" }).effect, "show");
  assert.equal(decision(blocked, search, { role: "shorts-entry", title: "spoiler" }).reason, "block");
  assert.equal(decision({}, "https://www.youtube.com/@name", { role: "video-card" }).effect, "show");
  assert.equal(decision(blocked, search, { role: "player", title: "spoiler" }).effect, "none");
  assert.equal(decision(blocked, search, { role: "search", title: "spoiler" }).reason, "essential");
  assert.equal(decision(blocked, "https://www.youtube.com/embed/abc", { role: "video-card", title: "spoiler" }).reason, "embed");
});

test("thumbnail modes are reversible decisions", () => {
  const watch = "https://www.youtube.com/watch?v=abc";
  const thumb = { role: "thumbnail" };
  assert.deepEqual(decision({ thumbnailMode: "grayscale" }, watch, thumb), { effect: "grayscale", reason: "thumbnail" });
  assert.equal(decision({ thumbnailMode: "blur" }, watch, thumb).effect, "blur");
  assert.equal(decision({ thumbnailMode: "normal" }, watch, thumb).effect, "show");
  assert.equal(decision({ thumbnailMode: "sepia" }, watch, thumb).effect, "show");
});

test("decisions are idempotent and selectors stay narrow", () => {
  const page = Filters.classifyPage("https://m.youtube.com/");
  const element = { role: "video-card", title: "Hello", channel: "News" };
  const config = settings({ blockedKeywords: ["hello"] });
  assert.deepEqual(Filters.decide(config, page, element), Filters.decide(config, page, element));
  for (const group of Object.values(Filters.SELECTORS)) {
    assert.ok(Array.isArray(group) && group.length > 0);
    for (const selector of group) {
      assert.equal(typeof selector, "string");
      assert.equal(selector.includes("*"), false);
      assert.notEqual(selector, "body");
      assert.notEqual(selector, "html");
    }
  }
});
