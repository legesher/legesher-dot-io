// The billing switch above the plans. A choice sets data-billing on the plans
// section and presses the chosen option, and CSS does the rest: the chosen
// option takes the brand cyan, the price rolls and the small print
// crossfades. Setting one attribute means a quick second click simply
// reverses the transitions already running, with nothing to race.
// The switch is invisible in the HTML, holding its space, and shown here, so
// it never appears on a page where it could not work and the cards never jump.
(function () {
  var root = document.querySelector('[data-billing-root]');
  if (!root) return;
  var options = root.querySelectorAll('[data-billing-option]');
  options.forEach(function (option) {
    option.addEventListener('click', function () {
      root.setAttribute('data-billing', option.getAttribute('data-billing-option'));
      options.forEach(function (other) {
        other.setAttribute('aria-pressed', other === option ? 'true' : 'false');
      });
    });
  });
  root.querySelectorAll('[data-billing-switch]').forEach(function (element) {
    element.classList.remove('invisible');
  });
})();
