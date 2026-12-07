// Types out each recorded terminal session on the product pages
// (src/components/product/TerminalReplay.astro), in a loop, while the window
// is on screen. The HTML already holds the finished session, so nothing here
// is needed to read it: without this script, or when the visitor asks for
// reduced motion, the window shows the whole session and does not move. When
// motion is allowed the window is marked as playing, which fixes its height,
// and is cleared at once, so a window below the fold does not flash its last
// screen before it starts. The pause button in each title bar stops and
// restarts that window, caret included; its name stays the same and
// aria-pressed says whether it is paused.
(function () {
  var panels = document.querySelectorAll('[data-replay]');
  if (!panels.length) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  var TYPE_MS = 32;
  var AFTER_COMMAND_MS = 400;
  var LINE_MS = 55;
  var AFTER_STEP_MS = 900;
  var HOLD_MS = 3200;

  panels.forEach(function (panel) {
    var steps = Array.prototype.slice.call(panel.querySelectorAll('[data-step]'));
    var toggle = panel.querySelector('[data-replay-toggle]');
    var screen = panel.querySelector('[data-replay-screen]');
    var lines = panel.querySelectorAll('[data-command], [data-output]');
    var actions = [];
    var at = 0;
    var timer = null;
    var visible = false;
    var paused = false;
    var caret = null;

    steps.forEach(function (step) {
      var command = step.querySelector('[data-command]');
      var typed = command.querySelector('[data-typed]');
      var caret = command.querySelector('[data-caret]');
      var text = command.getAttribute('data-command');
      actions.push({ show: command, caret: caret, wait: 250 });
      for (var k = 1; k <= text.length; k++) actions.push({ el: typed, text: text.slice(0, k), wait: TYPE_MS });
      actions.push({ caretOff: caret, wait: AFTER_COMMAND_MS });
      step.querySelectorAll('[data-output]').forEach(function (line) {
        actions.push({ show: line, wait: LINE_MS });
      });
      actions.push({ wait: AFTER_STEP_MS });
    });
    actions.push({ wait: HOLD_MS });

    // Keep the newest line in view, as a terminal does, and fade the top edge
    // only when something has scrolled past it.
    function follow() {
      screen.scrollTop = screen.scrollHeight;
      screen.toggleAttribute('data-scrolled', screen.scrollTop > 0);
    }

    function finished() {
      lines.forEach(function (line) { line.classList.remove('invisible', 'hidden'); });
      panel.querySelectorAll('[data-command]').forEach(function (command) {
        command.querySelector('[data-typed]').textContent = command.getAttribute('data-command');
        command.querySelector('[data-caret]').classList.add('invisible');
      });
      follow();
    }

    function clear() {
      lines.forEach(function (line) { line.classList.add('hidden'); });
      panel.querySelectorAll('[data-typed]').forEach(function (typed) { typed.textContent = ''; });
    }

    function stop() {
      if (timer) clearTimeout(timer);
      timer = null;
    }

    function run() {
      stop();
      if (paused || !visible || reduce.matches) return;
      if (at === 0) clear();
      var action = actions[at];
      at = (at + 1) % actions.length;
      if (action.show) action.show.classList.remove('hidden');
      if (action.caret) {
        caret = action.caret;
        caret.classList.remove('invisible');
      }
      if (action.caretOff) {
        caret = null;
        action.caretOff.classList.add('invisible');
      }
      if (action.el) action.el.textContent = action.text;
      follow();
      timer = setTimeout(run, action.wait);
    }

    if (toggle) {
      toggle.addEventListener('click', function () {
        paused = !paused;
        toggle.setAttribute('aria-pressed', paused ? 'true' : 'false');
        if (paused) {
          stop();
          panel.querySelectorAll('[data-caret]').forEach(function (caret) { caret.classList.add('invisible'); });
        } else {
          if (caret) caret.classList.remove('invisible');
          run();
        }
      });
    }

    function applyMotion() {
      // The button shows only while the window can move.
      if (toggle) toggle.toggleAttribute('data-ready', !reduce.matches);
      screen.toggleAttribute('data-playing', !reduce.matches);
      if (reduce.matches) {
        stop();
        at = 0;
        finished();
      } else {
        // A paused window keeps the whole session on screen until play.
        if (at === 0) {
          if (paused) finished();
          else clear();
          follow();
        }
        run();
      }
    }
    if (reduce.addEventListener) reduce.addEventListener('change', applyMotion);
    else if (reduce.addListener) reduce.addListener(applyMotion);

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[entries.length - 1].isIntersecting;
        run();
      }, { threshold: 0.2 }).observe(panel);
    } else {
      visible = true;
    }
    applyMotion();
  });
})();
