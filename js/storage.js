/* Lokal lagring med samtykke.
   Selve samtykke-valget ligger altid i en cookie, så vi kan huske et "nej tak"
   uden at gemme mere end nødvendigt. Spildata gemmes i localStorage når det er
   tilgængeligt (mere plads), ellers falder vi tilbage til en cookie. */
(function (root) {
  'use strict';

  var CONSENT_KEY = 'or_consent';
  var SAVE_KEY = 'or_save';
  var STATS_KEY = 'or_stats';
  var SETTINGS_KEY = 'or_settings';
  var DAYS = 365;

  function setCookie(name, value, days) {
    var d = new Date();
    d.setTime(d.getTime() + days * 864e5);
    document.cookie = name + '=' + encodeURIComponent(value) +
      ';expires=' + d.toUTCString() + ';path=/;SameSite=Lax';
  }

  function getCookie(name) {
    var parts = document.cookie ? document.cookie.split('; ') : [];
    for (var i = 0; i < parts.length; i++) {
      var eq = parts[i].indexOf('=');
      if (parts[i].slice(0, eq) === name) return decodeURIComponent(parts[i].slice(eq + 1));
    }
    return null;
  }

  function delCookie(name) {
    document.cookie = name + '=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/;SameSite=Lax';
  }

  var hasLS = (function () {
    try {
      var k = '__or_probe__';
      localStorage.setItem(k, '1');
      localStorage.removeItem(k);
      return true;
    } catch (e) {
      return false;
    }
  })();

  function rawSet(key, value) {
    if (hasLS) {
      try { localStorage.setItem(key, value); return; } catch (e) { /* fuld – prøv cookie */ }
    }
    setCookie(key, value, DAYS);
  }

  function rawGet(key) {
    if (hasLS) {
      try {
        var v = localStorage.getItem(key);
        if (v !== null) return v;
      } catch (e) { /* ignorér */ }
    }
    return getCookie(key);
  }

  function rawDel(key) {
    if (hasLS) {
      try { localStorage.removeItem(key); } catch (e) { /* ignorér */ }
    }
    delCookie(key);
  }

  /* ---------- samtykke ---------- */

  // 'yes' | 'no' | null (endnu ikke spurgt)
  function consent() {
    var v = getCookie(CONSENT_KEY);
    if (v === 'yes' || v === 'no') return v;
    if (hasLS) {
      try {
        var ls = localStorage.getItem(CONSENT_KEY);
        if (ls === 'yes' || ls === 'no') return ls;
      } catch (e) { /* ignorér */ }
    }
    return null;
  }

  function setConsent(allow) {
    var v = allow ? 'yes' : 'no';
    setCookie(CONSENT_KEY, v, DAYS);
    if (hasLS) {
      try { localStorage.setItem(CONSENT_KEY, v); } catch (e) { /* ignorér */ }
    }
    if (!allow) clearData();
  }

  function allowed() { return consent() === 'yes'; }

  /* ---------- data ---------- */

  function saveJSON(key, obj) {
    if (!allowed()) return false;
    try { rawSet(key, JSON.stringify(obj)); return true; } catch (e) { return false; }
  }

  function loadJSON(key) {
    if (!allowed()) return null;
    var raw = rawGet(key);
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return null; }
  }

  function saveGame(data) { return saveJSON(SAVE_KEY, data); }
  function loadGame() { return loadJSON(SAVE_KEY); }
  function clearGame() { rawDel(SAVE_KEY); }

  function saveSettings(obj) { return saveJSON(SETTINGS_KEY, obj); }
  function loadSettings() { return loadJSON(SETTINGS_KEY); }

  function saveStats(obj) { return saveJSON(STATS_KEY, obj); }
  function loadStats() { return loadJSON(STATS_KEY); }

  function clearData() {
    rawDel(SAVE_KEY);
    rawDel(STATS_KEY);
    rawDel(SETTINGS_KEY);
  }

  root.ORDLE = root.ORDLE || {};
  root.ORDLE.storage = {
    consent: consent,
    setConsent: setConsent,
    allowed: allowed,
    saveGame: saveGame,
    loadGame: loadGame,
    clearGame: clearGame,
    saveSettings: saveSettings,
    loadSettings: loadSettings,
    saveStats: saveStats,
    loadStats: loadStats,
    clearData: clearData,
    usesLocalStorage: hasLS
  };
})(window);
