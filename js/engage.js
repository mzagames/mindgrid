/* MindGrid 1.8.0
 * - Nature sounds: a quiet soft-rain loop (natural sound only, no instruments) on every screen, switch in Settings.
 *   It continues across page changes instead of restarting.
 * - Google Play's own rating card (stars + Submit) between levels after the 6th solved puzzle, once more after the 25th.
 *   Play decides whether it appears; MindGrid never asks a question before it.
 * - After the 3rd solve, Android 13+ asks once about notifications; then "Did you forget MindGrid?" 24 h after
 *   the player leaves, one follow-up 3 days later, nothing more until they come back.
 * Load after core.js (any page); on play.html it wraps MG.adsSolved / MG.adsBetweenLevels from ads.js. */
(function () {
  'use strict';
  var MG = window.MG;
  var Cap = window.Capacitor;
  var native = !!(Cap && typeof Cap.isNativePlatform === 'function' && Cap.isNativePlatform() && Cap.Plugins);
  var Engage = native ? Cap.Plugins.MzaEngage : null;
  var App = native ? Cap.Plugins.App : null;
  var KEY = 'mindgrid.engage', VOLUME = 0.32;

  function state() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* ignore */ } }

  /* ---------- nature sounds ---------- */
  var ctx = null, src = null, gain = null, loading = null;
  function wanted() { return MG.settings().nature !== false; }
  function load() {
    if (!loading) loading = fetch('assets/nature_rain.ogg').then(function (r) { return r.arrayBuffer(); })
      .then(function (a) { return new Promise(function (res, rej) { ctx.decodeAudioData(a, res, rej); }); });
    return loading;
  }
  function start() {
    if (!wanted() || src) return;
    try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(function () {});
    load().then(function (buf) {
      if (src || !wanted()) return;
      gain = ctx.createGain(); gain.gain.value = 0.0001; gain.connect(ctx.destination);
      src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(gain);
      var t0 = 0, now = Date.now();
      try { t0 = +sessionStorage.getItem('mindgrid.natureT0') || 0; if (!t0) sessionStorage.setItem('mindgrid.natureT0', String(now)); } catch (e) { /* ignore */ }
      src.start(0, t0 ? ((now - t0) / 1000) % buf.duration : 0);
      gain.gain.setTargetAtTime(VOLUME, ctx.currentTime, 0.5);
    }).catch(function () { loading = null; });
  }
  function stop() {
    if (!src) return;
    var s = src, g = gain; src = null;
    try { g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.15); setTimeout(function () { try { s.stop(); } catch (e) { /* ignore */ } }, 700); } catch (e) { /* ignore */ }
  }
  MG.nature = { sync: function () { if (wanted()) start(); else stop(); } };
  // Phones only allow sound after a touch: begin (or resume) on the first one on each screen.
  ['pointerdown', 'keydown'].forEach(function (ev) {
    document.addEventListener(ev, function () {
      if (!wanted()) return;
      if (!src) start(); else if (ctx && ctx.state === 'suspended') ctx.resume().catch(function () {});
    }, true);
  });
  document.addEventListener('visibilitychange', function () {
    if (!ctx) return;
    if (document.hidden) { if (ctx.suspend) ctx.suspend().catch(function () {}); } else if (wanted() && ctx.resume) ctx.resume().catch(function () {});
  });

  /* ---------- rating card + reminder (Android app only) ---------- */
  function ratingDue(s) { var n = s.solves || 0, r = s.rated || 0; return (r < 1 && n >= 6) || (r < 2 && n >= 25); }
  MG.engage = {
    solved: function () { var s = state(); s.solves = (s.solves || 0) + 1; save(s); },
    /** Between levels: the rating card or the notification question when due, then `go`. */
    between: function (go, next) {
      var s = state();
      if (Engage && ratingDue(s)) {
        s.rated = (s.rated || 0) + 1; save(s);
        var done = false; var finish = function () { if (!done) { done = true; go(); } };
        Engage.requestReview().then(finish, finish);
        setTimeout(finish, 15000); // never leave the player stuck if Play doesn't answer
        return;
      }
      if (Engage && (s.solves || 0) >= 3 && !s.notifyAsked) {
        s.notifyAsked = true; save(s);
        Engage.requestNotifications().catch(function () {});
      }
      next(go);
    },
    _state: state // tests
  };

  function reminder() {
    if (!Engage) return;
    Engage.scheduleReminder({
      minutes: 24 * 60,
      title1: 'Did you forget MindGrid? 🧠', body1: 'Your daily puzzles are waiting. A few calm minutes keep your Puzzle IQ growing.',
      title2: 'Your brain misses MindGrid ✨', body2: 'A fresh puzzle is ready whenever you are. Your progress is saved.'
    }).catch(function () {});
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (wanted()) start(); // may stay silent until the first touch
    var solved = MG.adsSolved, between = MG.adsBetweenLevels;
    MG.adsSolved = function () { MG.engage.solved(); if (solved) return solved.apply(this, arguments); };
    if (between) MG.adsBetweenLevels = function (go) { MG.engage.between(go, between); };
    if (Engage) {
      Engage.cancelReminder().catch(function () {});
      if (App && App.addListener) {
        App.addListener('pause', reminder);
        App.addListener('resume', function () { Engage.cancelReminder().catch(function () {}); });
      }
    }
  });
})();
