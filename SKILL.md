---
name: goodjob-english-dev
description: 참 잘했어요 영어(4선 공책 알파벳 받아쓰기 PWA) 유지보수·필순 튜닝·검증 스킬
---

# 참 잘했어요 영어 개발·검증 스킬 (`SKILL.md`)

## 1. 핵심 파일 맵
- `index.html`: 5개 뷰(표지, 목차 로비, 4선 받아쓰기, 성적표, ABC 벽보) 마크업
- `css/style.css`: 따뜻한 종이 톤(`#FDFBF7`), 4선 노트(`16%`/`42%`/`72%`/`90%`), 짝꿍 중앙 구분선, Press & Hold 롱프레스 차단 스타일
- `js/alphabetData.js`: 대문자 26자 + 소문자 26자 + 짝꿍 26쌍 데이터, 4선 `zone`, 한글 발음 도움말, 엄마 구어체 보이스 사전
- `js/strokeEngine.js`: 표준 Manuscript 필순 매칭, 거울 혼동(`b↔d`, `p↔q`) 차단, `i/j` 점 순서, 소문자 4선 줄 위치 검사, 짝꿍 동적 합성 채점, 4선 가이드 렌더러
- `js/app.js`: 이중 언어 TTS(`ko-KR` / `en-US`), DPR 고해상도 캔버스, Press & Hold 힌트, `localStorage`(`goodjob_english_v1`), Service Worker 등록

## 2. 수정 시 절대 준수 규칙
1. **상대 경로 유지**: 모든 `href`, `src`, `manifest.json`, `sw.js` 경로는 `./`로 작성하며 `CNAME`을 만들지 않는다.
2. **기계식 문구 금지**: `"학습을 시작합니다"`, `"정답입니다"`, `"오답입니다"` 문자열을 어떤 파일에도 추가하지 않는다.
3. **정답 글자 비노출**: 듣고 쓰기 상태에서 정답 알파벳 모양(`A`, `a` 등)을 화면에 표시하지 않는다(한글 발음 도움말과 Press & Hold 힌트만 허용).
4. **Press & Hold 유지**: `btn-hint`는 반드시 누르는 동안만 표시되고 떼는 즉시 소거되는 방식이어야 하며 토글로 변경하지 않는다.

## 3. 검증 절차
```powershell
# 1) 전체 JS 문법 검사
node --check js/alphabetData.js
node --check js/strokeEngine.js
node --check js/app.js
node --check sw.js

# 2) 78종(대26+소26+짝26) + 거울혼동/점순서/4선위치/유연성 단위 테스트
node <scratch>/en_unit_test.js

# 3) 헤드리스 Edge (390x844, DPR 2) 모바일 E2E 테스트
node <scratch>/en_e2e_test.js
```

## 4. 필순·줄 위치 튜닝 가이드
- 특정 알파벳의 획 좌표 수정은 `js/alphabetData.js`의 `FOUR_LINES`(`TOP:16, MID:42, BASE:72, DESC:90`) 상수를 기준으로 수정한다.
- 소문자 4선 줄 위치 민감도는 `js/strokeEngine.js`의 `checkFourLineZone()` 임계값(`LINES.BASE + 5`, `LINES.MID - 7` 등)에서 조정한다.
- 튜닝 후에는 반드시 78종 전수 테스트와 거울 혼동/줄 이탈 테스트를 재실행해 회귀가 없음을 확인한다.
