// Arms the row of language names in the home page's hero
// (src/components/LanguageRow.astro). The HTML holds the row still: one list
// that can be scrolled sideways. Where the visitor has not asked for reduced
// motion this marks the row ready, and the stylesheet then moves it and shows
// its pause control. Pressing the control marks the row paused. Everything
// here is an attribute the stylesheet already knows; no class is set and no
// style is written. If reduced motion is turned on later the row goes back to
// still, and it moves again when it is turned off.
(function () {
  var rows = document.querySelectorAll('[data-language-row]');
  if (!rows.length || !window.matchMedia) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  Array.prototype.forEach.call(rows, function (row) {
    var toggle = row.querySelector('[data-language-row-toggle]');
    var view = row.querySelector('[data-language-row-view]');
    if (!toggle) return;

    function arm() {
      if (reduce.matches) {
        row.removeAttribute('data-ready');
        row.removeAttribute('data-paused');
        toggle.setAttribute('aria-pressed', 'false');
        return;
      }
      // A row scrolled by hand starts again from its first name.
      if (view) view.scrollLeft = 0;
      row.setAttribute('data-ready', '');
    }

    toggle.addEventListener('click', function () {
      var paused = toggle.getAttribute('aria-pressed') !== 'true';
      toggle.setAttribute('aria-pressed', paused ? 'true' : 'false');
      if (paused) row.setAttribute('data-paused', '');
      else row.removeAttribute('data-paused');
    });

    arm();
    if (reduce.addEventListener) reduce.addEventListener('change', arm);
  });
})();
