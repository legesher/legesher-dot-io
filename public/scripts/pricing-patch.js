// The pause control on the Founding Member patch. The patch's ring of words
// turns without end, so a visitor can stop it (WCAG 2.2.2). The control sets
// data-paused on the patch, and CSS pauses the ring. The control is
// invisible in the HTML and shown here, so it never appears where it could
// not work, and the ring turns only once the control is shown.
(function () {
  document.querySelectorAll('[data-patch]').forEach(function (patch) {
    var toggle = patch.querySelector('[data-patch-toggle]');
    if (!toggle) return;
    toggle.addEventListener('click', function () {
      var paused = !patch.hasAttribute('data-paused');
      if (paused) patch.setAttribute('data-paused', '');
      else patch.removeAttribute('data-paused');
      toggle.setAttribute('aria-pressed', paused ? 'true' : 'false');
    });
    toggle.classList.remove('invisible');
    // The ring turns only now that it can be paused.
    patch.setAttribute('data-ready', '');
  });
})();
