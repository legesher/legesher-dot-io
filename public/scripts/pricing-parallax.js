// The speech-bubble band's parallax (3 Dec 2026). As the band crosses the
// viewport, the bubbles drift a little slower than the page, and the line drifts
// a little the other way. The drift stays within the band's padding, and the band
// clips it, so the bubbles never reach the white below (3 Dec 2026). Off for
// visitors who ask for reduced motion; without this script the bubbles rest in place.
(function () {
  var band = document.querySelector('[data-lead-in-band]');
  if (!band) return;
  var bubbles = band.querySelector('[data-lead-in-bubbles]');
  var line = band.querySelector('[data-lead-in]');
  if (!bubbles || !line) return;
  var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var queued = false;

  function place() {
    queued = false;
    if (motion.matches) {
      bubbles.style.removeProperty('--drop');
      line.style.removeProperty('transform');
      return;
    }
    var box = band.getBoundingClientRect();
    var height = window.innerHeight || 1;
    // 1 when the band's middle is a screen below the viewport's middle, -1 a screen above.
    var p = Math.max(-1, Math.min(1, (box.top + box.height / 2 - height / 2) / height));
    bubbles.style.setProperty('--drop', p * 14 + '%');
    line.style.transform = 'translateY(' + p * -24 + 'px)';
  }

  function queue() {
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(place);
  }

  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue);
  if (motion.addEventListener) motion.addEventListener('change', queue);
  place();
})();
