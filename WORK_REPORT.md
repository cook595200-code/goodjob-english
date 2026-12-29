# 참 잘했어요 영어 — 제작 및 전수 검증 작업 보고서 (`WORK_REPORT.md`)

- **프로젝트명**: 참 잘했어요 영어 (`goodjob-english`, 3편 영어판)
- **작업 경로**: `C:\Users\USER\goodjob-english`
- **기술 스택**: 순수 HTML5, CSS3, Vanilla JS, Web Speech API (`speechSynthesis`), `localStorage` (`goodjob_english_v1`), Service Worker (외부 유료 API·프레임워크 0건)

---

## 1. 구현 완료 산출물 요약
| 분류 | 파일 | 핵심 구현 내용 |
| --- | --- | --- |
| **기획·규칙** | `PLAN.md`, `AGENTS.md` | 커리큘럼, 4선 좌표계, 채점 규칙, 금지어·운영 규율 명세 |
| **앱 UI** | `index.html`, `css/style.css` | 5개 뷰(표지/목차/4선 받아쓰기/성적표/ABC 벽보), 4선 노트(`16%`/`42%`/`72%`/`90%`), 짝꿍 중앙 구분선, 대·소문자 상단 배지, 한글 발음 도움말 토글, Press & Hold 롱프레스 차단 |
| **알파벳 데이터** | `js/alphabetData.js` | 대문자 26자(`A~Z`) + 소문자 26자(`a~z`) + 짝꿍 26쌍(`Aa~Zz`) 표준 Manuscript 필순, 4선 `zone`, 엄마 구어체 보이스 사전(기계어 0건) |
| **채점·가이드 엔진** | `js/strokeEngine.js` | 78종 로컬 벡터 채점, `b↔d`/`p↔q` 거울 혼동 선차단, `i/j` 점 순서 판별, 소문자 4선 줄 위치 검사, `I`(1획/3획)·`M/N/W`(이어쓰기) 손글씨 유연성, 4선 정밀 정렬 가이드 렌더러 |
| **앱 컨트롤러** | `js/app.js` | 이중 언어 TTS(`ko-KR` pitch 1.05 / rate 0.88 + `en-US` rate 0.82), 단원 첫 문제 `ko-KR`→400ms→`en-US` 시퀀스, DPR 캔버스, Press & Hold 힌트, 4선 썸네일 성적표, 다음 단원/교시 자동 연결, `localStorage` 영속화 |
| **PWA·스토어 규격** | `manifest.json`, `sw.js`, `privacy.html`, `capacitor.config.json`, `.github/workflows/deploy.yml` | 상대 경로(`./`) 오프라인 캐시, 온디바이스 개인정보처리방침, Capacitor(`com.goodjob.english`), GitHub Pages Actions |
| **아이콘 에셋** | `icons/icon.svg`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png` | 4선 영어 공책 + 먹물 `Aa` + 빨간 별 도장 벡터 및 실제 렌더링 PNG 4종 |
| **문서** | `WIKI.md`, `SKILL.md`, `STORE_PUBLISH_GUIDE.md`, `WORK_REPORT.md`, `README.md`, `obsidian-notes/참-잘했어요-영어-프로젝트-노트.md` | 기술 아키텍처, 유지보수 스킬, 스토어 출시 가이드, 옵시디언 노트 |

---

## 2. 자체 전수 검증 결과
### 2.1 정적 문법 및 규율 검사
- `node --check`: `js/alphabetData.js`, `js/strokeEngine.js`, `js/app.js`, `sw.js` **전수 오류 0건**
- 금지 기계어(`"학습을 시작합니다"`, `"정답입니다"`, `"오답입니다"`) 전 파일 스캔: **0건**
- `CNAME` 파일 존재 여부: **미존재 확인**

### 2.2 Node.js 단위 테스트 (117 / 117 통과)
- 대문자 26자(`A~Z`) 전수 `perfect` (10점): **26 / 26 통과**
- 소문자 26자(`a~z`) 전수 `perfect` (10점): **26 / 26 통과**
- 짝꿍 26쌍(`Aa~Zz`) 전수 `perfect` (10점): **26 / 26 통과** (총 **78종 전수 통과**)
- 거울 혼동 차단: `d`→`b`, `b`→`d`, `q`→`p`, `p`→`q` **전부 `wrong` 차단 통과**
- 점 순서 판별: `i`, `j` 점 먼저 찍기 **전부 `order`(`△`, 7점) 통과**
- 소문자 4선 줄 위치 검사: `g`, `y`, `p` 빨간 기준선 위로 올려 쓰기 **전부 `order`(`△`, 7점) + `"빨간 줄"` 안내 통과**
- 손글씨 유연성: 대문자 `I` 1획형/3획 순서 변형 `perfect`, `M`/`N`/`W` 이어쓰기 통과

### 2.3 실제 헤드리스 Edge 모바일 E2E 테스트 (390×844 / DPR 2 — 33 / 33 통과)
- 정적 에셋 14종 HTTP 200 응답 확인
- 표지 렌더링 및 `[ 영어 공책 펼치기 ]` 클릭 → `ko-KR`(`pitch 1.05, rate 0.88`) 인사 + 로비 전환 확인
- 1교시 1단원(`A~G`) 진입: `[큰 글자 대문자 쓰기]` 배지, 한글 발음 도움말(정답 모양 미노출), 4선 비율(`16%`/`42%`/`72%`/`90%`), 고해상도 DPR 캔버스 확인
- 첫 문제 이중 언어 TTS 시퀀스(`ko-KR` → 400ms → `en-US` rate 0.82) 확인
- Press & Hold 살짝 힌트: 누르기 전 0픽셀 → 누르는 동안 표시 → `contextmenu` 차단 → 손 떼는 즉시 0픽셀 소거 확인
- 1교시 1단원(`A~G`) 7자 완주 → 성적표 100점 + 빨간 `'참 잘했어요'` 도장 + 7개 4선 썸네일 → 2단원(`H~N`) 자동 연결 확인
- 2교시 소문자(`a~g`): `a` 정상 `◎`, `g` 빨간 기준선 위로 올려 쓰기 `△` + `"빨간 줄"` 안내 확인
- 3교시 짝꿍(`Aa~Gg`): `[대·소문자 짝꿍 쓰기]` 배지 + 중앙 구분선 + `Aa` 정상 `◎` 확인
- 나의 ABC 알파벳 벽보 26/26/26칸 렌더링 + `localStorage`(`goodjob_english_v1`) 저장 확인
- 콘솔 에러 **0건**, 런타임 페이지 예외 **0건**

---

## 3. 개발 중 탐지·해결한 이슈
1. **소문자 `e` 회전각(`sweepDeg`) 왜곡 수정**: 중앙을 가로지르는 초반 가로 획 구간에서 각도 점프(+180°)가 발생하던 문제를 후반 반시계 호 구간 분리 측정으로 해결하여 `e`와 `Ee` 모두 `perfect` 통과.
2. **대문자 `I` 3획 변형 순서 우선순위 조정**: 위 가로 → 세로 → 아래 가로 순서의 흔한 필기 변형이 `detectSwappedOrder`에 먼저 걸려 `△`로 내려가던 현상을 `perfect` 유연 변형 선검사로 보정.

---

## 4. 갤럭시 실기 회귀 조사 — 원인 분석 및 패치 내역 (2026-12-30)

### 4-1. 수정 전 원인 분석 (3부작 공통 발견)
1. **하단 액션 버튼 잘림 / 세로 스크롤 발생 원인**:
   - `.canvas-frame`이 `width: 100%; aspect-ratio: 1 / 1; max-height: 390px`로 고정되어 있고 대·소문자 배지 행까지 포함되어 있어, 갤럭시 실기(`360~412px`)에서 하단 버튼 3개가 뷰포트 아래로 밀려남.
2. **모바일 '살짝 힌트 꾹 누르기' 오작동 원인**:
   - `pointerdown`·`touchstart`·`mousedown` 중복 등록으로 인한 안드로이드 이벤트 충돌 및 `setPointerCapture` 누락 + `pointerleave` 즉시 종료로 손가락 미세 이동 시 힌트가 꺼지는 문제 발견.
   - 캔버스 측 `contextmenu` 및 `-webkit-touch-callout: none` 보강 필요.

### 4-2. 적용된 패치 및 실기 규격 재검증 결과
- `css/style.css`: `#view-practice` `100dvh` 한 화면 고정 + `.canvas-frame` `min(86vw, 100%, calc(100dvh - 350px), 420px)` 정사각형 축소 + `.btn-hint > * { pointer-events: none; }` + 힌트·캔버스 양쪽 `touch-action: none; user-select: none; -webkit-touch-callout: none;`
- `js/app.js`: `PointerEvent` 전용 분기(`setPointerCapture` + `hintPointerId` 가드 플래그, 중복 이벤트 제거) + `ResizeObserver` DPR 동기화 + 캔버스 `contextmenu`/`selectstart` 차단
- `sw.js`: 캐시 버전 `goodjob-english-v3` 갱신
- **3개 모바일 뷰포트 실측 E2E 결과 (콘솔 에러 0건)**:
  - `360×800`: 캔버스 `310×310`, 하단 버튼 바닥 `788 / 800px`, 힌트 `20,708px → 0px`, `A(◎)` 통과
  - `412×915`: 캔버스 `354×354`, 하단 버튼 바닥 `903 / 915px`, 힌트 `26,517px → 0px`, `A(◎)` 통과
  - `360×640`(주소창 포함): 캔버스 `290×290`, 하단 버튼 바닥 `628 / 640px`, 힌트 `18,528px → 0px`, `A(◎)` 통과


---

## 추가 고도화: Google Play 독립 패키징 & AdMob 스위치 어댑터 (v7)
- **독립 패키지명 확정**: `com.terry.goodjob.english` (`capacitor.config.json`, `package.json`, `scripts/prepare-web.js`, `scripts/build-android.ps1`)
- **AdMob 1순위 어댑터 (`js/adManager.js`)**:
  - 기본 `ADS_ENABLED: false` (1단계 무료·무광고·외부 호출 0건)
  - `@capacitor-community/admob` 1순위 + Web AdSense 보조
  - 아동·가족 안전 필터(`tagForChildDirectedTreatment: true`, `maxAdContentRating: 'G'`, `npa: true`) 내장
  - 받아쓰기 필기 화면(`#view-practice`) 광고 영구 차단(`ALLOWED_SLOTS = ['lobby', 'result']`)
- **음성 호흡·문서 갱신**: 쉼표 호흡 `250ms` 통일, `privacy.html` 가족/AdMob 정책 보강, `sw.js` `v7` 갱신, `PLAYSTORE_ADMOB_GUIDE.md` 작성 및 옵시디언 동기화 완료
- **«확인필요» 항목**: 실제 Android `.apk`/`.aab` 바이너리 컴파일·서명 및 실기기 TTS 목소리 품질
