# 참 잘했어요 영어 — GitHub Pages & 앱스토어(PWA/Capacitor) 출시 가이드 (`STORE_PUBLISH_GUIDE.md`)

## 1. 사전 구비 확인 체크리스트
- [x] `manifest.json`: `display: "standalone"`, `orientation: "portrait"`, 상대 경로 `./index.html` 및 `./`, PNG 아이콘(`192`, `512`, `maskable-512`) + SVG 구비
- [x] `icons/apple-touch-icon.png` (180×180) 포함 PNG 4종 실제 렌더링 완료
- [x] `sw.js`: 상대 경로(`./`) 기반 오프라인 캐시(`goodjob-english-v1`)
- [x] `privacy.html`: 온디바이스 무수집 정책 명시 (구글 플레이/애플 앱스토어 어린이 카테고리 심사 필수)
- [x] `capacitor.config.json`: `appId: "com.goodjob.english"`, `appName: "참 잘했어요 영어"`, `webDir: "."`
- [x] `.github/workflows/deploy.yml`: GitHub Pages Actions 배포 워크플로우
- [x] `CNAME` 미생성 (사용자 계정 GitHub Pages 서브패스 호환)

---

## 2. GitHub Pages 무료 배포 방법
1. GitHub에 `goodjob-english` 저장소를 생성한다.
2. 로컬 저장소에서 원격을 연결하고 `main` 브랜치를 푸시한다.
   ```powershell
   git remote add origin https://github.com/<USERNAME>/goodjob-english.git
   git push -u origin main
   ```
3. GitHub 저장소 **Settings → Pages → Build and deployment → Source**를 **GitHub Actions**로 선택한다.
4. `.github/workflows/deploy.yml`이 자동 실행되어 `https://<USERNAME>.github.io/goodjob-english/` 주소로 배포된다.

---

## 3. Google Play Store (TWA / Capacitor) 패키징 가이드
### 방법 A: Capacitor Android 앱 빌드
```bash
npm init -y
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap sync android
npx cap open android
```
- Android Studio에서 **Build → Generate Signed Bundle / APK (AAB)** 로 서명 후 Play Console에 업로드한다.
- 앱 콘텐츠 설문:
  - 개인정보처리방침 URL: `https://<USERNAME>.github.io/goodjob-english/privacy.html`
  - 데이터 수집 여부: **수집 안 함**
  - 광고 포함 여부: **아니요**
  - 타겟 연령층: 어린이 포함(가족 정책 준수)

### 방법 B: PWABuilder (TWA)
- 배포된 GitHub Pages URL을 `https://www.pwabuilder.com`에 입력해 Android TWA 패키지(`.aab`)를 바로 생성할 수 있다.

---

## 4. Apple App Store (Capacitor iOS) 패키징 가이드
macOS 환경(Xcode 설치 필요)에서 아래 순서를 진행한다.
```bash
npm install @capacitor/core @capacitor/cli @capacitor/ios
npx cap add ios
npx cap sync ios
npx cap open ios
```
- Xcode에서 Bundle Identifier를 `com.goodjob.english`로 확인하고, Signing Team을 설정한 뒤 Archive하여 App Store Connect로 업로드한다.
- App Store 심사 안내 포인트:
  - Kids 카테고리 심사 시 외부 링크가 없으며 개인정보를 전혀 수집하지 않는 온디바이스 교육 앱임을 명시한다.
  - `privacy.html` URL을 Privacy Policy URL에 등록한다.
