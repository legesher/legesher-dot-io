// The Founding Member patch is its own pause control (Madison, 2 Dec 2026).
// Its ring of words turns without end, so a visitor can stop it (WCAG 2.2.2):
// a click, a tap, or Enter or Space on the patch sets data-paused, and CSS
// pauses the ring. The ring turns only once this script has run, so it never
// moves where it could not be stopped.
(function () {
  document.querySelectorAll('[data-patch-toggle]').forEach(function (patch) {
    patch.addEventListener('click', function () {
      var paused = !patch.hasAttribute('data-paused');
      if (paused) patch.setAttribute('data-paused', '');
      else patch.removeAttribute('data-paused');
      patch.setAttribute('aria-pressed', paused ? 'true' : 'false');
    });
    patch.setAttribute('data-ready', '');
  });
})();
