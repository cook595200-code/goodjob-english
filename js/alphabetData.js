/**
 * 참 잘했어요 영어 — 알파벳 대문자(A~Z)·소문자(a~z)·짝꿍(Aa~Zz) 표준 Manuscript 필순 데이터
 * 4선 영어 공책 정규화 좌표계 (0~100):
 *   TOP(윗선) = 16, MID(가운데 점선) = 42, BASE(빨간 기준선) = 72, DESC(아랫선) = 90
 * 순수 Vanilla JS / 외부 의존성 없음
 */
(function (root) {
  'use strict';

  var FOUR_LINES = {
    TOP: 16,
    MID: 42,
    BASE: 72,
    DESC: 90
  };

  function round1(v) {
    return Math.round(v * 10) / 10;
  }

  function arcPoints(cx, cy, rx, ry, startDeg, endDeg, steps) {
    var n = steps || 18;
    var pts = [];
    for (var i = 0; i <= n; i++) {
      var deg = startDeg + ((endDeg - startDeg) * i) / n;
      var rad = (deg * Math.PI) / 180;
      pts.push([round1(cx + rx * Math.cos(rad)), round1(cy + ry * Math.sin(rad))]);
    }
    return pts;
  }

  function linePoints(x1, y1, x2, y2) {
    return [[round1(x1), round1(y1)], [round1(x2), round1(y2)]];
  }

  function buildSCurve(topY, botY, cx, rx) {
    var midY = (topY + botY) / 2;
    var rY = (botY - topY) / 4;
    var topArc = arcPoints(cx, topY + rY, rx * 0.92, rY, -30, -270, 12);
    var botArc = arcPoints(cx, botY - rY, rx, rY, -90, 155, 12);
    return topArc.concat(botArc.slice(1));
  }

  function buildUCurve(leftX, rightX, topY, botY) {
    var cx = (leftX + rightX) / 2;
    var rx = (rightX - leftX) / 2;
    var bendY = botY - rx * 0.95;
    var pts = [[round1(leftX), round1(topY)], [round1(leftX), round1(bendY)]];
    var arc = arcPoints(cx, bendY, rx, botY - bendY, 180, 0, 12);
    return pts.concat(arc.slice(1), [[round1(rightX), round1(topY)]]);
  }

  function buildHookDownLeft(x, topY, botY, hookW) {
    var r = hookW / 2;
    var bendY = botY - r;
    var pts = [[round1(x), round1(topY)], [round1(x), round1(bendY)]];
    var arc = arcPoints(x - r, bendY, r, r, 0, 160, 10);
    return pts.concat(arc.slice(1));
  }

  function buildFStem(x, topY, botY, hookW) {
    var r = hookW / 2;
    var arc = arcPoints(x + r, topY + r, r, r, -25, -180, 10);
    return arc.concat([[round1(x), round1(botY)]]);
  }

  function buildHump(startX, startY, rightX, topY, botY) {
    var cx = (startX + rightX) / 2;
    var rx = (rightX - startX) / 2;
    var ry = Math.max(8, (botY - topY) * 0.36);
    var pts = [[round1(startX), round1(startY)]];
    var arc = arcPoints(cx, topY + ry, rx, ry, 180, 0, 10);
    return pts.concat(arc.slice(1), [[round1(rightX), round1(botY)]]);
  }

  function buildDoubleHump(x1, x2, x3, topY, botY) {
    var h1 = buildHump(x1, topY + 8, x2, topY, botY);
    var h2 = buildHump(x2, topY + 8, x3, topY, botY);
    return h1.concat([[round1(x2), round1(topY + 10)]], h2.slice(1));
  }

  function buildLowerE(cx, midY, baseY, rx) {
    var cy = (midY + baseY) / 2;
    var ry = (baseY - midY) / 2;
    var pts = [[round1(cx - rx * 0.85), round1(cy)], [round1(cx + rx), round1(cy)]];
    var arc = arcPoints(cx, cy, rx, ry, 0, -322, 18);
    return pts.concat(arc.slice(1));
  }

  function buildLowerGStem(x, midY, descY, hookW) {
    var r = hookW / 2;
    var bendY = descY - r;
    var pts = [[round1(x), round1(midY)], [round1(x), round1(bendY)]];
    var arc = arcPoints(x - r, bendY, r, r, 0, 165, 10);
    return pts.concat(arc.slice(1));
  }

  var KOREAN_PRON = {
    A: '에이', B: '비', C: '씨', D: '디', E: '이', F: '에프', G: '지',
    H: '에이치', I: '아이', J: '제이', K: '케이', L: '엘', M: '엠', N: '엔',
    O: '오', P: '피', Q: '큐', R: '알', S: '에스', T: '티',
    U: '유', V: '브이', W: '더블유', X: '엑스', Y: '와이', Z: '제트'
  };

  // =========================================================
  // 1. 대문자 26자 (A~Z) — 모두 top(16) ~ base(72)
  // =========================================================
  var T = FOUR_LINES.TOP;   // 16
  var M = FOUR_LINES.MID;   // 42
  var B = FOUR_LINES.BASE;  // 72
  var D = FOUR_LINES.DESC;  // 90

  var UPPERCASE = [
    {
      char: 'A', letter: 'A', caseType: 'upper', zone: 'tall',
      koreanHint: KOREAN_PRON.A, speech: 'A',
      strokes: [
        { type: 'line_DL', points: linePoints(50, T, 26, B) },
        { type: 'line_DR', points: linePoints(50, T, 74, B) },
        { type: 'line_R',  points: linePoints(35, 52, 65, 52) }
      ]
    },
    {
      char: 'B', letter: 'B', caseType: 'upper', zone: 'tall',
      koreanHint: KOREAN_PRON.B, speech: 'B',
      strokes: [
        { type: 'line_D',       points: linePoints(30, T, 30, B) },
        { type: 'arc_CW_right', points: [[30, T]].concat(arcPoints(46, 29.5, 22, 13.5, -90, 90, 12), [[30, 43]]) },
        { type: 'arc_CW_right', points: [[30, 43]].concat(arcPoints(48, 57.5, 24, 14.5, -90, 90, 12), [[30, B]]) }
      ]
    },
    {
      char: 'C', letter: 'C', caseType: 'upper', zone: 'tall',
      koreanHint: KOREAN_PRON.C, speech: 'C',
      strokes: [
        { type: 'arc_CCW_C', points: arcPoints(54, 44, 24, 28, -42, -318, 20) }
      ]
    },
    {
      char: 'D', letter: 'D', caseType: 'upper', zone: 'tall',
      koreanHint: KOREAN_PRON.D, speech: 'D',
      strokes: [
        { type: 'line_D',       points: linePoints(28, T, 28, B) },
        { type: 'arc_CW_right', points: [[28, T]].concat(arcPoints(44, 44, 30, 28, -90, 90, 16), [[28, B]]) }
      ]
    },
    {
      char: 'E', letter: 'E', caseType: 'upper', zone: 'tall',
      koreanHint: KOREAN_PRON.E, speech: 'E',
      strokes: [
        { type: 'line_D', points: linePoints(30, T, 30, B) },
        { type: 'line_R', points: linePoints(30, T, 70, T) },
        { type: 'line_R', points: linePoints(30, 43, 64, 43) },
        { type: 'line_R', points: linePoints(30, B, 70, B) }
      ]
    },
    {
      char: 'F', letter: 'F', caseType: 'upper', zone: 'tall',
      koreanHint: KOREAN_PRON.F, speech: 'F',
      strokes: [
        { type: 'line_D', points: linePoints(32, T, 32, B) },
        { type: 'line_R', points: linePoints(32, T, 70, T) },
        { type: 'line_R', points: linePoints(32, 44, 63, 44) }
      ]
    },
    {
      char: 'G', letter: 'G', caseType: 'upper', zone: 'tall',
      koreanHint: KOREAN_PRON.G, speech: 'G',
      strokes: [
        { type: 'arc_CCW_C', points: arcPoints(52, 44, 24, 28, -38, -332, 20) },
        { type: 'line_R',    points: linePoints(52, 46, 76, 46) }
      ]
    },
    {
      char: 'H', letter: 'H', caseType: 'upper', zone: 'tall',
      koreanHint: KOREAN_PRON.H, speech: 'H',
      strokes: [
        { type: 'line_D', points: linePoints(28, T, 28, B) },
        { type: 'line_D', points: linePoints(72, T, 72, B) },
        { type: 'line_R', points: linePoints(28, 44, 72, 44) }
      ]
    },
    {
      char: 'I', letter: 'I', caseType: 'upper', zone: 'tall',
      koreanHint: KOREAN_PRON.I, speech: 'I',
      strokes: [
        { type: 'line_D', points: linePoints(50, T, 50, B) },
        { type: 'line_R', points: linePoints(34, T, 66, T) },
        { type: 'line_R', points: linePoints(34, B, 66, B) }
      ]
    },
    {
      char: 'J', letter: 'J', caseType: 'upper', zone: 'tall',
      koreanHint: KOREAN_PRON.J, speech: 'J',
      strokes: [
        { type: 'hook_DL', points: buildHookDownLeft(58, T, B, 26) },
        { type: 'line_R',  points: linePoints(38, T, 72, T) }
      ]
    },
    {
      char: 'K', letter: 'K', caseType: 'upper', zone: 'tall',
      koreanHint: KOREAN_PRON.K, speech: 'K',
      strokes: [
        { type: 'line_D',  points: linePoints(30, T, 30, B) },
        { type: 'line_DL', points: linePoints(68, T, 30, 46) },
        { type: 'line_DR', points: linePoints(42, 40, 70, B) }
      ]
    },
    {
      char: 'L', letter: 'L', caseType: 'upper', zone: 'tall',
      koreanHint: KOREAN_PRON.L, speech: 'L',
      strokes: [
        { type: 'line_D', points: linePoints(32, T, 32, B) },
        { type: 'line_R', points: linePoints(32, B, 70, B) }
      ]
    },
    {
      char: 'M', letter: 'M', caseType: 'upper', zone: 'tall',
      koreanHint: KOREAN_PRON.M, speech: 'M',
      strokes: [
        { type: 'line_D',  points: linePoints(22, T, 22, B) },
        { type: 'line_DR', points: linePoints(22, T, 50, 56) },
        { type: 'line_DL', points: linePoints(78, T, 50, 56) },
        { type: 'line_D',  points: linePoints(78, T, 78, B) }
      ]
    },
    {
      char: 'N', letter: 'N', caseType: 'upper', zone: 'tall',
      koreanHint: KOREAN_PRON.N, speech: 'N',
      strokes: [
        { type: 'line_D',  points: linePoints(28, T, 28, B) },
        { type: 'line_DR', points: linePoints(28, T, 72, B) },
        { type: 'line_D',  points: linePoints(72, T, 72, B) }
      ]
    },
    {
      char: 'O', letter: 'O', caseType: 'upper', zone: 'tall',
      koreanHint: KOREAN_PRON.O, speech: 'O',
      strokes: [
        { type: 'circle_CCW', points: arcPoints(50, 44, 24, 28, -90, -450, 24) }
      ]
    },
    {
      char: 'P', letter: 'P', caseType: 'upper', zone: 'tall',
      koreanHint: KOREAN_PRON.P, speech: 'P',
      strokes: [
        { type: 'line_D',       points: linePoints(30, T, 30, B) },
        { type: 'arc_CW_right', points: [[30, T]].concat(arcPoints(48, 31, 22, 15, -90, 90, 14), [[30, 46]]) }
      ]
    },
    {
      char: 'Q', letter: 'Q', caseType: 'upper', zone: 'tall',
      koreanHint: KOREAN_PRON.Q, speech: 'Q',
      strokes: [
        { type: 'circle_CCW', points: arcPoints(48, 44, 23, 28, -90, -450, 24) },
        { type: 'line_DR',    points: linePoints(54, 56, 76, 75) }
      ]
    },
    {
      char: 'R', letter: 'R', caseType: 'upper', zone: 'tall',
      koreanHint: KOREAN_PRON.R, speech: 'R',
      strokes: [
        { type: 'line_D',       points: linePoints(30, T, 30, B) },
        { type: 'arc_CW_right', points: [[30, T]].concat(arcPoints(48, 31, 21, 15, -90, 90, 14), [[30, 46]]) },
        { type: 'line_DR',      points: linePoints(48, 46, 70, B) }
      ]
    },
    {
      char: 'S', letter: 'S', caseType: 'upper', zone: 'tall',
      koreanHint: KOREAN_PRON.S, speech: 'S',
      strokes: [
        { type: 'curve_S', points: buildSCurve(T, B, 50, 21) }
      ]
    },
    {
      char: 'T', letter: 'T', caseType: 'upper', zone: 'tall',
      koreanHint: KOREAN_PRON.T, speech: 'T',
      strokes: [
        { type: 'line_R', points: linePoints(24, T, 76, T) },
        { type: 'line_D', points: linePoints(50, T, 50, B) }
      ]
    },
    {
      char: 'U', letter: 'U', caseType: 'upper', zone: 'tall',
      koreanHint: KOREAN_PRON.U, speech: 'U',
      strokes: [
        { type: 'curve_U', points: buildUCurve(28, 72, T, B) }
      ]
    },
    {
      char: 'V', letter: 'V', caseType: 'upper', zone: 'tall',
      koreanHint: KOREAN_PRON.V, speech: 'V',
      strokes: [
        { type: 'line_DR', points: linePoints(26, T, 50, B) },
        { type: 'line_DL', points: linePoints(74, T, 50, B) }
      ]
    },
    {
      char: 'W', letter: 'W', caseType: 'upper', zone: 'tall',
      koreanHint: KOREAN_PRON.W, speech: 'W',
      strokes: [
        { type: 'line_DR', points: linePoints(18, T, 34, B) },
        { type: 'line_DL', points: linePoints(50, 34, 34, B) },
        { type: 'line_DR', points: linePoints(50, 34, 66, B) },
        { type: 'line_DL', points: linePoints(82, T, 66, B) }
      ]
    },
    {
      char: 'X', letter: 'X', caseType: 'upper', zone: 'tall',
      koreanHint: KOREAN_PRON.X, speech: 'X',
      strokes: [
        { type: 'line_DR', points: linePoints(28, T, 72, B) },
        { type: 'line_DL', points: linePoints(72, T, 28, B) }
      ]
    },
    {
      char: 'Y', letter: 'Y', caseType: 'upper', zone: 'tall',
      koreanHint: KOREAN_PRON.Y, speech: 'Y',
      strokes: [
        { type: 'line_DR', points: linePoints(26, T, 50, 44) },
        { type: 'line_DL', points: linePoints(74, T, 50, 44) },
        { type: 'line_D',  points: linePoints(50, 44, 50, B) }
      ]
    },
    {
      char: 'Z', letter: 'Z', caseType: 'upper', zone: 'tall',
      koreanHint: KOREAN_PRON.Z, speech: 'Z',
      strokes: [
        { type: 'zigzag_Z', points: [[26, T], [74, T], [26, B], [74, B]] }
      ]
    }
  ];

  // =========================================================
  // 2. 소문자 26자 (a~z) — 4선 정확한 세로 영역(zone) 정의
  //    tall: b,d,f,h,k,l,t (16~72)
  //    mid: a,c,e,m,n,o,r,s,u,v,w,x,z (42~72) / mid_dot: i
  //    descender: g,p,q,y (42~90) / descender_dot: j
  // =========================================================
  var LOWERCASE = [
    {
      char: 'a', letter: 'A', caseType: 'lower', zone: 'mid',
      koreanHint: KOREAN_PRON.A, speech: 'a',
      strokes: [
        { type: 'circle_CCW', points: arcPoints(46, 57, 15, 15, -40, -400, 20) },
        { type: 'line_D',     points: linePoints(62, M, 62, B) }
      ]
    },
    {
      char: 'b', letter: 'B', caseType: 'lower', zone: 'tall',
      koreanHint: KOREAN_PRON.B, speech: 'b',
      strokes: [
        { type: 'line_D',       points: linePoints(34, T, 34, B) },
        { type: 'arc_CW_right', points: [[34, 48]].concat(arcPoints(50, 57, 16, 15, -130, 130, 16), [[34, 66]]) }
      ]
    },
    {
      char: 'c', letter: 'C', caseType: 'lower', zone: 'mid',
      koreanHint: KOREAN_PRON.C, speech: 'c',
      strokes: [
        { type: 'arc_CCW_C', points: arcPoints(52, 57, 16, 15, -40, -320, 18) }
      ]
    },
    {
      char: 'd', letter: 'D', caseType: 'lower', zone: 'tall',
      koreanHint: KOREAN_PRON.D, speech: 'd',
      strokes: [
        { type: 'circle_CCW', points: arcPoints(48, 57, 16, 15, -40, -400, 20) },
        { type: 'line_D',     points: linePoints(64, T, 64, B) }
      ]
    },
    {
      char: 'e', letter: 'E', caseType: 'lower', zone: 'mid',
      koreanHint: KOREAN_PRON.E, speech: 'e',
      strokes: [
        { type: 'curve_e', points: buildLowerE(50, M, B, 17) }
      ]
    },
    {
      char: 'f', letter: 'F', caseType: 'lower', zone: 'tall',
      koreanHint: KOREAN_PRON.F, speech: 'f',
      strokes: [
        { type: 'hook_UL_D', points: buildFStem(46, T, B, 20) },
        { type: 'line_R',    points: linePoints(34, M, 62, M) }
      ]
    },
    {
      char: 'g', letter: 'G', caseType: 'lower', zone: 'descender',
      koreanHint: KOREAN_PRON.G, speech: 'g',
      strokes: [
        { type: 'circle_CCW', points: arcPoints(46, 57, 15, 15, -40, -400, 20) },
        { type: 'hook_DL',    points: buildLowerGStem(62, M, D, 24) }
      ]
    },
    {
      char: 'h', letter: 'H', caseType: 'lower', zone: 'tall',
      koreanHint: KOREAN_PRON.H, speech: 'h',
      strokes: [
        { type: 'line_D',     points: linePoints(34, T, 34, B) },
        { type: 'hump_right', points: buildHump(34, 52, 64, M, B) }
      ]
    },
    {
      char: 'i', letter: 'I', caseType: 'lower', zone: 'mid_dot',
      koreanHint: KOREAN_PRON.I, speech: 'i',
      strokes: [
        { type: 'line_D', points: linePoints(50, M, 50, B) },
        { type: 'dot',    points: [[50, 28], [50, 30]] }
      ]
    },
    {
      char: 'j', letter: 'J', caseType: 'lower', zone: 'descender_dot',
      koreanHint: KOREAN_PRON.J, speech: 'j',
      strokes: [
        { type: 'hook_DL', points: buildHookDownLeft(54, M, D, 20) },
        { type: 'dot',     points: [[54, 28], [54, 30]] }
      ]
    },
    {
      char: 'k', letter: 'K', caseType: 'lower', zone: 'tall',
      koreanHint: KOREAN_PRON.K, speech: 'k',
      strokes: [
        { type: 'line_D',  points: linePoints(34, T, 34, B) },
        { type: 'line_DL', points: linePoints(64, M, 36, 58) },
        { type: 'line_DR', points: linePoints(44, 54, 66, B) }
      ]
    },
    {
      char: 'l', letter: 'L', caseType: 'lower', zone: 'tall',
      koreanHint: KOREAN_PRON.L, speech: 'l',
      strokes: [
        { type: 'line_D', points: linePoints(50, T, 50, B) }
      ]
    },
    {
      char: 'm', letter: 'M', caseType: 'lower', zone: 'mid',
      koreanHint: KOREAN_PRON.M, speech: 'm',
      strokes: [
        { type: 'line_D',        points: linePoints(22, M, 22, B) },
        { type: 'double_hump_R', points: buildDoubleHump(22, 50, 78, M, B) }
      ]
    },
    {
      char: 'n', letter: 'N', caseType: 'lower', zone: 'mid',
      koreanHint: KOREAN_PRON.N, speech: 'n',
      strokes: [
        { type: 'line_D',     points: linePoints(34, M, 34, B) },
        { type: 'hump_right', points: buildHump(34, 50, 66, M, B) }
      ]
    },
    {
      char: 'o', letter: 'O', caseType: 'lower', zone: 'mid',
      koreanHint: KOREAN_PRON.O, speech: 'o',
      strokes: [
        { type: 'circle_CCW', points: arcPoints(50, 57, 16, 15, -90, -450, 22) }
      ]
    },
    {
      char: 'p', letter: 'P', caseType: 'lower', zone: 'descender',
      koreanHint: KOREAN_PRON.P, speech: 'p',
      strokes: [
        { type: 'line_D',       points: linePoints(34, M, 34, D) },
        { type: 'arc_CW_right', points: [[34, 48]].concat(arcPoints(50, 57, 16, 15, -130, 130, 16), [[34, 66]]) }
      ]
    },
    {
      char: 'q', letter: 'Q', caseType: 'lower', zone: 'descender',
      koreanHint: KOREAN_PRON.Q, speech: 'q',
      strokes: [
        { type: 'circle_CCW', points: arcPoints(48, 57, 16, 15, -40, -400, 20) },
        { type: 'line_D',     points: linePoints(64, M, 64, D) }
      ]
    },
    {
      char: 'r', letter: 'R', caseType: 'lower', zone: 'mid',
      koreanHint: KOREAN_PRON.R, speech: 'r',
      strokes: [
        { type: 'line_D',     points: linePoints(38, M, 38, B) },
        { type: 'arc_R_short', points: [[38, 52]].concat(arcPoints(52, 50, 14, 8, 180, -25, 10)) }
      ]
    },
    {
      char: 's', letter: 'S', caseType: 'lower', zone: 'mid',
      koreanHint: KOREAN_PRON.S, speech: 's',
      strokes: [
        { type: 'curve_S', points: buildSCurve(M, B, 50, 15) }
      ]
    },
    {
      char: 't', letter: 'T', caseType: 'lower', zone: 'tall',
      koreanHint: KOREAN_PRON.T, speech: 't',
      strokes: [
        { type: 'line_D', points: linePoints(48, 22, 48, B) },
        { type: 'line_R', points: linePoints(34, M, 64, M) }
      ]
    },
    {
      char: 'u', letter: 'U', caseType: 'lower', zone: 'mid',
      koreanHint: KOREAN_PRON.U, speech: 'u',
      strokes: [
        { type: 'curve_U', points: buildUCurve(34, 64, M, B) },
        { type: 'line_D',  points: linePoints(64, M, 64, B) }
      ]
    },
    {
      char: 'v', letter: 'V', caseType: 'lower', zone: 'mid',
      koreanHint: KOREAN_PRON.V, speech: 'v',
      strokes: [
        { type: 'line_DR', points: linePoints(34, M, 50, B) },
        { type: 'line_DL', points: linePoints(66, M, 50, B) }
      ]
    },
    {
      char: 'w', letter: 'W', caseType: 'lower', zone: 'mid',
      koreanHint: KOREAN_PRON.W, speech: 'w',
      strokes: [
        { type: 'line_DR', points: linePoints(22, M, 36, B) },
        { type: 'line_DL', points: linePoints(50, M + 4, 36, B) },
        { type: 'line_DR', points: linePoints(50, M + 4, 64, B) },
        { type: 'line_DL', points: linePoints(78, M, 64, B) }
      ]
    },
    {
      char: 'x', letter: 'X', caseType: 'lower', zone: 'mid',
      koreanHint: KOREAN_PRON.X, speech: 'x',
      strokes: [
        { type: 'line_DR', points: linePoints(34, M, 66, B) },
        { type: 'line_DL', points: linePoints(66, M, 34, B) }
      ]
    },
    {
      char: 'y', letter: 'Y', caseType: 'lower', zone: 'descender',
      koreanHint: KOREAN_PRON.Y, speech: 'y',
      strokes: [
        { type: 'line_DR', points: linePoints(34, M, 50, B) },
        { type: 'line_DL', points: linePoints(66, M, 36, D) }
      ]
    },
    {
      char: 'z', letter: 'Z', caseType: 'lower', zone: 'mid',
      koreanHint: KOREAN_PRON.Z, speech: 'z',
      strokes: [
        { type: 'zigzag_Z', points: [[34, M], [66, M], [34, B], [66, B]] }
      ]
    }
  ];

  // =========================================================
  // 3. 짝꿍(Aa~Zz) 동적 합성 & 커리큘럼 단원 정의
  // =========================================================
  function mapStrokesX(strokes, xOffset, xScale) {
    return strokes.map(function (st) {
      return {
        type: st.type,
        points: st.points.map(function (p) {
          return [round1(xOffset + (p[0] / 100) * xScale), p[1]];
        })
      };
    });
  }

  function composePairItem(letterIndex) {
    var upper = UPPERCASE[letterIndex];
    var lower = LOWERCASE[letterIndex];
    var leftStrokes = mapStrokesX(upper.strokes, 6, 40);   // x: 6 ~ 46
    var rightStrokes = mapStrokesX(lower.strokes, 54, 40); // x: 54 ~ 94
    return {
      char: upper.char + lower.char,
      letter: upper.letter,
      caseType: 'pair',
      zone: lower.zone,
      koreanHint: upper.koreanHint,
      speech: upper.char,
      upper: upper,
      lower: lower,
      letterIndex: letterIndex,
      strokes: leftStrokes.concat(rightStrokes)
    };
  }

  var PAIRS = [];
  for (var idx = 0; idx < 26; idx++) {
    PAIRS.push(composePairItem(idx));
  }

  var UNIT_SLICES = [
    { unitIndex: 0, start: 0,  end: 7,  upperLabel: 'A~G', lowerLabel: 'a~g', pairLabel: 'Aa~Gg' },
    { unitIndex: 1, start: 7,  end: 14, upperLabel: 'H~N', lowerLabel: 'h~n', pairLabel: 'Hh~Nn' },
    { unitIndex: 2, start: 14, end: 20, upperLabel: 'O~T', lowerLabel: 'o~t', pairLabel: 'Oo~Tt' },
    { unitIndex: 3, start: 20, end: 26, upperLabel: 'U~Z', lowerLabel: 'u~z', pairLabel: 'Uu~Zz' }
  ];

  function getCourseMeta(courseType, unitIndex) {
    var isAll = unitIndex === 'all' || unitIndex === -1;
    if (courseType === 'upper') {
      if (isAll) {
        return {
          courseType: 'upper',
          unitIndex: -1,
          key: 'upper_all',
          title: '1교시 · 대문자 A~Z 26자 한 번에 쓰기',
          shortLabel: '1교시 대문자 전체',
          caseBadge: '큰 글자 대문자 쓰기',
          items: UPPERCASE.slice()
        };
      }
      var uSlice = UNIT_SLICES[unitIndex] || UNIT_SLICES[0];
      return {
        courseType: 'upper',
        unitIndex: uSlice.unitIndex,
        key: 'upper_' + uSlice.unitIndex,
        title: '1교시 ' + (uSlice.unitIndex + 1) + '단원 · 큰 글자 ' + uSlice.upperLabel,
        shortLabel: '1교시 대문자 ' + uSlice.upperLabel,
        caseBadge: '큰 글자 대문자 쓰기',
        items: UPPERCASE.slice(uSlice.start, uSlice.end)
      };
    }

    if (courseType === 'lower') {
      if (isAll) {
        return {
          courseType: 'lower',
          unitIndex: -1,
          key: 'lower_all',
          title: '2교시 · 소문자 a~z 26자 한 번에 쓰기',
          shortLabel: '2교시 소문자 전체',
          caseBadge: '작은 글자 소문자 쓰기',
          items: LOWERCASE.slice()
        };
      }
      var lSlice = UNIT_SLICES[unitIndex] || UNIT_SLICES[0];
      return {
        courseType: 'lower',
        unitIndex: lSlice.unitIndex,
        key: 'lower_' + lSlice.unitIndex,
        title: '2교시 ' + (lSlice.unitIndex + 1) + '단원 · 작은 글자 ' + lSlice.lowerLabel,
        shortLabel: '2교시 소문자 ' + lSlice.lowerLabel,
        caseBadge: '작은 글자 소문자 쓰기',
        items: LOWERCASE.slice(lSlice.start, lSlice.end)
      };
    }

    var pSlice = UNIT_SLICES[typeof unitIndex === 'number' && unitIndex >= 0 ? unitIndex : 0] || UNIT_SLICES[0];
    return {
      courseType: 'pair',
      unitIndex: pSlice.unitIndex,
      key: 'pair_' + pSlice.unitIndex,
      title: '3교시 ' + (pSlice.unitIndex + 1) + '단원 · 짝꿍 ' + pSlice.pairLabel,
      shortLabel: '3교시 짝꿍 ' + pSlice.pairLabel,
      caseBadge: '대·소문자 짝꿍 쓰기',
      items: PAIRS.slice(pSlice.start, pSlice.end)
    };
  }

  // =========================================================
  // 4. 다정한 엄마 구어체 보이스 사전 (기계식 문구 0건)
  // =========================================================
  var MOM_VOICES = {
    coverOpen: [
      '자, 이제 영어 받아쓰기 좀 해볼까? 줄 맞춰서 천천히 써보자.'
    ],
    voiceTest: [
      '안녕 우리 아가! 엄마가 영어 알파벳 소리 들려줄 테니까 네 줄 공책에 천천히 써보자.'
    ],
    unitIntro: {
      upper: '이번엔 큰 글자 대문자야. 잘 들어봐.',
      lower: '이번엔 작은 글자 소문자야. 줄 잘 맞춰서 써봐.',
      pair:  '이번엔 큰 글자랑 작은 글자를 나란히 써보자. 잘 들어봐.'
    },
    writingReady: {
      upper: [
        '큰 글자 대문자야! 윗선부터 빨간 기준선까지 반듯하게 써봐.',
        '소리 잘 듣고, 큰 글자 대문자를 큼직하게 써보자.'
      ],
      lower: [
        '작은 글자 소문자야! 가운데 점선과 빨간 기준선을 잘 보고 써봐.',
        '소리 잘 듣고, 네 줄에 맞춰서 예쁘게 써보자.'
      ],
      pair: [
        '왼쪽엔 큰 글자, 오른쪽엔 작은 글자를 나란히 써보자!',
        '소리 잘 듣고, 대문자랑 소문자 짝꿍을 나란히 써봐.'
      ]
    },
    perfect: [
      '아이구 잘했네!',
      '아이고 이뻐라!',
      '어이구, 우리 아가 영어 글씨도 반듯하게 참 잘 쓰네!',
      '맞았어! 참 잘했네.',
      '아이고 기특해라!',
      '줄까지 딱 맞춰서 아주 예쁘게 썼어! 획순도 정확해.'
    ],
    orderStroke: [
      '글자는 맞았는데, 위에서 아래로 먼저 그어야 글씨가 더 예뻐져. 화살표 봐봐.',
      '글자는 잘 썼어! 빨간 화살표 순서대로 쓰면 훨씬 반듯해져.'
    ],
    orderDescender: [
      '잘 썼어! 근데 소문자 꼬리가 빨간 기준선 아래로 살짝 내려오면 더 반듯해. 빨간 줄에 맞춰 쓰면 더 예뻐요.'
    ],
    orderLine: [
      '글자는 잘 썼는데, 빨간 줄에 맞춰 쓰면 더 예뻐요. 화살표 위치 한번 봐봐.'
    ],
    orderDot: [
      '글자는 잘 썼어! 세로 몸통을 먼저 긋고 위쪽 점을 마지막에 콕 찍으면 더 예뻐져.'
    ],
    wrong: [
      '괜찮아, 처음엔 다 헷갈리는 거야. 소리 다시 들어보고 연한 선 따라서 한번 써보자.'
    ],
    traceSuccess: [
      '어이구 잘 따라 썼네! 이제 다음 알파벳도 써보자.',
      '그렇지! 그렇게 줄 맞춰 쓰면 금방 예뻐져.'
    ],
    traceRetry: [
      '조금만 더 천천히, 연한 선이랑 빨간 기준선 따라서 한 번 더 써보자!'
    ],
    finishUnit: [
      '우와, 끝까지 다 썼네! 우리 아가 정말 기특하다. 다음 칸도 이어서 해볼까?'
    ]
  };

  function pickRandom(arr) {
    if (!arr || arr.length === 0) return '';
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function findItemByChar(ch) {
    for (var i = 0; i < UPPERCASE.length; i++) {
      if (UPPERCASE[i].char === ch) return UPPERCASE[i];
    }
    for (var j = 0; j < LOWERCASE.length; j++) {
      if (LOWERCASE[j].char === ch) return LOWERCASE[j];
    }
    for (var k = 0; k < PAIRS.length; k++) {
      if (PAIRS[k].char === ch) return PAIRS[k];
    }
    return null;
  }

  var AlphabetData = {
    FOUR_LINES: FOUR_LINES,
    KOREAN_PRON: KOREAN_PRON,
    UPPERCASE: UPPERCASE,
    LOWERCASE: LOWERCASE,
    PAIRS: PAIRS,
    UNIT_SLICES: UNIT_SLICES,
    MOM_VOICES: MOM_VOICES,
    pickRandom: pickRandom,
    composePairItem: composePairItem,
    getCourseMeta: getCourseMeta,
    findItemByChar: findItemByChar
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AlphabetData;
  } else {
    root.AlphabetData = AlphabetData;
  }
})(typeof window !== 'undefined' ? window : globalThis);
