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
//
// A command is set out in pieces: each argument, or a flag with its value, in
// an element of its own that stays on one line (.win-arg), with the spaces
// between them as text. While a command is typed the whole of it is in
// place from the first letter: what is typed so far shows, and the letters
// still to come follow it see-through, which cannot be selected or copied.
// So a line breaks where the finished page breaks it, and no word moves to
// the next line as it grows. The caret is moved to sit right after the last
// letter typed, and cannot be selected either. Once its last letter is typed
// a command is the page's own markup again, the caret after it.
(function () {
  var panels = document.querySelectorAll('[data-replay]');
  if (!panels.length) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  var TYPE_MS = 32;
  var AFTER_COMMAND_MS = 400;
  var LINE_MS = 55;
  var AFTER_STEP_MS = 900;
  var HOLD_MS = 3200;

  // Letters still to come: in place, so the line keeps its breaks, but not drawn and not selectable.
  var REST = 'invisible select-none';

  // The pieces of a command as the page holds it: the text of each, and for an argument its empty element.
  function pieces(typed) {
    return Array.prototype.slice.call(typed.childNodes).map(function (node) {
      return { text: node.textContent, shell: node.nodeType === 1 ? node.cloneNode(false) : null };
    });
  }
  // Sets a command out with its first `count` characters typed and the others see-through after them,
  // each in its own piece: an argument in its element, a space straight in the line. The caret,
  // shown or not, goes right after the last character typed; after a whole command that is its place on the page.
  function write(command, count) {
    var typed = command.typed;
    var caret = command.caret;
    typed.textContent = '';
    if (count <= 0) typed.appendChild(caret);
    var start = 0;
    command.parts.forEach(function (part) {
      var length = part.text.length;
      var shown = Math.max(0, Math.min(length, count - start));
      var into = part.shell ? typed.appendChild(part.shell.cloneNode(false)) : typed;
      if (shown > 0) into.appendChild(document.createTextNode(part.text.slice(0, shown)));
      if (count > start && count <= start + length) into.appendChild(caret);
      if (shown < length) {
        var rest = document.createElement('span');
        rest.className = REST;
        rest.textContent = part.text.slice(shown);
        into.appendChild(rest);
      }
      start += length;
    });
    if (count >= command.length) command.line.appendChild(caret);
  }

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
    var commands = [];

    steps.forEach(function (step) {
      var command = step.querySelector('[data-command]');
      var typed = command.querySelector('[data-typed]');
      var caret = command.querySelector('[data-caret]');
      var parts = pieces(typed);
      var length = parts.reduce(function (sum, part) { return sum + part.text.length; }, 0);
      var whole = { line: command, typed: typed, parts: parts, length: length, caret: caret };
      commands.push(whole);
      actions.push({ show: command, caret: caret, wait: 250 });
      for (var k = 1; k <= length; k++) actions.push({ type: whole, count: k, wait: TYPE_MS });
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
      // Each command whole, as the page wrote it, its caret back after it.
      commands.forEach(function (command) {
        write(command, command.length);
        command.caret.classList.add('invisible');
      });
      follow();
    }

    function clear() {
      lines.forEach(function (line) { line.classList.add('hidden'); });
      // Nothing typed yet: every letter in place and see-through, the caret at the start.
      commands.forEach(function (command) { write(command, 0); });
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
      if (action.type) write(action.type, action.count);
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
