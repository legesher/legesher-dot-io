// The plan steps (CORE-3083): one file, localized step by step. The page
// carries every frame of the animation in data-frames, built by
// src/lib/plan-steps.ts; this script only applies a frame and waits for the
// next. A frame is a set of attributes on the root, and the page's own CSS
// shows the words, the terminal output and the marks that go with them.
//
// It plays in a loop while the editor is on screen. A visitor can pause it,
// step back and forward, or pick a step from the list (WCAG 2.2.2); picking a
// step pauses it. For a visitor who asks for reduced motion no timer is ever
// started: the steps are a list to pick from. Without this script the page
// shows the file in English and the list of steps, which stay switched off.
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
    var bar = root.querySelector('[data-steps-bar]');
    var toggle = root.querySelector('[data-steps-toggle]');
    var previous = root.querySelector('[data-steps-previous]');
    var next = root.querySelector('[data-steps-next]');
    var lang = root.querySelector('[data-steps-lang]');
    var label = root.querySelector('[data-steps-label]');
    var captionNumber = root.querySelector('[data-steps-caption-n]');
    var captionTitle = root.querySelector('[data-steps-caption-title]');
    var editor = root.querySelector('[data-steps-editor]');

    var at = 0;
    var timer = null;
    var paused = false;
    // Where the browser cannot say what is on screen, the steps play wherever they are.
    var inView = !('IntersectionObserver' in window);

    function show(index) {
      at = index;
      var frame = frames[at];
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

    function stop() {
      if (timer === null) return;
      window.clearTimeout(timer);
      timer = null;
    }

    // Waits out the frame on screen, then shows the next. Never under reduced motion.
    function play() {
      stop();
      if (paused || !inView || motion.matches) return;
      timer = window.setTimeout(function () {
        timer = null;
        show((at + 1) % frames.length);
        play();
      }, frames[at].wait);
    }

    function pause(value) {
      paused = value;
      if (toggle) toggle.setAttribute('aria-pressed', paused ? 'true' : 'false');
      play();
    }

    // A picked step shows as it ends, with its words localized.
    function pick(step) {
      var last = -1;
      frames.forEach(function (frame, i) {
        if (frame.step === step) last = i;
      });
      if (last < 0) return;
      show(last);
      pause(true);
    }

    // Under the editor, a picked step would change a file the visitor cannot see, so the
    // controls and the editor come back to the top of the screen.
    var top = bar || editor;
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
    if (previous) {
      previous.addEventListener('click', function () {
        pick((frames[at].step + buttons.length - 1) % buttons.length);
      });
    }
    if (next) {
      next.addEventListener('click', function () {
        pick((frames[at].step + 1) % buttons.length);
      });
    }
    if (toggle) {
      toggle.addEventListener('click', function () {
        pause(!paused);
      });
    }
    if (motion.addEventListener) motion.addEventListener('change', play);

    if ('IntersectionObserver' in window) {
      new window.IntersectionObserver(
        function (entries) {
          inView = entries[entries.length - 1].isIntersecting;
          play();
        },
        { threshold: 0.2 },
      ).observe(editor || root);
    }

    show(0);
    root.setAttribute('data-ready', '');
    if (bar) bar.setAttribute('data-ready', '');
    play();
  });
})();
