import SwiftUI

struct SetupView: View {
    private let steps = [
        "이 앱을 iPhone 또는 iPad에서 한 번 실행해 확장 프로그램을 등록합니다.",
        "설정 > Safari > 확장 프로그램에서 QuietTube를 켭니다.",
        "youtube.com과 m.youtube.com 접근을 허용합니다.",
        "YouTube 앱 대신 Safari로 위 주소만 엽니다.",
        "주소 표시줄의 확장 프로그램 버튼에서 필터를 저장합니다."
    ]

    private let filters = [
        "숏츠는 검색, 채널, 홈, 구독, 하단 탭을 따로 숨김",
        "홈 추천 (검색 결과와 구독은 유지)",
        "시청 페이지의 관련 동영상",
        "댓글",
        "썸네일 보통, 흑백, 흐림",
        "키워드와 채널 이름 차단"
    ]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                header
                warning
                settingsNote
                section(title: "사용 순서", rows: steps, numbered: true)
                section(title: "Safari에서 조절하는 필터", rows: filters, numbered: false)
                privacy
            }
            .padding(.horizontal, 22)
            .padding(.vertical, 28)
        }
        .background(QuietPalette.paper)
        .tint(QuietPalette.moss)
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 14) {
            QuietMark()
            Text("QuietTube")
                .font(.largeTitle.weight(.semibold))
                .foregroundStyle(QuietPalette.ink)
            Text("Safari로 연 YouTube 웹의 추천 소음을 줄이는 개인용 필터")
                .font(.title3)
                .foregroundStyle(QuietPalette.ink.opacity(0.82))
                .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var warning: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("적용 범위")
                .font(.headline)
                .foregroundStyle(QuietPalette.paper)
            Text("QuietTube는 Safari 웹페이지 youtube.com과 m.youtube.com에서만 동작합니다. YouTube 네이티브 앱에는 적용되지 않습니다.")
                .font(.body.weight(.medium))
                .foregroundStyle(QuietPalette.paper)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(QuietPalette.moss)
        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
    }

    private var settingsNote: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("설정은 확장 프로그램 팝업에 있습니다")
                .font(.headline)
                .foregroundStyle(QuietPalette.ink)
            Text("필터 값의 기준은 Safari 확장 프로그램 팝업의 browser.storage.local입니다. 이 화면은 설치와 안내만 담당하며 팝업 설정과 동기화하지 않습니다.")
                .foregroundStyle(QuietPalette.ink.opacity(0.84))
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(QuietPalette.clay)
        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
    }

    private var privacy: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("개인정보")
                .font(.headline)
                .foregroundStyle(QuietPalette.ink)
            Text("계정, 결제, AI, 외부 동기화는 없습니다. 차단 목록은 이 기기의 Safari 안에만 남고, 페이지 내용을 서버로 보내지 않습니다. YouTube가 화면 구조를 바꾸면 일부 필터는 멈출 수 있습니다.")
                .foregroundStyle(QuietPalette.ink.opacity(0.84))
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    private func section(title: String, rows: [String], numbered: Bool) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(title)
                .font(.headline)
                .foregroundStyle(QuietPalette.ink)
            ForEach(Array(rows.enumerated()), id: \.offset) { index, row in
                HStack(alignment: .firstTextBaseline, spacing: 10) {
                    Text(numbered ? "\(index + 1)" : "·")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(QuietPalette.moss)
                        .frame(width: 18, alignment: .leading)
                    Text(row)
                        .foregroundStyle(QuietPalette.ink)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
        }
    }
}

private enum QuietPalette {
    static let ink = Color(red: 0.08, green: 0.13, blue: 0.12)
    static let moss = Color(red: 0.12, green: 0.42, blue: 0.36)
    static let paper = Color(red: 0.96, green: 0.95, blue: 0.91)
    static let clay = Color(red: 0.90, green: 0.84, blue: 0.74)
}

private struct QuietMark: View {
    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 18, style: .continuous)
                .fill(QuietPalette.moss)
            Circle()
                .fill(QuietPalette.paper)
                .frame(width: 34, height: 34)
                .offset(x: -6)
            Circle()
                .fill(QuietPalette.moss)
                .frame(width: 28, height: 28)
                .offset(x: 4)
            Circle()
                .fill(QuietPalette.paper)
                .frame(width: 7, height: 7)
                .offset(x: 16, y: 8)
        }
        .frame(width: 72, height: 72)
        .accessibilityLabel("QuietTube 표식")
    }
}
