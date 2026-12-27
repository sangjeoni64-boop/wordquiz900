/* 낱말퀴즈 900 – 게임 로직 (기본·고수·초고수 공통, 판 설정은 window.WQ_EDITION) */
/* 낱말퀴즈 - 게임 로직 */
(function () {
  'use strict';
  var ED_ID = window.WQ_EDITION || 'base';
  var EDITIONS = {
    base: { key: 'wq100_v1', name: '기본판', short: '기본' },
    hard: { key: 'wqhard_v1', name: '고수판', short: '고수' },
    master: { key: 'wqmaster_v1', name: '초고수판', short: '초고수' }
  };
  var MY_ED = EDITIONS[ED_ID] || EDITIONS.base;
  var STORE_KEY = MY_ED.key;
  var COST_REVEAL = 30, COST_HAMMER = 50;
  var $ = function (id) { return document.getElementById(id); };
  var SND = window.WQSound || { tap: function () {}, place: function () {}, correct: function () {}, wrong: function () {}, clear: function () {}, isOn: function () { return false; }, toggle: function () { return false; } };
  // 모든 버튼에 은은한 클릭음 (칸·글자 타일은 따로 처리)
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('button, a.big-act');
    if (b && !b.classList.contains('tile') && b.id !== 't-sound') SND.tap();
  }, true);

  // ---------- 저장 ----------
  var S = load();
  function load() {
    var d = null;
    try { d = JSON.parse(localStorage.getItem(STORE_KEY)); } catch (e) {}
    d = d || {};
    return {
      unlocked: d.unlocked || 1,
      done: d.done || {},
      coins: typeof d.coins === 'number' ? d.coins : 150,
      clueOn: d.clueOn !== false,
      seenHowto: !!d.seenHowto,
      prog: d.prog || null   // 진행 중 레벨 상태
    };
  }
  function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) {} }

  // ---------- 세 판 공용: 1회 실력 진단 기록 · 판별 잠금 해제 ----------
  var DIAG_KEY = 'wq_diag_done';
  var ED_KEYS = { base: 'wq100_v1', hard: 'wqhard_v1', master: 'wqmaster_v1' };
  function readDiag() {
    try {
      var v = localStorage.getItem(DIAG_KEY);
      if (!v) return null;
      if (v === '1') return { score: 0 };
      var o = JSON.parse(v);
      return (o && typeof o === 'object') ? o : null;
    } catch (e) { return null; }
  }
  function clearDiag() { try { localStorage.removeItem(DIAG_KEY); } catch (e) {} }
  // 판 하나의 잠금 범위를 lv까지 올린다 (그 판의 완료 기록·코인은 그대로 유지)
  function grantUnlock(ed, lv) {
    if (ed === ED_ID) {
      S.unlocked = Math.max(S.unlocked || 1, Math.min(WQ.TOTAL, lv)); save();
      return;
    }
    var k = ED_KEYS[ed]; if (!k) return;
    var d = null;
    try { d = JSON.parse(localStorage.getItem(k)); } catch (e) {}
    d = d || {};
    d.unlocked = Math.max(d.unlocked || 1, Math.min(WQ.TOTAL, lv));
    try { localStorage.setItem(k, JSON.stringify(d)); } catch (e) {}
  }
  // 진단 점수 → 판별 잠금 해제표 (브리프 지정 그대로)
  //  0~1 → 기본 1 / 2 → 기본 151 / 3 → 기본 300 + 고수 1 / 4 → 기본 300 + 고수 151 / 5 → 기본 300 + 고수 300 + 초고수 1
  var DIAG_UNLOCK = [
    { base: 1 },
    { base: 1 },
    { base: 151 },
    { base: 300, hard: 1 },
    { base: 300, hard: 151 },
    { base: 300, hard: 300, master: 1 }
  ];
  var DIAG_UNLOCK_TEXT = [
    '기본판 1단계부터 차근차근',
    '기본판 1단계부터 차근차근',
    '기본판 151단계까지 열림',
    '기본판 300단계 모두 열림 + 고수판 1단계',
    '기본판 300단계 + 고수판 151단계까지 열림',
    '기본판 300 + 고수판 300 모두 열림 + 초고수판 1단계'
  ];
  function applyDiagUnlock(score, destEdition, destLevel) {
    var sc = Math.max(0, Math.min(5, score));
    var plan = DIAG_UNLOCK[sc] || DIAG_UNLOCK[0];
    Object.keys(plan).forEach(function (ed) { grantUnlock(ed, plan[ed]); });
    try {
      localStorage.setItem(DIAG_KEY, JSON.stringify({ score: score, destEdition: destEdition, destLevel: destLevel, ts: Date.now() }));
    } catch (e) {}
  }

  function setCoins(n) {
    S.coins = n; save();
    document.querySelectorAll('[data-coins]').forEach(function (el) { el.textContent = n; });
  }

  // ---------- 화면 ----------
  function show(name) {
    document.querySelectorAll('.screen').forEach(function (s) { s.classList.remove('active'); });
    $('screen-' + name).classList.add('active');
    if (name === 'home') renderHome();
    if (name === 'levels') renderLevels();
  }
  function editionUrl(id, lv) {
    var base;
    if (id === ED_ID) base = './index.html';
    else if (id === 'base') base = '../index.html';
    else base = (ED_ID === 'base' ? '' : '../') + id + '/index.html';
    return base + (lv ? '?level=' + lv : '');
  }
  document.querySelectorAll('[data-go]').forEach(function (b) {
    b.addEventListener('click', function () { show(b.getAttribute('data-go')); });
  });

  var toastTimer;
  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, 1500);
  }

  function dialog(title, html, actions) {
    $('msg-title').textContent = title;
    $('msg-body').innerHTML = html;
    var box = $('msg-actions'); box.innerHTML = '';
    (actions || [{ label: '확인' }]).forEach(function (a) {
      var b = document.createElement('button');
      b.className = 'mid-btn'; b.textContent = a.label;
      b.onclick = function () { $('ov-msg').hidden = true; if (a.fn) a.fn(); };
      box.appendChild(b);
    });
    $('ov-msg').hidden = false;
  }

  // ---------- 홈 ----------
  function nextLevel() {
    // 지금 도전할 '경계' 단계: 열린 범위(S.unlocked) 안에서 아직 안 깬 가장 높은 단계
    for (var i = S.unlocked; i >= 1; i--) if (!S.done[i]) return i;
    for (var j = 1; j <= WQ.TOTAL; j++) if (!S.done[j]) return j;
    return WQ.TOTAL;
  }
  function renderHome() {
    var n = Object.keys(S.done).length;
    $('home-fill').style.width = (n / WQ.TOTAL * 100) + '%';
    $('home-progress-text').textContent = n + ' / ' + WQ.TOTAL;
    $('btn-continue').textContent = n >= WQ.TOTAL ? '모두 완료! 🎉' : '레벨 ' + nextLevel();
    // 실력 진단은 세 판 통틀어 한 번만: 마쳤으면 큰 버튼 대신 작은 완료 칩만 보여 준다
    var diag = readDiag();
    if ($('btn-diagnose')) $('btn-diagnose').hidden = !!diag;
    if ($('diag-done')) $('diag-done').hidden = !diag;
    updateJumpChips();
  }
  $('btn-continue').onclick = function () { startLevel(nextLevel()); };
  $('btn-levels').onclick = function () { show('levels'); };
  $('btn-howto').onclick = howto;
  $('btn-reset').onclick = function () {
    dialog('기록 초기화', '<p>세 판(기본·고수·초고수)의 <b>진행 기록·코인·실력 진단 결과</b>가 모두 처음 상태로 돌아갑니다.</p><p style="margin-top:8px">초기화하면 <b>실력 진단</b>도 다시 볼 수 있어요. 정말 초기화할까요?</p>', [
      { label: '취소' },
      { label: '초기화', fn: function () {
          Object.keys(ED_KEYS).forEach(function (ed) {
            if (ed !== ED_ID) { try { localStorage.removeItem(ED_KEYS[ed]); } catch (e) {} }
          });
          clearDiag();
          S = { unlocked: 1, done: {}, coins: 150, clueOn: true, seenHowto: true, prog: null }; save(); setCoins(150); renderHome(); toast('모든 기록을 초기화했어요');
        } }
    ]);
  };
  function howto() {
    dialog('게임 방법',
      '<ul>' +
      '<li>파란 칸을 누르면 그 단어가 선택되고 <b>뜻풀이</b>가 나와요.</li>' +
      '<li>아래 글자를 눌러 칸을 채우세요. 같은 칸을 다시 누르면 방향(가로/세로)이 바뀌어요.</li>' +
      '<li>채운 글자를 누르면 글자가 되돌아가요.</li>' +
      '<li>단어를 다 채우면 자동으로 채점돼요. 틀리면 글자가 돌아와요.</li>' +
      '<li>레벨이 오를수록 단어가 많아지고, 사자성어가 나오며, 미리 보이는 글자는 줄고 <b>함정 글자</b>가 늘어나요.</li>' +
      '<li>🎯 글자힌트(30코인) · 🔨 함정제거(50코인) · 🔀 섞기(무료)</li>' +
      '<li>단계는 <b>차례대로</b> 열려요. 앞 단계를 깨면 다음 단계가 열리고, 아직 안 열린 단계는 🔒로 잠겨 있어요.</li>' +
      '<li>🎯 <b>실력 진단 (5문제)</b>은 세 판을 통틀어 <b>한 번만</b> 볼 수 있어요. 결과에 맞는 판과 단계까지 한 번에 열어 줘요. (다시 보려면 기록 초기화)</li>' +
      '<li><b>단계 선택</b>의 <b>1·51·101…</b> 칸은 그 구간으로 빠르게 <b>스크롤</b>해 줘요.</li>' +
      '</ul>');
    S.seenHowto = true; save();
  }

  // ---------- 단계 선택 ----------
  var TIERS = WQ.TIERS.map(function (t) { return [t.name, t.from, t.to, t.note]; });
  function updateJumpChips() {
    document.querySelectorAll('.jump-chip').forEach(function (b) {
      var lv = parseInt(b.getAttribute('data-jump'), 10);
      b.classList.toggle('locked-chip', lv > S.unlocked);
      b.setAttribute('aria-label', '레벨 ' + lv + ' 구간으로 스크롤' + (lv > S.unlocked ? ' (잠김)' : ''));
    });
  }
  function renderLevels() {
    var box = $('levels-list'); box.innerHTML = '';
    var cur = nextLevel();
    TIERS.forEach(function (t) {
      var tierLocked = t[1] > S.unlocked;
      var h = document.createElement('div'); h.className = 'tier-head' + (tierLocked ? ' tier-locked' : '');
      h.innerHTML = '<span class="tier-name">' + t[0] + '</span> <small>' + t[1] + '~' + t[2] + (t[3] ? ' · ' + t[3] : '') + '</small>' + (tierLocked ? ' <span class="tier-lock" aria-hidden="true">🔒</span>' : '');
      box.appendChild(h);
      var g = document.createElement('div'); g.className = 'level-grid';
      for (var i = t[1]; i <= t[2]; i++) {
        var b = document.createElement('button'); b.className = 'lv'; b.dataset.lv = i;
        var locked = i > S.unlocked;
        if (locked) {
          b.classList.add('locked');
          b.innerHTML = '<span class="lv-num">' + i + '</span><span class="lock-ico" aria-hidden="true">🔒</span>';
          b.setAttribute('aria-label', '레벨 ' + i + ' 잠김');
        } else {
          b.textContent = i;
          b.setAttribute('aria-label', '레벨 ' + i + (S.done[i] ? ' 완료' : ''));
          if (S.done[i]) b.classList.add('done');
          else if (i === cur) b.classList.add('current');
          else b.classList.add('open');
        }
        (function (btn, lv, isLocked) {
          btn.onclick = function () {
            if (isLocked) { lockDeny(btn); return; }
            startLevel(lv);
          };
        })(b, i, locked);
        g.appendChild(b);
      }
      box.appendChild(g);
    });
    updateJumpChips();
    var curEl = box.querySelector('.current') || box.querySelector('.lv.open');
    if (curEl) setTimeout(function () { curEl.scrollIntoView({ block: 'center' }); }, 30);
  }
  document.querySelectorAll('.jump-chip').forEach(function (b) {
    b.onclick = function () {
      var lv = parseInt(b.getAttribute('data-jump'), 10);
      if (!(lv >= 1 && lv <= WQ.TOTAL)) return;
      var el = $('levels-list').querySelector('.lv[data-lv="' + lv + '"]');
      if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
      if (lv > S.unlocked) toast('잠긴 구간이에요 · 이전 단계를 먼저 깨 주세요!');
    };
  });

  // ---------- 게임 상태 ----------
  var G = null; // { lv, data, fill:{key:tileId}, locked:{key:1}, used:{tileId:1}, gone:{tileId:1}, sel:key, dir:'H'|'V', wi }

  function lockDeny(el) {
    toast('이전 단계를 먼저 깨 주세요!');
    if (el && el.classList) { el.classList.remove('deny'); void el.offsetWidth; el.classList.add('deny'); }
  }
  function startLevel(L) {
    if (!(L >= 1 && L <= WQ.TOTAL)) return false;
    if (L > S.unlocked) { lockDeny(); return false; }
    var data = WQ.getLevel(L);
    G = { lv: L, data: data, fill: {}, locked: {}, used: {}, gone: {}, sel: null, dir: 'H', wi: -1, combo: 0 };
    // 사전이 바뀌기 전의 진행 상태는 퍼즐 모양이 달라 적용하지 않음 (깬 단계·코인은 그대로 유지)
    if (S.prog && S.prog.lv === L && S.prog.dv === WQ.DICT_VERSION) {
      G.locked = S.prog.locked || {};
      G.gone = S.prog.gone || {};
      Object.keys(G.gone).forEach(function (id) { G.used[id] = 1; });
    }
    $('g-level').textContent = '레벨 ' + L;
    var tierIdx = WQ.tierIndex(L);
    $('g-tier').textContent = data.cfg.tier;
    $('g-tier').className = 'tier t' + tierIdx;
    show('game');
    // 첫 빈칸이 있는 단어 선택
    var first = findNextWord(-1);
    if (first >= 0) selectWord(first);
    renderBoard(); renderTiles(); renderBoard(); updateClue(); updateTools();
    if (!S.seenHowto) howto();
    return true;
  }

  function saveProg() {
    S.prog = { lv: G.lv, dv: WQ.DICT_VERSION, locked: G.locked, gone: G.gone };
    save();
  }

  function cellState(k) {
    var c = G.data.cells[k];
    if (c.revealed) return 'revealed';
    if (G.locked[k]) return 'locked';
    if (G.fill[k] !== undefined) return 'filled';
    return 'empty';
  }
  function cellChar(k) {
    var st = cellState(k), c = G.data.cells[k];
    if (st === 'revealed' || st === 'locked') return c.ch;
    if (st === 'filled') return G.data.tiles[G.fill[k]].ch;
    return '';
  }
  function isOpen(k) { var s = cellState(k); return s === 'empty' || s === 'filled'; }

  function wordDone(wi) {
    return G.data.words[wi].cells.every(function (k) { var s = cellState(k); return s === 'revealed' || s === 'locked'; });
  }
  function findNextWord(from) {
    var n = G.data.words.length;
    for (var i = 1; i <= n; i++) {
      var wi = (from + i + n) % n;
      if (!wordDone(wi)) return wi;
    }
    return -1;
  }
  function selectWord(wi) {
    var w = G.data.words[wi];
    G.wi = wi; G.dir = w.dir;
    var empty = w.cells.filter(function (k) { return cellState(k) === 'empty'; })[0];
    var open = w.cells.filter(isOpen)[0];
    G.sel = empty || open || w.cells[0];
  }

  // ---------- 보드 ----------
  var cellSize = 40;
  function layout() {
    var wrap = $('board-wrap');
    var W = wrap.clientWidth - 16, H = wrap.clientHeight - 16;
    var d = G.data;
    cellSize = Math.floor(Math.min(W / d.cols, H / d.rows, 64));
    var board = $('board');
    board.style.width = cellSize * d.cols + 'px';
    board.style.height = cellSize * d.rows + 'px';
  }

  function renderBoard() {
    layout();
    var board = $('board'), d = G.data;
    if (board.dataset.lv !== String(G.lv)) {
      board.innerHTML = '';
      Object.keys(d.cells).forEach(function (k) {
        var el = document.createElement('div'); el.className = 'cell'; el.dataset.k = k;
        el.addEventListener('click', function () { onCell(k); });
        board.appendChild(el);
      });
      board.dataset.lv = G.lv;
    }
    var gap = Math.max(2, Math.round(cellSize * 0.06));
    var activeCells = G.wi >= 0 ? d.words[G.wi].cells : [];
    board.querySelectorAll('.cell').forEach(function (el) {
      var k = el.dataset.k, c = d.cells[k];
      el.style.left = c.c * cellSize + gap / 2 + 'px';
      el.style.top = c.r * cellSize + gap / 2 + 'px';
      el.style.width = el.style.height = cellSize - gap + 'px';
      el.style.fontSize = Math.round(cellSize * 0.56) + 'px';
      var st = cellState(k);
      el.className = 'cell ' + st + (activeCells.indexOf(k) >= 0 ? ' inword' : '') + (k === G.sel ? ' selected' : '');
      el.textContent = cellChar(k);
    });
  }

  function onCell(k) {
    var c = G.data.cells[k];
    SND.tap();
    // 채운 칸 다시 누르면 되돌리기
    if (cellState(k) === 'filled' && k === G.sel) {
      returnTile(k); renderAll(); return;
    }
    if (k === G.sel && c.words.length > 1) {
      // 방향 전환
      var other = c.words.filter(function (wi) { return wi !== G.wi; })[0];
      G.wi = other; G.dir = G.data.words[other].dir;
    } else if (k !== G.sel) {
      var pick = c.words.filter(function (wi) { return G.data.words[wi].dir === G.dir; })[0];
      if (pick === undefined) pick = c.words[0];
      if (c.words.length > 1) {
        var undone = c.words.filter(function (wi) { return !wordDone(wi); });
        if (undone.length === 1) pick = undone[0];
      }
      G.wi = pick; G.dir = G.data.words[pick].dir;
      G.sel = k;
      if (cellState(k) === 'filled') { /* 선택만, 한 번 더 누르면 되돌림 */ }
    }
    if (!isOpen(G.sel)) {
      var w = G.data.words[G.wi];
      var e = w.cells.filter(function (ck) { return cellState(ck) === 'empty'; })[0];
      if (e) G.sel = e;
    }
    renderAll();
  }

  function returnTile(k) {
    var id = G.fill[k];
    if (id === undefined) return;
    delete G.fill[k]; delete G.used[id];
  }

  // ---------- 타일 ----------
  function renderTiles() {
    var box = $('tiles'), tiles = G.data.tiles;
    var n = tiles.length;
    var cols = n <= 12 ? 6 : n <= 24 ? 6 : n <= 35 ? 7 : 8;
    var rows = Math.ceil(n / cols);
    var screenW = Math.min(window.innerWidth, 560) - 24;
    var maxH = window.innerHeight * 0.36;
    var size = Math.floor(Math.min((screenW - (cols - 1) * 6) / cols, (maxH - (rows - 1) * 6) / rows, 72));
    box.style.gridTemplateColumns = 'repeat(' + cols + ', ' + size + 'px)';
    if (box.dataset.lv !== String(G.lv)) {
      box.innerHTML = '';
      tiles.forEach(function (t) {
        var b = document.createElement('button'); b.className = 'tile'; b.textContent = t.ch; b.dataset.id = t.id;
        b.setAttribute('aria-label', '글자 ' + t.ch); b.style.animationDelay = Math.min(t.id * 14, 360) + 'ms';
        b.addEventListener('click', function () { onTile(t.id); });
        box.appendChild(b);
      });
      box.dataset.lv = G.lv;
    }
    box.querySelectorAll('.tile').forEach(function (b) {
      var id = b.dataset.id;
      b.style.width = b.style.height = size + 'px';
      b.style.fontSize = Math.round(size * 0.58) + 'px';
      b.classList.toggle('used', !!G.used[id] && !G.gone[id]);
      b.classList.toggle('gone', !!G.gone[id]);
    });
  }
  function reorderTiles(order) {
    var box = $('tiles');
    order.forEach(function (id) { box.appendChild(box.querySelector('[data-id="' + id + '"]')); });
  }

  function onTile(id) {
    if (G.used[id]) return;
    if (G.wi < 0) return;
    var w = G.data.words[G.wi];
    var target = (G.sel && cellState(G.sel) === 'empty') ? G.sel : w.cells.filter(function (k) { return cellState(k) === 'empty'; })[0];
    if (!target) {
      // 현재 단어 꽉 참 → 다른 단어로
      var nw = findWordWithEmpty(G.wi);
      if (nw < 0) return;
      selectWord(nw); w = G.data.words[nw]; target = G.sel;
    }
    G.fill[target] = id; G.used[id] = 1;
    G.combo = (G.combo || 0) + 1;
    vibrate(8);
    popTile(id);
    SND.place(G.combo);

    // 채점: 이 칸을 포함하는 꽉 찬 단어
    var c = G.data.cells[target];
    var anyWrong = false, anyRight = false;
    c.words.forEach(function (wi) {
      var ww = G.data.words[wi];
      var full = ww.cells.every(function (k) { return cellState(k) !== 'empty'; });
      if (!full) return;
      var ok = ww.cells.every(function (k) { return cellChar(k) === G.data.cells[k].ch; });
      if (ok) {
        ww.cells.forEach(function (k) {
          if (cellState(k) === 'filled') {
            G.gone[G.fill[k]] = 1; delete G.fill[k]; G.locked[k] = 1;
          }
        });
        anyRight = true; flashWord(wi);
      } else {
        anyWrong = true; shakeWord(wi);
      }
    });

    if (anyRight) { saveProg(); vibrate([20, 40, 20]); SND.correct(G.combo); }
    if (anyWrong) {
      G.combo = 0;
      vibrate(120); SND.wrong();
      var wrongWords = c.words.filter(function (wi) {
        var ww = G.data.words[wi];
        return ww.cells.every(function (k) { return cellState(k) !== 'empty'; }) &&
          !ww.cells.every(function (k) { return cellChar(k) === G.data.cells[k].ch; });
      });
      setTimeout(function () {
        wrongWords.forEach(function (wi) {
          G.data.words[wi].cells.forEach(function (k) { if (cellState(k) === 'filled') returnTile(k); });
        });
        var ww = G.data.words[wrongWords[0]];
        G.wi = wrongWords[0]; G.dir = ww.dir;
        G.sel = ww.cells.filter(function (k) { return cellState(k) === 'empty'; })[0] || G.sel;
        renderAll();
      }, 450);
    }

    if (checkClear()) return;
    advance();
    renderAll();
  }

  function findWordWithEmpty(from) {
    var n = G.data.words.length;
    for (var i = 1; i <= n; i++) {
      var wi = (from + i) % n;
      if (G.data.words[wi].cells.some(function (k) { return cellState(k) === 'empty'; })) return wi;
    }
    return -1;
  }
  function advance() {
    var w = G.data.words[G.wi];
    var idx = w.cells.indexOf(G.sel);
    for (var i = 1; i <= w.cells.length; i++) {
      var k = w.cells[(idx + i) % w.cells.length];
      if (cellState(k) === 'empty') { G.sel = k; return; }
    }
    if (wordDone(G.wi) || w.cells.every(function (k) { return cellState(k) !== 'empty'; })) {
      var nw = findWordWithEmpty(G.wi);
      if (nw >= 0) selectWord(nw);
    }
  }

  function flashWord(wi) {
    setTimeout(function () {
      G.data.words[wi].cells.forEach(function (k, i) {
        var el = document.querySelector('.cell[data-k="' + k + '"]');
        if (!el) return;
        setTimeout(function () { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }, i * 60);
      });
    }, 10);
  }
  function shakeWord(wi) {
    setTimeout(function () {
      G.data.words[wi].cells.forEach(function (k) {
        var el = document.querySelector('.cell[data-k="' + k + '"]');
        if (el && !el.classList.contains('locked') && !el.classList.contains('revealed')) el.classList.add('shake');
      });
    }, 10);
  }
  function vibrate(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }

  function renderAll() { renderBoard(); renderTiles(); updateClue(); updateTools(); }

  // ---------- 뜻풀이 ----------
  function updateClue() {
    var bar = $('clue-bar');
    if (G.wi < 0) { $('clue-text').textContent = ''; return; }
    var w = G.data.words[G.wi];
    var dirEl = $('clue-dir');
    dirEl.textContent = (w.dir === 'H' ? '가로' : '세로') + ' ' + w.chars.length + '자';
    dirEl.className = 'clue-dir' + (w.dir === 'V' ? ' v' : '');
    if (S.clueOn || wordDone(G.wi)) {
      $('clue-text').textContent = w.clue;
      bar.classList.remove('hidden-clue');
    } else {
      $('clue-text').textContent = '뜻풀이가 꺼져 있어요 (📘 버튼)';
      bar.classList.add('hidden-clue');
    }
  }

  // ---------- 도구 ----------
  function updateTools() {
    var b = $('t-clue-badge');
    b.textContent = S.clueOn ? 'ON' : 'OFF';
    b.classList.toggle('off', !S.clueOn);
    var hasDecoy = G.data.tiles.some(function (t) { return t.decoy && !G.gone[t.id]; });
    $('t-hammer').disabled = !hasDecoy;
  }
  $('t-clue').onclick = function () {
    S.clueOn = !S.clueOn; save(); updateClue(); updateTools();
    toast(S.clueOn ? '뜻풀이 켜짐' : '뜻풀이 꺼짐 (더 어렵게!)');
  };
  function updateSoundBtn() {
    var on = SND.isOn();
    $('t-sound-ico').textContent = on ? '🔊' : '🔇';
    var b = $('t-sound-badge'); b.textContent = on ? 'ON' : 'OFF'; b.classList.toggle('off', !on);
  }
  $('t-sound').onclick = function () { var on = SND.toggle(); updateSoundBtn(); toast(on ? '소리 켜짐' : '소리 꺼짐'); };
  updateSoundBtn();
  $('t-shuffle').onclick = function () {
    var ids = G.data.tiles.map(function (t) { return t.id; });
    for (var i = ids.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = ids[i]; ids[i] = ids[j]; ids[j] = t; }
    reorderTiles(ids);
    SND.shuffle();
  };
  $('t-hammer').onclick = function () {
    var decoys = G.data.tiles.filter(function (t) { return t.decoy && !G.gone[t.id]; });
    if (!decoys.length) { toast('함정 글자가 없어요'); return; }
    if (S.coins < COST_HAMMER) { toast('코인이 부족해요'); return; }
    setCoins(S.coins - COST_HAMMER);
    SND.hammer();
    decoys.forEach(function (t) {
      Object.keys(G.fill).forEach(function (k) { if (G.fill[k] === t.id) delete G.fill[k]; });
      G.gone[t.id] = 1; G.used[t.id] = 1;
    });
    saveProg(); renderAll();
    toast('함정 글자 ' + decoys.length + '개 제거!');
  };
  $('t-reveal').onclick = function () {
    if (S.coins < COST_REVEAL) { toast('코인이 부족해요'); return; }
    var k = (G.sel && isOpen(G.sel)) ? G.sel : null;
    if (!k && G.wi >= 0) k = G.data.words[G.wi].cells.filter(isOpen)[0];
    if (!k) k = Object.keys(G.data.cells).filter(isOpen)[0];
    if (!k) return;
    var ch = G.data.cells[k].ch;
    returnTile(k);
    // 정답 글자 타일 찾기 (안 쓴 것 → 엉뚱한 칸에 놓인 것)
    var tile = G.data.tiles.filter(function (t) { return t.ch === ch && !G.used[t.id] && !t.decoy; })[0];
    if (!tile) {
      var wrongK = Object.keys(G.fill).filter(function (fk) { return G.data.tiles[G.fill[fk]].ch === ch; })[0];
      if (wrongK) { tile = G.data.tiles[G.fill[wrongK]]; returnTile(wrongK); }
    }
    if (!tile) tile = G.data.tiles.filter(function (t) { return t.ch === ch && !G.gone[t.id]; })[0];
    setCoins(S.coins - COST_REVEAL);
    SND.hint();
    if (tile) { G.gone[tile.id] = 1; G.used[tile.id] = 1; }
    G.locked[k] = 1;
    // 힌트로 단어가 완성됐는지 확인
    G.data.cells[k].words.forEach(function (wi) {
      var ww = G.data.words[wi];
      if (ww.cells.every(function (ck) { return cellState(ck) !== 'empty'; }) &&
          ww.cells.every(function (ck) { return cellChar(ck) === G.data.cells[ck].ch; })) {
        ww.cells.forEach(function (ck) {
          if (cellState(ck) === 'filled') { G.gone[G.fill[ck]] = 1; delete G.fill[ck]; G.locked[ck] = 1; }
        });
        flashWord(wi);
      }
    });
    saveProg();
    flashWord(G.data.cells[k].words[0]);
    if (checkClear()) return;
    advance(); renderAll();
  };

  // ---------- 클리어 ----------
  function checkClear() {
    var all = Object.keys(G.data.cells).every(function (k) { var s = cellState(k); return s === 'revealed' || s === 'locked'; });
    if (!all) return false;
    renderAll();
    var first = !S.done[G.lv];
    var reward = first ? 10 + Math.ceil(G.lv / 4) * 2 : 3;
    S.done[G.lv] = 1;
    S.unlocked = Math.max(S.unlocked, Math.min(WQ.TOTAL, G.lv + 1));
    S.prog = null;
    setCoins(S.coins + reward);
    SND.coin();
    coinPop('+' + reward + ' ₩');
    burstConfetti(ED_ID);
    setTimeout(function () { showClear(reward); }, 700);
    return true;
  }
  function showClear(reward) {
    $('clear-reward').textContent = '+' + reward + ' 코인';
    var box = $('clear-words'); box.innerHTML = '';
    $('chip-meaning').textContent = '단어를 누르면 뜻을 볼 수 있어요';
    G.data.words.forEach(function (w) {
      var b = document.createElement('button'); b.className = 'chip'; b.textContent = w.word;
      b.onclick = function () {
        box.querySelectorAll('.chip').forEach(function (x) { x.classList.remove('on'); });
        b.classList.add('on');
        $('chip-meaning').textContent = w.word + ' : ' + w.clue;
      };
      box.appendChild(b);
    });
    var last = G.lv >= WQ.TOTAL;
    $('btn-next').textContent = last ? '처음 화면으로' : '레벨 ' + (G.lv + 1);
    $('ov-clear').hidden = false;
    vibrate([30, 60, 30, 60, 60]);
    SND.clear();
  }
  $('btn-next').onclick = function () {
    $('ov-clear').hidden = true;
    if (G.lv >= WQ.TOTAL) {
      show('home');
      var doneMsg = '<p>' + MY_ED.name + ' 300단계를 모두 깨셨어요! 정말 대단해요.</p>' +
        (ED_ID === 'master' ? '<p style="margin-top:8px"><b>기본·고수·초고수 900단계</b>를 모두 정복했어요! 🏆</p>'
          : '<p style="margin-top:8px">더 어려운 판에도 도전해 보세요!</p>');
      dialog('🎉 전체 완료!', doneMsg);
      SND.fanfare(); burstConfetti(ED_ID);
      return;
    }
    startLevel(G.lv + 1);
  };
  $('btn-clear-home').onclick = function () { $('ov-clear').hidden = true; show('home'); };

  // ---------- 기타 ----------
  window.addEventListener('resize', function () {
    if (fxCanvas && fxCanvas.width) fxSize();
    if (G && $('screen-game').classList.contains('active')) { renderTiles(); renderBoard(); }
  });

  // 배경 반짝임 (판마다 분위기 다르게)
  (function petals() {
    var p = $('petals'); if (!p) return;
    var n = ED_ID === 'master' ? 38 : 30;
    for (var i = 0; i < n; i++) {
      var s = document.createElement('span');
      var isSpark = (i % 3 === 0);
      s.className = 'petal' + (isSpark ? (ED_ID === 'master' ? ' star' : ' spark') : (ED_ID === 'master' ? ' dust' : ''));
      if (isSpark) {
        s.style.left = (Math.random() * 100) + '%';
        s.style.top = (Math.random() * 92) + '%';
        s.style.animationDuration = (1.4 + Math.random() * 2.4) + 's';
        s.style.animationDelay = (-Math.random() * 3.6) + 's';
      } else {
        s.style.left = (Math.random() * 112 - 6) + '%';
        s.style.animationDuration = (6 + Math.random() * 11) + 's';
        s.style.animationDelay = (-Math.random() * 20) + 's';
        s.style.setProperty('--s', (0.55 + Math.random() * 0.9).toFixed(2));
        s.style.setProperty('--dx', (Math.random() * 180 - 90).toFixed(0) + 'px');
      }
      p.appendChild(s);
    }
  })();

  if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').then(function (reg) { reg.update(); }).catch(function () {});
    });
    // 새 버전이 설치되면 한 번 자동 새로고침
    var reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (reloaded) return; reloaded = true; location.reload();
    });
  }

  // ---------- 앱 설치 도우미 ----------
  var deferredPrompt = null;
  var ua = navigator.userAgent || '';
  var isStandalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  var isAndroid = /Android/i.test(ua);
  var isIOS = /iPhone|iPad|iPod/i.test(ua);
  var isKakao = /KAKAOTALK/i.test(ua);
  var isSamsung = /SamsungBrowser/i.test(ua);
  var isInApp = isKakao || /NAVER|Line\/|Instagram|FBAN|FBAV|DaumApps|wv\)|; wv|Genspark/i.test(ua);
  var installBtn = $('btn-install');
  var APP_NAME = document.querySelector('meta[name="apple-mobile-web-app-title"]').content;
  // 설치 버튼은 이미 앱(PWA)으로 실행 중이면 숨긴다 (한 번 설치하고 나면 거의 안 쓰는 버튼)
  if (isStandalone) {
    installBtn.hidden = true;
    installBtn.classList.add('installed');
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); deferredPrompt = e;
    installBtn.classList.add('ready');
  });
  window.addEventListener('appinstalled', function () {
    deferredPrompt = null;
    installBtn.hidden = true;
    installBtn.classList.add('installed');
    dialog('설치 완료 🎉', '<p>홈 화면에 <b>🌸 ' + APP_NAME + '</b> 아이콘이 생겼어요. 이제 아이콘으로 바로 실행하세요!</p>');
  });

  function chromeIntent() {
    var scheme = location.protocol === 'http:' ? 'http' : 'https';
    return 'intent://' + location.host + location.pathname.replace(/[^/]*$/, '') + 'index.html#Intent;scheme=' + scheme + ';package=com.android.chrome;end';
  }
  function siteUrl() { return location.origin + location.pathname.replace(/[^/]*$/, ''); }

  installBtn.onclick = function () {
    // 0) 이미 설치된 앱 안에서 실행 중
    if (isStandalone) {
      dialog('이미 앱으로 실행 중', '<p>지금 화면이 바로 설치된 <b>' + APP_NAME + '</b> 앱이에요. 그래서 주소창과 ⋮ 메뉴가 없어요.</p><p style="margin-top:8px">새로 설치하고 싶으면 홈 화면 아이콘을 길게 눌러 삭제한 뒤, 크롬에서 주소를 열고 이 버튼을 다시 누르세요.</p>', [{ label: '확인' }]);
      return;
    }
    // 1) 크롬 등에서 바로 설치 가능한 경우: 버튼 한 번으로 설치 창
    if (deferredPrompt) {
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function () { deferredPrompt = null; });
      return;
    }
    // 2) 카카오톡·네이버 등 앱 안의 브라우저: 메뉴가 없으니 크롬으로 열기
    if (isInApp && isAndroid) {
      var openUrl = isKakao ? 'kakaotalk://web/openExternal?url=' + encodeURIComponent(siteUrl()) : chromeIntent();
      dialog('크롬에서 열어야 설치돼요',
        '<p>지금은 <b>다른 앱 안의 화면</b>이라 설치 메뉴가 없어요.</p>' +
        '<a class="big-act" href="' + openUrl + '">① 크롬으로 열기</a>' +
        '<p style="margin-top:10px">크롬이 열리면 맨 아래 <b>📲 앱 설치</b> 버튼을 누르세요.</p>' +
        '<p style="margin-top:8px;font-size:14px;color:#666">안 열리면 아래 주소를 길게 눌러 복사 → 크롬 주소창에 붙여넣기</p>' +
        '<div class="url-box">' + siteUrl() + '</div>',
        [{ label: '닫기' }]);
      return;
    }
    // 3) 삼성 인터넷
    if (isSamsung) {
      dialog('삼성 인터넷에서 설치',
        '<ol class="steps">' +
        '<li>주소창 오른쪽의 <b>⬇ 설치 아이콘</b>이 보이면 누르세요.</li>' +
        '<li>없으면 화면 <b>맨 아래 오른쪽 ≡ (줄 3개)</b> 버튼 → <b>현재 페이지 추가</b> → <b>홈 화면</b></li>' +
        '</ol>' +
        '<a class="big-act" href="' + chromeIntent() + '">크롬으로 열어서 설치하기 (더 쉬움)</a>',
        [{ label: '닫기' }]);
      return;
    }
    // 4) 아이폰
    if (isIOS) {
      dialog('아이폰에서 설치',
        '<ol class="steps"><li><b>Safari</b>로 열어 주세요.</li><li>아래쪽 <b>공유 버튼(□↑)</b> 누르기</li><li><b>홈 화면에 추가</b> → <b>추가</b></li></ol>',
        [{ label: '닫기' }]);
      return;
    }
    // 5) 크롬인데 설치 창이 아직 준비 안 된 경우
    dialog('크롬에서 설치',
      '<ol class="steps">' +
      '<li>화면 <b>맨 위 오른쪽 끝의 점 3개 ⋮</b>를 누르세요. (주소창 옆)</li>' +
      '<li><b>홈 화면에 추가</b> 또는 <b>앱 설치</b>를 누르세요.</li>' +
      '<li><b>설치</b>를 누르면 끝!</li>' +
      '</ol>' +
      '<p style="font-size:14px;color:#666;margin-top:6px">⋮ 가 안 보이면 화면을 살짝 아래로 내려 보세요. 주소창이 나타나요.</p>' +
      (isAndroid ? '<a class="big-act pink" href="' + chromeIntent() + '">크롬 앱으로 다시 열기</a>' : ''),
      [{ label: '닫기' }]);
  };

  setCoins(S.coins);
  show('home');
  if ($('btn-diagnose')) $('btn-diagnose').onclick = openQuiz;
  if ($('diag-done')) $('diag-done').onclick = function () {
    dialog('실력 진단 완료', '<p>실력 진단은 <b>세 판을 통틀어 한 번만</b> 볼 수 있어요.</p>' +
      '<p style="margin-top:8px">처음부터 다시 진단받으려면 홈의 <b>기록 초기화</b>를 누른 뒤 다시 도전해 주세요.</p>', [{ label: '확인' }]);
  };
  // 주소 뒤의 ?level=레벨(또는 ?play=레벨)은 이미 열린 단계만 바로 시작한다 (잠긴 단계는 열지 않음)
  var qp = parseInt((location.search.match(/[?&](?:level|play)=(\d+)/) || [])[1], 10);
  if (qp >= 1 && qp <= WQ.TOTAL) {
    if (qp <= S.unlocked) { S.seenHowto = true; startLevel(qp); }
    else { toast('이전 단계를 먼저 깨 주세요!'); }
  }


  // ---------- 실력 진단 (5문제 객관식) ----------
  var QUIZ = [
    { note: '기본 어휘', q: '하늘에 떠 있는 작은 물방울 덩어리는?', c: ['무지개', '구름', '바람', '안개'], a: 1 },
    { note: '중급 어휘', q: '"봄꽃이 필 무렵 갑자기 찾아오는 추위"를 이르는 말은?', c: ['열대야', '된서리', '꽃샘추위', '장마전선'], a: 2 },
    { note: '고급 사자성어', q: '"겉으로는 훌륭해 보이나 속은 보잘것없음"을 뜻하는 사자성어는?', c: ['군계일학', '어부지리', '주객전도', '양두구육'], a: 3 },
    { note: '상급 사자성어', q: '"뽕나무밭이 변하여 푸른 바다가 된다"는 뜻으로, 세상이 몰라볼 만큼 바뀜을 이르는 말은?', c: ['상전벽해', '새옹지마', '우공이산', '조삼모사'], a: 0 },
    { note: '초고수 어휘', q: '"하늘의 옷은 바느질한 자국이 없다"는 뜻으로, 문장이나 말씨가 조금도 억지 없이 자연스러움을 이르는 말은?', c: ['파죽지세', '천의무봉', '일사천리', '무용지물'], a: 1 }
  ];
  var RECS = [
    { ed: 'base', lv: 1, text: '기본 어휘부터 차근차근! 기본판 1단계에서 시작해 보세요.' },
    { ed: 'base', lv: 151, text: '기본 실력은 탄탄해요! 기본판 151단계(6글자·전문 용어)부터 도전해 보세요.' },
    { ed: 'hard', lv: 1, text: '어휘 실력이 좋아요! 고수판 1단계부터 시작해 보세요.' },
    { ed: 'hard', lv: 151, text: '상당한 어휘력이에요! 고수판 151단계부터 도전해 보세요.' },
    { ed: 'master', lv: 1, text: '최고 수준이에요! 초고수판 1단계로 바로 가 보세요.' }
  ];
  var QZ = null;
  function openQuiz() {
    if (readDiag()) {
      dialog('실력 진단은 한 번만', '<p>이미 실력 진단을 마쳤어요. 진단은 <b>세 판에서 딱 한 번</b> 볼 수 있어요.</p>' +
        '<p style="margin-top:8px">처음부터 다시 진단받으려면 홈의 <b>기록 초기화</b>를 누른 뒤 다시 도전해 주세요.</p>', [{ label: '확인' }]);
      return;
    }
    QZ = { idx: 0, correct: 0, answered: false, picks: [], saved: false }; show('quiz'); renderQuiz();
  }
  function renderQuiz() {
    var body = $('quiz-body'); if (!body) return;
    $('quiz-step').textContent = Math.min(QZ.idx + 1, QUIZ.length) + ' / ' + QUIZ.length;
    if (QZ.idx >= QUIZ.length) { renderQuizResult(); return; }
    var q = QUIZ[QZ.idx];
    var html = '<div class="quiz-card">' +
      '<div class="quiz-dots">' + QUIZ.map(function (_, i) {
        return '<span class="qdot' + (i < QZ.idx ? ' on' : (i === QZ.idx ? ' now' : '')) + '"></span>';
      }).join('') + '</div>' +
      '<div class="quiz-tag">' + q.note + '</div>' +
      '<h3 class="quiz-q">' + q.q + '</h3>' +
      '<div class="quiz-choices">' + q.c.map(function (ch, i) {
        return '<button class="quiz-choice" data-i="' + i + '"><span class="choice-no">' + (i + 1) + '</span>' + ch + '</button>';
      }).join('') + '</div>' +
      '</div>';
    body.innerHTML = html;
    body.querySelectorAll('.quiz-choice').forEach(function (b) {
      b.onclick = function () { answerQuiz(parseInt(b.getAttribute('data-i'), 10)); };
    });
  }
  function answerQuiz(i) {
    if (!QZ || QZ.answered) return;
    QZ.answered = true;
    var q = QUIZ[QZ.idx], ok = i === q.a;
    QZ.picks.push(i);
    if (ok) QZ.correct++;
    var btns = $('quiz-body').querySelectorAll('.quiz-choice');
    btns.forEach(function (b, k) { b.disabled = true; if (k === q.a) b.classList.add('right'); });
    if (!ok && btns[i]) btns[i].classList.add('wrong');
    if (ok) { SND.correct(3); vibrate(20); } else { SND.wrong(); vibrate(60); }
    setTimeout(function () { QZ.idx++; QZ.answered = false; renderQuiz(); }, ok ? 620 : 1000);
  }
  function renderQuizResult() {
    var score = QZ.correct;
    var rec = score <= 1 ? RECS[0] : RECS[score - 1];
    var recEd = EDITIONS[rec.ed] || EDITIONS.base;
    var recName = recEd.name + ' ' + rec.lv + '단계';
    var same = rec.ed === ED_ID;
    var medal = ['🌱', '🌱', '🌿', '🌳', '⭐', '👑'][score];
    // 결과가 나오는 순간 점수에 맞는 잠금을 정확히 열어 주고, 진단 1회 완료를 기록한다 (다시 풀기 불가)
    if (!QZ.saved) { QZ.saved = true; applyDiagUnlock(score, rec.ed, rec.lv); }
    var unlockTxt = DIAG_UNLOCK_TEXT[Math.max(0, Math.min(5, score))];
    var body = $('quiz-body');
    body.innerHTML = '<div class="quiz-card result">' +
      '<div class="quiz-medal">' + medal + '</div>' +
      '<div class="quiz-score"><b>' + score + '</b> / ' + QUIZ.length + '</div>' +
      '<div class="quiz-gauge"><div class="quiz-gauge-fill" style="width:' + Math.round(score / QUIZ.length * 100) + '%"></div></div>' +
      '<p class="quiz-rec">' + rec.text + '</p>' +
      '<div class="quiz-rec-badge">추천 시작점 · ' + recName + '</div>' +
      '<div class="quiz-unlock-note">🔓 ' + unlockTxt + '</div>' +
      '<button class="big-btn" id="quiz-go">' + (same ? recName + ' 바로 시작' : recName + ' 시작 →') + '</button>' +
      '<div class="quiz-once-note">실력 진단은 세 판을 통틀어 한 번만 볼 수 있어요.<br>처음부터 다시 하려면 홈의 기록 초기화를 눌러 주세요.</div>' +
      '<div class="quiz-actions"><button class="link-btn" id="quiz-home">홈으로</button></div>' +
      '</div>';
    $('quiz-step').textContent = '결과';
    $('quiz-go').onclick = function () {
      if (same) startLevel(rec.lv);
      else location.href = editionUrl(rec.ed, rec.lv);
    };
    $('quiz-home').onclick = function () { show('home'); };
    burstConfetti(ED_ID);
    SND.fanfare();
  }

  // ---------- 반짝 효과 (폭죽 · 코인 팝 · 타일 팝) ----------
  function popTile(id) {
    var el = document.querySelector('.tile[data-id="' + id + '"]');
    if (!el) return;
    el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  }
  function coinPop(text) {
    var el = document.createElement('span');
    el.className = 'coin-pop'; el.textContent = text;
    document.body.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1150);
  }
  var fxCanvas = null, fxCtx = null, fxParts = [], fxRunning = false, fxLast = 0, fxEnd = 0;
  var FX_COLORS = {
    base: ['#ff8fb1', '#ffd166', '#7cc4f2', '#9be7a6', '#ffffff', '#ffb36b'],
    hard: ['#ff9ec0', '#ffe27a', '#b9a4ff', '#7fe0ff', '#ffffff', '#ff7a9e'],
    master: ['#f6d365', '#ffe9a8', '#37d39a', '#7bf1c4', '#ffffff', '#c9a227']
  };
  function ensureFx() {
    if (!fxCanvas) { fxCanvas = $('fx'); if (fxCanvas) fxCtx = fxCanvas.getContext('2d'); }
  }
  function fxSize() {
    ensureFx(); if (!fxCanvas) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    fxCanvas.width = Math.floor(window.innerWidth * dpr);
    fxCanvas.height = Math.floor(window.innerHeight * dpr);
    fxCanvas.style.width = window.innerWidth + 'px';
    fxCanvas.style.height = window.innerHeight + 'px';
    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function burstConfetti(ed) {
    ensureFx(); if (!fxCanvas) return;
    if (!fxCanvas.width) fxSize();
    var colors = FX_COLORS[ed] || FX_COLORS.base;
    var W = window.innerWidth, H = window.innerHeight;
    for (var i = 0; i < 110; i++) {
      var ang = Math.random() * Math.PI * 2, spd = 3 + Math.random() * 8;
      fxParts.push({
        x: W / 2 + (Math.random() - 0.5) * W * 0.5, y: H * 0.42 + (Math.random() - 0.5) * 60,
        vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 5 - Math.random() * 4,
        g: 0.16 + Math.random() * 0.1, w: 6 + Math.random() * 7, h: 8 + Math.random() * 10,
        rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.4, color: colors[i % colors.length],
        life: 95 + Math.random() * 55, age: 0, round: i % 4 === 0
      });
    }
    fxEnd = performance.now() + 4200;
    if (!fxRunning) { fxRunning = true; fxLast = performance.now(); requestAnimationFrame(fxStep); }
  }
  function fxStep(now) {
    var dt = Math.min(2.4, (now - fxLast) / 16.67); fxLast = now;
    var W = window.innerWidth, H = window.innerHeight;
    fxCtx.clearRect(0, 0, W, H);
    for (var i = fxParts.length - 1; i >= 0; i--) {
      var p = fxParts[i]; p.age += dt; p.vy += p.g * dt; p.vx *= (1 - 0.012 * dt);
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      if (p.age > p.life || p.y > H + 40) { fxParts.splice(i, 1); continue; }
      var a = Math.max(0, 1 - p.age / p.life);
      fxCtx.save(); fxCtx.globalAlpha = Math.min(1, a * 1.6); fxCtx.translate(p.x, p.y); fxCtx.rotate(p.rot); fxCtx.fillStyle = p.color;
      if (p.round) { fxCtx.beginPath(); fxCtx.arc(0, 0, p.w / 2, 0, 6.28); fxCtx.fill(); }
      else { fxCtx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * (0.55 + 0.45 * Math.abs(Math.cos(p.rot * 1.4)))); }
      fxCtx.restore();
    }
    if (fxParts.length && now < fxEnd + 1500) requestAnimationFrame(fxStep);
    else { fxParts = []; fxCtx.clearRect(0, 0, W, H); fxRunning = false; }
  }

  // 디버그/테스트용
  window.__WQ_APP = { start: startLevel, state: function () { return G; }, quiz: openQuiz, edition: ED_ID, storeKey: STORE_KEY,
    save: function () { return S; }, nextLevel: nextLevel, unlocked: function () { return S.unlocked; }, diag: readDiag, levels: renderLevels };
})();
