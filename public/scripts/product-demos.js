// Brings in the lines of the three small windows in the home page's Products
// section (src/components/Products.astro) once, one window after another, the
// first time the row is on screen. It takes under five seconds
// and then nothing moves again, so there is nothing to pause. The HTML holds
// every window finished: without this script, or when the visitor asks for
// reduced motion, all three show in full from the start. A line that has not
// come in is only made see-through, so each window keeps its size.
(function () {
  var rows = document.querySelectorAll('[data-product-demos]');
  if (!rows.length) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reduce.matches || !('IntersectionObserver' in window)) return;
  var TYPE_MS = 20;

  rows.forEach(function (row) {
    var beats = Array.prototype.slice.call(row.querySelectorAll('[data-beat]'));
    var actions = [];
    beats.forEach(function (beat) {
      var typed = beat.querySelector('[data-typed]');
      var wait = Number(beat.getAttribute('data-wait')) || 250;
      if (!typed) {
        actions.push({ show: beat, wait: wait });
        return;
      }
      var letters = Array.from(typed.textContent);
      var done = document.createElement('span');
      var rest = document.createElement('span');
      rest.className = 'pd-rest';
      rest.textContent = typed.textContent;
      typed.textContent = '';
      typed.appendChild(done);
      typed.appendChild(rest);
      actions.push({ show: beat, wait: 200 });
      letters.forEach(function (letter, index) {
        actions.push({ done: done, rest: rest, letters: letters, count: index + 1, wait: index + 1 < letters.length ? TYPE_MS : wait });
      });
    });

    var at = 0;
    function step() {
      if (at >= actions.length) return;
      var action = actions[at++];
      if (action.show) action.show.setAttribute('data-shown', '');
      if (action.done) {
        action.done.textContent = action.letters.slice(0, action.count).join('');
        action.rest.textContent = action.letters.slice(action.count).join('');
      }
      setTimeout(step, action.wait);
    }
    function finish() {
      at = actions.length;
      row.removeAttribute('data-armed');
      row.querySelectorAll('.pd-rest').forEach(function (rest) {
        rest.previousSibling.textContent += rest.textContent;
        rest.textContent = '';
      });
    }

    row.setAttribute('data-armed', '');
    var observer = new IntersectionObserver(function (entries) {
      if (!entries[entries.length - 1].isIntersecting) return;
      observer.disconnect();
      setTimeout(step, 300);
    }, { threshold: 0.35 });
    observer.observe(row);
    if (reduce.addEventListener) reduce.addEventListener('change', function () { if (reduce.matches) finish(); });
  });
})();
