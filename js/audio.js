/* Små lyde genereret med WebAudio – ingen lydfiler at hoste. */
(function (root) {
  'use strict';

  var ctx = null;
  var enabled = true;

  function ensure() {
    if (!enabled) return null;
    if (!ctx) {
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, start, dur, gain, type) {
    var c = ensure();
    if (!c) return;
    var t0 = c.currentTime + start;
    var osc = c.createOscillator();
    var g = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  var sounds = {
    key: function () { tone(620, 0, 0.045, 0.045, 'triangle'); },
    del: function () { tone(320, 0, 0.05, 0.045, 'triangle'); },
    flip: function () { tone(520, 0, 0.06, 0.05, 'triangle'); },
    bad: function () { tone(160, 0, 0.16, 0.07, 'sawtooth'); },
    win: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, i * 0.09, 0.28, 0.08, 'triangle'); }); },
    lose: function () { [440, 370, 294, 220].forEach(function (f, i) { tone(f, i * 0.12, 0.3, 0.07, 'sine'); }); }
  };

  function play(name) {
    if (!enabled) return;
    var fn = sounds[name];
    if (fn) { try { fn(); } catch (e) { /* ignorér */ } }
  }

  function setEnabled(on) {
    enabled = !!on;
    if (enabled) ensure();
  }

  // Lyd må først startes efter en brugerhandling på iOS.
  function unlock() { ensure(); }

  function vibrate(pattern) {
    if (root.navigator && typeof root.navigator.vibrate === 'function') {
      try { root.navigator.vibrate(pattern); } catch (e) { /* ignorér */ }
    }
  }

  root.ORDLE = root.ORDLE || {};
  root.ORDLE.audio = { play: play, setEnabled: setEnabled, unlock: unlock, vibrate: vibrate };
})(window);
