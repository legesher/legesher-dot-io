// Arms the row of language names in the home page's hero
// (src/components/LanguageRow.astro). The HTML holds the row still: one list
// that can be scrolled sideways. Where the visitor has not asked for reduced
// motion this marks the row ready, and the stylesheet then moves it.
//
// The row has no control. The stylesheet holds it still under the pointer and
// while the keyboard is on it; a finger or a pen cannot rest on it, so a tap
// marks the row paused and the next tap lifts the mark. A held row can be
// scrolled by hand, and it goes back to its start when it is let go, so the
// loop closes again. Everything here is an attribute the stylesheet already
// knows; no class is set and no style is written. If reduced motion is turned
// on later the row goes back to still, and it moves again when it is turned
// off.
(function () {
  var rows = document.querySelectorAll('[data-language-row]');
  if (!rows.length || !window.matchMedia) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  Array.prototype.forEach.call(rows, function (row) {
    var view = row.querySelector('[data-language-row-view]');
    if (!view) return;
    // Whether the last press on the row was a finger or a pen, not the mouse.
    var tapped = false;

    function arm() {
      if (reduce.matches) {
        row.removeAttribute('data-ready');
        row.removeAttribute('data-paused');
        return;
      }
      // A row scrolled by hand starts again from its first name.
      view.scrollLeft = 0;
      row.setAttribute('data-ready', '');
    }

    view.addEventListener('pointerdown', function (event) {
      tapped = event.pointerType !== 'mouse';
    });
    // A click follows a tap, and does not follow a finger that scrolled.
    view.addEventListener('click', function () {
      if (!tapped || !row.hasAttribute('data-ready')) return;
      if (row.hasAttribute('data-paused')) {
        row.removeAttribute('data-paused');
        view.scrollLeft = 0;
      } else {
        row.setAttribute('data-paused', '');
      }
    });
    // The keyboard leaves a row it may have scrolled: unless a tap still holds
    // it, it moves again, from its start.
    view.addEventListener('blur', function () {
      if (row.hasAttribute('data-ready') && !row.hasAttribute('data-paused')) view.scrollLeft = 0;
    });

    arm();
    if (reduce.addEventListener) reduce.addEventListener('change', arm);
  });
})();
