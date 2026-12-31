// Brings in the lines of the three small windows in the home page's Products
// section (src/components/Products.astro) once: each window plays the first
// time it is on screen, one window after another when several are. A window
// takes under two seconds and then nothing moves again, so there is nothing
// to pause. The HTML holds every window finished: without this script, or
// when the visitor asks for reduced motion, all three show in full from the
// start. A line that has not come in is only made see-through, so each
// window keeps its size.
//
// A typed command is set out in pieces: each argument, or a flag with its
// value, in an element of its own that stays on one line (.win-arg), with
// the spaces between them as text. Each piece is typed in place, the letters
// still to come see-through after the ones typed, so the command wraps while
// it is typed where the finished page wraps it.
(function () {
  var rows = document.querySelectorAll('[data-product-demos]');
  if (!rows.length) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reduce.matches || !('IntersectionObserver' in window)) return;
  var TYPE_MS = 20;

  rows.forEach(function (row) {
    var demos = Array.prototype.slice.call(row.querySelectorAll('[data-demo]')).map(function (demo, index) {
      var actions = [];
      Array.prototype.slice.call(demo.querySelectorAll('[data-beat]')).forEach(function (beat) {
        var typed = beat.querySelector('[data-typed]');
        var wait = Number(beat.getAttribute('data-wait')) || 250;
        if (!typed) {
          actions.push({ show: beat, wait: wait });
          return;
        }
        // Each piece keeps its place: what is typed of it so far, then the rest, see-through.
        var parts = Array.prototype.slice.call(typed.childNodes).map(function (node) {
          var holder = node.nodeType === 1 ? node : document.createElement('span');
          var letters = Array.from(node.textContent);
          var done = document.createElement('span');
          var rest = document.createElement('span');
          rest.className = 'pd-rest';
          rest.textContent = node.textContent;
          if (holder !== node) typed.replaceChild(holder, node);
          holder.textContent = '';
          holder.appendChild(done);
          holder.appendChild(rest);
          return { letters: letters, done: done, rest: rest };
        });
        var total = parts.reduce(function (sum, part) { return sum + part.letters.length; }, 0);
        actions.push({ show: beat, wait: 200 });
        for (var count = 1; count <= total; count++) actions.push({ parts: parts, count: count, wait: count < total ? TYPE_MS : wait });
      });
      return { tile: demo.parentNode, index: index, actions: actions, at: 0 };
    });

    // The windows that are on screen and have not played yet, in page order.
    var waiting = [];
    var playing = false;
    var stopped = false;

    function next() {
      var demo = waiting.shift();
      playing = Boolean(demo);
      if (demo) setTimeout(function () { step(demo); }, 300);
    }
    function step(demo) {
      if (stopped) return;
      if (demo.at >= demo.actions.length) {
        next();
        return;
      }
      var action = demo.actions[demo.at++];
      if (action.show) action.show.setAttribute('data-shown', '');
      if (action.parts) {
        var left = action.count;
        action.parts.forEach(function (part) {
          var typed = Math.max(0, Math.min(part.letters.length, left));
          part.done.textContent = part.letters.slice(0, typed).join('');
          part.rest.textContent = part.letters.slice(typed).join('');
          left -= part.letters.length;
        });
      }
      setTimeout(function () { step(demo); }, action.wait);
    }
    // Shows everything at once and stops: for a visitor who turns reduced motion on while it plays.
    function finish() {
      stopped = true;
      observer.disconnect();
      row.removeAttribute('data-armed');
      row.querySelectorAll('.pd-rest').forEach(function (rest) {
        rest.previousSibling.textContent += rest.textContent;
        rest.textContent = '';
      });
    }

    row.setAttribute('data-armed', '');
    // Each window is watched by itself, through the tile it sits in, and counts as on screen once the
    // tile's top is a fifth of the way up: a share of the row, or of a window, can be more than a short
    // screen holds. Tiles side by side share a top, so their windows arrive together and play in page
    // order; stacked, each arrives when the reader reaches it.
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        observer.unobserve(entry.target);
        demos.forEach(function (demo) {
          if (demo.tile === entry.target) waiting.push(demo);
        });
      });
      waiting.sort(function (a, b) { return a.index - b.index; });
      if (!playing) next();
    }, { rootMargin: '0px 0px -20% 0px', threshold: 0 });
    demos.forEach(function (demo) { observer.observe(demo.tile); });
    if (reduce.addEventListener) reduce.addEventListener('change', function () { if (reduce.matches) finish(); });
  });
})();
