// The plan steps (CORE-3083): one file, localized step by step. The page
// carries every frame of the animation in data-frames, built by
// src/lib/plan-steps.ts; this script only applies a frame and waits for the
// next. A frame is a set of attributes on the root, and the page's own CSS
// shows the words, the terminal output and the marks that go with them.
//
// It plays in a loop while the editor is on screen. The one control is the
// pause in the editor's title bar (WCAG 2.2.2); a visitor moves between steps
// by picking one from the list, which holds it there. The step being shown
// fills a line over its own time: the script gives the CSS that time
// (--ps-dur) and how far in the step already is (--ps-from), and data-held
// stops the line whenever the steps stop. A pause keeps the time left in the
// frame, so the line and the steps stay together. For a visitor who asks for
// reduced motion no timer is ever started: the steps are a list to pick from.
// Without this script the page shows the file in English and the list of
// steps, which stay switched off.
(function () {
  var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  // Below this width the list sits under the editor, so a picked step is brought back into view.
  var stacked = window.matchMedia('(max-width: 1023px)');

  function flag(element, name, on) {
    if (on) element.setAttribute(name, '');
    else element.removeAttribute(name);
  }

  // A frame the script can play: the attributes it sets, and a wait to time it by.
  function playable(frame) {
    return !!frame && typeof frame.step === 'number' && typeof frame.on === 'string' && typeof frame.wait === 'number' && frame.wait > 0;
  }

  document.querySelectorAll('[data-plan-steps]').forEach(function (root) {
    if (root.hasAttribute('data-ready')) return;
    var frames;
    try {
      frames = JSON.parse(root.getAttribute('data-frames') || '[]');
    } catch (error) {
      frames = [];
    }
    // Frames it cannot play leave the page as it was built: the file in English, and the list.
    if (!Array.isArray(frames) || !frames.length || !frames.every(playable)) return;

    var buttons = Array.prototype.slice.call(root.querySelectorAll('[data-step-button]'));
    var caption = root.querySelector('[data-steps-caption]');
    var toggle = root.querySelector('[data-steps-toggle]');
    var lang = root.querySelector('[data-steps-lang]');
    var label = root.querySelector('[data-steps-label]');
    var captionNumber = root.querySelector('[data-steps-caption-n]');
    var captionTitle = root.querySelector('[data-steps-caption-title]');
    var editor = root.querySelector('[data-steps-editor]');

    var at = 0;
    var timer = null;
    var paused = false;
    // The time left in the frame on screen, and when the clock last started on it.
    var remaining = 0;
    var startedAt = 0;
    // Where the browser cannot say what is on screen, the steps play wherever they are.
    var inView = !('IntersectionObserver' in window);

    // How long a step plays, and how far into it a frame starts.
    function timing(index) {
      var step = frames[index].step;
      var total = 0;
      var before = 0;
      frames.forEach(function (frame, i) {
        if (frame.step !== step) return;
        total += frame.wait;
        if (i < index) before += frame.wait;
      });
      return { total: total, before: before };
    }

    // Starts the line under a step from the point this frame begins.
    function line(index, restart) {
      var time = timing(index);
      if (root.style && root.style.setProperty) {
        root.style.setProperty('--ps-dur', time.total + 'ms');
        root.style.setProperty('--ps-from', -time.before + 'ms');
      }
      var button = buttons[frames[index].step];
      // A step that is already current starts its line again only when asked to.
      if (restart && button && button.getAttribute('data-state') === 'cur') {
        button.setAttribute('data-state', '');
        void button.offsetWidth;
      }
    }

    function show(index, restart) {
      var entering = frames[index].step !== frames[at].step || index === 0 || frames[index - 1].step !== frames[index].step;
      at = index;
      remaining = frames[at].wait;
      var frame = frames[at];
      if (entering || restart) line(at, true);
      root.setAttribute('data-on', frame.on);
      root.setAttribute('data-cur', frame.cur);
      root.setAttribute('data-mark', frame.plan);
      root.setAttribute('data-term', frame.term);
      root.setAttribute('data-view', frame.view);
      root.setAttribute('data-menu', frame.menu);
      flag(root, 'data-err', frame.err);
      flag(root, 'data-hover', frame.hover);
      if (lang) lang.textContent = frame.lang;
      if (label) label.textContent = frame.label;
      buttons.forEach(function (button, i) {
        button.setAttribute('data-state', i === frame.step ? 'cur' : i < frame.step ? 'done' : '');
        if (i === frame.step) button.setAttribute('aria-current', 'step');
        else button.removeAttribute('aria-current');
      });
      var current = buttons[frame.step];
      if (current && captionNumber && captionTitle) {
        captionNumber.textContent = current.getAttribute('data-n');
        captionTitle.textContent = current.getAttribute('data-title');
        var plan = current.getAttribute('data-step-plan');
        if (plan) captionNumber.setAttribute('data-step-plan', plan);
        else captionNumber.removeAttribute('data-step-plan');
      }
    }

    // Stops the clock, keeping the time left in the frame on screen.
    function hold() {
      if (timer === null) return;
      window.clearTimeout(timer);
      timer = null;
      remaining = Math.max(0, remaining - (Date.now() - startedAt));
    }

    // Waits out what is left of the frame on screen, then shows the next. Never under reduced motion.
    function run() {
      hold();
      var going = !paused && inView && !motion.matches;
      flag(root, 'data-held', !going);
      if (!going) return;
      startedAt = Date.now();
      timer = window.setTimeout(function () {
        timer = null;
        show((at + 1) % frames.length, false);
        run();
      }, remaining);
    }

    function pause(value) {
      paused = value;
      if (toggle) toggle.setAttribute('aria-pressed', paused ? 'true' : 'false');
      run();
    }

    // A picked step shows as it ends, with its words localized, and holds there.
    function pick(step) {
      var last = -1;
      frames.forEach(function (frame, i) {
        if (frame.step === step) last = i;
      });
      if (last < 0) return;
      hold();
      show(last, true);
      pause(true);
    }

    // Under the editor, a picked step would change a file the visitor cannot see, so the
    // step's name and the editor come back to the top of the screen.
    var top = caption || editor;
    buttons.forEach(function (button, i) {
      button.addEventListener('click', function () {
        pick(i);
        if (top && top.scrollIntoView && stacked.matches) {
          top.scrollIntoView({ block: 'start', behavior: motion.matches ? 'auto' : 'smooth' });
        }
      });
      // The steps answer a click from here on.
      button.removeAttribute('disabled');
    });
    if (toggle) {
      toggle.addEventListener('click', function () {
        pause(!paused);
      });
    }
    if (motion.addEventListener) motion.addEventListener('change', run);

    if ('IntersectionObserver' in window) {
      new window.IntersectionObserver(
        function (entries) {
          inView = entries[entries.length - 1].isIntersecting;
          run();
        },
        { threshold: 0.2 },
      ).observe(editor || root);
    }

    flag(root, 'data-held', true);
    show(0, true);
    root.setAttribute('data-ready', '');
    if (caption) caption.setAttribute('data-ready', '');
    if (toggle) toggle.setAttribute('data-ready', '');
    run();
  });
})();
