# QuietTube

A personal iOS 17+ app that quiets YouTube pages opened in Safari. It is a SwiftUI host plus a Safari web extension. There are no accounts, payments, AI features, or external sync.

## What it does

The extension popup stores these choices:

- Hide Shorts in five separate places: search results, channel pages, the Home feed, the subscriptions feed, and the bottom Shorts tab.
- Defaults hide channel-page and Home-feed Shorts. Search results, subscriptions, and the bottom tab stay visible.
- An older saved `hideShorts` value migrates the same way. True turns on channel and Home only. False turns all five off. Search, subscriptions, and the bottom tab default off from that legacy value. Explicit values for the five switches are kept on later loads.
- Hide Home recommendations. It does not hide ordinary videos in search results or on the subscriptions page.
- It does not hide the player on a directly opened `/shorts/` page, or ordinary long-form videos.
- Hide related videos on a watch page.
- Hide comments.
- Set thumbnails to Normal, grayscale, or blur.
- Hide only cards whose title contains a keyword or whose visible channel name matches. Blocklists also apply to search results and subscriptions.

Defaults turn on channel Shorts, Home Shorts, and Hide Home recommendations. Search Shorts, subscription Shorts, the bottom Shorts tab, related videos, comments, thumbnail effects, and both blocklists start off. The settings schema is 2.

## What it does not do

- It does not change the native YouTube app.
- It does not run on sites other than `youtube.com` and `m.youtube.com`.
- It does not remove the search box or the video player.
- It leaves `/embed/` and `/live_chat` alone.
- The host app does not read or write extension settings.

## Requirements

- Xcode on a Mac, with the iOS 17 SDK
- XcodeGen 2.38 or newer
- Node.js 18 or newer for the local checks
- Python 3 only if you redraw the icons. The icon files are already included.
- No package install and no network download are required.

## Create the project with XcodeGen

Run this in this directory:

```sh
xcodegen generate
open QuietTube.xcodeproj
```

`QuietTube.xcodeproj` is generated from `project.yml`. Run `xcodegen generate` again after changing the spec. Web files and `PrivacyInfo.xcprivacy` belong in target `sources` with `buildPhase: resources`. XcodeGen 2.46 ignores a target-level `resources:` key, so that list never enters Copy Bundle Resources. iOS copies these file references to the root of `QuietTubeExtension.appex`. Safari reads `manifest.json` and the popup's relative URLs from that root. Nesting `Resources` as a folder reference hides the manifest. The version stays 1.0.0 and the build number stays 1. Do not upload or export.

## Signing

`project.yml` does not set `DEVELOPMENT_TEAM`. In Xcode, choose a Signing Team for both the QuietTube and QuietTubeExtension targets.

Bundle IDs:

- Host: `app.quiettube.ios`
- Extension: `app.quiettube.ios.extension`

If an ID is already taken, change both together. Keep the extension ID as a suffix of the host ID. Do not invent a team ID or certificate.

Select a device on iOS 17 or later and run the host app once. Trust the developer in Settings if iOS asks.

## Enable it in Safari

1. Turn on QuietTube in Settings > Safari > Extensions. On a Korean device this is 설정 > Safari > 확장 프로그램.
2. Allow `youtube.com` and `m.youtube.com`. If Safari asks for site access, allow only those two hosts.
3. Open `https://www.youtube.com` or `https://m.youtube.com` in Safari, not in the YouTube app.
4. Open the Korean popup from the extensions button in the address bar.

## Where settings live

The Safari extension popup is the source of truth. Values stay in `browser.storage.local` for this Safari. They are not synchronized with the host app. An App Group or `SafariWebExtensionHandler` cannot reliably share that store on iOS, so the host is only a setup and help screen. The native message reply is `setup-only`.

## Privacy

- There is no account, payment, AI, analytics, external sync, or remote code.
- Extension permissions are only `storage` and `*://youtube.com/*`, `*://www.youtube.com/*`, `*://m.youtube.com/*`.
- Toggles and blocklists remain in `browser.storage.local` for Safari on this device.
- The content script reads the DOM of the YouTube page you opened so it can hide elements.
- It does not transmit page contents, titles, or blocklists.
- It does not run on other sites.
- It does not control the native YouTube app.
- The host app does not read popup settings.

## Limitations

- YouTube markup changes break selectors.
- After an SPA navigation, one frame of content can appear before it is hidden.
- Each Shorts switch applies only to that place. Search Shorts, subscription Shorts, and the bottom Shorts tab stay until their own switch is on.
- A block that mixes ordinary videos and Shorts is not hidden as a whole. Only the Shorts card, Shorts shelf, or bottom Shorts tab is hidden.
- A channel page is not cleared like Home. Ordinary channel videos stay. Channel Shorts follow the channel switch.
- A directly opened `/shorts/` player is not hidden by these switches.
- Home recommendations, when on, also hide ordinary Home videos. That is separate from the Home Shorts switch.
- Keyword and channel blocks still apply to individual cards on those pages.
- A keyword is a case-insensitive substring of the title text the selector could read.
- A channel compares the whole visible name. A leading `@`, letter case, and repeated spaces are ignored.
- Each entry is limited to 80 characters and each list to 100 entries. Blank lines and duplicates are dropped on save.
- Thumbnail effects apply only to the listed image selectors.
- One scan stops after a fixed element cap.

## Architecture

- `QuietTube/` is the SwiftUI setup app.
- `QuietTubeExtension/SafariWebExtensionHandler.swift` is the native entry point and does not sync settings.
- `settings.js` owns defaults, migration, validation, and keyword and channel matching.
- `storage.js` wraps reads and writes to `browser.storage.local`.
- `classifyPage`, `classifyCandidate`, and `decide` in `filters.js` are the tested filter contract.
- `content.js` maps the DOM into that input and reapplies it from `MutationObserver` plus YouTube SPA events. Hiding changes presentation without deleting elements, so turning a toggle off can restore them.
- `background.js` is a non-persistent event page. It writes the first defaults and validates a save message from the popup before storing it.
- `popup.html` is the screen where the user edits values.

## Maintaining selectors

Desktop and mobile selectors live in `SELECTORS` and `TEXT_SELECTORS` in `QuietTubeExtension/Resources/filters.js`. The groups are `player`, `search`, `comments`, `related`, `homeFeed`, `shortsShelf`, `cards`, `shortsNav`, and `thumbnails`. Mobile two-column search Shorts use `grid-shelf-view-model` and `ytm-shorts-lockup-view-model`. The bottom Shorts tab is `ytm-pivot-bar-item-renderer`.

When YouTube markup changes, update the selectors and the flags built in `content.js` together. Then add the expected result to `tests/filters.test.js` and `tests/content-shorts.test.js`. Do not put the player or search UI into the card selectors. Do not use universal selectors such as `*`, `body`, or `html`. Hiding is an attribute change, so it does not create an observation loop. `MutationObserver` watches child insertions and `href` changes. Data attributes written by QuietTube are not queued again. The note banner inserted by QuietTube is the only added node ignored by the observer.

## Manual device checklist

1. Create the project with `xcodegen generate`, then install the host app on a device from Xcode. Trust the developer if asked.
2. Turn on QuietTube in Settings > Safari > Extensions.
3. Allow `youtube.com` and `m.youtube.com`.
4. In Safari, not the YouTube app, open `https://www.youtube.com` and `https://m.youtube.com`.
5. Home recommendations hide when the Home toggle is on and return when it is off.
6. Ordinary search videos remain. Search Shorts hide when that switch is on and return when it is off.
7. Ordinary subscription videos remain. Subscription Shorts follow only their own switch.
8. Channel Shorts and Home Shorts follow their own switches. Only the bottom Shorts tab follows the navigation switch. A directly opened `/shorts/` player remains. Shorts inserted while scrolling follow the switch for that page.
9. On a watch page the player and search remain. Related videos and comments hide and return with their own toggles.
10. On a page that still shows videos, grayscale and blur apply to thumbnails, and Normal clears them.
11. A keyword hides a matching title, including in search. A channel hides a card only when the visible name matches exactly aside from case, surrounding spaces, and a leading `@`.
12. Open a video and go back. Filters apply again. Turning every toggle off and clearing both lists restores the page. The native YouTube app is unchanged.
13. In the popup, an 81-character keyword shows an error and is not stored. Duplicate keywords collapse into one entry.

## Known unverified portions

- `xcodebuild` was not run for this work, and the app was not installed on a device or simulator.
- Selectors were not checked against a live YouTube DOM. `tests/content-shorts.test.js` runs the real `content.js` against `tests/mini-dom.js`. That fixture is not a browser and not a real `m.youtube.com` document.
- Coverage of open shadow roots, closed shadow roots, and the per-scan element cap was not measured.
- Delivery of `storage.onChanged` and tab messages to the content script on iOS 17 Safari was not verified.
- An earlier archive had an empty resource phase, so `manifest.json` and the popup files were absent. `node tools/validate.js` checks the generated project and any `.xcarchive` under `artifacts` for every manifest reference, popup script and style link, and `PrivacyInfo.xcprivacy` at the appex root. That check fails on an archive made before the packaging fix.
- Thumbnail effects for images outside the selector list, especially on the mobile layout, were not verified.
- The live `m.youtube.com` layout was not checked.
- Native messaging is not a settings sync path and was not tested on a device.
- Simulator behavior for Safari web extensions was not tested.

## Local checks

```sh
node --test tests/settings.test.js tests/filters.test.js tests/storage.test.js tests/bundle-resources.test.js tests/app-icon.test.js tests/content-shorts.test.js
node tools/validate.js
```

Redraw the icons only with:

```sh
python3 tools/make-icons.py
```
