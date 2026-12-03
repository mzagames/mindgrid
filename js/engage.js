/* MindGrid 1.8.1 (no background sound of any kind)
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
  var KEY = 'mindgrid.engage';

  function state() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* ignore */ } }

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
