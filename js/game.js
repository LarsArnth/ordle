/* Ordle – ren spil-logik. Rører aldrig DOM, så den kan testes for sig. */
(function (root) {
  'use strict';

  var LEN = 5;                 // bogstaver pr. ord
  var TRIES = 6;               // forsøg pr. spil
  var ALPHABET = 'abcdefghijklmnopqrstuvwxyzæøå';
  var SHIFT = 13;              // samme forskydning som i ordliste-filerne
  var EPOCH = Date.UTC(2026, 6, 26);   // 26. juli 2026 = Ordle 1

  /* ================= ordlister ================= */

  // Ordlisterne ligger forskudt i alfabetet, så dagens ord ikke står i klartekst.
  // Det er ikke kryptografi – kun en spærre mod et hurtigt kig i devtools.
  function unscramble(text) {
    var n = ALPHABET.length;
    var out = '';
    for (var i = 0; i < text.length; i++) {
      var p = ALPHABET.indexOf(text.charAt(i));
      out += p < 0 ? text.charAt(i) : ALPHABET.charAt((p - SHIFT % n + n) % n);
    }
    return out;
  }

  function split(text) {
    var out = [];
    for (var i = 0; i + LEN <= text.length; i += LEN) out.push(text.substr(i, LEN));
    return out;
  }

  var solutions = split(unscramble(root.ORDLE_SOLUTIONS || ''));
  var allowedSet = Object.create(null);
  split(unscramble(root.ORDLE_ALLOWED || '')).forEach(function (w) { allowedSet[w] = true; });
  solutions.forEach(function (w) { allowedSet[w] = true; });

  function isWord(w) { return !!allowedSet[String(w).toLowerCase()]; }

  /* ================= dagens ord ================= */

  // Dagsnummeret regnes ud fra brugerens egen kalenderdato, så ordet skifter
  // ved midnat lokalt – ikke midt om aftenen som en UTC-grænse ville give.
  function dayNumber(date) {
    var d = date || new Date();
    var local = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    return Math.floor((local - EPOCH) / 864e5) + 1;
  }

  function dateKey(date) {
    var d = date || new Date();
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function dailyWord(date) {
    var n = dayNumber(date);
    // Modulo holder spillet kørende hvis kalenderen løber tør for ord.
    var i = ((n - 1) % solutions.length + solutions.length) % solutions.length;
    return solutions[i];
  }

  function randomWord() {
    return solutions[Math.floor(Math.random() * solutions.length)];
  }

  /* ================= farvelægning ================= */

  /* To gennemløb, ellers farves dubletter forkert.
     1) Markér alle grønne og tæl kun de bogstaver i facit som IKKE blev grønne.
     2) Gå gættet igennem igen og giv gult så længe der er forekomster tilbage.
     Uden trin 1 ville "SEELE" mod "SELEN" give tre gule E'er i stedet for ét. */
  function score(guess, answer) {
    guess = String(guess).toLowerCase();
    answer = String(answer).toLowerCase();
    var res = new Array(guess.length);
    var left = Object.create(null);
    var i, ch;

    for (i = 0; i < guess.length; i++) {
      if (guess.charAt(i) === answer.charAt(i)) {
        res[i] = 'correct';
      } else {
        ch = answer.charAt(i);
        left[ch] = (left[ch] || 0) + 1;
      }
    }

    for (i = 0; i < guess.length; i++) {
      if (res[i]) continue;
      ch = guess.charAt(i);
      if (left[ch] > 0) {
        res[i] = 'present';
        left[ch]--;
      } else {
        res[i] = 'absent';
      }
    }
    return res;
  }

  /* Bedst kendte status pr. bogstav til tastaturet: grøn slår gul slår grå. */
  var RANK = { absent: 1, present: 2, correct: 3 };

  function keyboardState(guesses, answer) {
    var map = Object.create(null);
    guesses.forEach(function (g) {
      var s = score(g, answer);
      for (var i = 0; i < g.length; i++) {
        var ch = g.charAt(i);
        if (!map[ch] || RANK[s[i]] > RANK[map[ch]]) map[ch] = s[i];
      }
    });
    return map;
  }

  /* ================= spiltilstand ================= */

  function newGame(mode, date) {
    return {
      mode: mode === 'free' ? 'free' : 'daily',
      answer: mode === 'free' ? randomWord() : dailyWord(date),
      day: mode === 'free' ? null : dayNumber(date),
      date: mode === 'free' ? null : dateKey(date),
      guesses: [],
      status: 'playing'          // 'playing' | 'won' | 'lost'
    };
  }

  /* Returnerer {ok:false, reason:...} eller {ok:true, marks, status}. */
  function submit(state, guess) {
    guess = String(guess).toLowerCase();
    if (state.status !== 'playing') return { ok: false, reason: 'done' };
    if (guess.length !== LEN) return { ok: false, reason: 'short' };
    if (!isWord(guess)) return { ok: false, reason: 'unknown' };
    if (state.guesses.indexOf(guess) >= 0) return { ok: false, reason: 'repeat' };

    state.guesses.push(guess);
    var marks = score(guess, state.answer);
    if (guess === state.answer) state.status = 'won';
    else if (state.guesses.length >= TRIES) state.status = 'lost';
    return { ok: true, marks: marks, status: state.status };
  }

  /* ================= statistik ================= */

  function emptyStats() {
    return { played: 0, won: 0, streak: 0, best: 0, dist: [0, 0, 0, 0, 0, 0], lastDay: null };
  }

  /* Stimen tæller kun «Dagens ord», og kun når dagene følger efter hinanden. */
  function recordDaily(stats, state) {
    stats = stats || emptyStats();
    if (state.mode !== 'daily' || state.status === 'playing') return stats;
    if (stats.lastDay === state.day) return stats;      // allerede talt med

    stats.played++;
    if (state.status === 'won') {
      stats.won++;
      stats.dist[state.guesses.length - 1]++;
      stats.streak = (stats.lastDay === state.day - 1) ? stats.streak + 1 : 1;
      if (stats.streak > stats.best) stats.best = stats.streak;
    } else {
      stats.streak = 0;
    }
    stats.lastDay = state.day;
    return stats;
  }

  /* ================= deletekst ================= */

  /* Emoji-gitter uden bogstaver – delteksten må ikke røbe ordet. */
  function shareText(state, colorblind) {
    var head = state.mode === 'daily' ? 'Ordle ' + state.day : 'Ordle (fri leg)';
    var count = state.status === 'won' ? state.guesses.length : 'X';
    var glyph = colorblind
      ? { correct: '🟧', present: '🟦', absent: '⬜' }
      : { correct: '🟩', present: '🟨', absent: '⬜' };

    var rows = state.guesses.map(function (g) {
      return score(g, state.answer).map(function (m) { return glyph[m]; }).join('');
    });
    return head + ' ' + count + '/' + TRIES + '\n\n' + rows.join('\n');
  }

  /* ================= gem og hent ================= */

  function serialize(state) {
    return {
      mode: state.mode, answer: state.answer, day: state.day,
      date: state.date, guesses: state.guesses.slice(), status: state.status
    };
  }

  /* Et gemt «Dagens ord» fra i går kasseres, så der starter et nyt spil. */
  function deserialize(data, date) {
    if (!data || !data.answer || !Array.isArray(data.guesses)) return null;
    if (data.answer.length !== LEN) return null;
    if (data.mode === 'daily' && data.date !== dateKey(date)) return null;
    return {
      mode: data.mode === 'free' ? 'free' : 'daily',
      answer: data.answer,
      day: data.day,
      date: data.date,
      guesses: data.guesses.slice(0, TRIES),
      status: data.status === 'won' || data.status === 'lost' ? data.status : 'playing'
    };
  }

  root.ORDLE = root.ORDLE || {};
  root.ORDLE.game = {
    LEN: LEN,
    TRIES: TRIES,
    ALPHABET: ALPHABET,
    solutionCount: solutions.length,
    allowedCount: Object.keys(allowedSet).length,
    isWord: isWord,
    score: score,
    keyboardState: keyboardState,
    dayNumber: dayNumber,
    dateKey: dateKey,
    dailyWord: dailyWord,
    randomWord: randomWord,
    newGame: newGame,
    submit: submit,
    emptyStats: emptyStats,
    recordDaily: recordDaily,
    shareText: shareText,
    serialize: serialize,
    deserialize: deserialize
  };
})(window);
