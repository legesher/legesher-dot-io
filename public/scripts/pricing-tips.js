// The feature descriptions in the pricing table show on hover and on focus
// (CSS only). A tap focuses the feature, since Safari does not focus a button
// on click. Escape hides an open description without moving the pointer or
// the focus, and it comes back once the pointer or the focus leaves that row.
(function () {
  var tips = document.querySelectorAll('[data-feature-tip]');
  if (!tips.length) return;
  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;
    tips.forEach(function (tip) {
      if (tip.matches(':hover') || tip.contains(document.activeElement)) tip.setAttribute('data-dismissed', '');
    });
  });
  tips.forEach(function (tip) {
    var reset = function () { tip.removeAttribute('data-dismissed'); };
    tip.addEventListener('mouseleave', reset);
    tip.addEventListener('focusout', reset);
    var button = tip.querySelector('button');
    if (button) button.addEventListener('click', function () { button.focus(); });
  });
})();
