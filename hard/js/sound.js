/* 효과음 v2 – Web Audio로 직접 합성 (외부 소리 파일 없음, 오프라인 OK)
 * 경쾌하고 활기찬 마림바·차임·팡파르 사운드. 판(기본/고수/초고수)마다 설정을 따로 저장. */
window.WQSound = (function () {
  'use strict';
  var ED = window.WQ_EDITION || 'base';
  var KEY = 'wq_snd_' + ED;
  var on = true;
  try { on = localStorage.getItem(KEY) !== 'off'; } catch (e) {}
  var ctx = null, master = null;

  function ac() {
    if (!on) return null;
    if (!ctx) {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
      master = ctx.createGain(); master.gain.value = 0.5;
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.18;
      master.connect(comp); comp.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }
  // 첫 터치에서 오디오 잠금 해제 (브라우저 자동재생 정책)
  function unlock() { if (on) { var c = ac(); if (c && c.state === 'suspended') c.resume(); } }
  ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) {
    window.addEventListener(ev, unlock, { passive: true });
  });

  // 한 음 (빠른 어택 + 자연 감쇠)
  function tone(o) {
    var c = ac(); if (!c) return;
    var t0 = c.currentTime + (o.t || 0);
    var dur = o.dur || 0.2, vol = o.vol == null ? 0.25 : o.vol;
    var osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t0);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + (o.attack || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.03);
  }
  // 짧은 틱 (필터 거친 노이즈)
  function click(t, vol, freq, q) {
    var c = ac(); if (!c) return;
    var t0 = c.currentTime + (t || 0);
    var len = Math.floor(c.sampleRate * 0.03);
    var buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
    var src = c.createBufferSource(); src.buffer = buf;
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq || 3600; bp.Q.value = q || 1.3;
    var g = c.createGain(); g.gain.value = vol == null ? 0.3 : vol;
    src.connect(bp); bp.connect(g); g.connect(master);
    src.start(t0);
  }
  // 마림바 같은 또렷한 '톡' (기본음 + 4배음 + 옥타브 반짝임)
  function marimba(f, t, vol, dur) {
    tone({ f: f, t: t, type: 'sine', dur: dur || 0.24, vol: vol == null ? 0.27 : vol, attack: 0.003 });
    tone({ f: f * 4, t: t, type: 'sine', dur: 0.05, vol: 0.05 });
    tone({ f: f * 2, t: t + 0.005, type: 'triangle', dur: (dur || 0.24) * 0.5, vol: 0.045 });
  }
  function chime(f, t, vol, dur) {
    tone({ f: f, t: t, type: 'sine', dur: dur || 0.42, vol: vol == null ? 0.16 : vol, attack: 0.004 });
    tone({ f: f * 2.01, t: t, type: 'sine', dur: (dur || 0.42) * 0.55, vol: 0.045 });
    tone({ f: f * 3, t: t, dur: 0.12, vol: 0.025 });
  }
  var SCALE = [0, 2, 4, 5, 7, 9, 11, 12, 14]; // 장음계 상승 간격(반음)

  var api = {
    // 버튼·칸 누를 때: 맑은 나무 클릭
    tap: function () { click(0, 0.24, 3800, 1.4); tone({ f: 1560, f2: 1240, dur: 0.05, vol: 0.11, attack: 0.002 }); },
    // 글자 놓을 때: 연속으로 채울수록 음이 올라가는 마림바 팝
    place: function (streak) {
      var step = Math.max(0, Math.min((streak || 1) - 1, SCALE.length - 1));
      var f = 523.25 * Math.pow(2, SCALE[step] / 12);
      click(0, 0.2, 2400, 1.2);
      marimba(f, 0, 0.26, 0.22);
      tone({ f: f * 3, t: 0.01, dur: 0.07, vol: 0.028 });
    },
    // 단어 정답: 반짝이는 장3화음 아르페지오 (콤보가 쌓이면 살짝 높게)
    correct: function (streak) {
      var up = Math.min(4, Math.max(0, (streak || 1) - 1));
      var base = 523.25 * Math.pow(2, up / 12);
      [1, 1.25, 1.5, 2].forEach(function (r, i) {
        chime(base * r, 0.03 + i * 0.065, 0.17, 0.4);
      });
      [2093, 2637, 3136].forEach(function (f, i) {
        tone({ f: f, t: 0.3 + i * 0.05, dur: 0.28, vol: 0.05, type: 'sine' });
      });
      click(0.02, 0.18, 5400, 1.0);
    },
    // 오답: 부드러운 통통 튀는 소리 (귀 아프지 않게)
    wrong: function () {
      tone({ f: 246.9, f2: 185, dur: 0.16, type: 'triangle', vol: 0.22 });
      tone({ f: 196, f2: 146.8, t: 0.12, dur: 0.24, type: 'triangle', vol: 0.2 });
      tone({ f: 98, t: 0, dur: 0.2, type: 'sine', vol: 0.12 });
    },
    // 힌트: 올라가는 두 음 플럭
    hint: function () {
      tone({ f: 880, dur: 0.1, type: 'triangle', vol: 0.18 });
      tone({ f: 1174.7, t: 0.08, dur: 0.18, type: 'sine', vol: 0.16 });
      click(0.01, 0.15, 4200, 1.0);
    },
    // 함정 제거: 묵직한 쿵 + 반짝
    hammer: function () {
      tone({ f: 150, f2: 70, dur: 0.18, type: 'sine', vol: 0.32 });
      click(0, 0.3, 900, 0.8);
      chime(1568, 0.09, 0.1, 0.25);
    },
    // 섞기: 사각사각 돌아가는 소리
    shuffle: function () {
      click(0, 0.22, 2600, 1.0); click(0.05, 0.2, 3200, 1.0); click(0.1, 0.18, 3800, 1.0); click(0.15, 0.14, 4400, 1.0);
    },
    // 코인: 짤랑
    coin: function () {
      tone({ f: 1975.5, dur: 0.12, vol: 0.12 }); tone({ f: 2637, t: 0.06, dur: 0.22, vol: 0.1 });
    },
    // 스테이지 클리어: 신나는 팡파르 화음 + 상승 반짝임
    clear: function () {
      [523.25, 659.25, 783.99, 1046.5].forEach(function (f) { tone({ f: f, type: 'triangle', dur: 0.38, vol: 0.12 }); });
      [659.25, 783.99, 1046.5, 1318.5, 1568, 2093].forEach(function (f, i) {
        chime(f, 0.12 + i * 0.075, 0.15, 0.36);
      });
      [2093, 2637, 3136, 3520].forEach(function (f, i) { tone({ f: f, t: 0.62 + i * 0.045, dur: 0.42, vol: 0.05 }); });
      tone({ f: 130.8, t: 0, type: 'triangle', dur: 0.34, vol: 0.12 });
      click(0.12, 0.2, 6000, 0.8);
    },
    // 진단 완료: 반짝반짝 승리 멜로디
    fanfare: function () {
      [523.25, 587.33, 659.25, 783.99, 880, 1046.5].forEach(function (f, i) {
        chime(f, i * 0.085, 0.16, 0.34);
      });
      [1046.5, 1318.5, 1568].forEach(function (f) { tone({ f: f, type: 'triangle', t: 0.52, dur: 0.55, vol: 0.1 }); });
      [2093, 2637, 3136, 4186].forEach(function (f, i) { tone({ f: f, t: 0.58 + i * 0.05, dur: 0.4, vol: 0.05 }); });
      click(0.02, 0.22, 5600, 0.9);
    },
    isOn: function () { return on; },
    toggle: function () {
      on = !on;
      try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) {}
      if (on) { unlock(); api.place(2); }
      return on;
    }
  };
  return api;
})();
