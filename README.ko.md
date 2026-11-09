# QuietTube

Safari에서 여는 YouTube 웹의 추천 소음을 줄이는 iOS 17 이상용 개인 앱입니다. SwiftUI 호스트와 Safari 웹 확장 프로그램으로 구성됩니다. 계정, 결제, AI, 외부 동기화는 없습니다.

## 하는 일

확장 프로그램 팝업에서 다음을 저장합니다.

- 숏츠를 다섯 곳에서 따로 숨깁니다. 검색 결과, 채널 페이지, 홈 피드, 구독 피드, 하단 숏츠 탭입니다.
- 기본값은 채널 페이지와 홈 피드의 숏츠만 숨깁니다. 검색 결과, 구독 피드, 하단 숏츠 탭은 남겨 둡니다.
- 예전에 저장된 `hideShorts`만 있으면 같은 방식으로 옮깁니다. 켜짐은 채널과 홈만 켜고, 꺼짐은 다섯 곳 모두 끕니다. 검색, 구독, 하단 탭은 그 이전 값에서 기본으로 꺼집니다. 다섯 값을 이미 저장했다면 그 선택을 유지합니다.
- 홈 추천을 숨깁니다. 검색 결과와 구독 페이지의 긴 동영상은 숨기지 않습니다.
- 직접 연 `/shorts/` 재생 화면의 플레이어와 긴 동영상은 숨기지 않습니다.
- 시청 페이지의 관련 동영상을 숨깁니다.
- 댓글을 숨깁니다.
- 썸네일을 보통, 흑백, 흐림 중에서 고릅니다.
- 키워드 또는 채널 표시 이름이 맞는 카드만 가립니다. 이 차단은 검색 결과와 구독에도 적용됩니다.

기본값은 채널·홈 숏츠와 홈 추천이 켜져 있고, 검색·구독·하단 숏츠 탭, 관련 동영상, 댓글, 썸네일 효과, 차단 목록은 꺼져 있습니다. 설정 스키마는 2입니다.

## 하지 않는 일

- YouTube 네이티브 앱은 바꾸지 않습니다.
- `youtube.com`과 `m.youtube.com` 이외의 사이트에서는 동작하지 않습니다.
- 검색창과 동영상 플레이어는 제거하지 않습니다.
- `/embed/`와 `/live_chat`은 그대로 둡니다.
- 호스트 앱은 확장 프로그램 설정을 읽거나 쓰지 않습니다.

## 준비

- iOS 17 SDK를 포함한 Mac용 Xcode
- XcodeGen 2.38 이상
- 로컬 확인용 Node.js 18 이상
- 아이콘을 다시 그릴 때만 Python 3. 아이콘 파일은 이미 포함되어 있습니다.
- 패키지 설치나 네트워크 다운로드는 필요하지 않습니다.

## XcodeGen으로 프로젝트 만들기

이 디렉터리에서 실행합니다.

```sh
xcodegen generate
open QuietTube.xcodeproj
```

`QuietTube.xcodeproj`는 `project.yml`에서 생성합니다. 스펙을 바꾼 뒤에는 `xcodegen generate`를 다시 실행합니다. 웹 파일과 `PrivacyInfo.xcprivacy`는 타깃 `sources`에 `buildPhase: resources`로 둡니다. XcodeGen 2.46은 타깃 수준의 `resources:` 키를 무시하므로, 그 키만 쓰면 Copy Bundle Resources에 들어가지 않습니다. iOS는 이 파일 참조를 `QuietTubeExtension.appex` 루트에 복사합니다. Safari는 그 위치에서 `manifest.json`과 팝업의 상대 경로를 읽습니다. `Resources`를 폴더 참조로 중첩하면 매니페스트를 찾지 못합니다. 버전은 1.0.0, 빌드 번호는 1입니다. 업로드나 보내기는 하지 않습니다.

## 서명

`project.yml`에는 `DEVELOPMENT_TEAM`을 넣지 않았습니다. Xcode에서 QuietTube와 QuietTubeExtension 두 타깃의 Signing Team을 직접 선택합니다.

번들 ID는 다음입니다.

- 호스트: `app.quiettube.ios`
- 확장 프로그램: `app.quiettube.ios.extension`

이미 사용 중이면 두 ID를 함께 바꿉니다. 확장 프로그램 ID는 호스트 ID 뒤에 붙인 형태를 유지합니다. 팀 ID나 인증서는 만들어 넣지 않습니다.

iOS 17 이상 기기를 선택하고 호스트 앱을 한 번 실행합니다. 개발자를 신뢰하라는 안내가 나오면 설정에서 신뢰합니다.

## Safari에서 켜기

1. 설정 > Safari > 확장 프로그램에서 QuietTube를 켭니다. 기기 언어가 영어이면 Settings > Safari > Extensions입니다.
2. `youtube.com`과 `m.youtube.com` 접근을 허용합니다. Safari가 사이트 권한을 물으면 두 호스트만 허용합니다.
3. YouTube 앱이 아니라 Safari로 `https://www.youtube.com` 또는 `https://m.youtube.com`을 엽니다.
4. 주소 표시줄의 확장 프로그램 버튼에서 한국어 팝업을 엽니다.

## 설정의 위치

설정의 기준은 Safari 확장 프로그램 팝업입니다. 값은 이 Safari의 `browser.storage.local`에만 저장됩니다. 호스트 앱과 동기화되지 않습니다. iOS에서 앱 그룹이나 `SafariWebExtensionHandler`가 그 저장소와 안정적으로 값을 주고받지 않으므로, 호스트는 설치와 안내 화면만 담당합니다. 네이티브 메시지는 `setup-only`라고만 답합니다.

## 개인정보

- 계정, 결제, AI, 분석, 외부 동기화, 원격 코드는 없습니다.
- 확장 권한은 `storage`와 `*://youtube.com/*`, `*://www.youtube.com/*`, `*://m.youtube.com/*`뿐입니다.
- 토글과 차단 목록은 이 기기의 Safari `browser.storage.local`에 남습니다.
- 콘텐츠 스크립트는 사용자가 연 YouTube 페이지의 DOM을 읽어 요소를 숨깁니다.
- 페이지 내용, 제목, 차단 목록을 전송하지 않습니다.
- 다른 사이트에서는 실행되지 않습니다.
- YouTube 네이티브 앱은 제어하지 않습니다.
- 호스트 앱은 팝업 설정을 읽지 않습니다.

## 한계

- YouTube가 화면 구조를 바꾸면 선택자가 어긋납니다.
- SPA 이동 직후 한 프레임 동안 내용이 보였다가 가려질 수 있습니다.
- 숏츠 스위치는 그 위치에만 적용됩니다. 검색 숏츠, 구독 숏츠, 하단 숏츠 탭은 각 스위치를 켜기 전에는 남습니다.
- 긴 동영상과 숏츠가 한 구역에 같이 있으면 구역 전체는 숨기지 않습니다. 숏츠 카드, 숏츠 선반, 하단 숏츠 탭만 숨깁니다.
- 채널 페이지 전체를 홈 추천처럼 비우지는 않습니다. 채널의 긴 동영상은 남고, 채널 숏츠만 채널 스위치를 따릅니다.
- 직접 연 `/shorts/` 플레이어는 다섯 스위치로 숨기지 않습니다.
- 홈 추천을 켜면 홈의 긴 동영상도 숨깁니다. 홈 숏츠 스위치와는 별개입니다.
- 키워드와 채널 차단은 그 페이지의 개별 카드에는 적용됩니다.
- 키워드는 읽은 제목 안의 부분 문자열이며 대소문자를 무시합니다.
- 채널은 표시 이름 전체와 비교합니다. 앞의 `@`, 대소문자, 연속 공백은 무시합니다.
- 한 항목은 80자, 목록은 100개까지입니다. 빈 줄과 중복은 저장 시 빠집니다.
- 썸네일 효과는 나열된 이미지 선택자에만 적용됩니다.
- 한 번의 화면 점검에서 보는 요소 수에는 상한이 있습니다.

## 구조

- `QuietTube/`는 SwiftUI 안내 앱입니다.
- `QuietTubeExtension/SafariWebExtensionHandler.swift`는 설정 동기화를 하지 않는 네이티브 진입점입니다.
- `settings.js`는 기본값, 마이그레이션, 검증, 키워드와 채널 비교를 담당합니다.
- `storage.js`는 `browser.storage.local` 읽기와 쓰기를 감쌉니다.
- `filters.js`의 `classifyPage`, `classifyCandidate`, `decide`가 테스트되는 필터 계약입니다.
- `content.js`는 DOM을 그 입력으로 바꾸고, `MutationObserver`와 YouTube SPA 이벤트로 다시 적용합니다. 숨김은 요소를 삭제하지 않고 표시만 바꾸므로 토글을 끄면 되돌릴 수 있습니다.
- `background.js`는 지속 실행되지 않는 이벤트 페이지입니다. 최초 기본값을 만들고 팝업의 저장 메시지를 검증한 뒤 저장합니다.
- `popup.html`이 사용자가 값을 고치는 화면입니다.

## 선택자 유지보수

데스크톱과 모바일 선택자는 `QuietTubeExtension/Resources/filters.js`의 `SELECTORS`와 `TEXT_SELECTORS`에 있습니다. 그룹은 `player`, `search`, `comments`, `related`, `homeFeed`, `shortsShelf`, `cards`, `shortsNav`, `thumbnails`입니다. 모바일 검색의 두 열 숏츠는 `grid-shelf-view-model`과 `ytm-shorts-lockup-view-model`입니다. 하단 숏츠 탭은 `ytm-pivot-bar-item-renderer`입니다.

YouTube 마크업이 바뀌면 선택자와 `content.js`가 만드는 플래그를 함께 수정합니다. 그다음 `tests/filters.test.js`와 `tests/content-shorts.test.js`에 기대를 추가합니다. 플레이어와 검색 UI를 카드 선택자에 넣지 않습니다. `*`, `body`, `html` 같은 전역 선택자는 쓰지 않습니다. 숨김은 속성 변경이라 관찰 루프를 만들지 않습니다. `MutationObserver`는 자식 추가와 `href` 변경만 보고, QuietTube가 넣는 데이터 속성은 다시 큐에 넣지 않습니다. QuietTube가 추가한 안내 배너만 예외로 무시합니다.

## 기기에서 손으로 확인할 목록

1. `xcodegen generate`로 프로젝트를 만든 뒤 Xcode에서 호스트 앱을 기기에 설치합니다. 필요하면 개발자를 신뢰합니다.
2. 설정 > Safari > 확장 프로그램에서 QuietTube를 켭니다.
3. `youtube.com`과 `m.youtube.com`을 허용합니다.
4. YouTube 앱이 아니라 Safari로 `https://www.youtube.com`과 `https://m.youtube.com`을 엽니다.
5. 홈 추천 토글이 켜지면 홈 추천이 숨고, 끄면 다시 나타납니다.
6. 검색 결과의 긴 동영상은 남습니다. 검색 숏츠는 그 스위치를 켜면 숨고, 끄면 돌아옵니다.
7. 구독 피드의 긴 동영상은 남습니다. 구독 숏츠는 그 스위치만 따릅니다.
8. 채널 숏츠와 홈 숏츠는 각 스위치를 따릅니다. 하단 숏츠 탭만 하단 스위치로 숨깁니다. 직접 연 `/shorts/` 플레이어는 남습니다. 스크롤로 새로 생긴 숏츠도 그 페이지의 스위치를 따릅니다.
9. 시청 페이지에서 플레이어와 검색은 남습니다. 관련 동영상과 댓글은 각 토글에 따라 숨고 돌아옵니다.
10. 동영상이 남아 있는 페이지에서 썸네일 흑백과 흐림이 적용되고, 보통으로 돌리면 해제됩니다.
11. 키워드는 검색 결과를 포함해 제목이 맞는 카드를 숨깁니다. 채널은 대소문자, 앞뒤 공백, 앞의 `@`를 뺀 표시 이름과 정확히 맞을 때만 숨깁니다.
12. 동영상을 열었다가 뒤로 가도 필터가 다시 적용됩니다. 모든 토글을 끄고 두 목록을 비우면 페이지가 돌아옵니다. YouTube 앱은 변하지 않습니다.
13. 팝업에서 81자 키워드는 오류가 표시되고 저장되지 않습니다. 중복 키워드는 하나로 합쳐집니다.

## 아직 확인하지 않은 것

- 이 작업에서 `xcodebuild`를 실행하지 않았고 기기나 시뮬레이터에 설치하지 않았습니다.
- 선택자를 실제 YouTube DOM과 대조하지 않았습니다. `tests/content-shorts.test.js`는 실제 `content.js`를 `tests/mini-dom.js` 픽스처에서 실행합니다. 그 픽스처는 브라우저가 아니고 실제 `m.youtube.com` 문서가 아닙니다.
- 열린 shadow root 범위, 닫힌 shadow root, 점검 요소 상한의 실제 영향은 확인하지 않았습니다.
- iOS 17 Safari에서 `storage.onChanged`와 탭 메시지가 콘텐츠 스크립트까지 전달되는지는 확인하지 않았습니다.
- 이전 아카이브는 리소스 빌드 단계가 비어 있어 `manifest.json`과 팝업 파일이 없었습니다. `node tools/validate.js`는 생성된 프로젝트와 `artifacts`의 `.xcarchive`에서 매니페스트 참조, 팝업의 script/style, `PrivacyInfo.xcprivacy`가 appex 루트에 있는지 확인합니다. 이 검사는 다시 아카이브하기 전의 옛 아카이브에서는 실패합니다.
- 목록 밖의 이미지, 특히 모바일 레이아웃의 썸네일 효과는 확인하지 않았습니다.
- `m.youtube.com`의 실제 레이아웃은 확인하지 않았습니다.
- 네이티브 메시지는 설정 동기화 경로가 아니며 기기에서 시험하지 않았습니다.
- Safari 웹 확장 프로그램의 시뮬레이터 동작은 확인하지 않았습니다.

## 로컬 확인

```sh
node --test tests/settings.test.js tests/filters.test.js tests/storage.test.js tests/bundle-resources.test.js tests/app-icon.test.js tests/content-shorts.test.js
node tools/validate.js
```

아이콘을 다시 만들 때만 다음을 실행합니다.

```sh
python3 tools/make-icons.py
```
