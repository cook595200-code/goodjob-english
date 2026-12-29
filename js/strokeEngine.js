/**
 * 참 잘했어요 영어 — 알파벳 표준 Manuscript 필순 로컬 벡터 채점 엔진 & 4선 가이드 렌더러
 * - 대문자 26자 + 소문자 26자 + 짝꿍 26쌍 = 78종 채점
 * - b↔d / p↔q 거울 혼동 차단, i/j 점 순서 검증, 소문자 4선 줄 위치 검사, 손글씨 유연성 보정
 * 순수 Vanilla JS / 외부 의존성 없음
 */
(function (root) {
  'use strict';

  var AlphabetData = root.AlphabetData;
  if (!AlphabetData && typeof require === 'function') {
    AlphabetData = require('./alphabetData.js');
  }

  var CIRCLED_NUMS = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩'];
  var LINES = AlphabetData ? AlphabetData.FOUR_LINES : { TOP: 16, MID: 42, BASE: 72, DESC: 90 };

  function pickMom(list) {
    return AlphabetData && AlphabetData.pickRandom ? AlphabetData.pickRandom(list) : list[0];
  }

  // =========================================================
  // 1. 기하 유틸리티 & 4선 좌표 / 비례 정규화
  // =========================================================
  function dist(a, b) {
    var dx = b.x - a.x;
    var dy = b.y - a.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function toPointObj(pt) {
    if (Array.isArray(pt)) return { x: pt[0], y: pt[1] };
    return { x: pt.x, y: pt.y, t: pt.t || 0 };
  }

  function extractPoints(stroke) {
    var raw = Array.isArray(stroke) ? stroke : (stroke && stroke.points ? stroke.points : []);
    return raw.map(toPointObj);
  }

  function strokeLength(pts) {
    var len = 0;
    for (var i = 1; i < pts.length; i++) len += dist(pts[i - 1], pts[i]);
    return len;
  }

  function resamplePoints(pts, count) {
    var n = count || 32;
    if (!pts || pts.length === 0) return [];
    if (pts.length === 1) {
      var single = [];
      for (var k = 0; k < n; k++) single.push({ x: pts[0].x, y: pts[0].y });
      return single;
    }
    var totalLen = strokeLength(pts);
    if (totalLen < 1e-6) {
      var flat = [];
      for (var f = 0; f < n; f++) flat.push({ x: pts[0].x, y: pts[0].y });
      return flat;
    }
    var step = totalLen / (n - 1);
    var res = [{ x: pts[0].x, y: pts[0].y }];
    var accum = 0;
    var src = pts.slice();
    var i = 1;
    while (i < src.length) {
      var d = dist(src[i - 1], src[i]);
      if (accum + d >= step) {
        var t = (step - accum) / d;
        var np = {
          x: src[i - 1].x + t * (src[i].x - src[i - 1].x),
          y: src[i - 1].y + t * (src[i].y - src[i - 1].y)
        };
        res.push(np);
        src.splice(i, 0, np);
        accum = 0;
        i++;
      } else {
        accum += d;
        i++;
      }
    }
    while (res.length < n) {
      var last = pts[pts.length - 1];
      res.push({ x: last.x, y: last.y });
    }
    return res.slice(0, n);
  }

  function getBoundingBox(strokesPts) {
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (var s = 0; s < strokesPts.length; s++) {
      var pts = strokesPts[s];
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i];
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
    }
    if (!isFinite(minX)) {
      return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0, cx: 0, cy: 0 };
    }
    var w = maxX - minX;
    var h = maxY - minY;
    return {
      minX: minX,
      minY: minY,
      maxX: maxX,
      maxY: maxY,
      width: w,
      height: h,
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2
    };
  }

  function toPercentStrokes(cleanedStrokes, canvasSize) {
    var strokesPts = cleanedStrokes.map(extractPoints).filter(function (pts) {
      return pts.length > 0;
    });
    if (strokesPts.length === 0) return { strokes: [], hasFourLineCoord: false };

    if (canvasSize && canvasSize > 0) {
      return {
        hasFourLineCoord: true,
        strokes: strokesPts.map(function (pts) {
          return pts.map(function (p) {
            return { x: (p.x / canvasSize) * 100, y: (p.y / canvasSize) * 100 };
          });
        })
      };
    }

    var rawBox = getBoundingBox(strokesPts);
    if (rawBox.minX >= -5 && rawBox.minY >= -5 && rawBox.maxX <= 105 && rawBox.maxY <= 105) {
      return { hasFourLineCoord: true, strokes: strokesPts };
    }
    return { hasFourLineCoord: false, strokes: strokesPts };
  }

  function normalizeStrokes(rawStrokes) {
    var strokesPts = rawStrokes.map(extractPoints).filter(function (pts) {
      return pts.length > 0;
    });
    if (strokesPts.length === 0) {
      return { strokes: [], bbox: getBoundingBox([]), rawBbox: getBoundingBox([]) };
    }
    var rawBbox = getBoundingBox(strokesPts);
    var maxDim = Math.max(rawBbox.width, rawBbox.height, 1);
    var scale = 80 / maxDim;
    var offsetX = 50 - (rawBbox.width * scale) / 2;
    var offsetY = 50 - (rawBbox.height * scale) / 2;

    var normalized = strokesPts.map(function (pts) {
      var mapped = pts.map(function (p) {
        return {
          x: (p.x - rawBbox.minX) * scale + offsetX,
          y: (p.y - rawBbox.minY) * scale + offsetY
        };
      });
      return resamplePoints(mapped, 32);
    });

    return {
      strokes: normalized,
      bbox: getBoundingBox(normalized),
      rawBbox: rawBbox
    };
  }

  function angleDeg(from, to) {
    return (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
  }

  function normalizeAngleDiff(deg) {
    var d = deg;
    while (d > 180) d -= 360;
    while (d < -180) d += 360;
    return d;
  }

  function angleInRange(deg, center, tolerance) {
    return Math.abs(normalizeAngleDiff(deg - center)) <= tolerance;
  }

  function perpDistanceToLine(pt, lineStart, lineEnd) {
    var dx = lineEnd.x - lineStart.x;
    var dy = lineEnd.y - lineStart.y;
    var lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-6) return dist(pt, lineStart);
    var num = Math.abs(dy * pt.x - dx * pt.y + lineEnd.x * lineStart.y - lineEnd.y * lineStart.x);
    return num / Math.sqrt(lenSq);
  }

  function computeSweep(pts, cx, cy) {
    var sweepDeg = 0;
    var prevA = Math.atan2(pts[0].y - cy, pts[0].x - cx);
    for (var k = 1; k < pts.length; k++) {
      var curA = Math.atan2(pts[k].y - cy, pts[k].x - cx);
      var diffRad = curA - prevA;
      while (diffRad > Math.PI) diffRad -= Math.PI * 2;
      while (diffRad < -Math.PI) diffRad += Math.PI * 2;
      sweepDeg += (diffRad * 180) / Math.PI;
      prevA = curA;
    }
    return sweepDeg;
  }

  // =========================================================
  // 2. 단일 획 기하 분석기
  // =========================================================
  function analyzeStroke(pts) {
    var n = pts.length;
    var start = pts[0];
    var end = pts[n - 1];
    var pathLen = strokeLength(pts);
    var chordLen = dist(start, end);
    var straightness = pathLen > 1e-4 ? chordLen / pathLen : 1;
    var overallAngle = angleDeg(start, end);
    var bbox = getBoundingBox([pts]);

    var sumX = 0, sumY = 0;
    for (var i = 0; i < n; i++) {
      sumX += pts[i].x;
      sumY += pts[i].y;
    }

    var bestCornerIdx = Math.floor(n / 2);
    var maxPerp = -1;
    var startIdx = Math.max(2, Math.floor(n * 0.15));
    var endIdx = Math.min(n - 3, Math.floor(n * 0.85));
    for (var c = startIdx; c <= endIdx; c++) {
      var pd = perpDistanceToLine(pts[c], start, end);
      if (pd > maxPerp) {
        maxPerp = pd;
        bestCornerIdx = c;
      }
    }

    var seg1Pts = pts.slice(0, bestCornerIdx + 1);
    var seg2Pts = pts.slice(bestCornerIdx);
    var seg1Len = strokeLength(seg1Pts);
    var seg2Len = strokeLength(seg2Pts);
    var seg1Chord = dist(seg1Pts[0], seg1Pts[seg1Pts.length - 1]);
    var seg2Chord = dist(seg2Pts[0], seg2Pts[seg2Pts.length - 1]);
    var seg1Angle = angleDeg(seg1Pts[0], seg1Pts[seg1Pts.length - 1]);
    var seg2Angle = angleDeg(seg2Pts[0], seg2Pts[seg2Pts.length - 1]);
    var turnAngle = Math.abs(normalizeAngleDiff(seg2Angle - seg1Angle));

    var cx = bbox.cx;
    var cy = bbox.cy;
    var sweepDeg = computeSweep(pts, cx, cy);
    var startRelAngle = (Math.atan2(start.y - cy, start.x - cx) * 180) / Math.PI;
    var maxSpan = Math.max(bbox.width, bbox.height, 1);

    // 반토막 회전 분석 (S자 등)
    var midIdx = Math.floor(n / 2);
    var firstHalf = pts.slice(0, midIdx + 1);
    var secondHalf = pts.slice(midIdx);
    var fhBox = getBoundingBox([firstHalf]);
    var shBox = getBoundingBox([secondHalf]);
    var sweepFirst = computeSweep(firstHalf, fhBox.cx, fhBox.cy);
    var sweepSecond = computeSweep(secondHalf, shBox.cx, shBox.cy);

    return {
      pts: pts,
      start: start,
      end: end,
      pathLen: pathLen,
      chordLen: chordLen,
      straightness: straightness,
      angle: overallAngle,
      bbox: bbox,
      meanX: sumX / n,
      meanY: sumY / n,
      corner: {
        idx: bestCornerIdx,
        pt: pts[bestCornerIdx],
        maxPerp: maxPerp,
        seg1Len: seg1Len,
        seg2Len: seg2Len,
        seg1Straight: seg1Len > 1e-4 ? seg1Chord / seg1Len : 1,
        seg2Straight: seg2Len > 1e-4 ? seg2Chord / seg2Len : 1,
        seg1Angle: seg1Angle,
        seg2Angle: seg2Angle,
        turnAngle: turnAngle
      },
      circle: {
        sweepDeg: sweepDeg,
        sweepFirst: sweepFirst,
        sweepSecond: sweepSecond,
        startRelAngle: startRelAngle,
        closeRatio: chordLen / maxSpan,
        aspect: maxSpan > 0 ? Math.min(bbox.width, bbox.height) / maxSpan : 0
      }
    };
  }

  // =========================================================
  // 3. 알파벳 획 타입 매칭
  // =========================================================
  function matchStrokeType(info, expectedType) {
    var cir = info.circle;
    switch (expectedType) {
      case 'line_D': {
        var dWidthOk = info.bbox.width <= Math.max(22, info.bbox.height * 0.45);
        if (info.straightness >= 0.78 && info.pathLen >= 10 && dWidthOk) {
          if (angleInRange(info.angle, 90, 34)) return { ok: true, shapeOk: true, orderIssue: null };
          if (angleInRange(info.angle, -90, 34)) {
            return { ok: false, shapeOk: true, orderIssue: '글자는 맞았는데, 위에서 아래로 먼저 그어야 글씨가 더 예뻐져. 화살표 봐봐.' };
          }
        }
        return { ok: false, shapeOk: false, orderIssue: null };
      }

      case 'line_R': {
        var rHeightOk = info.bbox.height <= Math.max(22, info.bbox.width * 0.48);
        if (info.straightness >= 0.78 && info.pathLen >= 8 && rHeightOk) {
          if (angleInRange(info.angle, 0, 34)) return { ok: true, shapeOk: true, orderIssue: null };
          if (angleInRange(info.angle, 180, 34)) {
            return { ok: false, shapeOk: true, orderIssue: '글자는 맞았는데, 가로선은 왼쪽에서 오른쪽으로 그어야 더 반듯해져. 화살표 봐봐.' };
          }
        }
        return { ok: false, shapeOk: false, orderIssue: null };
      }

      case 'line_DL': {
        if (info.straightness >= 0.70 && info.pathLen >= 14) {
          if (angleInRange(info.angle, 120, 42)) return { ok: true, shapeOk: true, orderIssue: null };
          if (angleInRange(info.angle, -60, 42)) {
            return { ok: false, shapeOk: true, orderIssue: '글자는 맞았는데, 위에서 아래로 내려 그어야 글씨가 더 예뻐져. 화살표 봐봐.' };
          }
        }
        return { ok: false, shapeOk: false, orderIssue: null };
      }

      case 'line_DR': {
        if (info.straightness >= 0.70 && info.pathLen >= 14) {
          if (angleInRange(info.angle, 60, 42)) return { ok: true, shapeOk: true, orderIssue: null };
          if (angleInRange(info.angle, -120, 42)) {
            return { ok: false, shapeOk: true, orderIssue: '글자는 맞았는데, 위에서 오른쪽 아래로 내려 그어야 더 반듯해져. 화살표 봐봐.' };
          }
        }
        return { ok: false, shapeOk: false, orderIssue: null };
      }

      case 'circle_CCW': {
        var absSweep = Math.abs(cir.sweepDeg);
        var isClosed = cir.closeRatio <= 0.72 || absSweep >= 290;
        var isRoundEnough = cir.aspect >= 0.30 && info.bbox.width >= 16 && info.bbox.height >= 16;
        if (absSweep >= 195 && isClosed && isRoundEnough) {
          if (cir.sweepDeg <= -195) return { ok: true, shapeOk: true, orderIssue: null };
          if (cir.sweepDeg >= 195) {
            return { ok: false, shapeOk: true, orderIssue: '글자는 맞았는데, 동그라미는 왼쪽으로 반시계 방향으로 돌리면 더 예뻐져. 화살표 봐봐.' };
          }
        }
        return { ok: false, shapeOk: false, orderIssue: null };
      }

      case 'arc_CCW_C': {
        var cAbs = Math.abs(cir.sweepDeg);
        var bulgesLeft = info.bbox.minX < Math.min(info.start.x, info.end.x) - 6;
        if (cAbs >= 135 && cAbs <= 345 && bulgesLeft && info.bbox.height >= 20) {
          if (cir.sweepDeg <= -135) return { ok: true, shapeOk: true, orderIssue: null };
          if (cir.sweepDeg >= 135) {
            return { ok: false, shapeOk: true, orderIssue: '글자는 맞았는데, 위에서 왼쪽으로 반시계 방향으로 둥글게 내려 그어봐. 화살표 봐봐.' };
          }
        }
        return { ok: false, shapeOk: false, orderIssue: null };
      }

      case 'arc_CW_right': {
        // 오른쪽으로 볼록한 반원/배 (B, D, P, R, b, p) — 반드시 오른쪽 불룩 + 시계방향
        var rAbs = Math.abs(cir.sweepDeg);
        var bulgesRight = info.bbox.maxX > Math.max(info.start.x, info.end.x) + 4 || info.meanX > (info.start.x + info.end.x) / 2 + 2;
        if (rAbs >= 95 && bulgesRight && info.bbox.width >= 12 && info.bbox.height >= 14) {
          if (cir.sweepDeg >= 95) return { ok: true, shapeOk: true, orderIssue: null };
          if (cir.sweepDeg <= -95) {
            return { ok: false, shapeOk: true, orderIssue: '글자는 맞았는데, 오른쪽 배는 위에서 오른쪽 시계 방향으로 둥글게 그리면 더 예뻐져. 화살표 봐봐.' };
          }
        }
        return { ok: false, shapeOk: false, orderIssue: null };
      }

      case 'curve_S': {
        var sVertical = info.bbox.height >= 28 && info.bbox.width >= 16;
        var sTurns = cir.sweepFirst <= -65 && cir.sweepSecond >= 65;
        var sRevTurns = cir.sweepFirst <= -65 || cir.sweepSecond >= 65;
        if (sVertical && sTurns && info.start.y < info.end.y - 10) {
          return { ok: true, shapeOk: true, orderIssue: null };
        }
        if (sVertical && sRevTurns && info.start.y > info.end.y + 10) {
          return { ok: false, shapeOk: true, orderIssue: '글자는 맞았는데, S는 위에서 시작해서 아래로 굽이쳐 내려가야 더 예뻐져.' };
        }
        return { ok: false, shapeOk: false, orderIssue: null };
      }

      case 'curve_U': {
        var dip = info.bbox.maxY - Math.max(info.start.y, info.end.y);
        if (info.bbox.width >= 20 && info.bbox.height >= 22 && dip >= 10 && info.straightness < 0.85) {
          if (info.start.x < info.end.x - 8 && cir.sweepDeg <= -60) {
            return { ok: true, shapeOk: true, orderIssue: null };
          }
          if (info.start.x > info.end.x + 8 && cir.sweepDeg >= 60) {
            return { ok: false, shapeOk: true, orderIssue: '글자는 맞았는데, U는 왼쪽 위에서 내려와 오른쪽 위로 올려 그어봐.' };
          }
        }
        return { ok: false, shapeOk: false, orderIssue: null };
      }

      case 'hook_DL': {
        // J, j, g: 위에서 내려와 아래에서 왼쪽으로 감기는 갈고리
        var goesDown = info.end.y > info.start.y + 15;
        var hooksLeft = info.end.x < info.start.x - 3 || info.bbox.minX < info.start.x - 8;
        if (goesDown && hooksLeft && info.bbox.height >= 26 && cir.sweepDeg >= 20) {
          return { ok: true, shapeOk: true, orderIssue: null };
        }
        if (info.start.y > info.end.y + 15 && info.bbox.height >= 26 && cir.sweepDeg <= -20) {
          return { ok: false, shapeOk: true, orderIssue: '글자는 맞았는데, 위에서 아래로 내려온 다음 왼쪽으로 갈고리를 그려봐.' };
        }
        return { ok: false, shapeOk: false, orderIssue: null };
      }

      case 'hook_UL_D': {
        // f: 위쪽 오른쪽에서 왼쪽으로 굽어 아래로 쭉 내려감
        var fDown = info.end.y > info.start.y + 24;
        var fTopHook = info.start.x > info.end.x + 2 && info.bbox.minY <= info.start.y + 8;
        if (fDown && fTopHook && info.bbox.height >= 36) {
          return { ok: true, shapeOk: true, orderIssue: null };
        }
        if (info.start.y > info.end.y + 24 && info.bbox.height >= 36) {
          return { ok: false, shapeOk: true, orderIssue: '글자는 맞았는데, f는 위쪽 둥근 고리부터 아래로 내려 그어야 더 예뻐져.' };
        }
        return { ok: false, shapeOk: false, orderIssue: null };
      }

      case 'hump_right': {
        // h, n: 왼쪽에서 시작해 위로 둥글게 넘어가 오른쪽 아래로
        var rightShift = info.end.x > info.start.x + 10;
        var archOk = info.bbox.minY <= info.start.y + 8 && info.end.y > info.bbox.minY + 14;
        if (rightShift && archOk && info.bbox.width >= 14) {
          return { ok: true, shapeOk: true, orderIssue: null };
        }
        if (info.start.x > info.end.x + 10 && info.bbox.width >= 14 && info.bbox.height >= 14) {
          return { ok: false, shapeOk: true, orderIssue: '글자는 맞았는데, 왼쪽에서 오른쪽으로 둥글게 넘어가며 써봐.' };
        }
        return { ok: false, shapeOk: false, orderIssue: null };
      }

      case 'double_hump_R': {
        // m: 왼쪽에서 오른쪽으로 아치 두 개
        if (info.end.x > info.start.x + 22 && info.bbox.width >= 28 && info.pathLen >= 55) {
          return { ok: true, shapeOk: true, orderIssue: null };
        }
        return { ok: false, shapeOk: false, orderIssue: null };
      }

      case 'arc_R_short': {
        // r의 짧은 오른쪽 어깨
        if (info.end.x > info.start.x + 5 && info.bbox.width >= 8) {
          return { ok: true, shapeOk: true, orderIssue: null };
        }
        return { ok: false, shapeOk: false, orderIssue: null };
      }

      case 'curve_e': {
        // e: 가운데 오른쪽으로 나가서 위로 반시계 한 바퀴 (초반 가로 막대 구간 제외하고 회전각 측정)
        var tailStart = Math.max(2, Math.floor(info.pts.length * 0.18));
        var tailPts = info.pts.slice(tailStart);
        var eSweep = computeSweep(tailPts, info.bbox.cx, info.bbox.cy);
        var goesRightFirst = info.pts[tailStart].x > info.start.x + 8;
        if (info.bbox.width >= 18 && info.bbox.height >= 18 && info.start.y > info.bbox.minY + 6) {
          if ((eSweep <= -165 && goesRightFirst) || cir.sweepDeg <= -165) {
            return { ok: true, shapeOk: true, orderIssue: null };
          }
          if (eSweep >= 165 || cir.sweepDeg >= 165) {
            return { ok: false, shapeOk: true, orderIssue: '글자는 맞았는데, e는 가운데서 오른쪽으로 나갔다가 왼쪽 위로 돌려 써봐.' };
          }
        }
        return { ok: false, shapeOk: false, orderIssue: null };
      }

      case 'zigzag_Z': {
        var zSpan = info.bbox.width >= 20 && info.bbox.height >= 20;
        var zRatio = info.chordLen > 1 ? info.pathLen / info.chordLen : 0;
        if (zSpan && zRatio >= 1.45 && info.start.x < info.bbox.cx && info.start.y < info.bbox.cy &&
            info.end.x > info.bbox.cx && info.end.y > info.bbox.cy) {
          return { ok: true, shapeOk: true, orderIssue: null };
        }
        return { ok: false, shapeOk: false, orderIssue: null };
      }

      case 'dot': {
        if (info.pathLen <= 28 && info.bbox.width <= 24 && info.bbox.height <= 24) {
          return { ok: true, shapeOk: true, orderIssue: null };
        }
        return { ok: false, shapeOk: false, orderIssue: null };
      }

      default:
        return { ok: false, shapeOk: false, orderIssue: null };
    }
  }

  // =========================================================
  // 4. 글자 구조 검증 (b↔d, p↔q 거울 혼동 엄격 차단 포함)
  // =========================================================
  function validateLetterStructure(spec, infos) {
    var ch = spec.char;
    switch (ch) {
      case 'A':
        return { ok: infos[0].end.x < infos[1].end.x - 10 && infos[2].meanY > infos[0].start.y + 10 };
      case 'B':
        return {
          ok: infos[1].meanX > infos[0].meanX + 4 &&
              infos[2].meanX > infos[0].meanX + 4 &&
              infos[1].meanY < infos[2].meanY - 8
        };
      case 'D':
        return { ok: infos[1].meanX > infos[0].meanX + 5 };
      case 'E':
        return {
          ok: infos[1].meanY < infos[2].meanY - 5 &&
              infos[2].meanY < infos[3].meanY - 5 &&
              infos[1].end.x > infos[0].meanX + 8
        };
      case 'F':
        return {
          ok: infos[1].meanY < infos[2].meanY - 5 &&
              infos[1].end.x > infos[0].meanX + 8
        };
      case 'G':
        return { ok: infos[1].end.x > infos[0].bbox.cx };
      case 'H':
        if (infos[0].meanX > infos[1].meanX + 6) {
          return { ok: false, orderIssue: '글자는 맞았는데, 왼쪽 세로선부터 먼저 내리고 오른쪽 세로선을 내려봐.' };
        }
        return { ok: infos[1].meanX - infos[0].meanX >= 10 };
      case 'I':
        return { ok: infos[1].meanY < infos[2].meanY - 12 };
      case 'J':
        return { ok: infos[1].meanY < infos[0].bbox.cy };
      case 'K':
        return { ok: infos[1].start.x > infos[0].meanX + 6 && infos[2].end.x > infos[0].meanX + 6 };
      case 'L':
        return { ok: infos[1].meanY > infos[0].bbox.cy && infos[1].end.x > infos[0].meanX + 8 };
      case 'M':
        return {
          ok: infos[0].meanX < infos[3].meanX - 18 &&
              infos[1].end.x > infos[0].meanX + 4 &&
              infos[2].end.x < infos[3].meanX - 4
        };
      case 'N':
        return { ok: infos[0].meanX < infos[2].meanX - 12 };
      case 'P':
        return { ok: infos[1].meanX > infos[0].meanX + 4 && infos[1].bbox.cy < infos[0].bbox.cy + 12 };
      case 'Q':
        return { ok: infos[1].end.x > infos[0].bbox.cx && infos[1].end.y > infos[0].bbox.cy };
      case 'R':
        return {
          ok: infos[1].meanX > infos[0].meanX + 4 &&
              infos[2].end.x > infos[0].meanX + 4 &&
              infos[1].bbox.cy < infos[2].end.y - 6
        };
      case 'T':
        return { ok: infos[0].meanY < infos[1].bbox.cy };
      case 'V':
      case 'v':
        return { ok: infos[0].start.x < infos[1].start.x - 10 };
      case 'W':
      case 'w':
        return { ok: infos[0].start.x < infos[3].start.x - 16 };
      case 'X':
      case 'x':
        return { ok: infos[0].start.x < infos[1].start.x - 8 };
      case 'Y':
        return { ok: infos[0].start.x < infos[1].start.x - 8 && infos[2].end.y > infos[0].end.y + 8 };

      // 소문자 거울 혼동 & 점 순서 엄격 검증
      case 'a':
        return { ok: infos[1].meanX > infos[0].bbox.cx + 4 };
      case 'b':
        // 세로획 왼쪽, 배 오른쪽(아래 절반)
        return {
          ok: infos[1].meanX > infos[0].meanX + 5 &&
              infos[1].bbox.cy > infos[0].bbox.minY + infos[0].bbox.height * 0.30
        };
      case 'd':
        // 원 왼쪽, 세로획 오른쪽
        return {
          ok: infos[1].meanX > infos[0].meanX + 5 &&
              infos[0].bbox.cy > infos[1].bbox.minY + infos[1].bbox.height * 0.30
        };
      case 'f':
        return { ok: infos[1].meanY > infos[0].bbox.minY + 8 && infos[1].meanY < infos[0].bbox.maxY - 8 };
      case 'g':
        return { ok: infos[1].start.x > infos[0].bbox.cx + 3 && infos[1].bbox.maxY > infos[0].bbox.maxY + 8 };
      case 'h':
        return { ok: infos[1].end.x > infos[0].meanX + 10 };
      case 'i':
      case 'j':
        return { ok: infos[1].meanY < infos[0].bbox.minY + 12 };
      case 'k':
        return { ok: infos[1].start.x > infos[0].meanX + 5 && infos[2].end.x > infos[0].meanX + 5 };
      case 'm':
      case 'n':
      case 'r':
        return { ok: infos[1].end.x > infos[0].meanX + 6 };
      case 'p':
        // 세로획 왼쪽, 배 오른쪽(위 절반)
        return {
          ok: infos[1].meanX > infos[0].meanX + 5 &&
              infos[1].bbox.cy < infos[0].bbox.maxY - infos[0].bbox.height * 0.20
        };
      case 'q':
        // 원 왼쪽, 세로획 오른쪽(위 절반에 원)
        return {
          ok: infos[1].meanX > infos[0].meanX + 5 &&
              infos[0].bbox.cy < infos[1].bbox.maxY - infos[1].bbox.height * 0.20
        };
      case 't':
        return { ok: infos[1].meanY > infos[0].bbox.minY + 4 && infos[1].meanY < infos[0].bbox.maxY - 8 };
      case 'u':
        return { ok: infos[1].meanX > infos[0].bbox.cx };
      case 'y':
        return { ok: infos[0].start.x < infos[1].start.x - 6 && infos[1].bbox.maxY > infos[0].bbox.maxY + 6 };
      default:
        return { ok: true };
    }
  }

  // 거울 혼동 전용 차단 가드: b↔d, p↔q 좌우가 반대면 절대 정답/순서 인정 금지
  function isMirrorMismatch(char, infos) {
    if (char !== 'b' && char !== 'd' && char !== 'p' && char !== 'q') return false;
    if (infos.length < 2) return false;
    // 가장 긴 세로획(stem)과 나머지(belly) 찾기
    var stemIdx = 0;
    var bestStemScore = -1;
    for (var i = 0; i < infos.length; i++) {
      var st = infos[i];
      var score = st.bbox.height * st.straightness;
      if (score > bestStemScore) {
        bestStemScore = score;
        stemIdx = i;
      }
    }
    var stem = infos[stemIdx];
    var belly = infos[stemIdx === 0 ? 1 : 0];
    if (!stem || !belly) return false;

    if (char === 'b' || char === 'p') {
      // 배는 반드시 세로획 오른쪽에 있어야 함
      if (belly.meanX <= stem.meanX + 2) return true;
    }
    if (char === 'd' || char === 'q') {
      // 배는 반드시 세로획 왼쪽에 있어야 함
      if (belly.meanX >= stem.meanX - 2) return true;
    }
    return false;
  }

  // =========================================================
  // 5. 손글씨 유연성 변형 허용 (I 1획, M/N/W 이어쓰기, L/J/V/E/B/K/R/Y 등)
  // =========================================================
  function checkFlexibleVariants(spec, infos, normResult) {
    var ch = spec.char;
    var n = infos.length;

    // 대문자 I: 1획 세로형 완벽 허용 / 3획 순서 변형(위가로-세로-아래가로) 허용
    if (ch === 'I') {
      if (n === 1) {
        var m = matchStrokeType(infos[0], 'line_D');
        if (m.ok) return { grade: 'perfect', score: 10, reason: pickMom(AlphabetData.MOM_VOICES.perfect) };
        if (m.shapeOk) return { grade: 'order', score: 7, reason: m.orderIssue };
      }
      if (n === 3) {
        var m0 = matchStrokeType(infos[0], 'line_R');
        var m1 = matchStrokeType(infos[1], 'line_D');
        var m2 = matchStrokeType(infos[2], 'line_R');
        if (m0.ok && m1.ok && m2.ok && infos[0].meanY < infos[2].meanY - 12) {
          return { grade: 'perfect', score: 10, reason: pickMom(AlphabetData.MOM_VOICES.perfect) };
        }
      }
    }

    // 대문자 J: 윗선 없는 1획형 허용
    if (ch === 'J' && n === 1) {
      var mj = matchStrokeType(infos[0], 'hook_DL');
      if (mj.ok) return { grade: 'perfect', score: 10, reason: pickMom(AlphabetData.MOM_VOICES.perfect) };
    }

    // 대문자 L: 1획 꺾어쓰기 허용
    if (ch === 'L' && n === 1) {
      var cL = infos[0].corner;
      if (angleInRange(cL.seg1Angle, 90, 35) && angleInRange(cL.seg2Angle, 0, 35) && cL.turnAngle >= 45) {
        return { grade: 'perfect', score: 10, reason: pickMom(AlphabetData.MOM_VOICES.perfect) };
      }
    }

    // V / v: 1획 이어쓰기 허용
    if ((ch === 'V' || ch === 'v') && n === 1) {
      var cV = infos[0].corner;
      if (angleInRange(cV.seg1Angle, 65, 38) && angleInRange(cV.seg2Angle, -65, 38) && infos[0].end.x > infos[0].start.x + 15) {
        return { grade: 'perfect', score: 10, reason: pickMom(AlphabetData.MOM_VOICES.perfect) };
      }
    }

    // M: 1획 이어쓰기 또는 2획(세로+지그재그) 또는 4획(세로-DR-UR-세로) 허용
    if (ch === 'M') {
      if (n === 4) {
        var mA = matchStrokeType(infos[0], 'line_D');
        var mB = matchStrokeType(infos[1], 'line_DR');
        var mC_up = angleInRange(infos[2].angle, -55, 40) && infos[2].straightness >= 0.7;
        var mD = matchStrokeType(infos[3], 'line_D');
        if (mA.ok && mB.ok && mC_up && mD.ok) {
          return { grade: 'perfect', score: 10, reason: pickMom(AlphabetData.MOM_VOICES.perfect) };
        }
      }
      if (n === 1 || n === 2) {
        var boxM = normResult.bbox;
        var totalLenM = infos.reduce(function (acc, st) { return acc + st.pathLen; }, 0);
        if (boxM.width >= 35 && boxM.height >= 35 && totalLenM >= 165) {
          var cmpM = compareAgainstCandidates(normResult.strokes, spec, AlphabetData.UPPERCASE);
          if (cmpM.targetSim >= 0.56 && cmpM.targetSim >= cmpM.bestOtherSim - 0.03) {
            return { grade: 'perfect', score: 10, reason: pickMom(AlphabetData.MOM_VOICES.perfect) };
          }
        }
      }
    }

    // N: 1획 이어쓰기 또는 2획(세로+대각&오른쪽세로) 허용
    if (ch === 'N' && (n === 1 || n === 2)) {
      var totalLenN = infos.reduce(function (acc, st) { return acc + st.pathLen; }, 0);
      if (normResult.bbox.width >= 26 && normResult.bbox.height >= 35 && totalLenN >= 120) {
        var cmpN = compareAgainstCandidates(normResult.strokes, spec, AlphabetData.UPPERCASE);
        if (cmpN.targetSim >= 0.56 && cmpN.targetSim >= cmpN.bestOtherSim - 0.03) {
          return { grade: 'perfect', score: 10, reason: pickMom(AlphabetData.MOM_VOICES.perfect) };
        }
      }
    }

    // W / w: 1획 이어쓰기 또는 2획(V+V) 또는 4획(DR-UR-DR-UR) 허용
    if (ch === 'W' || ch === 'w') {
      if (n === 4) {
        var w0 = matchStrokeType(infos[0], 'line_DR');
        var w1 = angleInRange(infos[1].angle, -60, 42) && infos[1].straightness >= 0.7;
        var w2 = matchStrokeType(infos[2], 'line_DR');
        var w3 = angleInRange(infos[3].angle, -60, 42) && infos[3].straightness >= 0.7;
        if (w0.ok && w1 && w2.ok && w3) {
          return { grade: 'perfect', score: 10, reason: pickMom(AlphabetData.MOM_VOICES.perfect) };
        }
      }
      if (n === 1 || n === 2) {
        var totalLenW = infos.reduce(function (acc, st) { return acc + st.pathLen; }, 0);
        if (normResult.bbox.width >= 35 && totalLenW >= 150) {
          var poolW = ch === 'W' ? AlphabetData.UPPERCASE : AlphabetData.LOWERCASE;
          var cmpW = compareAgainstCandidates(normResult.strokes, spec, poolW);
          if (cmpW.targetSim >= 0.55 && cmpW.targetSim >= cmpW.bestOtherSim - 0.03) {
            return { grade: 'perfect', score: 10, reason: pickMom(AlphabetData.MOM_VOICES.perfect) };
          }
        }
      }
    }

    // u: 1획형 허용
    if (ch === 'u' && n === 1) {
      var mu = matchStrokeType(infos[0], 'curve_U');
      if (mu.ok) return { grade: 'perfect', score: 10, reason: pickMom(AlphabetData.MOM_VOICES.perfect) };
    }

    // Y: 2획형(왼쪽 짧은 대각 + 오른쪽 긴 대각) 허용
    if (ch === 'Y' && n === 2) {
      var y0 = matchStrokeType(infos[0], 'line_DR');
      var y1 = matchStrokeType(infos[1], 'line_DL');
      if (y0.ok && y1.ok && infos[0].start.x < infos[1].start.x - 8 && infos[1].bbox.maxY > infos[0].bbox.maxY + 10) {
        return { grade: 'perfect', score: 10, reason: pickMom(AlphabetData.MOM_VOICES.perfect) };
      }
    }

    // B, E, K, R, G: 흔한 손글씨 변형은 형태 유사도가 높으면 친절한 △(7점) 또는 정답
    if ((ch === 'B' && n === 2) || (ch === 'E' && n === 3) || (ch === 'K' && n === 2) ||
        (ch === 'R' && n === 2) || (ch === 'G' && n === 1) || ((ch === 'Z' || ch === 'z') && n === 3)) {
      var poolFlex = spec.caseType === 'upper' ? AlphabetData.UPPERCASE : AlphabetData.LOWERCASE;
      var cmpF = compareAgainstCandidates(normResult.strokes, spec, poolFlex);
      if (cmpF.targetSim >= 0.58 && cmpF.targetSim >= cmpF.bestOtherSim - 0.03) {
        return { grade: 'order', score: 7, reason: pickMom(AlphabetData.MOM_VOICES.orderStroke) };
      }
    }

    // i, j: 점을 먼저 찍고 몸통을 나중에 쓴 경우 명시적 탐지 -> order(7점)
    if ((ch === 'i' || ch === 'j') && n === 2) {
      var firstDot = matchStrokeType(infos[0], 'dot');
      var secondBody = matchStrokeType(infos[1], ch === 'i' ? 'line_D' : 'hook_DL');
      if (firstDot.shapeOk && secondBody.shapeOk && infos[0].meanY < infos[1].bbox.minY + 12) {
        return { grade: 'order', score: 7, reason: pickMom(AlphabetData.MOM_VOICES.orderDot) };
      }
    }

    return null;
  }

  // =========================================================
  // 6. 순열 기반 획순 뒤바뀜 탐지 (2~4획)
  // =========================================================
  function getPermutations(n) {
    var result = [], used = [], cur = [];
    function dfs() {
      if (cur.length === n) { result.push(cur.slice()); return; }
      for (var i = 0; i < n; i++) {
        if (!used[i]) { used[i] = true; cur.push(i); dfs(); cur.pop(); used[i] = false; }
      }
    }
    dfs();
    return result;
  }

  function detectSwappedOrder(infos, spec) {
    var n = spec.strokes.length;
    if (infos.length !== n || n <= 1 || n > 4) return null;
    if (isMirrorMismatch(spec.char, infos)) return null;

    var perms = getPermutations(n);
    for (var p = 0; p < perms.length; p++) {
      var perm = perms[p];
      var isIdentity = true;
      for (var id = 0; id < n; id++) {
        if (perm[id] !== id) { isIdentity = false; break; }
      }
      if (isIdentity) continue;
      var reordered = perm.map(function (idx) { return infos[idx]; });
      var allShapeOk = true;
      for (var i = 0; i < n; i++) {
        if (!matchStrokeType(reordered[i], spec.strokes[i].type).shapeOk) { allShapeOk = false; break; }
      }
      if (!allShapeOk) continue;
      if (validateLetterStructure(spec, reordered).ok) {
        if (spec.char === 'i' || spec.char === 'j') {
          return pickMom(AlphabetData.MOM_VOICES.orderDot);
        }
        return pickMom(AlphabetData.MOM_VOICES.orderStroke);
      }
    }
    return null;
  }

  // =========================================================
  // 7. 24x24 소프트 비트맵 형태 유사도
  // =========================================================
  var GRID_SIZE = 24;

  function rasterizeSoft(strokesPts) {
    var grid = new Float32Array(GRID_SIZE * GRID_SIZE);
    for (var s = 0; s < strokesPts.length; s++) {
      var pts = strokesPts[s];
      for (var i = 0; i < pts.length; i++) {
        var ix = Math.round((pts[i].x / 100) * (GRID_SIZE - 1));
        var iy = Math.round((pts[i].y / 100) * (GRID_SIZE - 1));
        for (var dy = -2; dy <= 2; dy++) {
          for (var dx = -2; dx <= 2; dx++) {
            var nx = ix + dx, ny = iy + dy;
            if (nx >= 0 && nx < GRID_SIZE && ny >= 0 && ny < GRID_SIZE) {
              var d2 = dx * dx + dy * dy;
              var val = d2 === 0 ? 1.0 : d2 <= 1 ? 0.8 : d2 <= 2 ? 0.55 : d2 <= 4 ? 0.25 : 0.1;
              var idx = ny * GRID_SIZE + nx;
              if (val > grid[idx]) grid[idx] = val;
            }
          }
        }
      }
    }
    return grid;
  }

  function templateToNormalizedStrokes(templateStrokes) {
    return normalizeStrokes(templateStrokes.map(function (st) {
      return { points: st.points.map(toPointObj) };
    })).strokes;
  }

  function bitmapSimilarity(gridA, gridB) {
    var inter = 0, sumA = 0, sumB = 0;
    for (var i = 0; i < gridA.length; i++) {
      inter += Math.min(gridA[i], gridB[i]);
      sumA += gridA[i];
      sumB += gridB[i];
    }
    return (sumA + sumB) > 0 ? (2 * inter) / (sumA + sumB) : 0;
  }

  function compareAgainstCandidates(userNormStrokes, targetItem, candidateItems) {
    var userGrid = rasterizeSoft(userNormStrokes);
    var targetGrid = rasterizeSoft(templateToNormalizedStrokes(targetItem.strokes));
    var targetSim = bitmapSimilarity(userGrid, targetGrid);
    var bestOtherSim = 0;
    for (var i = 0; i < candidateItems.length; i++) {
      var cand = candidateItems[i];
      if (cand.char === targetItem.char) continue;
      var sim = bitmapSimilarity(userGrid, rasterizeSoft(templateToNormalizedStrokes(cand.strokes)));
      if (sim > bestOtherSim) bestOtherSim = sim;
    }
    return { targetSim: targetSim, bestOtherSim: bestOtherSim };
  }

  // =========================================================
  // 8. 소문자 4선 줄 위치 검사 (TOP=16, MID=42, BASE=72, DESC=90)
  // =========================================================
  function checkFourLineZone(pctStrokes, spec) {
    if (!pctStrokes || pctStrokes.length === 0) return { ok: true };
    if (spec.caseType !== 'lower') return { ok: true };

    var box = getBoundingBox(pctStrokes);
    var zone = spec.zone;

    if (zone === 'descender' || zone === 'descender_dot') {
      // g, j, p, q, y: 빨간 기준선(72) 아래로 꼬리가 충분히 내려가야 함
      if (box.maxY < LINES.BASE + 5) {
        return {
          ok: false,
          reason: pickMom(AlphabetData.MOM_VOICES.orderDescender)
        };
      }
      return { ok: true };
    }

    if (zone === 'tall') {
      // b, d, f, h, k, l, t: 가운데 점선(42) 위로 올라와야 하고 빨간 기준선(72) 근처에 안착
      if (box.minY > LINES.MID - 7 || box.maxY < LINES.BASE - 14 || box.maxY > LINES.BASE + 12) {
        return {
          ok: false,
          reason: '글자는 잘 썼는데, 키 큰 소문자는 윗선까지 올려서 빨간 줄에 맞춰 쓰면 더 예뻐요.'
        };
      }
      return { ok: true };
    }

    if (zone === 'mid') {
      // a, c, e, m, n, o, r, s, u, v, w, x, z: 가운데 점선(42) ~ 빨간 기준선(72) 사이
      if (box.minY < LINES.MID - 14 || box.maxY < LINES.BASE - 14 || box.maxY > LINES.BASE + 11) {
        return {
          ok: false,
          reason: '글자는 잘 썼는데, 가운데 점선과 빨간 줄에 맞춰 쓰면 더 예뻐요.'
        };
      }
      return { ok: true };
    }

    if (zone === 'mid_dot') {
      // i: 몸통이 가운데~빨간 기준선 사이
      var bodyPts = pctStrokes[0];
      for (var i = 1; i < pctStrokes.length; i++) {
        if (strokeLength(pctStrokes[i]) > strokeLength(bodyPts)) bodyPts = pctStrokes[i];
      }
      var bodyBox = getBoundingBox([bodyPts]);
      if (bodyBox.minY < LINES.MID - 14 || bodyBox.maxY < LINES.BASE - 14 || bodyBox.maxY > LINES.BASE + 11) {
        return {
          ok: false,
          reason: '글자는 잘 썼는데, 가운데 점선과 빨간 줄에 맞춰 쓰면 더 예뻐요.'
        };
      }
      return { ok: true };
    }

    return { ok: true };
  }

  // =========================================================
  // 9. 단일 알파벳(대문자 / 소문자) 채점기
  // =========================================================
  function evaluateSingleLetter(cleanedStrokes, spec, pctInfo) {
    var normResult = normalizeStrokes(cleanedStrokes);
    var strokes = normResult.strokes;
    var expectedCount = spec.strokes.length;

    if (strokes.length === 0) {
      return { grade: 'wrong', score: 0, reason: '칸 안에 알파벳을 천천히 써볼까?' };
    }

    var infos = strokes.map(analyzeStroke);

    // 0) 거울 혼동 (b↔d, p↔q) 선차단
    if (isMirrorMismatch(spec.char, infos)) {
      return { grade: 'wrong', score: 0, reason: pickMom(AlphabetData.MOM_VOICES.wrong) };
    }

    var baseResult = null;

    // 1) 표준 획수 정확 매칭
    if (strokes.length === expectedCount) {
      var allOk = true, allShapeOk = true, firstOrderIssue = null;
      for (var i = 0; i < expectedCount; i++) {
        var m = matchStrokeType(infos[i], spec.strokes[i].type);
        if (!m.ok) allOk = false;
        if (!m.shapeOk) allShapeOk = false;
        if (!m.ok && m.orderIssue && !firstOrderIssue) firstOrderIssue = m.orderIssue;
      }

      var structCheck = validateLetterStructure(spec, infos);

      if (allOk && structCheck.ok) {
        baseResult = { grade: 'perfect', score: 10, reason: pickMom(AlphabetData.MOM_VOICES.perfect) };
      } else {
        // 표준 획수 내에서 완벽 허용되는 유연 변형(예: 대문자 I 위가로-세로-아래가로, M/W 대각 방향 변형) 우선 검사
        var flexSameCount = checkFlexibleVariants(spec, infos, normResult);
        if (flexSameCount && flexSameCount.grade === 'perfect') {
          baseResult = flexSameCount;
        } else if (allShapeOk && structCheck.ok && firstOrderIssue) {
          baseResult = { grade: 'order', score: 7, reason: firstOrderIssue };
        } else if (allShapeOk && !structCheck.ok && structCheck.orderIssue) {
          baseResult = { grade: 'order', score: 7, reason: structCheck.orderIssue };
        } else {
          var swappedMsg = detectSwappedOrder(infos, spec);
          if (swappedMsg) {
            baseResult = { grade: 'order', score: 7, reason: swappedMsg };
          }
        }
      }
    }

    // 2) 손글씨 유연성 변형 체크
    if (!baseResult) {
      baseResult = checkFlexibleVariants(spec, infos, normResult);
    }

    // 3) 24x24 소프트 비트맵 형태 폴백 (거울 혼동 글자는 엄격 가드 통과 시만)
    if (!baseResult) {
      var diffCount = Math.abs(strokes.length - expectedCount);
      var allowDiff = expectedCount >= 3 ? 2 : 1;
      var candidates = spec.caseType === 'upper' ? AlphabetData.UPPERCASE : AlphabetData.LOWERCASE;
      if (diffCount <= allowDiff && !isMirrorMismatch(spec.char, infos)) {
        var cmp = compareAgainstCandidates(strokes, spec, candidates);
        if (cmp.targetSim >= 0.62 && cmp.targetSim >= cmp.bestOtherSim + 0.02) {
          baseResult = { grade: 'order', score: 7, reason: pickMom(AlphabetData.MOM_VOICES.orderStroke) };
        }
      }
    }

    if (!baseResult) {
      return { grade: 'wrong', score: 0, reason: pickMom(AlphabetData.MOM_VOICES.wrong) };
    }

    // 4) 소문자 4선 줄 위치 검사
    if (pctInfo && pctInfo.hasFourLineCoord && spec.caseType === 'lower') {
      var lineCheck = checkFourLineZone(pctInfo.strokes, spec);
      if (!lineCheck.ok) {
        return { grade: 'order', score: 7, reason: lineCheck.reason };
      }
    }

    return baseResult;
  }

  // =========================================================
  // 10. 3교시 짝꿍(Aa~Zz) 동적 합성 채점기
  // =========================================================
  function remapXForSingle(strokesPts, xOffset, xScale) {
    return strokesPts.map(function (pts) {
      return {
        points: pts.map(function (p) {
          return { x: ((p.x - xOffset) / xScale) * 100, y: p.y };
        })
      };
    });
  }

  function evaluatePair(cleanedStrokes, item, pctInfo) {
    var strokesPts = pctInfo.strokes;
    if (strokesPts.length < 2) {
      return { grade: 'wrong', score: 0, reason: pickMom(AlphabetData.MOM_VOICES.wrong) };
    }

    var upperSpec = item.upper;
    var lowerSpec = item.lower;
    var uCount = upperSpec.strokes.length;
    var lCount = lowerSpec.strokes.length;

    // 각 획의 평균 X 계산
    var meanXs = strokesPts.map(function (pts) {
      var sx = 0;
      for (var i = 0; i < pts.length; i++) sx += pts[i].x;
      return sx / pts.length;
    });

    var leftGroup = [];
    var rightGroup = [];
    var wroteRightFirst = false;

    // 먼저 표준 획수 합과 같고 앞쪽 획이 왼쪽, 뒤쪽 획이 오른쪽이면 깔끔 분할
    if (strokesPts.length === uCount + lCount) {
      var frontBox = getBoundingBox(strokesPts.slice(0, uCount));
      var backBox = getBoundingBox(strokesPts.slice(uCount));
      if (frontBox.cx < backBox.cx - 8) {
        leftGroup = strokesPts.slice(0, uCount);
        rightGroup = strokesPts.slice(uCount);
      } else if (frontBox.cx > backBox.cx + 8) {
        leftGroup = strokesPts.slice(lCount);
        rightGroup = strokesPts.slice(0, lCount);
        wroteRightFirst = true;
      }
    }

    // 유연 변형 등으로 획수가 다르거나 위 분할이 안 맞으면 X=50(또는 중간값) 기준 분할
    if (leftGroup.length === 0 || rightGroup.length === 0) {
      var fullBox = getBoundingBox(strokesPts);
      var midX = pctInfo.hasFourLineCoord ? 50 : fullBox.cx;
      var firstIsRight = meanXs[0] >= midX;
      var lastIsLeft = meanXs[meanXs.length - 1] < midX;
      if (firstIsRight && lastIsLeft) wroteRightFirst = true;

      leftGroup = [];
      rightGroup = [];
      for (var s = 0; s < strokesPts.length; s++) {
        if (meanXs[s] < midX) leftGroup.push(strokesPts[s]);
        else rightGroup.push(strokesPts[s]);
      }
    }

    if (leftGroup.length === 0 || rightGroup.length === 0) {
      return { grade: 'wrong', score: 0, reason: pickMom(AlphabetData.MOM_VOICES.wrong) };
    }

    var leftRemapped = remapXForSingle(leftGroup, 6, 40);
    var rightRemapped = remapXForSingle(rightGroup, 54, 40);

    var leftPct = {
      hasFourLineCoord: pctInfo.hasFourLineCoord,
      strokes: leftRemapped.map(function (st) { return st.points; })
    };
    var rightPct = {
      hasFourLineCoord: pctInfo.hasFourLineCoord,
      strokes: rightRemapped.map(function (st) { return st.points; })
    };

    var upperRes = evaluateSingleLetter(leftRemapped, upperSpec, leftPct);
    var lowerRes = evaluateSingleLetter(rightRemapped, lowerSpec, rightPct);

    if (upperRes.grade === 'wrong' || lowerRes.grade === 'wrong') {
      return { grade: 'wrong', score: 0, reason: pickMom(AlphabetData.MOM_VOICES.wrong) };
    }

    if (wroteRightFirst) {
      return {
        grade: 'order',
        score: 7,
        reason: '글자는 잘 썼는데, 왼쪽 큰 글자 대문자부터 먼저 쓰고 오른쪽 작은 글자를 써야 더 예뻐!'
      };
    }

    if (upperRes.grade === 'perfect' && lowerRes.grade === 'perfect') {
      return { grade: 'perfect', score: 10, reason: pickMom(AlphabetData.MOM_VOICES.perfect) };
    }

    return {
      grade: 'order',
      score: 7,
      reason: lowerRes.grade === 'order' ? lowerRes.reason : upperRes.reason
    };
  }

  // =========================================================
  // 11. 최상위 평가 진입점
  // =========================================================
  function evaluate(rawStrokes, targetItem, options) {
    var opts = options || {};
    var cleaned = (Array.isArray(rawStrokes) ? rawStrokes : [])
      .map(function (st) { return { points: extractPoints(st) }; })
      .filter(function (st) { return st.points.length > 0; });

    if (cleaned.length === 0) {
      return { grade: 'wrong', symbol: '/', score: 0, reason: '칸 안에 알파벳을 천천히 써볼까?' };
    }

    var pctInfo = toPercentStrokes(cleaned, opts.canvasSize);
    var checkBox = getBoundingBox(pctInfo.strokes);
    var minSpan = pctInfo.hasFourLineCoord ? 10 : 16;
    if (Math.max(checkBox.width, checkBox.height) < minSpan) {
      return { grade: 'wrong', symbol: '/', score: 0, reason: '글씨가 너무 작네! 네 줄에 맞춰 큼직하게 써볼까?' };
    }

    var res;
    if (targetItem.caseType === 'pair') {
      res = evaluatePair(cleaned, targetItem, pctInfo);
    } else {
      res = evaluateSingleLetter(cleaned, targetItem, pctInfo);
    }

    res.symbol = res.grade === 'perfect' ? '◎' : res.grade === 'order' ? '△' : '/';
    return res;
  }

  // =========================================================
  // 12. 4선 공책 정밀 정렬 가이드 렌더러 (Press & Hold 힌트 & 빨간 화살표 애니메이션)
  // =========================================================
  function createGuideRenderer() {
    var rafId = null;

    function stop() {
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
      rafId = null;
    }

    function toCanvasPt(pt, width, height) {
      return {
        x: (pt[0] / 100) * width,
        y: (pt[1] / 100) * height
      };
    }

    function drawArrowHead(ctx, from, to, size, color) {
      var ang = Math.atan2(to.y - from.y, to.x - from.x);
      ctx.save();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(to.x, to.y);
      ctx.lineTo(to.x - size * Math.cos(ang - Math.PI / 6), to.y - size * Math.sin(ang - Math.PI / 6));
      ctx.lineTo(to.x - size * Math.cos(ang + Math.PI / 6), to.y - size * Math.sin(ang + Math.PI / 6));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function drawNumberBadge(ctx, x, y, index, bgColor) {
      ctx.save();
      ctx.fillStyle = bgColor;
      ctx.beginPath();
      ctx.arc(x, y, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 11px "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(index + 1), x, y + 0.5);
      ctx.restore();
    }

    function renderHint(ctx, width, height, templateStrokes, options) {
      var opts = options || {};
      var lineColor = opts.lineColor || 'rgba(130, 122, 114, 0.32)';
      var badgeColor = opts.badgeColor || 'rgba(195, 76, 64, 0.82)';
      var lineWidth = opts.lineWidth || Math.max(7, width * 0.032);

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      templateStrokes.forEach(function (st) {
        var pts = st.points.map(function (p) { return toCanvasPt(p, width, height); });
        if (pts.length === 0) return;
        ctx.strokeStyle = lineColor;
        ctx.fillStyle = lineColor;
        ctx.lineWidth = lineWidth;
        if (st.type === 'dot' || (pts.length === 2 && dist(pts[0], pts[1]) < 6)) {
          ctx.beginPath();
          ctx.arc(pts[0].x, pts[0].y, lineWidth * 0.52, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
          ctx.stroke();
        }
      });
      templateStrokes.forEach(function (st, idx) {
        var pts = st.points.map(function (p) { return toCanvasPt(p, width, height); });
        if (pts.length > 0) drawNumberBadge(ctx, pts[0].x, pts[0].y, idx, badgeColor);
      });
      ctx.restore();
    }

    function animateGuide(ctx, width, height, templateStrokes, onComplete) {
      stop();
      var sampledStrokes = templateStrokes.map(function (st) {
        return {
          type: st.type,
          pts: resamplePoints(st.points.map(function (p) { return toCanvasPt(p, width, height); }), 36)
        };
      });
      var strokeDuration = 680;
      var pauseBetween = 160;
      var totalDuration = sampledStrokes.length * (strokeDuration + pauseBetween);
      var startTime = null;
      var dashOffset = 0;

      function frame(ts) {
        if (!startTime) startTime = ts;
        var elapsed = ts - startTime;
        dashOffset -= 0.7;

        ctx.clearRect(0, 0, width, height);
        renderHint(ctx, width, height, templateStrokes, {
          lineColor: 'rgba(217, 67, 54, 0.14)',
          badgeColor: 'rgba(217, 67, 54, 0.28)'
        });

        for (var s = 0; s < sampledStrokes.length; s++) {
          var sStart = s * (strokeDuration + pauseBetween);
          if (elapsed < sStart) break;
          var progress = Math.min(1, (elapsed - sStart) / strokeDuration);
          var stObj = sampledStrokes[s];
          var pts = stObj.pts;
          var maxIdx = Math.max(1, Math.floor(progress * (pts.length - 1)));

          if (stObj.type === 'dot') {
            ctx.save();
            ctx.fillStyle = '#D94336';
            ctx.beginPath();
            ctx.arc(pts[0].x, pts[0].y, Math.max(5, width * 0.018), 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          } else {
            ctx.save();
            ctx.strokeStyle = '#D94336';
            ctx.lineWidth = Math.max(3.8, width * 0.014);
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.setLineDash([8, 6]);
            ctx.lineDashOffset = dashOffset;
            ctx.beginPath();
            ctx.moveTo(pts[0].x, pts[0].y);
            for (var i = 1; i <= maxIdx; i++) ctx.lineTo(pts[i].x, pts[i].y);
            ctx.stroke();
            ctx.restore();

            var prevPt = pts[Math.max(0, maxIdx - 2)];
            var tipPt = pts[maxIdx];
            if (dist(prevPt, tipPt) > 0.5) drawArrowHead(ctx, prevPt, tipPt, 10, '#D94336');
          }
          drawNumberBadge(ctx, pts[0].x, pts[0].y, s, '#D94336');
        }

        if (elapsed < totalDuration + 400) {
          rafId = requestAnimationFrame(frame);
        } else {
          rafId = null;
          if (typeof onComplete === 'function') onComplete();
        }
      }

      if (typeof requestAnimationFrame === 'function') {
        rafId = requestAnimationFrame(frame);
      } else {
        renderHint(ctx, width, height, templateStrokes);
        if (typeof onComplete === 'function') onComplete();
      }
    }

    return { renderHint: renderHint, animateGuide: animateGuide, stop: stop };
  }

  var StrokeEngine = {
    CIRCLED_NUMS: CIRCLED_NUMS,
    normalizeStrokes: normalizeStrokes,
    resamplePoints: resamplePoints,
    analyzeStroke: analyzeStroke,
    matchStrokeType: matchStrokeType,
    checkFourLineZone: checkFourLineZone,
    evaluate: evaluate,
    createGuideRenderer: createGuideRenderer
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = StrokeEngine;
  } else {
    root.StrokeEngine = StrokeEngine;
  }
})(typeof window !== 'undefined' ? window : globalThis);
