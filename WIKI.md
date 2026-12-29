# 참 잘했어요 영어 (`goodjob-english`) — 기술 아키텍처 위키 (`WIKI.md`)

## 1. 시스템 아키텍처 개요
**참 잘했어요 영어**는 외부 서버·유료 API·프레임워크 의존성 없이 100% 온디바이스에서 동작하는 순수 웹앱(PWA + Capacitor 하이브리드)이다.

```mermaid
flowchart TD
  A["index.html (5개 뷰 SPA)"] --> B["js/app.js (컨트롤러 & 이중 TTS)"]
  B --> C["js/alphabetData.js (52자+26쌍 필순 데이터)"]
  B --> D["js/strokeEngine.js (벡터 채점 & 4선 줄 검사)"]
  B --> E["localStorage (goodjob_english_v1)"]
  A --> F["css/style.css (4선 영어 공책 UI)"]
  A --> G["sw.js (오프라인 캐시) & manifest.json"]
```

---

## 2. 4줄(4선) 영어 공책 좌표계 설계
캔버스 전체 높이(`0 ~ 100%`)를 4선 노트 기준선과 1:1로 일치시켰다.

| 선 이름 | CSS 클래스 | Y 좌표 (`%`) | 역할 |
| --- | --- | --- | --- |
| **1번 윗선 (Top)** | `.fl-top` | `16%` | 대문자(`A~Z`) 및 키 큰 소문자(`b, d, f, h, k, l, t`)의 상단 |
| **2번 가운데 점선 (Midline)** | `.fl-mid` | `42%` | 소문자 몸통(`a, c, e, m, n, o, r, s, u, v, w, x, z`)의 상단 |
| **3번 빨간 기준선 (Baseline)** | `.fl-base` | `72%` | 모든 알파벳이 안착하는 핵심 기준선 (연한 빨간색 실선) |
| **4번 아랫선 (Descender)** | `.fl-desc` | `90%` | 꼬리가 내려가는 소문자(`g, j, p, q, y`)의 하단 |

- **가이드 렌더러 정밀 정렬**: `StrokeEngine.createGuideRenderer()`는 `toCanvasPt(pt, w, h)`를 `(pt[0]/100)*w`, `(pt[1]/100)*h`로 직접 매핑하므로, Press & Hold 힌트와 빨간 점선 화살표가 4선 노트 선 위에 픽셀 단위로 정확히 안착한다.
- **3교시 짝꿍 분할**: 3교시(`pair-mode`)에서는 중앙 세로 점선(`left: 50%`)을 추가하고, 대문자는 `x: 6~46%`, 소문자는 `x: 54~94%` 영역에 배치하되 `y` 좌표는 4선 기준을 그대로 유지한다.

---

## 3. 알파벳 필순(Manuscript) 로컬 벡터 채점 엔진 (`js/strokeEngine.js`)
### 3.1 채점 파이프라인
1. **4선 백분율 변환 (`toPercentStrokes`)**: 캔버스 픽셀 좌표를 `0~100` 4선 노트 좌표로 변환해 줄 위치 검사용 원본 좌표를 보존한다.
2. **거울 혼동 선차단 (`isMirrorMismatch`)**: `b`↔`d`, `p`↔`q`는 가장 긴 세로획(`stem`)과 배(`belly`)의 중심 X 좌표를 비교하여 좌우가 반대면 즉시 `wrong` 판정한다.
3. **표준 획 매칭 & 구조 검증**: 32점 등간격 리샘플링 후 직선 각도, 반시계/시계 회전각(`sweepDeg`), S/U/갈고리/아치 기하 특징을 검사하고 `validateLetterStructure`로 상대 위치를 확인한다.
4. **손글씨 유연성 보정 (`checkFlexibleVariants`)**:
   - 대문자 `I` 1획 세로형 & 3획 순서 변형(위 가로 → 세로 → 아래 가로) 모두 `perfect` 허용
   - `J`(1획), `L`(1획), `V/v`(1획), `M/N/W/w`(이어쓰기/끊어쓰기), `u`(1획), `Y`(2획) 유연 허용
   - `B, E, K, R, G, Z/z` 흔한 변형은 24×24 소프트 비트맵 유사도로 친절한 `△`(7점) 처리
   - `i`, `j` 점 먼저 찍기 탐지 시 `△`(7점) + 몸통 먼저 긋기 안내
5. **소문자 4선 줄 위치 검사 (`checkFourLineZone`)**:
   - `descender` / `descender_dot` (`g, j, p, q, y`): `maxY < 77`이면 빨간 기준선 위로 올라간 것으로 판단하여 `△`(7점) + *"빨간 줄에 맞춰 쓰면 더 예뻐요"* 안내.
   - `tall` (`b, d, f, h, k, l, t`): `minY > 35`이면 키 큰 글자를 너무 낮게 쓴 것으로 판단하여 `△`(7점) 안내.
   - `mid` / `mid_dot` (`a, c, e, i, m, n, o, r, s, u, v, w, x, z`): 가운데 점선~빨간 기준선 영역 이탈 시 `△`(7점) 안내.
6. **3교시 짝꿍 동적 합성 채점 (`evaluatePair`)**:
   - 앞쪽 대문자 획수와 뒤쪽 소문자 획수(또는 X=50 기준)로 분할한 뒤 좌/우 X 좌표를 단일 칸(`0~100`)으로 역매핑하고 4선 Y 좌표는 그대로 유지하여 대문자·소문자 채점기를 각각 호출한다.

---

## 4. 이중 언어 TTS 시퀀스 (`js/app.js`)
| 용도 | 언어(`lang`) | 속도(`rate`) | 음높이(`pitch`) |
| --- | --- | --- | --- |
| 표지 인사, 단원 안내, 칭찬, 획순/줄 위치 교정 | `ko-KR` | `0.88` | `1.05` |
| 알파벳 원어민 발음 호명 | `en-US` | `0.82` | `1.0` |

- 단원 첫 문제 출제 시 `speakKoreanThenEnglish(koIntro, item.speech, 320)`를 호출해 한국어 안내 발화 종료 후 정확히 **400ms** 대기한 뒤 영어 원어민 발음을 호명한다.
- 모바일 웹뷰나 헤드리스 환경에서 `onend` 이벤트가 누락되는 현상을 막기 위해 텍스트 길이 기반 안전 폴백 타이머를 병행한다.

---

## 5. 상태 저장 스키마 (`localStorage: goodjob_english_v1`)
```json
{
  "chars": {
    "A": { "status": "perfect", "bestScore": 10 },
    "g": { "status": "order", "bestScore": 7 },
    "Aa": { "status": "perfect", "bestScore": 10 }
  },
  "unitBest": { "upper_0": 100 },
  "stamps": { "upper_0": true },
  "lastPosition": { "courseType": "upper", "unitIndex": 1 },
  "hidePronHint": false
}
```
