/* Ordle – DOM, input og animationer. */
(function () {
  'use strict';

  var G = window.ORDLE.game;
  var S = window.ORDLE.storage;
  var A = window.ORDLE.audio;
  var LEN = G.LEN;
  var TRIES = G.TRIES;

  var $ = function (id) { return document.getElementById(id); };

  var boardEl = $('board');
  var kbEl = $('keyboard');

  var state = null;
  var stats = null;
  var current = '';          // bogstaver tastet i den aktive række
  var busy = false;          // sandt mens en række vendes
  var tiles = [];            // tiles[række][plads]
  var rows = [];
  var keyEls = {};

  var settings = {
    sound: true,
    haptics: true,
    light: false,
    colorblind: false,
    seenHelp: false        // reglerne vises kun af sig selv første gang
  };

  // Dansk tastatur. Æ, Ø og Å hører hjemme på rækkerne som på en rigtig
  // dansk maskine: Å efter P, og Æ og Ø efter L.
  var LAYOUT = [
    'qwertyuiopå',
    'asdfghjklæø',
    '\nzxcvbnm\b'
  ];

  /* ================= opsætning ================= */

  function init() {
    var stored = S.loadSettings();
    if (stored) Object.keys(settings).forEach(function (k) {
      if (typeof stored[k] === 'boolean') settings[k] = stored[k];
    });

    stats = S.loadStats() || G.emptyStats();
    if (!Array.isArray(stats.dist) || stats.dist.length !== TRIES) stats = G.emptyStats();

    buildBoard();
    buildKeyboard();
    applySettings();

    var saved = S.allowed() ? G.deserialize(S.loadGame()) : null;
    state = saved || G.newGame('daily');

    restore();
    bind();

    // Reglerne popper kun op for en ny spiller. Ellers ville de dukke op hver
    // gang et nyt døgn begynder, for så er der jo intet gemt spil at hente.
    if (S.consent() === null) {
      openSheet('sheetConsent');
    } else if (!settings.seenHelp) {
      showHelp();
    }

    if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
      navigator.serviceWorker.register('sw.js').catch(function () { /* offline er valgfrit */ });
    }
  }

  function applySettings() {
    document.body.classList.toggle('light', settings.light);
    document.body.classList.toggle('cb', settings.colorblind);
    A.setEnabled(settings.sound);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', settings.light ? '#e7ebf9' : '#11142a');
    $('optSound').checked = settings.sound;
    $('optHaptics').checked = settings.haptics;
    $('optLight').checked = settings.light;
    $('optColorblind').checked = settings.colorblind;
    $('optSave').checked = S.allowed();
    $('storageNote').textContent = S.allowed()
      ? 'Dine data ligger kun i denne browser (' + (S.usesLocalStorage ? 'localStorage' : 'cookies') + ') og forlader aldrig enheden.'
      : 'Uden lagring nulstilles spillet, når du lukker fanen.';
  }

  function persistSettings() { S.saveSettings(settings); }
  function persistGame() { if (S.allowed()) S.saveGame(G.serialize(state)); }
  function persistStats() { if (S.allowed()) S.saveStats(stats); }

  /* ================= opbygning ================= */

  function buildBoard() {
    boardEl.innerHTML = '';
    tiles = [];
    rows = [];
    for (var r = 0; r < TRIES; r++) {
      var row = document.createElement('div');
      row.className = 'row';
      row.setAttribute('role', 'row');
      var line = [];
      for (var c = 0; c < LEN; c++) {
        var t = document.createElement('div');
        t.className = 'tile';
        t.setAttribute('role', 'gridcell');
        row.appendChild(t);
        line.push(t);
      }
      boardEl.appendChild(row);
      tiles.push(line);
      rows.push(row);
    }
  }

  function buildKeyboard() {
    kbEl.innerHTML = '';
    keyEls = {};
    LAYOUT.forEach(function (spec) {
      var row = document.createElement('div');
      row.className = 'krow';
      for (var i = 0; i < spec.length; i++) {
        var ch = spec.charAt(i);
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'key';
        if (ch === '\n') {
          b.classList.add('wide');
          b.textContent = 'Gæt';
          b.dataset.key = 'enter';
          b.setAttribute('aria-label', 'Gæt ordet');
        } else if (ch === '\b') {
          b.classList.add('wide');
          b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 5H9L3 12l6 7h12z"/><path d="M17 9.5 12.5 14M12.5 9.5 17 14"/></svg>';
          b.dataset.key = 'back';
          b.setAttribute('aria-label', 'Slet bogstav');
        } else {
          b.textContent = ch;
          b.dataset.key = ch;
          keyEls[ch] = b;
        }
        row.appendChild(b);
      }
      kbEl.appendChild(row);
    });
  }

  /* ================= tegning ================= */

  function setSubtitle() {
    $('subTitle').textContent = state.mode === 'daily' ? 'Dagens ord · nr. ' + state.day : 'Fri leg';
  }

  // Tegner hele brættet op fra tilstanden, uden animation.
  function restore() {
    setSubtitle();
    current = '';
    busy = false;

    for (var r = 0; r < TRIES; r++) {
      for (var c = 0; c < LEN; c++) {
        var t = tiles[r][c];
        t.className = 'tile';
        t.textContent = '';
        t.removeAttribute('aria-label');
      }
    }

    state.guesses.forEach(function (g, r) {
      var marks = G.score(g, state.answer);
      for (var c = 0; c < LEN; c++) paint(tiles[r][c], g.charAt(c), marks[c]);
    });

    paintKeyboard();

    if (state.status !== 'playing') showResult(false);
  }

  function paint(tile, ch, mark) {
    tile.textContent = ch;
    tile.className = 'tile filled ' + mark;
    tile.setAttribute('aria-label', ch + ': ' + ({
      correct: 'rigtig plads', present: 'forkert plads', absent: 'ikke i ordet'
    }[mark]));
  }

  function paintKeyboard() {
    var map = G.keyboardState(state.guesses, state.answer);
    Object.keys(keyEls).forEach(function (ch) {
      keyEls[ch].className = 'key' + (map[ch] ? ' ' + map[ch] : '');
    });
  }

  function drawCurrent() {
    var row = tiles[state.guesses.length];
    if (!row) return;
    for (var c = 0; c < LEN; c++) {
      var ch = current.charAt(c);
      row[c].textContent = ch;
      row[c].className = 'tile' + (ch ? ' filled' : '');
    }
  }

  var toastTimer = null;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 1900);
  }

  function buzz(pattern) {
    if (settings.haptics) A.vibrate(pattern);
  }

  function shakeRow(r) {
    var row = rows[r];
    if (!row) return;
    row.classList.remove('shake');
    void row.offsetWidth;
    row.classList.add('shake');
    setTimeout(function () { row.classList.remove('shake'); }, 520);
  }

  /* ================= input ================= */

  function typeLetter(ch) {
    if (busy || state.status !== 'playing') return;
    if (current.length >= LEN) return;
    current += ch;
    drawCurrent();
    A.play('key');
    buzz(6);
  }

  function backspace() {
    if (busy || state.status !== 'playing') return;
    if (!current.length) return;
    current = current.slice(0, -1);
    drawCurrent();
    A.play('del');
  }

  function enter() {
    if (busy || state.status !== 'playing') return;
    var r = state.guesses.length;

    if (current.length < LEN) {
      shakeRow(r);
      A.play('bad');
      buzz([10, 40, 10]);
      toast('Der mangler bogstaver');
      return;
    }

    var res = G.submit(state, current);
    if (!res.ok) {
      shakeRow(r);
      A.play('bad');
      buzz([10, 40, 10]);
      toast(res.reason === 'repeat' ? 'Du har allerede gættet det' : 'Ordet findes ikke');
      return;
    }

    var guess = current;
    current = '';
    reveal(r, guess, res.marks, res.status);
  }

  // Vender rækken ét felt ad gangen. Farven sættes midtvejs i hvert flip,
  // hvor feltet står på kant, så den ikke ses før.
  function reveal(r, guess, marks, status) {
    busy = true;
    var STEP = 170;
    var HALF = 250;

    for (var c = 0; c < LEN; c++) {
      (function (c) {
        setTimeout(function () {
          var t = tiles[r][c];
          t.classList.add('reveal');
          A.play('flip');
          setTimeout(function () {
            paint(t, guess.charAt(c), marks[c]);
            t.classList.add('reveal');
          }, HALF);
        }, c * STEP);
      })(c);
    }

    setTimeout(function () {
      paintKeyboard();
      busy = false;
      persistGame();

      if (status === 'won') {
        rows[r].classList.add('win');
        A.play('win');
        buzz([20, 60, 20, 60, 40]);
        finish();
      } else if (status === 'lost') {
        A.play('lose');
        buzz([40, 80, 40]);
        finish();
      }
    }, (LEN - 1) * STEP + HALF + 260);
  }

  function finish() {
    if (state.mode === 'daily') {
      stats = G.recordDaily(stats, state);
      persistStats();
    }
    setTimeout(function () { showResult(true); }, state.status === 'won' ? 900 : 400);
  }

  /* ================= resultat og statistik ================= */

  function showResult(fresh) {
    var won = state.status === 'won';
    $('overBurst').textContent = won ? '🎉' : '🙈';
    $('overTitle').textContent = won
      ? ['Utroligt!', 'Fantastisk!', 'Flot!', 'Godt gået!', 'Sådan!', 'Puha – lige nøjagtig!'][state.guesses.length - 1]
      : 'Ikke i dag';
    $('overWord').textContent = state.answer;
    $('overNote').textContent = won
      ? 'Klaret på ' + state.guesses.length + (state.guesses.length === 1 ? ' forsøg' : ' forsøg')
      : 'Ordet var «' + state.answer + '»';

    var pct = stats.played ? Math.round(stats.won / stats.played * 100) : 0;
    $('stPlayed').textContent = stats.played;
    $('stPct').textContent = pct + '%';
    $('stStreak').textContent = stats.streak;
    $('stBest').textContent = stats.best;

    // Fordelingen tælles kun for «Dagens ord», så den er tom i fri leg.
    var max = Math.max.apply(null, stats.dist.concat([1]));
    var here = won && state.mode === 'daily' ? state.guesses.length : 0;
    $('dist').innerHTML = stats.dist.map(function (n, i) {
      var w = Math.max(8, Math.round(n / max * 100));
      return '<div class="distrow"><i>' + (i + 1) + '</i>' +
        '<div class="distbar' + (here === i + 1 ? ' here' : '') + '" style="width:' + w + '%">' + n + '</div></div>';
    }).join('');

    $('btnShare').textContent = state.mode === 'daily' ? 'Del resultat' : 'Kopiér resultat';
    openSheet('sheetOver');
    if (!fresh) { /* genindlæst spil – ingen lyd */ }
  }

  function doShare() {
    var text = G.shareText(state, settings.colorblind);
    var url = location.href.split('#')[0];
    var full = text + '\n' + url;

    if (navigator.share) {
      navigator.share({ text: full }).catch(function () { /* brugeren fortrød */ });
      return;
    }
    copy(full);
  }

  function copy(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text)
        .then(function () { toast('Kopieret til udklipsholder'); })
        .catch(function () { fallbackCopy(text); });
    } else {
      fallbackCopy(text);
    }
  }

  // navigator.clipboard kræver https – på file:// og http falder vi tilbage.
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    toast(ok ? 'Kopieret til udklipsholder' : 'Kunne ikke kopiere');
  }

  /* ================= nye spil ================= */

  function startGame(mode) {
    state = G.newGame(mode);
    current = '';
    S.clearGame();
    restore();
    persistGame();
  }

  // Er dagen skiftet, mens fanen lå i baggrunden? Så skal der et nyt ord til.
  function checkNewDay() {
    if (state.mode !== 'daily') return;
    if (state.date === G.dateKey()) return;
    closeSheet();
    startGame('daily');
    toast('Nyt døgn – nyt ord!');
  }

  /* ================= modaler ================= */

  var openId = null;

  function showHelp() {
    openSheet('sheetHelp');
    if (!settings.seenHelp) {
      settings.seenHelp = true;
      persistSettings();
    }
  }

  function openSheet(id) {
    closeSheet();
    openId = id;
    $('scrim').hidden = false;
    $(id).hidden = false;
  }

  function closeSheet() {
    if (openId) $(openId).hidden = true;
    openId = null;
    $('scrim').hidden = true;
  }

  /* ================= hændelser ================= */

  function bind() {
    kbEl.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.key') : null;
      if (!b || !kbEl.contains(b)) return;
      A.unlock();
      // Fjern fokus igen, ellers ville et tryk på mellemrum eller Retur
      // bagefter udløse den senest trykkede tast en gang til.
      b.blur();
      var k = b.dataset.key;
      if (k === 'enter') enter();
      else if (k === 'back') backspace();
      else typeLetter(k);
    });

    // Fysisk tastatur på Mac.
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closeSheet(); return; }
      if (openId) return;                       // et ark har fokus
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'Enter') { e.preventDefault(); enter(); return; }
      if (e.key === 'Backspace') { e.preventDefault(); backspace(); return; }

      var ch = e.key.toLowerCase();
      if (ch.length === 1 && G.ALPHABET.indexOf(ch) >= 0) {
        e.preventDefault();
        typeLetter(ch);
      }
    });

    $('btnMenu').addEventListener('click', function () { applySettings(); openSheet('sheetMenu'); });
    $('btnHelp').addEventListener('click', showHelp);
    $('btnStats').addEventListener('click', function () { showResult(false); });
    $('btnCloseMenu').addEventListener('click', closeSheet);
    $('btnCloseHelp').addEventListener('click', closeSheet);
    $('btnCloseOver').addEventListener('click', closeSheet);
    $('scrim').addEventListener('click', function () {
      if (openId === 'sheetConsent') return;
      closeSheet();
    });

    $('btnDaily').addEventListener('click', function () {
      closeSheet();
      if (state.mode === 'daily' && state.date === G.dateKey()) {
        toast('Du er allerede i gang med dagens ord');
        return;
      }
      startGame('daily');
    });

    $('btnFree').addEventListener('click', function () { closeSheet(); startGame('free'); });
    $('btnAgain').addEventListener('click', function () { closeSheet(); startGame('free'); });
    $('btnShare').addEventListener('click', doShare);

    $('btnConsentYes').addEventListener('click', function () {
      S.setConsent(true);
      applySettings();
      persistSettings();
      persistGame();
      persistStats();
      closeSheet();
      showHelp();
    });

    $('btnConsentNo').addEventListener('click', function () {
      S.setConsent(false);
      applySettings();
      closeSheet();
      showHelp();
    });

    $('optSave').addEventListener('change', function () {
      if (this.checked) {
        S.setConsent(true);
        persistSettings();
        persistGame();
        persistStats();
        toast('Spillet gemmes nu på denne enhed');
      } else {
        S.setConsent(false);
        stats = G.emptyStats();
        toast('Gemte data er slettet');
      }
      applySettings();
    });

    bindToggle('optSound', 'sound', function () {
      A.setEnabled(settings.sound);
      if (settings.sound) { A.unlock(); A.play('key'); }
    });
    bindToggle('optHaptics', 'haptics', function () { if (settings.haptics) buzz(15); });
    bindToggle('optLight', 'light', applySettings);
    bindToggle('optColorblind', 'colorblind', applySettings);

    $('btnWipe').addEventListener('click', function () {
      S.clearData();
      stats = G.emptyStats();
      toast('Gemte data er slettet');
    });

    // Ingen dobbelt-tryk-zoom midt i spillet.
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
    document.addEventListener('dblclick', function (e) { e.preventDefault(); });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        persistGame();
      } else {
        checkNewDay();
      }
    });
    window.addEventListener('focus', checkNewDay);
  }

  function bindToggle(id, key, after) {
    $(id).addEventListener('change', function () {
      settings[key] = this.checked;
      persistSettings();
      if (after) after();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
