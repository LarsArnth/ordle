/* Testtabel for spil-logikken. Køres med:  node test/test-game.js
   Filen er ikke en del af selve spillet og hentes ikke af index.html. */
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var root = path.join(__dirname, '..');
var sandbox = { window: {}, Math: Math, Date: Date, Object: Object, Array: Array, String: String };
sandbox.window.Math = Math;
vm.createContext(sandbox);
['js/words-solutions.js', 'js/words-allowed.js', 'js/game.js'].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), sandbox, { filename: f });
});
var G = sandbox.window.ORDLE.game;

var fails = 0, checks = 0;

function eq(got, want, label) {
  checks++;
  var a = JSON.stringify(got), b = JSON.stringify(want);
  if (a !== b) { fails++; console.log('FEJL  ' + label + '\n      fik  ' + a + '\n      vil  ' + b); }
}

/* ---------- farvelægning: G = grøn, Y = gul, . = grå ---------- */

function marks(guess, answer) {
  return G.score(guess, answer)
    .map(function (m) { return m === 'correct' ? 'G' : m === 'present' ? 'Y' : '.'; })
    .join('');
}

// [gæt, facit, forventet]  G = grøn, Y = gul, . = grå
// Hver forventet værdi er regnet i hånden og efterprøvet med en uafhængig
// implementering, så tabellen ikke bare gentager det game.js tilfældigvis gør.
var TABLE = [
  // det simple
  ['bager', 'bager', 'GGGGG', 'helt rigtigt'],
  ['bager', 'sfhkl', '.....', 'intet fælles'],

  // Eksemplet fra opgaven. Facit "selen" har to e (plads 1 og 3). Det ene
  // bruges af det grønne e på plads 1, så der er præcis ét gult e tilbage –
  // gættets tredje e på plads 4 skal være grå.
  ['seele', 'selen', 'GGYY.', 'to e i facit, ét grønt, ét gult, resten grå'],

  // flere dubletter i gættet end i facit
  ['ellen', 'venen', 'Y..GG', 'to l som slet ikke findes i facit'],
  ['tætte', 'tåget', 'G.Y.Y', 'tre t i gæt, to i facit: ét grønt, ét gult, ét gråt'],
  ['pappa', 'papir', 'GGG..', 'alle facits p er brugt grønt, fjerde p bliver gråt'],
  ['sasse', 'kasse', '.GGGG', 'første s gråt fordi begge facit-s allerede er grønne'],

  // dublet i facit, kun ét i gættet
  ['baner', 'banan', 'GGG..', 'ét n i gæt mod to i facit'],

  // alt flyttet rundt
  ['gaven', 'anger', 'YY.GY', 'g, a og n findes men står forkert'],

  // æ ø å skal opføre sig som alle andre bogstaver
  ['ånder', 'ånden', 'GGGG.', 'å forrest'],
  ['bøjer', 'bøger', 'GG.GG', 'ø midt i'],
  ['ærted', 'ærter', 'GGGG.', 'æ forrest']
];

console.log('--- farvelægning ---');
TABLE.forEach(function (t) {
  eq(marks(t[0], t[1]), t[2], '"' + t[0] + '" mod "' + t[1] + '" (' + t[3] + ')');
});

/* Uafhængig kontrol: antallet af grøn+gul for et bogstav må aldrig overstige
   antallet af det bogstav i facit. Køres over mange tilfældige par. */
console.log('--- invariant over 20000 tilfældige par ---');
(function () {
  var bad = 0;
  for (var n = 0; n < 20000; n++) {
    var g = G.randomWord(), a = G.randomWord();
    var s = G.score(g, a);
    var mark = {}, have = {};
    for (var i = 0; i < 5; i++) {
      if (s[i] !== 'absent') mark[g[i]] = (mark[g[i]] || 0) + 1;
      have[a[i]] = (have[a[i]] || 0) + 1;
    }
    for (var ch in mark) if (mark[ch] > (have[ch] || 0)) { bad++; console.log('  brud:', g, a, s.join()); break; }
  }
  eq(bad, 0, 'ingen bogstaver farvet flere gange end de findes i facit');
})();

/* ---------- tastatur-status ---------- */

console.log('--- tastatur ---');
(function () {
  var k = G.keyboardState(['sikre', 'siger'], 'siger');
  eq(k.s, 'correct', 's er grøn');
  eq(k.k, 'absent', 'k findes ikke');
  eq(k.r, 'correct', 'r blev grøn i andet gæt selvom den var gul i første');
  eq(G.keyboardState(['rolig'], 'lagre').r, 'present', 'r er gul');
})();

/* ---------- ordlister ---------- */

console.log('--- ordlister ---');
eq(G.isWord('bager'), true, 'bager er et ord');
eq(G.isWord('qqqqq'), false, 'qqqqq er ikke et ord');
eq(G.isWord('BAGER'), true, 'store bogstaver accepteres');
(function () {
  var n = 0;
  for (var i = 1; i <= G.solutionCount; i++) {
    var w = G.dailyWord(new Date(2026, 6, 25 + i));
    if (!G.isWord(w)) { n++; }
    if (w.length !== 5) n++;
  }
  eq(n, 0, 'alle ' + G.solutionCount + ' facitord er 5 bogstaver og lovlige gæt');
})();
eq(G.solutionCount >= 500 && G.solutionCount <= 1500, true,
  'facitlisten er på ' + G.solutionCount + ' ord (500–1500)');
eq(G.allowedCount > 5000, true, 'tilladte gæt: ' + G.allowedCount);

/* ---------- dagens ord ---------- */

console.log('--- dagens ord ---');
eq(G.dayNumber(new Date(2026, 6, 26)), 1, '26. juli 2026 er dag 1');
eq(G.dayNumber(new Date(2026, 6, 27)), 2, 'dagen efter er dag 2');
eq(G.dailyWord(new Date(2026, 6, 26)) === G.dailyWord(new Date(2026, 6, 26)), true,
  'samme dato giver samme ord');
eq(G.dailyWord(new Date(2026, 6, 26)) !== G.dailyWord(new Date(2026, 6, 27)), true,
  'ny dag giver nyt ord');
(function () {
  // Ordene må ikke komme i alfabetisk rækkefølge.
  var a = G.dailyWord(new Date(2026, 6, 26));
  var b = G.dailyWord(new Date(2026, 6, 27));
  var c = G.dailyWord(new Date(2026, 6, 28));
  eq(a < b && b < c, false, 'rækkefølgen er blandet, ikke alfabetisk (' + a + ' ' + b + ' ' + c + ')');
})();
(function () {
  // Ingen gentagelser inden for én runde gennem listen.
  var seen = {}, dup = 0;
  for (var i = 0; i < G.solutionCount; i++) {
    var w = G.dailyWord(new Date(2026, 6, 26 + i));
    if (seen[w]) dup++;
    seen[w] = true;
  }
  eq(dup, 0, 'ingen ord gentages i løbet af de første ' + G.solutionCount + ' dage');
})();

/* ---------- spilforløb ---------- */

console.log('--- spilforløb ---');
(function () {
  var s = G.newGame('daily', new Date(2026, 6, 26));
  s.answer = 'bager';
  eq(G.submit(s, 'qqqqq').reason, 'unknown', 'ukendt ord afvises');
  eq(G.submit(s, 'bag').reason, 'short', 'for kort gæt afvises');
  eq(G.submit(s, 'skole').ok, true, 'gyldigt gæt går igennem');
  eq(G.submit(s, 'skole').reason, 'repeat', 'samme gæt to gange afvises');
  eq(s.guesses.length, 1, 'afviste gæt tæller ikke med');
  eq(G.submit(s, 'bager').status, 'won', 'rigtigt ord = vundet');
  eq(G.submit(s, 'huset').reason, 'done', 'spillet er slut');
})();

(function () {
  var s = G.newGame('daily', new Date(2026, 6, 26));
  s.answer = 'bager';
  ['skole', 'vinde', 'punkt', 'grimt', 'fluer'].forEach(function (w) { G.submit(s, w); });
  eq(s.status, 'playing', 'stadig i gang efter 5 forsøg');
  eq(G.submit(s, 'huset').status, 'lost', 'tabt efter 6 forkerte');
})();

/* ---------- statistik ---------- */

console.log('--- statistik ---');
(function () {
  var st = G.emptyStats();
  function play(day, won) {
    var s = { mode: 'daily', day: day, status: won ? 'won' : 'lost', guesses: ['aaaaa', 'bbbbb', 'ccccc'] };
    st = G.recordDaily(st, s);
  }
  play(1, true); play(2, true); play(3, true);
  eq([st.played, st.won, st.streak, st.best], [3, 3, 3, 3], 'tre i træk');
  play(4, false);
  eq([st.played, st.won, st.streak, st.best], [4, 3, 0, 3], 'nederlag nulstiller stimen');
  play(5, true); play(6, true);
  eq([st.streak, st.best], [2, 3], 'ny stime, bedste står fast');
  play(9, true);
  eq(st.streak, 1, 'hul i kalenderen starter stimen forfra');
  var before = st.played;
  play(9, true);
  eq(st.played, before, 'samme dag tælles ikke to gange');
  eq(st.dist.reduce(function (a, b) { return a + b; }), st.won, 'fordelingen summer til antal sejre');
})();

/* ---------- deletekst ---------- */

console.log('--- deletekst ---');
(function () {
  var s = G.newGame('daily', new Date(2026, 6, 26));
  s.answer = 'bager';
  G.submit(s, 'skole');
  G.submit(s, 'bager');
  var t = G.shareText(s, false);
  eq(t.split('\n')[0], 'Ordle ' + s.day + ' 2/6', 'overskrift');
  eq(/[a-zæøå]/i.test(t.replace(/^Ordle.*$/m, '')), false, 'ingen bogstaver i gitteret');
  eq(t.indexOf('bager') < 0 && t.indexOf('skole') < 0, true, 'ordene røbes ikke');
  eq(t.trim().split('\n').pop(), '🟩🟩🟩🟩🟩', 'sidste række er grøn');
  eq(G.shareText(s, true).indexOf('🟩') < 0, true, 'farveblind-tilstand bruger ikke grøn');
  eq(G.shareText(s, true).indexOf('🟧') >= 0, true, 'farveblind-tilstand bruger orange');
  var l = G.newGame('daily', new Date(2026, 6, 26));
  l.answer = 'bager'; l.status = 'lost';
  eq(G.shareText(l, false).split('\n')[0].indexOf('X/6') > 0, true, 'nederlag vises som X/6');
})();

/* ---------- gem og hent ---------- */

console.log('--- gem og hent ---');
(function () {
  var i_dag = new Date(2026, 6, 26);
  var i_morgen = new Date(2026, 6, 27);
  var s = G.newGame('daily', i_dag);
  G.submit(s, 'skole');
  var data = JSON.parse(JSON.stringify(G.serialize(s)));

  var back = G.deserialize(data, i_dag);
  eq(back.guesses, ['skole'], 'gættene overlever genindlæsning');
  eq(back.answer, s.answer, 'facit overlever');
  eq(G.deserialize(data, i_morgen), null, 'gårsdagens spil kasseres ved dagskifte');

  var f = G.newGame('free');
  G.submit(f, 'skole');
  var fd = JSON.parse(JSON.stringify(G.serialize(f)));
  eq(G.deserialize(fd, i_morgen) !== null, true, 'fri leg overlever dagskifte');
  eq(G.deserialize(null, i_dag), null, 'tom gemmefil giver null');
  eq(G.deserialize({ answer: 'kort', guesses: [] }, i_dag), null, 'forkert ordlængde afvises');
})();

console.log('\n' + (fails ? '✗ ' + fails + ' fejl' : '✓ alle ' + checks + ' kontroller bestået'));
process.exit(fails ? 1 : 0);
