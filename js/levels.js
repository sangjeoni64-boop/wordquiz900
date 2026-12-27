/* 낱말퀴즈 레벨 생성기
 * 레벨 번호를 시드로 사용하므로 같은 레벨은 언제나 같은 퍼즐이 나옵니다.
 * 레벨이 올라갈수록: 단어 수↑, 판 크기↑, 어려운 단어(사자성어)↑, 미리 보이는 글자↓, 함정 글자↑
 */
(function () {
  'use strict';
  var TOTAL = 300;

  // ---------- 사전 파싱 ----------
  var WORDS = [];
  var seen = {};
  window.WQ_WORDS_RAW.split('\n').forEach(function (line) {
    line = line.trim();
    if (!line) return;
    var p = line.split('|');
    if (p.length < 3) return;
    var w = p[0].trim();
    if (seen[w]) return;
    var chars = Array.from(w);
    if (chars.length < 2 || chars.length > 6) return;
    seen[w] = true;
    WORDS.push({ id: WORDS.length, word: w, chars: chars, len: chars.length, clue: p[1].trim(), d: parseInt(p[2], 10) || 1 });
  });

  // 글자 → [{wi, idx}]
  var CHAR_INDEX = {};
  WORDS.forEach(function (w) {
    w.chars.forEach(function (ch, i) {
      (CHAR_INDEX[ch] = CHAR_INDEX[ch] || []).push({ wi: w.id, idx: i });
    });
  });

  // ---------- 난수 ----------
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rand) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  // ---------- 난이도 설정 ----------
  var TIERS = [
    { name: '초급', from: 1, to: 40, note: '2~3글자 쉬운 낱말' },
    { name: '중급', from: 41, to: 90, note: '4글자 낱말 등장' },
    { name: '고급', from: 91, to: 150, note: '5글자 · 사자성어 · 외래어' },
    { name: '달인', from: 151, to: 210, note: '6글자 · 전문 용어 등장' },
    { name: '명인', from: 211, to: 260, note: '사자성어 · 학술어 다수' },
    { name: '전설', from: 261, to: 300, note: '최고 난이도' }
  ];
  function tierIndex(L) {
    for (var i = 0; i < TIERS.length; i++) if (L <= TIERS[i].to) return i + 1;
    return TIERS.length;
  }
  function config(L) {
    var t = (L - 1) / (TOTAL - 1);
    var w;
    if (L <= 30) w = { 1: 1 };
    else if (L <= 70) w = { 1: 1, 2: 0.5 };
    else if (L <= 120) w = { 1: 0.5, 2: 1, 3: 0.35 };
    else if (L <= 170) w = { 1: 0.2, 2: 1, 3: 0.9, 4: 0.15 };
    else if (L <= 230) w = { 1: 0.1, 2: 0.6, 3: 1, 4: 0.6 };
    else w = { 1: 0.05, 2: 0.4, 3: 0.9, 4: 1 };
    var ti = tierIndex(L);
    return {
      size: L <= 20 ? 6 : L <= 60 ? 7 : L <= 120 ? 8 : L <= 200 ? 9 : 10,
      target: 3 + Math.round(t * 11),              // 3 → 14 단어
      maxLen: L <= 30 ? 3 : L <= 70 ? 4 : L <= 120 ? 5 : 6,
      weights: w,
      revealFrac: 0.5 - 0.4 * t,                    // 50% → 10% 글자 공개
      eachWordHint: L <= 120,                       // 초중반엔 단어마다 최소 1글자 공개
      decoys: L <= 8 ? 0 : Math.round(1 + t * 8),   // 함정 글자 0 → 9개
      tierIdx: ti,
      tier: TIERS[ti - 1].name
    };
  }

  // ---------- 크로스워드 배치 ----------
  function generateOnce(cfg, rand) {
    var rank = {};
    var pool = [];
    WORDS.forEach(function (w) {
      var wt = cfg.weights[w.d] || 0;
      if (wt <= 0 || w.len > cfg.maxLen || w.len > cfg.size) return;
      pool.push({ w: w, key: Math.pow(rand(), 1 / wt) });
    });
    pool.sort(function (a, b) { return b.key - a.key; });
    pool.forEach(function (p, i) { rank[p.w.id] = i; });

    var N = cfg.size;
    var grid = {};     // "r,c" -> char
    var dirs = {};     // "r,c" -> {H:1,V:1}
    var placed = [];
    var used = {};

    function get(r, c) { return grid[r + ',' + c]; }
    function canPlace(w, r0, c0, dr, dc) {
      var rEnd = r0 + dr * (w.len - 1), cEnd = c0 + dc * (w.len - 1);
      if (r0 < 0 || c0 < 0 || rEnd >= N || cEnd >= N) return -1;
      if (get(r0 - dr, c0 - dc) !== undefined) return -1;
      if (get(rEnd + dr, cEnd + dc) !== undefined) return -1;
      var crosses = 0, D = dr ? 'V' : 'H';
      for (var i = 0; i < w.len; i++) {
        var r = r0 + dr * i, c = c0 + dc * i, k = r + ',' + c;
        var ex = grid[k];
        if (ex !== undefined) {
          if (ex !== w.chars[i]) return -1;
          if (dirs[k][D]) return -1;
          crosses++;
        } else {
          if (get(r + dc, c + dr) !== undefined) return -1;
          if (get(r - dc, c - dr) !== undefined) return -1;
        }
      }
      if (crosses === w.len) return -1;
      return crosses;
    }
    function place(w, r0, c0, dr, dc) {
      var D = dr ? 'V' : 'H', cells = [];
      for (var i = 0; i < w.len; i++) {
        var r = r0 + dr * i, c = c0 + dc * i, k = r + ',' + c;
        grid[k] = w.chars[i];
        dirs[k] = dirs[k] || {};
        dirs[k][D] = 1;
        cells.push([r, c]);
      }
      used[w.id] = 1;
      placed.push({ w: w, r: r0, c: c0, dir: D, cells: cells });
    }

    // 첫 단어
    var first = null;
    for (var i = 0; i < pool.length; i++) {
      if (pool[i].w.len >= Math.min(3, cfg.maxLen)) { first = pool[i].w; break; }
    }
    if (!first) return null;
    var horiz = rand() < 0.5;
    var span = N - first.len;
    var r0 = horiz ? Math.floor(N / 2 - 1 + rand() * 2) : Math.floor(rand() * (span + 1));
    var c0 = horiz ? Math.floor(rand() * (span + 1)) : Math.floor(N / 2 - 1 + rand() * 2);
    place(first, r0, c0, horiz ? 0 : 1, horiz ? 1 : 0);

    while (placed.length < cfg.target) {
      var best = null, bestScore = Infinity;
      Object.keys(grid).forEach(function (k) {
        var ch = grid[k];
        var rc = k.split(',').map(Number);
        var list = CHAR_INDEX[ch] || [];
        for (var j = 0; j < list.length; j++) {
          var e = list[j];
          if (used[e.wi] || rank[e.wi] === undefined) continue;
          var w = WORDS[e.wi];
          for (var d = 0; d < 2; d++) {
            var dr = d, dc = 1 - d;
            var cr = canPlace(w, rc[0] - dr * e.idx, rc[1] - dc * e.idx, dr, dc);
            if (cr < 1) continue;
            var score = rank[e.wi] - cr * 25 + rand() * 40;
            if (score < bestScore) {
              bestScore = score;
              best = [w, rc[0] - dr * e.idx, rc[1] - dc * e.idx, dr, dc];
            }
          }
        }
      });
      if (!best) break;
      place(best[0], best[1], best[2], best[3], best[4]);
    }
    return placed;
  }

  // ---------- 레벨 빌드 ----------
  var cache = {};
  function getLevel(L) {
    if (cache[L]) return cache[L];
    var cfg = config(L);
    var bestPlaced = null;
    for (var a = 0; a < 60; a++) {
      var rand = mulberry32(L * 7919 + a * 104729 + 13);
      var p = generateOnce(cfg, rand);
      if (p && (!bestPlaced || p.length > bestPlaced.length)) bestPlaced = p;
      if (bestPlaced && bestPlaced.length >= cfg.target) break;
    }
    var rnd = mulberry32(L * 31337 + 7);

    // 경계 상자로 잘라내기
    var minR = 99, minC = 99, maxR = 0, maxC = 0;
    bestPlaced.forEach(function (p) {
      p.cells.forEach(function (rc) {
        minR = Math.min(minR, rc[0]); maxR = Math.max(maxR, rc[0]);
        minC = Math.min(minC, rc[1]); maxC = Math.max(maxC, rc[1]);
      });
    });
    var cells = {}; // key -> {r,c,ch,words:[]}
    var words = bestPlaced.map(function (p, wi) {
      var keys = p.cells.map(function (rc, i) {
        var r = rc[0] - minR, c = rc[1] - minC, k = r + ',' + c;
        if (!cells[k]) cells[k] = { key: k, r: r, c: c, ch: p.w.chars[i], words: [], revealed: false };
        cells[k].words.push(wi);
        return k;
      });
      return { word: p.w.word, chars: p.w.chars, clue: p.w.clue, d: p.w.d, dir: p.dir, r: p.cells[0][0] - minR, c: p.cells[0][1] - minC, cells: keys };
    });

    // 공개 글자 고르기 (단어 전체가 공개되지 않도록)
    var cellKeys = Object.keys(cells).sort();
    function wouldComplete(k) {
      return cells[k].words.some(function (wi) {
        return words[wi].cells.every(function (ck) { return ck === k || cells[ck].revealed; });
      });
    }
    var revealedCount = 0;
    if (cfg.eachWordHint) {
      shuffle(words.map(function (_, i) { return i; }), rnd).forEach(function (wi) {
        var w = words[wi];
        if (w.cells.some(function (k) { return cells[k].revealed; })) return;
        var opts = shuffle(w.cells.slice(), rnd).filter(function (k) { return !wouldComplete(k); });
        if (opts.length) { cells[opts[0]].revealed = true; revealedCount++; }
      });
    }
    var want = Math.max(1, Math.round(cellKeys.length * cfg.revealFrac));
    shuffle(cellKeys.slice(), rnd).forEach(function (k) {
      if (revealedCount >= want || cells[k].revealed || wouldComplete(k)) return;
      cells[k].revealed = true; revealedCount++;
    });

    // 글자 타일
    var tiles = [];
    cellKeys.forEach(function (k) { if (!cells[k].revealed) tiles.push({ ch: cells[k].ch, decoy: false }); });
    var inLevel = {};
    cellKeys.forEach(function (k) { inLevel[cells[k].ch] = 1; });
    var guard = 0, decoys = 0;
    while (decoys < cfg.decoys && guard++ < 500) {
      var w = WORDS[Math.floor(rnd() * WORDS.length)];
      var ch = w.chars[Math.floor(rnd() * w.len)];
      if (inLevel[ch]) continue;
      inLevel[ch] = 1; tiles.push({ ch: ch, decoy: true }); decoys++;
    }
    shuffle(tiles, rnd);

    var level = {
      level: L, cfg: cfg,
      rows: maxR - minR + 1, cols: maxC - minC + 1,
      cells: cells, words: words,
      tiles: tiles.map(function (t, i) { return { id: i, ch: t.ch, decoy: t.decoy }; })
    };
    cache[L] = level;
    return level;
  }

  window.WQ = { TOTAL: TOTAL, TIERS: TIERS, tierIndex: tierIndex, getLevel: getLevel, config: config, wordCount: WORDS.length, DICT_VERSION: 2 };
})();
