/**
 * 참 잘했어요 영어 — 메인 애플리케이션 컨트롤러
 * - 이중 언어 TTS: 한국어 다정 엄마 구어체(ko-KR, pitch 1.05, rate 0.88) + 영어 알파벳 원어민(en-US, rate 0.82)
 * - 단원 첫 문제: ko-KR 안내 → 400ms 휴지 → en-US 알파벳 호명
 * - 4줄(4선) 영어 공책 캔버스, Press & Hold 살짝 힌트, localStorage(goodjob_english_v1), Service Worker
 */
(function () {
  'use strict';

  var STORAGE_KEY = 'goodjob_english_v1';
  var DATA = window.AlphabetData;
  var ENGINE = window.StrokeEngine;
  var adManager = window.GoodJobAdManager || null;
  var analytics = window.GoodJobAnalytics.createAnalyticsStore({
    appId: 'goodjob-english',
    appTitle: '참 잘했어요 영어',
    scoringRulesVersion: 'english-rules-v1.0',
    scoringRubric: { perfect: 10, order: 7, traced: 5, wrong: 0 }
  });

  // =========================================================
  // 1. 상태 & localStorage 관리
  // =========================================================
  function createDefaultProgress() {
    return {
      chars: {},        // { 'A': {status, bestScore}, 'a': ..., 'Aa': ... }
      unitBest: {},     // { 'upper_0': 100, 'upper_all': 95, ... }
      stamps: {},       // { 'upper_0': true, ... }
      lastPosition: null,
      hidePronHint: false
    };
  }

  function loadProgress() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultProgress();
      var parsed = JSON.parse(raw);
      return {
        chars: parsed.chars || {},
        unitBest: parsed.unitBest || {},
        stamps: parsed.stamps || {},
        lastPosition: parsed.lastPosition || null,
        hidePronHint: !!parsed.hidePronHint
      };
    } catch (e) {
      return createDefaultProgress();
    }
  }

  function saveProgress() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress));
    } catch (e) {
      // 스토리지 비활성 환경 무시
    }
  }

  var state = {
    view: 'cover',
    progress: loadProgress(),
    session: null,
    strokes: [],
    currentStroke: null,
    isDrawing: false,
    activePointerId: null,
    isHintHolding: false,
    isTracingMode: false,
    traceFailCount: 0,
    pendingOrderResult: null,
    isBusy: false,
    speakTimers: [],
    autoNextTimer: null,
    toastTimer: null,
    canvasCssSize: 320,
    praiseIndex: 0,
    currentHintCount: 0,
    currentWrongReasons: [],
    speakLog: [],
    audioUnlocked: false,
    lastScore100: 100,
    deferredInstallPrompt: null
  };

  var guideRenderer = ENGINE.createGuideRenderer();

  // =========================================================
  // 2. DOM 참조
  // =========================================================
  var el = {
    views: {
      cover: document.getElementById('view-cover'),
      lobby: document.getElementById('view-lobby'),
      practice: document.getElementById('view-practice'),
      result: document.getElementById('view-result'),
      board: document.getElementById('view-board'),
      dashboard: document.getElementById('view-dashboard')
    },
    coverProgressNote: document.getElementById('cover-progress-note'),
    btnOpenNotebook: document.getElementById('btn-open-notebook'),

    btnBackCover: document.getElementById('btn-back-cover'),
    lobbyTotalBadge: document.getElementById('lobby-total-badge'),
    resumeBanner: document.getElementById('resume-banner'),
    resumeTitle: document.getElementById('resume-title'),
    btnResume: document.getElementById('btn-resume'),
    badgeUpper: document.getElementById('badge-upper'),
    badgeLower: document.getElementById('badge-lower'),
    badgePair: document.getElementById('badge-pair'),
    btnOpenBoard: document.getElementById('btn-open-board'),
    btnOpenDashboard: document.getElementById('btn-open-dashboard'),
    btnVoiceTest: document.getElementById('btn-voice-test'),
    btnResetProgress: document.getElementById('btn-reset-progress'),

    btnGoLobby: document.getElementById('btn-go-lobby'),
    practiceCourseLabel: document.getElementById('practice-course-label'),
    practiceProgressText: document.getElementById('practice-progress-text'),
    practiceProgressBar: document.getElementById('practice-progress-bar'),
    btnSpeak: document.getElementById('btn-speak'),
    btnSpeakSlow: document.getElementById('btn-speak-slow'),
    btnStartChallenge10: document.getElementById('btn-start-challenge10'),
    btnShareResult: document.getElementById('btn-share-result'),
    btnInstallAppResult: document.getElementById('btn-install-app-result'),
    installGuideModal: document.getElementById('install-guide-modal'),
    btnCloseInstallModal: document.getElementById('btn-close-install-modal'),
    btnOkInstallModal: document.getElementById('btn-ok-install-modal'),
    caseModeBadge: document.getElementById('case-mode-badge'),
    pronHintText: document.getElementById('pron-hint-text'),
    btnTogglePron: document.getElementById('btn-toggle-pron'),
    feedbackBanner: document.getElementById('feedback-banner'),
    feedbackBadge: document.getElementById('feedback-badge'),
    feedbackText: document.getElementById('feedback-text'),
    modeChip: document.getElementById('mode-chip'),
    btnHint: document.getElementById('btn-hint'),
    canvasFrame: document.getElementById('canvas-frame'),
    guideCanvas: document.getElementById('guide-canvas'),
    drawCanvas: document.getElementById('draw-canvas'),
    gradeOverlay: document.getElementById('grade-overlay'),
    gradeSvg: document.getElementById('grade-svg'),
    controlsWriting: document.getElementById('controls-writing'),
    controlsOrderReview: document.getElementById('controls-order-review'),
    btnClear: document.getElementById('btn-clear'),
    btnUndo: document.getElementById('btn-undo'),
    btnSubmit: document.getElementById('btn-submit'),
    btnReplayGuide: document.getElementById('btn-replay-guide'),
    btnRetryOrder: document.getElementById('btn-retry-order'),
    btnNextAfterOrder: document.getElementById('btn-next-after-order'),
    traceEscapeRow: document.getElementById('trace-escape-row'),
    btnSkipTrace: document.getElementById('btn-skip-trace'),

    resultCourseName: document.getElementById('result-course-name'),
    resultScoreNum: document.getElementById('result-score-num'),
    resultSummaryText: document.getElementById('result-summary-text'),
    resultMomPraise: document.getElementById('result-mom-praise'),
    resultStamp: document.getElementById('result-stamp'),
    stampLabel: document.getElementById('stamp-label'),
    resultGrid: document.getElementById('result-grid'),
    btnNextCourse: document.getElementById('btn-next-course'),
    btnRetryCourse: document.getElementById('btn-retry-course'),
    btnResultBoard: document.getElementById('btn-result-board'),
    btnResultDashboard: document.getElementById('btn-result-dashboard'),
    btnResultLobby: document.getElementById('btn-result-lobby'),

    btnBoardLobby: document.getElementById('btn-board-lobby'),
    boardCountBadge: document.getElementById('board-count-badge'),
    boardUpper: document.getElementById('board-upper'),
    boardLower: document.getElementById('board-lower'),
    boardPair: document.getElementById('board-pair'),

    btnDashLobby: document.getElementById('btn-dash-lobby'),
    dashRulesBadge: document.getElementById('dash-rules-badge'),
    dashKpiSessions: document.getElementById('dash-kpi-sessions'),
    dashKpiAvg: document.getElementById('dash-kpi-avg'),
    dashKpiHints: document.getElementById('dash-kpi-hints'),
    dashKpiWeak: document.getElementById('dash-kpi-weak'),
    dashTopWrong: document.getElementById('dash-top-wrong'),
    dashReasons: document.getElementById('dash-reasons'),
    dashTrend: document.getElementById('dash-trend'),
    dashShareText: document.getElementById('dash-share-text'),
    btnCopySummary: document.getElementById('btn-copy-summary'),
    btnPrintReport: document.getElementById('btn-print-report'),
    btnExportJson: document.getElementById('btn-export-json'),
    btnExportCsv: document.getElementById('btn-export-csv'),
    btnImportJson: document.getElementById('btn-import-json'),
    inputImportJson: document.getElementById('input-import-json'),

    toast: document.getElementById('toast')
  };

  var drawCtx = el.drawCanvas.getContext('2d');
  var guideCtx = el.guideCanvas.getContext('2d');

  // =========================================================
  // 3. 이중 언어 Web Speech API (ko-KR 엄마 구어체 + en-US 영어 발음)
  // =========================================================
  var cachedKoVoice = null;
  var cachedEnVoice = null;

  function pickVoice(langPrefix, preferredNames) {
    if (!('speechSynthesis' in window)) return null;
    var voices = window.speechSynthesis.getVoices() || [];
    var matched = voices.filter(function (v) {
      return v.lang && v.lang.toLowerCase().indexOf(langPrefix) === 0;
    });
    if (matched.length === 0) return null;
    for (var i = 0; i < preferredNames.length; i++) {
      for (var j = 0; j < matched.length; j++) {
        if (matched[j].name.toLowerCase().indexOf(preferredNames[i]) !== -1) {
          return matched[j];
        }
      }
    }
    return matched[0];
  }

  function refreshVoices() {
    cachedKoVoice = pickVoice('ko', ['sunhi', 'yuna', 'heami', 'sora', 'google', 'female']);
    cachedEnVoice = pickVoice('en-us', ['aria', 'jenny', 'samantha', 'zira', 'google us', 'female']) ||
                    pickVoice('en', ['samantha', 'aria', 'zira', 'google']);
  }

  if ('speechSynthesis' in window) {
    refreshVoices();
    if (typeof window.speechSynthesis.onvoiceschanged !== 'undefined') {
      window.speechSynthesis.onvoiceschanged = refreshVoices;
    }
  }

  function stopSpeaking() {
    for (var i = 0; i < state.speakTimers.length; i++) {
      clearTimeout(state.speakTimers[i]);
    }
    state.speakTimers = [];
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
    el.btnSpeak.classList.remove('speaking');
  }

  function logAndDispatchUtterance(text, lang, rate, pitch, onDone) {
    state.speakLog.push({ text: text, lang: lang, rate: rate, pitch: pitch, at: Date.now() });
    if (state.speakLog.length > 300) state.speakLog.shift();

    if (!('speechSynthesis' in window)) {
      if (typeof onDone === 'function') onDone();
      return;
    }

    var doneCalled = false;
    function finishOnce() {
      if (doneCalled) return;
      doneCalled = true;
      el.btnSpeak.classList.remove('speaking');
      if (typeof onDone === 'function') onDone();
    }

    try {
      var utter = new SpeechSynthesisUtterance(text);
      utter.lang = lang;
      utter.rate = rate;
      utter.pitch = pitch;
      if (!cachedKoVoice || !cachedEnVoice) refreshVoices();
      if (lang.indexOf('ko') === 0 && cachedKoVoice) utter.voice = cachedKoVoice;
      if (lang.indexOf('en') === 0 && cachedEnVoice) utter.voice = cachedEnVoice;

      var started = false;
      utter.onstart = function () {
        started = true;
        el.btnSpeak.classList.add('speaking');
        if (typeof onDone === 'function') {
          state.speakTimers.push(setTimeout(finishOnce, Math.max(2400, text.length * 240 + 1600)));
        }
      };
      utter.onend = finishOnce;
      utter.onerror = finishOnce;

      window.speechSynthesis.speak(utter);

      // 헤드리스/음성팩 미설치 환경에서도 멈추지 않도록 미시작 폴백
      if (typeof onDone === 'function') {
        var voicesNow = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
        var noStartMs = voicesNow.length === 0 ? 120 : Math.max(1400, text.length * 160 + 900);
        var fallbackTimer = setTimeout(function () {
          if (!started && !doneCalled) finishOnce();
        }, noStartMs);
        state.speakTimers.push(fallbackTimer);
      }
    } catch (e) {
      finishOnce();
    }
  }

  function nextPerfectPraise() {
    var list = DATA.MOM_VOICES.perfect;
    var msg = list[state.praiseIndex % list.length];
    state.praiseIndex += 1;
    return msg;
  }

  function splitBreathChunks(text) {
    var raw = String(text || '').trim();
    if (!raw) return [];
    return raw
      .replace(/,\s*/g, '\n')
      .replace(/([!?])\s+/g, '$1\n')
      .split('\n')
      .map(function (s) { return s.trim(); })
      .filter(function (s) { return s.length > 0; });
  }

  function speakKorean(text, delayMs, onDone) {
    stopSpeaking();
    var delay = typeof delayMs === 'number' ? delayMs : 0;
    var chunks = splitBreathChunks(text);

    function runChunk(idx) {
      if (idx >= chunks.length) {
        if (typeof onDone === 'function') onDone();
        return;
      }
      if ('speechSynthesis' in window) {
        try { window.speechSynthesis.cancel(); } catch (e) {}
      }
      logAndDispatchUtterance(chunks[idx], 'ko-KR', 0.88, 1.05, function () {
        if (idx + 1 < chunks.length) {
          state.speakTimers.push(setTimeout(function () { runChunk(idx + 1); }, 250));
        } else if (typeof onDone === 'function') {
          onDone();
        }
      });
    }

    if (delay > 0) {
      state.speakTimers.push(setTimeout(function () { runChunk(0); }, delay));
    } else {
      runChunk(0);
    }
  }

  function speakKoreanThenProceed(text, minHoldMs, afterPauseMs, nextFn) {
    var startedAt = Date.now();
    var proceeded = false;
    function scheduleNext() {
      if (proceeded) return;
      proceeded = true;
      var elapsed = Date.now() - startedAt;
      var waitMs = Math.max(afterPauseMs, minHoldMs - elapsed);
      state.autoNextTimer = setTimeout(nextFn, waitMs);
    }
    speakKorean(text, 0, scheduleNext);
  }

  function unlockMobileAudioOnce() {
    if (state.audioUnlocked) return;
    state.audioUnlocked = true;
    if ('speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function') {
      try {
        var silent = new window.SpeechSynthesisUtterance('');
        silent.volume = 0;
        window.speechSynthesis.speak(silent);
      } catch (e) {}
    }
  }

  function speakEnglish(letterText, delayMs, customRate) {
    stopSpeaking();
    var delay = typeof delayMs === 'number' ? delayMs : 0;
    var rate = typeof customRate === 'number' ? customRate : 1.0;
    function run() {
      if ('speechSynthesis' in window) {
        try { window.speechSynthesis.cancel(); } catch (e) {}
      }
      logAndDispatchUtterance(letterText, 'en-US', rate, 1.0);
    }
    if (delay > 0) {
      state.speakTimers.push(setTimeout(run, delay));
    } else {
      run();
    }
  }

  // 단원 첫 문제 전용: 한국어 "첫 글자야." → 350ms 쉬고 → 영어(en-US, rate 0.82) 호명
  function speakKoreanThenEnglish(koText, enText, initialDelayMs) {
    stopSpeaking();
    var delay = typeof initialDelayMs === 'number' ? initialDelayMs : 0;
    var chunks = splitBreathChunks(koText);
    function runChunk(idx) {
      if (idx >= chunks.length) {
        var gapTimer = setTimeout(function () {
          logAndDispatchUtterance(enText, 'en-US', 0.82, 1.0);
        }, 350);
        state.speakTimers.push(gapTimer);
        return;
      }
      if ('speechSynthesis' in window) {
        try { window.speechSynthesis.cancel(); } catch (e) {}
      }
      logAndDispatchUtterance(chunks[idx], 'ko-KR', 0.88, 1.05, function () {
        if (idx + 1 < chunks.length) {
          state.speakTimers.push(setTimeout(function () { runChunk(idx + 1); }, 250));
        } else {
          var gapTimer = setTimeout(function () {
            logAndDispatchUtterance(enText, 'en-US', 0.82, 1.0);
          }, 350);
          state.speakTimers.push(gapTimer);
        }
      });
    }
    if (delay > 0) {
      state.speakTimers.push(setTimeout(function () { runChunk(0); }, delay));
    } else {
      runChunk(0);
    }
  }

  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.remove('hidden');
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () {
      el.toast.classList.add('hidden');
    }, 2400);
  }

  // =========================================================
  // 4. 화면 전환 & 로비/벽보 렌더링
  // =========================================================
  function showView(viewName, options) {
    var keepSpeech = options && options.keepSpeech;
    if (!keepSpeech) stopSpeaking();
    guideRenderer.stop();
    state.isHintHolding = false;
    el.btnHint.classList.remove('holding');
    if (state.autoNextTimer) {
      clearTimeout(state.autoNextTimer);
      state.autoNextTimer = null;
    }

    state.view = viewName;
    Object.keys(el.views).forEach(function (key) {
      el.views[key].classList.toggle('view-active', key === viewName);
    });

    if (viewName === 'cover') {
      el.views.cover.classList.remove('cover-opening');
      renderCover();
      if (adManager) adManager.hideBanner();
    } else if (viewName === 'lobby') {
      renderLobby();
      if (adManager) adManager.showBanner('lobby', document.getElementById('ad-slot-lobby'));
    } else if (viewName === 'result') {
      if (adManager) adManager.showBanner('result', document.getElementById('ad-slot-result'));
    } else if (viewName === 'board') {
      renderBoard();
      if (adManager) adManager.hideBanner();
    } else if (viewName === 'dashboard') {
      renderDashboard();
      if (adManager) adManager.hideBanner();
    } else if (viewName === 'practice') {
      if (adManager) adManager.hideBanner();
      requestAnimationFrame(resizeCanvases);
    }
    window.scrollTo(0, 0);
  }

  function countDoneInList(list) {
    var c = 0;
    for (var i = 0; i < list.length; i++) {
      if (state.progress.chars[list[i].char]) c++;
    }
    return c;
  }

  function countTotalCompleted() {
    return countDoneInList(DATA.UPPERCASE) + countDoneInList(DATA.LOWERCASE) + countDoneInList(DATA.PAIRS);
  }

  function renderCover() {
    var done = countTotalCompleted();
    el.coverProgressNote.textContent =
      done > 0 ? '지금까지 ' + done + '칸이나 썼네!' : '우리 아가 첫 영어 공책';
  }

  function openNotebookFromCover() {
    if (state.view !== 'cover') return;
    var greeting = DATA.pickRandom(DATA.MOM_VOICES.coverOpen);
    speakKorean(greeting, 0);
    el.views.cover.classList.add('cover-opening');
    setTimeout(function () {
      el.views.cover.classList.remove('cover-opening');
      showView('lobby', { keepSpeech: true });
    }, 360);
  }

  function renderLobby() {
    var uDone = countDoneInList(DATA.UPPERCASE);
    var lDone = countDoneInList(DATA.LOWERCASE);
    var pDone = countDoneInList(DATA.PAIRS);
    var total = uDone + lDone + pDone;

    el.lobbyTotalBadge.textContent = total + ' / 78칸 썼어요';
    el.badgeUpper.textContent = (uDone === 26 ? '🏅 ' : '') + uDone + ' / 26자';
    el.badgeUpper.classList.toggle('scored', uDone > 0);
    el.badgeLower.textContent = (lDone === 26 ? '🏅 ' : '') + lDone + ' / 26자';
    el.badgeLower.classList.toggle('scored', lDone > 0);
    el.badgePair.textContent = (pDone === 26 ? '🏆 ' : pDone > 0 ? '🏅 ' : '') + pDone + ' / 26쌍';
    el.badgePair.classList.toggle('scored', pDone > 0);

    document.querySelectorAll('.btn-unit').forEach(function (btn) {
      var cType = btn.getAttribute('data-course');
      var uIdx = btn.getAttribute('data-unit');
      var key = cType + '_' + uIdx;
      btn.classList.toggle('unit-done', !!state.progress.stamps[key]);
    });

    var lp = state.progress.lastPosition;
    if (lp) {
      var meta = DATA.getCourseMeta(lp.courseType, lp.unitIndex);
      el.resumeBanner.classList.remove('hidden');
      el.resumeTitle.textContent = meta.title;
    } else {
      el.resumeBanner.classList.add('hidden');
    }
  }

  function statusClassOf(charKey) {
    var rec = state.progress.chars[charKey];
    if (!rec) return '';
    return rec.status === 'perfect' ? 'st-perfect' : rec.status === 'order' ? 'st-order' : rec.status === 'traced' ? 'st-traced' : '';
  }

  function unitIndexOfLetter(i) {
    for (var u = 0; u < DATA.UNIT_SLICES.length; u++) {
      if (i >= DATA.UNIT_SLICES[u].start && i < DATA.UNIT_SLICES[u].end) return u;
    }
    return 0;
  }

  function renderBoard() {
    el.boardCountBadge.textContent = countTotalCompleted() + ' / 78';

    el.boardUpper.innerHTML = '';
    DATA.UPPERCASE.forEach(function (item, idx) {
      var cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'board-cell ' + statusClassOf(item.char);
      cell.textContent = item.char;
      cell.title = '대문자 ' + item.char + ' (' + item.koreanHint + ')';
      cell.addEventListener('click', function () { startCourse('upper', unitIndexOfLetter(idx)); });
      el.boardUpper.appendChild(cell);
    });

    el.boardLower.innerHTML = '';
    DATA.LOWERCASE.forEach(function (item, idx) {
      var cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'board-cell ' + statusClassOf(item.char);
      cell.textContent = item.char;
      cell.title = '소문자 ' + item.char + ' (' + item.koreanHint + ')';
      cell.addEventListener('click', function () { startCourse('lower', unitIndexOfLetter(idx)); });
      el.boardLower.appendChild(cell);
    });

    el.boardPair.innerHTML = '';
    DATA.PAIRS.forEach(function (item, idx) {
      var cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'board-cell ' + statusClassOf(item.char);
      cell.textContent = item.char;
      cell.title = '짝꿍 ' + item.char + ' (' + item.koreanHint + ')';
      cell.addEventListener('click', function () { startCourse('pair', unitIndexOfLetter(idx)); });
      el.boardPair.appendChild(cell);
    });
  }

  function renderDashboard() {
    var sum = analytics.getSummary();
    el.dashRulesBadge.textContent = sum.scoringRulesVersion;
    el.dashKpiSessions.textContent = sum.totalSessions + '회';
    el.dashKpiAvg.textContent = sum.avgScore + '점';
    el.dashKpiHints.textContent = sum.totalHints + '회';
    el.dashKpiWeak.textContent = sum.weakCharCount + '자';

    el.dashTopWrong.innerHTML = '';
    if (sum.topWrongChars.length === 0) {
      el.dashTopWrong.innerHTML = '<p class="dash-empty">아직 틀린 알파벳 기록이 없어! 한 단원 쓰고 오면 여기에 차곡차곡 쌓여.</p>';
    } else {
      sum.topWrongChars.forEach(function (c, idx) {
        var row = document.createElement('div');
        row.className = 'dash-top-row';
        row.innerHTML =
          '<span class="dash-rank">' + (idx + 1) + '</span>' +
          '<span class="dash-top-char">' + c.char + '</span>' +
          '<div class="dash-top-meta">아쉬움·오답 <strong>' + c.wrongCount + '회</strong> · 힌트 ' + c.hintUses + '회</div>' +
          '<span class="dash-reason-tag">' + c.topReasonLabel + '</span>';
        el.dashTopWrong.appendChild(row);
      });
    }

    el.dashReasons.innerHTML = '';
    sum.reasonBreakdown.forEach(function (r) {
      var row = document.createElement('div');
      row.className = 'dash-bar-row';
      row.innerHTML =
        '<div class="dash-bar-head"><span>' + r.label + '</span><strong>' + r.count + '회 (' + r.pct + '%)</strong></div>' +
        '<div class="dash-bar-track"><div class="dash-bar-fill reason-' + r.key + '" style="width:' + r.pct + '%;"></div></div>';
      el.dashReasons.appendChild(row);
    });

    el.dashTrend.innerHTML = '';
    if (sum.recentTrend.length === 0) {
      el.dashTrend.innerHTML = '<p class="dash-empty">아직 끝낸 단원이 없네! 오늘 첫 단원부터 써볼까?</p>';
    } else {
      sum.recentTrend.forEach(function (t) {
        var row = document.createElement('div');
        row.className = 'dash-trend-row';
        row.innerHTML =
          '<div class="dash-trend-top"><span class="dash-trend-title">' + t.courseTitle + '</span><span class="dash-trend-score">' + t.score100 + '점</span></div>' +
          '<div class="dash-bar-track"><div class="dash-bar-fill" style="width:' + Math.max(4, t.score100) + '%;"></div></div>' +
          '<span class="dash-trend-sub">' + t.dateLabel + ' · 힌트 ' + t.hintUses + '회 · 아쉬움·오답 ' + t.wrongTotal + '자</span>';
        el.dashTrend.appendChild(row);
      });
    }

    el.dashShareText.value = analytics.buildShareSummaryText();
  }

  // =========================================================
  // 5. 코스 시작 & 문제 출제
  // =========================================================
  function startChallenge10() {
    var upperPool = DATA.UPPERCASE.slice();
    var lowerPool = DATA.LOWERCASE.slice();
    function shuffle(arr) {
      for (var i = arr.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
      }
      return arr;
    }
    var picked = shuffle(upperPool).slice(0, 5).concat(shuffle(lowerPool).slice(0, 5));

    state.session = {
      courseType: 'challenge10',
      unitIndex: 0,
      key: 'challenge10',
      title: '🎯 영어 받아쓰기 100점 챌린지 (10문제)',
      shortLabel: '10문제 챌린지',
      caseBadge: '대·소문자 10문제',
      items: picked,
      index: 0,
      results: []
    };

    showView('practice');
    loadCurrentQuestion();
  }

  function startCourse(courseType, unitIndex) {
    var parsedUnit = unitIndex === 'all' || unitIndex === -1 ? -1 : Number(unitIndex) || 0;
    var meta = DATA.getCourseMeta(courseType, parsedUnit);

    state.session = {
      courseType: meta.courseType,
      unitIndex: meta.unitIndex,
      key: meta.key,
      title: meta.title,
      shortLabel: meta.shortLabel,
      caseBadge: meta.caseBadge,
      items: meta.items,
      index: 0,
      results: []
    };

    state.progress.lastPosition = { courseType: meta.courseType, unitIndex: meta.unitIndex };
    saveProgress();

    showView('practice');
    loadCurrentQuestion();
  }

  function getCurrentItem() {
    return state.session ? state.session.items[state.session.index] || null : null;
  }

  function setFeedback(type, badge, message) {
    el.feedbackBanner.className = 'feedback-banner';
    if (type) el.feedbackBanner.classList.add('state-' + type);
    if (badge) {
      el.feedbackBadge.textContent = badge;
      el.feedbackBadge.classList.remove('hidden');
    } else {
      el.feedbackBadge.classList.add('hidden');
    }
    el.feedbackText.textContent = message;
  }

  function renderPronHint(item) {
    if (!item) return;
    if (state.progress.hidePronHint) {
      el.pronHintText.textContent = '소리만 듣고 쓰기';
      el.pronHintText.classList.add('hidden-pron');
      el.btnTogglePron.textContent = '도움말 보기';
      el.btnTogglePron.setAttribute('aria-pressed', 'true');
    } else {
      el.pronHintText.textContent = "'" + item.koreanHint + "' 소리 알파벳";
      el.pronHintText.classList.remove('hidden-pron');
      el.btnTogglePron.textContent = '숨기기';
      el.btnTogglePron.setAttribute('aria-pressed', 'false');
    }
  }

  function loadCurrentQuestion() {
    var item = getCurrentItem();
    if (!item || !state.session) return;

    state.isBusy = false;
    state.isHintHolding = false;
    state.isTracingMode = false;
    state.traceFailCount = 0;
    state.pendingOrderResult = null;
    state.currentHintCount = 0;
    state.currentWrongReasons = [];
    state.strokes = [];
    state.currentStroke = null;
    guideRenderer.stop();
    hideGradeOverlay();

    var curNum = state.session.index + 1;
    var totalNum = state.session.items.length;
    el.practiceCourseLabel.textContent = state.session.shortLabel;
    el.practiceProgressText.textContent = curNum + ' / ' + totalNum;
    el.practiceProgressBar.style.width = Math.round((curNum / totalNum) * 100) + '%';

    // 대·소문자 혼동 방지 상단 배지
    var itemCaseType = state.session.courseType;
    var itemCaseBadge = state.session.caseBadge;
    if (state.session.courseType === 'challenge10') {
      var isLowerChar = /^[a-z]$/.test(item.char);
      itemCaseType = isLowerChar ? 'lower' : 'upper';
      itemCaseBadge = isLowerChar ? '작은 글자 소문자 쓰기' : '큰 글자 대문자 쓰기';
    }
    el.caseModeBadge.textContent = '[' + itemCaseBadge + ']';
    el.caseModeBadge.className = 'case-mode-badge case-' + itemCaseType;

    // 3교시 짝꿍 중앙 세로 구분선 토글
    el.canvasFrame.classList.toggle('pair-mode', state.session.courseType === 'pair');

    // 한글 발음 도움말 (정답 알파벳 모양 절대 비노출!)
    renderPronHint(item);

    el.modeChip.textContent = '듣고 쓰기';
    el.modeChip.classList.remove('trace-mode');
    el.btnHint.classList.remove('holding');
    el.btnHint.classList.remove('hidden');
    el.controlsWriting.classList.remove('hidden');
    el.controlsOrderReview.classList.add('hidden');
    el.traceEscapeRow.classList.add('hidden');

    var readyPool = DATA.MOM_VOICES.writingReady[itemCaseType] || DATA.MOM_VOICES.writingReady.upper;
    setFeedback('', '', DATA.pickRandom(readyPool));
    clearDrawCanvas();
    clearGuideCanvas();
    updateActionButtons();

    // 단원 첫 문제: 한국어 대·소문자/짝꿍 안내 → 350ms 쉬고 → 영어(en-US, 1.0x) 알파벳 호명
    if (state.session.index === 0) {
      var koIntro = DATA.MOM_VOICES.unitIntro[itemCaseType] || DATA.MOM_VOICES.unitIntro.upper;
      speakKoreanThenEnglish(koIntro, item.speech, 320);
    } else {
      speakEnglish(item.speech, 350, 1.0);
    }
  }

  // =========================================================
  // 6. 고해상도 먹물/연필 캔버스 (DPR 대응)
  // =========================================================
  function resizeCanvases() {
    var rect = el.canvasFrame.getBoundingClientRect();
    if (!rect.width && !rect.height) return;
    var size = Math.max(160, Math.floor(Math.min(rect.width, rect.height || rect.width)));
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    var prevSize = state.canvasCssSize;
    state.canvasCssSize = size;

    [el.guideCanvas, el.drawCanvas].forEach(function (cvs) {
      cvs.width = Math.round(size * dpr);
      cvs.height = Math.round(size * dpr);
    });
    guideCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (prevSize && prevSize !== size && state.strokes.length > 0) {
      var ratio = size / prevSize;
      state.strokes.forEach(function (st) {
        st.points.forEach(function (p) { p.x *= ratio; p.y *= ratio; });
      });
    }
    redrawAllStrokes();
    refreshGuideLayer();
  }

  function clearDrawCanvas() {
    drawCtx.clearRect(0, 0, state.canvasCssSize, state.canvasCssSize);
  }

  function clearGuideCanvas() {
    guideCtx.clearRect(0, 0, state.canvasCssSize, state.canvasCssSize);
  }

  function refreshGuideLayer() {
    var item = getCurrentItem();
    if (!item) return;
    clearGuideCanvas();
    if (state.isTracingMode) {
      ENGINE.createGuideRenderer().renderHint(
        guideCtx, state.canvasCssSize, state.canvasCssSize, item.strokes,
        { lineColor: 'rgba(217, 67, 54, 0.24)', badgeColor: 'rgba(217, 67, 54, 0.85)' }
      );
    } else if (state.isHintHolding) {
      guideRenderer.renderHint(guideCtx, state.canvasCssSize, state.canvasCssSize, item.strokes);
    }
  }

  function drawSmoothStroke(ctx, points) {
    if (!points || points.length === 0) return;
    var baseW = Math.max(8, state.canvasCssSize * 0.032);
    ctx.save();
    ctx.strokeStyle = '#1A1A1A';
    ctx.fillStyle = '#1A1A1A';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.arc(points[0].x, points[0].y, baseW * 0.48, 0, Math.PI * 2);
    ctx.fill();
    if (points.length === 1) { ctx.restore(); return; }

    var prevMid = points[0];
    for (var i = 1; i < points.length; i++) {
      var pPrev = points[i - 1], pCurr = points[i];
      var mid = { x: (pPrev.x + pCurr.x) / 2, y: (pPrev.y + pCurr.y) / 2 };
      var dx = pCurr.x - pPrev.x, dy = pCurr.y - pPrev.y;
      var speed = Math.sqrt(dx * dx + dy * dy) / Math.max(1, (pCurr.t || 0) - (pPrev.t || 0));
      ctx.lineWidth = baseW * Math.max(0.84, Math.min(1.12, 1.08 - speed * 0.16));
      ctx.beginPath();
      ctx.moveTo(prevMid.x, prevMid.y);
      ctx.quadraticCurveTo(pPrev.x, pPrev.y, mid.x, mid.y);
      ctx.stroke();
      prevMid = mid;
    }
    var last = points[points.length - 1];
    ctx.lineWidth = baseW * 0.94;
    ctx.beginPath();
    ctx.moveTo(prevMid.x, prevMid.y);
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
    ctx.restore();
  }

  function redrawAllStrokes() {
    clearDrawCanvas();
    for (var i = 0; i < state.strokes.length; i++) drawSmoothStroke(drawCtx, state.strokes[i].points);
    if (state.currentStroke) drawSmoothStroke(drawCtx, state.currentStroke.points);
  }

  function getLocalPoint(e) {
    var rect = el.drawCanvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(rect.width, e.clientX - rect.left)),
      y: Math.max(0, Math.min(rect.height, e.clientY - rect.top)),
      t: Date.now()
    };
  }

  function onPointerDown(e) {
    if (state.isBusy || state.pendingOrderResult) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    state.isDrawing = true;
    state.activePointerId = e.pointerId;
    document.body.classList.add('drawing-active');
    if (el.drawCanvas.setPointerCapture) {
      try { el.drawCanvas.setPointerCapture(e.pointerId); } catch (err) {}
    }
    state.currentStroke = { points: [getLocalPoint(e)] };
    redrawAllStrokes();
  }

  function onPointerMove(e) {
    if (!state.isDrawing || e.pointerId !== state.activePointerId) return;
    e.preventDefault();
    var pt = getLocalPoint(e);
    var pts = state.currentStroke.points;
    var last = pts[pts.length - 1];
    var dx = pt.x - last.x, dy = pt.y - last.y;
    if (dx * dx + dy * dy < 2.25) return;
    pts.push(pt);
    redrawAllStrokes();
  }

  function onPointerEnd(e) {
    if (!state.isDrawing || e.pointerId !== state.activePointerId) return;
    e.preventDefault();
    state.isDrawing = false;
    state.activePointerId = null;
    document.body.classList.remove('drawing-active');
    if (state.currentStroke && state.currentStroke.points.length > 0) {
      state.strokes.push(state.currentStroke);
    }
    state.currentStroke = null;
    redrawAllStrokes();
    updateActionButtons();
  }

  function updateActionButtons() {
    var hasStrokes = state.strokes.length > 0;
    el.btnClear.disabled = !hasStrokes || state.isBusy;
    el.btnUndo.disabled = !hasStrokes || state.isBusy;
    el.btnSubmit.disabled = !hasStrokes || state.isBusy;
  }

  // 4선 공책 썸네일 캡처
  function captureThumbnail() {
    var thumb = document.createElement('canvas');
    thumb.width = 128;
    thumb.height = 128;
    var tCtx = thumb.getContext('2d');
    tCtx.fillStyle = '#FFFDF8';
    tCtx.fillRect(0, 0, 128, 128);

    // 4선 렌더링 (16%, 42% 점선, 72% 빨간 기준선, 90%)
    tCtx.lineWidth = 1;
    tCtx.strokeStyle = 'rgba(114, 152, 194, 0.55)';
    tCtx.beginPath();
    tCtx.moveTo(0, 128 * 0.16); tCtx.lineTo(128, 128 * 0.16);
    tCtx.moveTo(0, 128 * 0.90); tCtx.lineTo(128, 128 * 0.90);
    tCtx.stroke();

    tCtx.setLineDash([4, 3]);
    tCtx.strokeStyle = 'rgba(126, 160, 196, 0.65)';
    tCtx.beginPath();
    tCtx.moveTo(0, 128 * 0.42); tCtx.lineTo(128, 128 * 0.42);
    tCtx.stroke();
    tCtx.setLineDash([]);

    tCtx.lineWidth = 1.4;
    tCtx.strokeStyle = 'rgba(226, 98, 88, 0.72)';
    tCtx.beginPath();
    tCtx.moveTo(0, 128 * 0.72); tCtx.lineTo(128, 128 * 0.72);
    tCtx.stroke();

    tCtx.drawImage(el.drawCanvas, 0, 0, 128, 128);
    return thumb.toDataURL('image/png');
  }

  // =========================================================
  // 7. 3단계 채점 연출 (한국어 엄마 칭찬 & 교정)
  // =========================================================
  function showGradeOverlay(symbol) {
    if (symbol === '◎') {
      el.gradeSvg.innerHTML =
        '<circle class="grade-stroke" cx="100" cy="100" r="76" />' +
        '<circle class="grade-stroke grade-stroke-inner" cx="100" cy="100" r="54" />';
    } else if (symbol === '△') {
      el.gradeSvg.innerHTML = '<polygon class="grade-stroke" points="100,26 174,162 26,162" />';
    } else {
      el.gradeSvg.innerHTML = '<line class="grade-stroke" x1="158" y1="34" x2="42" y2="166" />';
    }
    el.gradeOverlay.classList.remove('hidden');
  }

  function hideGradeOverlay() {
    el.gradeOverlay.classList.add('hidden');
    el.gradeSvg.innerHTML = '';
  }

  function recordCharProgress(charKey, status, score) {
    var rank = { traced: 1, order: 2, perfect: 3 };
    var prev = state.progress.chars[charKey];
    if (!prev || (rank[status] || 0) >= (rank[prev.status] || 0)) {
      state.progress.chars[charKey] = { status: status, bestScore: Math.max(score, prev ? prev.bestScore : 0) };
    }
    saveProgress();
  }

  function commitQuestionResult(item, gradeStatus, symbol, score, thumbnail) {
    state.session.results.push({
      char: item.char,
      status: gradeStatus,
      symbol: symbol,
      score: score,
      hintUses: state.currentHintCount,
      wrongReasons: state.currentWrongReasons.slice(),
      thumbnail: thumbnail
    });
    if (gradeStatus !== 'wrong') recordCharProgress(item.char, gradeStatus, score);

    if (state.session.index + 1 < state.session.items.length) {
      state.session.index += 1;
      loadCurrentQuestion();
    } else {
      finishSession();
    }
  }

  function playAnimatedGuide(item) {
    guideRenderer.animateGuide(guideCtx, state.canvasCssSize, state.canvasCssSize, item.strokes);
  }

  function handleSubmit() {
    if (state.isBusy || state.strokes.length === 0) return;
    var item = getCurrentItem();
    if (!item) return;

    var evalRes = ENGINE.evaluate(state.strokes, item, { canvasSize: state.canvasCssSize });
    var thumb = captureThumbnail();

    if (state.isTracingMode) {
      if (evalRes.grade === 'perfect' || evalRes.grade === 'order') {
        state.isBusy = true;
        updateActionButtons();
        var traceMsg = DATA.pickRandom(DATA.MOM_VOICES.traceSuccess);
        if (state.currentWrongReasons.indexOf('retry') === -1) state.currentWrongReasons.push('retry');
        showGradeOverlay('◎');
        setFeedback('perfect', '◎', traceMsg + ' (5점)');
        speakKoreanThenProceed(traceMsg, 1100, 420, function () {
          commitQuestionResult(item, 'traced', '◎', 5, thumb);
        });
      } else {
        state.traceFailCount += 1;
        var retryMsg = DATA.pickRandom(DATA.MOM_VOICES.traceRetry);
        showGradeOverlay('/');
        setFeedback('wrong', '/', retryMsg);
        speakKorean(retryMsg, 100);
        if (state.traceFailCount >= 2) el.traceEscapeRow.classList.remove('hidden');
        state.isBusy = true;
        setTimeout(function () {
          hideGradeOverlay();
          state.strokes = [];
          clearDrawCanvas();
          state.isBusy = false;
          updateActionButtons();
          playAnimatedGuide(item);
        }, 850);
      }
      return;
    }

    if (evalRes.grade === 'perfect') {
      state.isBusy = true;
      updateActionButtons();
      var praiseMsg = nextPerfectPraise();
      showGradeOverlay('◎');
      setFeedback('perfect', '◎', praiseMsg);
      speakKoreanThenProceed(praiseMsg, 1100, 420, function () {
        commitQuestionResult(item, 'perfect', '◎', 10, thumb);
      });
    } else if (evalRes.grade === 'order') {
      state.isBusy = true;
      updateActionButtons();
      state.currentWrongReasons.push(analytics.classifyReason('order', evalRes.reason, false));
      var shortOrderMsg = (evalRes.reason && evalRes.reason.indexOf('줄') !== -1)
        ? '맞았는데, 빨간 줄에 맞춰봐~'
        : DATA.pickRandom(DATA.MOM_VOICES.orderStroke);
      state.pendingOrderResult = { item: item, score: 7, thumbnail: thumb, reason: shortOrderMsg };
      showGradeOverlay('△');
      setFeedback('order', '△', shortOrderMsg);
      speakKorean(shortOrderMsg, 0);

      setTimeout(function () {
        hideGradeOverlay();
        state.isBusy = false;
        el.controlsWriting.classList.add('hidden');
        el.controlsOrderReview.classList.remove('hidden');
        el.btnHint.classList.add('hidden');
        el.modeChip.textContent = '화살표·줄 위치 보기 (7점)';
        playAnimatedGuide(item);
      }, 850);
    } else {
      state.isBusy = true;
      updateActionButtons();
      state.currentWrongReasons.push(analytics.classifyReason('wrong', evalRes.reason, false));
      var shortWrongMsg = DATA.pickRandom(DATA.MOM_VOICES.wrong);
      showGradeOverlay('/');
      setFeedback('wrong', '/', shortWrongMsg);
      speakKoreanThenEnglish(shortWrongMsg, item.speech, 0);

      setTimeout(function () {
        hideGradeOverlay();
        state.isBusy = false;
        state.isTracingMode = true;
        state.strokes = [];
        clearDrawCanvas();
        el.modeChip.textContent = '선 따라 쓰기 (+5점)';
        el.modeChip.classList.add('trace-mode');
        el.btnHint.classList.add('hidden');
        setFeedback('wrong', '✎', '선 따라, 줄 맞춰 써보자.');
        updateActionButtons();
        playAnimatedGuide(item);
      }, 1050);
    }
  }

  // =========================================================
  // 8. 단원 완료 성적표 & 다음 단원/교시 자동 연결
  // =========================================================
  function computeNextCourse(session) {
    if (session.courseType === 'upper') {
      if (session.unitIndex >= 0 && session.unitIndex < 3) {
        var nextU = DATA.getCourseMeta('upper', session.unitIndex + 1);
        return {
          label: '이어서 ' + nextU.shortLabel + ' 쓰기 →',
          action: function () { startCourse('upper', session.unitIndex + 1); },
          nextPos: { courseType: 'upper', unitIndex: session.unitIndex + 1 }
        };
      }
      return {
        label: '이어서 2교시 소문자 a~z 쓰러 가기 →',
        action: function () { startCourse('lower', 0); },
        nextPos: { courseType: 'lower', unitIndex: 0 }
      };
    }

    if (session.courseType === 'lower') {
      if (session.unitIndex >= 0 && session.unitIndex < 3) {
        var nextL = DATA.getCourseMeta('lower', session.unitIndex + 1);
        return {
          label: '이어서 ' + nextL.shortLabel + ' 쓰기 →',
          action: function () { startCourse('lower', session.unitIndex + 1); },
          nextPos: { courseType: 'lower', unitIndex: session.unitIndex + 1 }
        };
      }
      return {
        label: '이어서 3교시 대·소문자 짝꿍 쓰기 →',
        action: function () { startCourse('pair', 0); },
        nextPos: { courseType: 'pair', unitIndex: 0 }
      };
    }

    if (session.unitIndex >= 0 && session.unitIndex < 3) {
      var nextP = DATA.getCourseMeta('pair', session.unitIndex + 1);
      return {
        label: '이어서 ' + nextP.shortLabel + ' 쓰기 →',
        action: function () { startCourse('pair', session.unitIndex + 1); },
        nextPos: { courseType: 'pair', unitIndex: session.unitIndex + 1 }
      };
    }
    return {
      label: '🏆 알파벳 끝까지 다 썼어! ABC 벽보 보기',
      action: function () { showView('board'); },
      nextPos: { courseType: 'pair', unitIndex: 3 }
    };
  }

  function finishSession() {
    var s = state.session;
    var maxRaw = s.items.length * 10;
    var sumRaw = 0, countPerfect = 0, countOrder = 0, countTraced = 0;

    s.results.forEach(function (r) {
      sumRaw += r.score;
      if (r.status === 'perfect') countPerfect++;
      else if (r.status === 'order') countOrder++;
      else if (r.status === 'traced') countTraced++;
    });

    var score100 = Math.round((sumRaw / maxRaw) * 100);
    state.lastScore100 = score100;
    state.progress.unitBest[s.key] = Math.max(score100, state.progress.unitBest[s.key] || 0);
    state.progress.stamps[s.key] = true;

    var nextInfo = s.courseType === 'challenge10'
      ? {
          label: '🎯 10문제 챌린지 한 번 더 도전하기 →',
          action: function () { startChallenge10(); },
          nextPos: state.progress.lastPosition
        }
      : computeNextCourse(s);
    if (nextInfo.nextPos) state.progress.lastPosition = nextInfo.nextPos;
    saveProgress();

    analytics.recordSession({
      courseId: s.key,
      courseTitle: s.title,
      score100: score100,
      items: s.results
    });

    el.resultCourseName.textContent = s.title;
    el.resultScoreNum.textContent = String(score100);
    el.resultSummaryText.textContent =
      '참 잘함 ' + countPerfect + ' · 순서·줄 아까움 ' + countOrder + ' · 따라쓰기 ' + countTraced;

    var finishPraise = DATA.pickRandom(DATA.MOM_VOICES.finishUnit);
    el.resultMomPraise.textContent = '“' + finishPraise + '”';

    el.stampLabel.textContent = '참 잘했어요';
    el.resultStamp.classList.remove('stamped');
    void el.resultStamp.offsetWidth;
    el.resultStamp.classList.add('stamped');

    el.resultGrid.innerHTML = '';
    s.results.forEach(function (r) {
      var cell = document.createElement('div');
      cell.className = 'result-cell';
      var thumbBox = document.createElement('div');
      thumbBox.className = 'result-thumb-box';
      var img = document.createElement('img');
      img.src = r.thumbnail;
      img.alt = '내가 쓴 ' + r.char;
      var mark = document.createElement('span');
      mark.className = 'result-cell-mark';
      mark.textContent = r.symbol;
      thumbBox.appendChild(img);
      thumbBox.appendChild(mark);

      var foot = document.createElement('div');
      foot.className = 'result-cell-foot';
      foot.innerHTML = '<span class="result-cell-char">' + r.char + '</span><span class="result-cell-pts">' + r.score + '점</span>';
      cell.appendChild(thumbBox);
      cell.appendChild(foot);
      el.resultGrid.appendChild(cell);
    });

    el.btnNextCourse.textContent = nextInfo.label;
    el.btnNextCourse.onclick = nextInfo.action;

    showView('result');
    speakKorean(finishPraise, 380);
  }

  // =========================================================
  // 9. 이벤트 바인딩 & 오프라인 Service Worker 등록
  // =========================================================
  function bindEvents() {
    // 모바일 첫 터치 시 오디오 잠금 자동 해제
    window.addEventListener('pointerdown', unlockMobileAudioOnce, { once: true, passive: true });
    window.addEventListener('touchstart', unlockMobileAudioOnce, { once: true, passive: true });
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      state.deferredInstallPrompt = e;
    });

    el.btnOpenNotebook.addEventListener('click', openNotebookFromCover);
    el.btnBackCover.addEventListener('click', function () { showView('cover'); });
    if (el.btnStartChallenge10) {
      el.btnStartChallenge10.addEventListener('click', startChallenge10);
    }
    if (el.btnShareResult) {
      el.btnShareResult.addEventListener('click', function () {
        var shareUrl = 'https://cook595200-code.github.io/goodjob-english/';
        var shareMsg = '영어 받아쓰기 100점 만점에 ' + state.lastScore100 + '점 성공! ✨\n한줄 소감: \n👉 ' + shareUrl;
        if (navigator.share) {
          navigator.share({
            title: 'GoodJob English — 영어 받아쓰기 ' + state.lastScore100 + '점 인증!',
            text: shareMsg,
            url: shareUrl
          }).catch(function () {});
        } else if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(shareMsg).then(function () {
            showToast('점수 인증 문구를 복사했어! 카톡에 바로 붙여넣어 보내봐~');
          }).catch(function () {
            showToast('점수 인증: ' + state.lastScore100 + '점!');
          });
        } else {
          showToast('영어 받아쓰기 ' + state.lastScore100 + '점 성공!');
        }
      });
    }
    if (el.btnInstallAppResult) {
      el.btnInstallAppResult.addEventListener('click', function () {
        if (state.deferredInstallPrompt) {
          state.deferredInstallPrompt.prompt();
          state.deferredInstallPrompt.userChoice.then(function () {
            state.deferredInstallPrompt = null;
          });
        } else if (el.installGuideModal) {
          el.installGuideModal.classList.remove('hidden');
        }
      });
    }
    if (el.btnCloseInstallModal) {
      el.btnCloseInstallModal.addEventListener('click', function () { el.installGuideModal.classList.add('hidden'); });
    }
    if (el.btnOkInstallModal) {
      el.btnOkInstallModal.addEventListener('click', function () { el.installGuideModal.classList.add('hidden'); });
    }

    document.querySelectorAll('[data-course]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var cType = btn.getAttribute('data-course');
        var uVal = btn.getAttribute('data-unit');
        startCourse(cType, uVal === 'all' ? 'all' : Number(uVal));
      });
    });

    el.btnResume.addEventListener('click', function () {
      var lp = state.progress.lastPosition;
      if (!lp) startCourse('upper', 0);
      else startCourse(lp.courseType, lp.unitIndex);
    });

    el.btnOpenBoard.addEventListener('click', function () { showView('board'); });
    el.btnOpenDashboard.addEventListener('click', function () { showView('dashboard'); });
    el.btnDashLobby.addEventListener('click', function () { showView('lobby'); });

    el.btnCopySummary.addEventListener('click', function () {
      var txt = el.dashShareText.value;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(function () {
          showToast('요약 보고서를 복사했어!');
        }).catch(function () {
          el.dashShareText.select();
          document.execCommand('copy');
          showToast('요약 보고서를 복사했어!');
        });
      } else {
        el.dashShareText.select();
        document.execCommand('copy');
        showToast('요약 보고서를 복사했어!');
      }
    });

    el.btnPrintReport.addEventListener('click', function () {
      if (typeof window.print === 'function') window.print();
    });

    el.btnExportJson.addEventListener('click', function () {
      var stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      analytics.triggerDownload(
        'goodjob-english-backup-' + stamp + '.json',
        analytics.buildExportJson(state.progress),
        'application/json;charset=utf-8'
      );
      showToast('JSON 백업 파일을 저장했어!');
    });

    el.btnExportCsv.addEventListener('click', function () {
      var stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      analytics.triggerDownload(
        'goodjob-english-report-' + stamp + '.csv',
        analytics.buildExportCsv(),
        'text/csv;charset=utf-8'
      );
      showToast('CSV 표 파일을 저장했어!');
    });

    el.btnImportJson.addEventListener('click', function () {
      el.inputImportJson.value = '';
      el.inputImportJson.click();
    });

    el.inputImportJson.addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        var res = analytics.importJson(String(reader.result || ''));
        if (!res.ok) {
          showToast(res.error);
          return;
        }
        if (res.progress) {
          try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(res.progress)); } catch (err) {}
          state.progress = loadProgress();
          saveProgress();
        }
        renderDashboard();
        renderLobby();
        showToast('기록을 모두 복원했어! (회차 ' + res.restoredSessions + '건)');
      };
      reader.readAsText(file, 'utf-8');
    });
    el.btnVoiceTest.addEventListener('click', function () {
      speakKoreanThenEnglish(DATA.pickRandom(DATA.MOM_VOICES.voiceTest), 'A, B, C', 0);
    });

    el.btnResetProgress.addEventListener('click', function () {
      if (window.confirm('지금까지 써둔 점수와 ABC 벽보 도장을 모두 깨끗이 지우고 새 공책으로 시작할까?')) {
        state.progress = createDefaultProgress();
        saveProgress();
        analytics.resetAll();
        renderLobby();
        showToast('새 영어 공책으로 깨끗하게 비워두었어!');
      }
    });

    el.btnGoLobby.addEventListener('click', function () { showView('lobby'); });
    el.btnSpeak.addEventListener('click', function () {
      var item = getCurrentItem();
      if (item) speakEnglish(item.speech, 0, 1.0);
    });
    if (el.btnSpeakSlow) {
      el.btnSpeakSlow.addEventListener('click', function () {
        var item = getCurrentItem();
        if (item) speakEnglish(item.speech, 0, 0.7);
      });
    }

    el.btnTogglePron.addEventListener('click', function () {
      state.progress.hidePronHint = !state.progress.hidePronHint;
      saveProgress();
      renderPronHint(getCurrentItem());
    });

    // [필수] 모바일 실기 완벽 대응 Press & Hold '살짝 힌트' (setPointerCapture + 중복 이벤트 가드)
    var hintPointerId = null;

    function startHoldHint(e) {
      if (e && e.cancelable) e.preventDefault();
      if (state.isTracingMode || state.pendingOrderResult || state.isBusy) return;
      if (e && e.pointerType === 'mouse' && e.button !== 0) return;
      if (state.isHintHolding) return;

      if (el.guideCanvas.width === 0 || el.guideCanvas.height === 0) {
        resizeCanvases();
      }

      state.isHintHolding = true;
      state.currentHintCount += 1;
      if (e && typeof e.pointerId === 'number') {
        hintPointerId = e.pointerId;
        if (el.btnHint.setPointerCapture) {
          try { el.btnHint.setPointerCapture(e.pointerId); } catch (err) {}
        }
      }
      el.btnHint.classList.add('holding');
      guideRenderer.stop();
      refreshGuideLayer();
    }

    function endHoldHint(e) {
      if (!state.isHintHolding) return;
      if (e && typeof e.pointerId === 'number' && hintPointerId !== null && e.pointerId !== hintPointerId) {
        return;
      }
      var releaseId = hintPointerId;
      hintPointerId = null;
      state.isHintHolding = false;
      if (releaseId !== null && el.btnHint.releasePointerCapture) {
        try {
          if (!el.btnHint.hasPointerCapture || el.btnHint.hasPointerCapture(releaseId)) {
            el.btnHint.releasePointerCapture(releaseId);
          }
        } catch (err) {}
      }
      el.btnHint.classList.remove('holding');
      refreshGuideLayer();
    }

    if (window.PointerEvent) {
      el.btnHint.addEventListener('pointerdown', startHoldHint, { passive: false });
      el.btnHint.addEventListener('pointerup', endHoldHint);
      el.btnHint.addEventListener('pointercancel', endHoldHint);
      el.btnHint.addEventListener('lostpointercapture', endHoldHint);
      window.addEventListener('pointerup', endHoldHint);
      window.addEventListener('pointercancel', endHoldHint);
    } else {
      el.btnHint.addEventListener('touchstart', startHoldHint, { passive: false });
      el.btnHint.addEventListener('touchend', endHoldHint);
      el.btnHint.addEventListener('touchcancel', endHoldHint);
      el.btnHint.addEventListener('mousedown', startHoldHint);
      window.addEventListener('mouseup', endHoldHint);
    }

    el.btnHint.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    el.btnHint.addEventListener('selectstart', function (e) { e.preventDefault(); });
    el.btnHint.addEventListener('dragstart', function (e) { e.preventDefault(); });
    el.btnHint.addEventListener('click', function (e) { e.preventDefault(); });
    window.addEventListener('blur', function () { hintPointerId = null; endHoldHint(); });
    document.addEventListener('visibilitychange', function () { hintPointerId = null; endHoldHint(); });

    // 캔버스 포인터 & 모바일 스크롤/롱프레스 메뉴 완전 방지
    el.drawCanvas.addEventListener('pointerdown', onPointerDown, { passive: false });
    el.drawCanvas.addEventListener('pointermove', onPointerMove, { passive: false });
    el.drawCanvas.addEventListener('pointerup', onPointerEnd, { passive: false });
    el.drawCanvas.addEventListener('pointercancel', onPointerEnd, { passive: false });
    el.drawCanvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    el.canvasFrame.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    el.canvasFrame.addEventListener('selectstart', function (e) { e.preventDefault(); });
    el.canvasFrame.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });

    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(function () {
        if (state.view === 'practice') resizeCanvases();
      }).observe(el.canvasFrame);
    }

    el.btnClear.addEventListener('click', function () {
      if (state.isBusy) return;
      state.strokes = [];
      clearDrawCanvas();
      updateActionButtons();
    });

    el.btnUndo.addEventListener('click', function () {
      if (state.isBusy || state.strokes.length === 0) return;
      state.strokes.pop();
      redrawAllStrokes();
      updateActionButtons();
    });

    el.btnSubmit.addEventListener('click', handleSubmit);

    el.btnReplayGuide.addEventListener('click', function () {
      if (state.pendingOrderResult) playAnimatedGuide(state.pendingOrderResult.item);
    });

    el.btnRetryOrder.addEventListener('click', function () {
      if (!state.pendingOrderResult) return;
      state.pendingOrderResult = null;
      state.strokes = [];
      clearDrawCanvas();
      guideRenderer.stop();
      clearGuideCanvas();
      el.controlsOrderReview.classList.add('hidden');
      el.controlsWriting.classList.remove('hidden');
      el.btnHint.classList.remove('hidden');
      el.modeChip.textContent = '바르게 다시 쓰기';
      setFeedback('', '', '방금 본 빨간 화살표랑 줄 위치에 맞춰 한 번 더 써볼까?');
      updateActionButtons();
    });

    el.btnNextAfterOrder.addEventListener('click', function () {
      if (!state.pendingOrderResult) return;
      var p = state.pendingOrderResult;
      state.pendingOrderResult = null;
      commitQuestionResult(p.item, 'order', '△', p.score, p.thumbnail);
    });

    el.btnSkipTrace.addEventListener('click', function () {
      var item = getCurrentItem();
      if (!item) return;
      commitQuestionResult(item, 'wrong', '/', 0, captureThumbnail());
    });

    el.btnRetryCourse.addEventListener('click', function () {
      if (state.session) startCourse(state.session.courseType, state.session.unitIndex);
    });
    el.btnResultBoard.addEventListener('click', function () { showView('board'); });
    el.btnResultDashboard.addEventListener('click', function () { showView('dashboard'); });
    el.btnResultLobby.addEventListener('click', function () { showView('lobby'); });
    el.btnBoardLobby.addEventListener('click', function () { showView('lobby'); });

    document.querySelectorAll('[data-board-course]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        startCourse(btn.getAttribute('data-board-course'), Number(btn.getAttribute('data-board-unit')) || 0);
      });
    });

    window.addEventListener('resize', function () {
      if (state.view === 'practice') resizeCanvases();
    });
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function () {});
      });
    }
  }

  // 검증·디버그 안전 훅
  window.GoodJobEnglishApp = {
    getState: function () { return state; },
    getSpeakLog: function () { return state.speakLog.slice(); },
    getAnalytics: function () { return analytics; },
    getAdManager: function () { return adManager; },
    importBackupJson: function (jsonStr) {
      var res = analytics.importJson(jsonStr);
      if (res.ok && res.progress) {
        try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(res.progress)); } catch (err) {}
        state.progress = loadProgress();
        saveProgress();
      }
      if (res.ok) {
        renderDashboard();
        renderLobby();
      }
      return res;
    },
    startCourse: startCourse,
    startChallenge10: startChallenge10,
    finishSessionForTest: finishSession,
    showView: showView,
    openNotebookFromCover: openNotebookFromCover
  };

  bindEvents();
  renderCover();
  if (adManager) adManager.init();
  analytics.init().then(function () {
    if (state.view === 'dashboard') renderDashboard();
  });
  registerServiceWorker();
})();
