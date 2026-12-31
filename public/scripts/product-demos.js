// Plays the lines of the three small windows in the Products section
// (src/components/Products.astro), and goes round again: each window plays
// when it is on screen, one window after another in page order, and a window
// that has played stays whole until its next turn. Nothing plays while no
// window is on screen.
//
// There is no control. A window is whole and still while the pointer is over
// it, while the keyboard is on its card (the link under it), and after a tap
// by finger or pen until the next tap; the other windows carry on. The HTML
// holds every window finished: without this script, or when the visitor asks
// for reduced motion, all three show in full from the start and nothing
// moves. A line that has not come in is only made see-through, so each window
// keeps its size. Everything set here is an attribute the stylesheet already
// knows, and one class it names (.pd-rest).
(function () {
  var rows = document.querySelectorAll('[data-product-demos]');
  if (!rows.length) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reduce.matches || !('IntersectionObserver' in window)) return;
  var TYPE_MS = 20;
  // Before a window's first turn, and how long the windows rest, whole, before one plays again.
  var FIRST_MS = 300;
  var REST_MS = 4000;

  rows.forEach(function (row) {
    var demos = Array.prototype.slice.call(row.querySelectorAll('[data-demo]')).map(function (demo, index) {
      var actions = [];
      var beats = [];
      var typed = [];
      Array.prototype.slice.call(demo.querySelectorAll('[data-beat]')).forEach(function (beat) {
        var command = beat.querySelector('[data-typed]');
        var wait = Number(beat.getAttribute('data-wait')) || 250;
        beats.push(beat);
        if (!command) {
          actions.push({ show: beat, wait: wait });
          return;
        }
        var letters = Array.from(command.textContent);
        var done = document.createElement('span');
        var rest = document.createElement('span');
        rest.className = 'pd-rest';
        rest.textContent = command.textContent;
        command.textContent = '';
        command.appendChild(done);
        command.appendChild(rest);
        typed.push({ done: done, rest: rest, letters: letters });
        actions.push({ show: beat, wait: 200 });
        letters.forEach(function (letter, count) {
          actions.push({ done: done, rest: rest, letters: letters, count: count + 1, wait: count + 1 < letters.length ? TYPE_MS : wait });
        });
      });
      // The window's tile is what is watched and what the pointer or a tap holds; its card also has the link.
      var tile = demo.parentNode;
      return { tile: tile, card: tile.parentNode, index: index, actions: actions, beats: beats, typed: typed, at: 0, run: 0, seen: false, played: false, hover: false, focus: false, tap: false };
    });

    // Whether a window is playing or has its turn booked, which one is playing, and whose turn is next.
    var busy = false;
    var current = null;
    var cursor = 0;
    var stopped = false;

    function held(demo) {
      return demo.hover || demo.focus || demo.tap;
    }
    // Every line of a window at once. A step of it that is still waiting does nothing when its time comes.
    function whole(demo) {
      demo.run += 1;
      demo.at = demo.actions.length;
      demo.played = true;
      demo.beats.forEach(function (beat) { beat.setAttribute('data-shown', ''); });
      demo.typed.forEach(function (command) {
        command.done.textContent = command.letters.join('');
        command.rest.textContent = '';
      });
    }
    // A window back to before its first line, for its next turn.
    function clear(demo) {
      demo.at = 0;
      demo.beats.forEach(function (beat) { beat.removeAttribute('data-shown'); });
      demo.typed.forEach(function (command) {
        command.done.textContent = '';
        command.rest.textContent = command.letters.join('');
      });
    }
    // The next window to play: the first, in page order from the cursor, that is on screen and not held.
    function pick() {
      for (var count = 0; count < demos.length; count += 1) {
        var demo = demos[(cursor + count) % demos.length];
        if (demo.seen && !held(demo)) return demo;
      }
      return null;
    }
    // Books the next turn, or rests until a window comes on screen or is let go.
    function turn() {
      if (stopped) return;
      var demo = pick();
      busy = Boolean(demo);
      if (!demo) return;
      setTimeout(function () {
        if (stopped) return;
        // Held, or gone from the screen, since its turn was booked: the turn passes on.
        if (!demo.seen || held(demo)) {
          turn();
          return;
        }
        cursor = (demo.index + 1) % demos.length;
        current = demo;
        clear(demo);
        demo.run += 1;
        step(demo, demo.run);
      }, demo.played ? REST_MS : FIRST_MS);
    }
    function step(demo, run) {
      if (stopped || demo.run !== run) return;
      if (demo.at >= demo.actions.length) {
        demo.played = true;
        current = null;
        turn();
        return;
      }
      var action = demo.actions[demo.at++];
      if (action.show) action.show.setAttribute('data-shown', '');
      if (action.done) {
        action.done.textContent = action.letters.slice(0, action.count).join('');
        action.rest.textContent = action.letters.slice(action.count).join('');
      }
      setTimeout(function () { step(demo, run); }, action.wait);
    }
    // One of the three holds on a window begins or ends. A held window is whole at once, and stays out of the
    // round until every hold on it has ended.
    function set(demo, hold, on) {
      if (stopped || demo[hold] === on) return;
      var before = held(demo);
      demo[hold] = on;
      if (held(demo) && !before) {
        var playing = current === demo;
        whole(demo);
        if (playing) {
          current = null;
          turn();
        }
      }
      if (!held(demo) && before && !busy) turn();
    }
    // Shows everything at once and stops: for a visitor who turns reduced motion on while it plays.
    function finish() {
      stopped = true;
      observer.disconnect();
      row.removeAttribute('data-armed');
      demos.forEach(function (demo) {
        demo.run += 1;
        demo.typed.forEach(function (command) {
          command.done.textContent = command.letters.join('');
          command.rest.textContent = '';
        });
      });
    }

    row.setAttribute('data-armed', '');
    // Each window is watched by itself, through the tile it sits in, and counts as on screen once the
    // tile's top is a fifth of the way up: a share of the row, or of a window, can be more than a short
    // screen holds. Tiles side by side share a top, so their windows arrive together and play in page
    // order; stacked, each arrives when the reader reaches it.
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        demos.forEach(function (demo) {
          if (demo.tile === entry.target) demo.seen = entry.isIntersecting;
        });
      });
      if (!busy) turn();
    }, { rootMargin: '0px 0px -20% 0px', threshold: 0 });
    demos.forEach(function (demo) {
      // Whether the last press on the tile was a finger or a pen, not the mouse.
      var tapped = false;
      demo.tile.addEventListener('pointerenter', function (event) { if (event.pointerType === 'mouse') set(demo, 'hover', true); });
      demo.tile.addEventListener('pointerleave', function () { set(demo, 'hover', false); });
      demo.tile.addEventListener('pointerdown', function (event) { tapped = event.pointerType !== 'mouse'; });
      // A click follows a tap, and does not follow a finger that scrolled. A finger or a pen cannot rest on
      // a window, so a tap holds it and the next tap lets it go.
      demo.tile.addEventListener('click', function () { if (tapped) set(demo, 'tap', !demo.tap); });
      demo.card.addEventListener('focusin', function () { set(demo, 'focus', true); });
      demo.card.addEventListener('focusout', function () { set(demo, 'focus', false); });
      observer.observe(demo.tile);
    });
    if (reduce.addEventListener) reduce.addEventListener('change', function () { if (reduce.matches) finish(); });
  });
})();
