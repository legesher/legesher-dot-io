// The feature pages (CORE-3092): the language switch of the "find them in
// your file" section, and a tap that holds a feature's words marked.
//
// The page carries every word in every language of the page, each in an
// element that names its language (data-l); all but the opening language are
// built with the hidden attribute. Picking a language hides and shows those
// elements and moves aria-pressed along the switch. Nothing is fetched and
// nothing moves on its own, so there is no timer here.
//
// Without this script the page shows the opening language, and the switch
// stays out of sight because it would do nothing. Pointing at a feature with
// a mouse, or moving keyboard focus to it, marks its words through the page's
// own CSS; this script adds the same for a tap, where no pointer rests on a
// feature: a tap (or a click) holds the feature's words marked, and a second
// one lets go. One feature is marked at a time: pointing at another feature,
// or moving focus to it, lets go of the one held.
(function () {
  function all(root, selector) {
    return Array.prototype.slice.call(root.querySelectorAll(selector));
  }

  document.querySelectorAll('[data-feature-find]').forEach(function (root) {
    if (root.hasAttribute('data-ready')) return;
    var bar = root.querySelector('[data-lang-switch]');
    var options = all(root, '[data-lang-option]');
    var words = all(root, '[data-l]');
    // Every feature in the list marks its words; only a button can be held (a link goes to its page).
    var marking = all(root, '[data-feature]');
    var features = all(root, 'button[data-feature]');

    function show(code) {
      // A language the page does not hold leaves it as it is.
      var known = options.some(function (option) {
        return option.getAttribute('data-lang-option') === code;
      });
      if (!known) return;
      words.forEach(function (word) {
        if (word.getAttribute('data-l') === code) word.removeAttribute('hidden');
        else word.setAttribute('hidden', '');
      });
      options.forEach(function (option) {
        option.setAttribute('aria-pressed', option.getAttribute('data-lang-option') === code ? 'true' : 'false');
      });
      root.setAttribute('data-lang', code);
    }

    options.forEach(function (option) {
      option.addEventListener('click', function () {
        show(option.getAttribute('data-lang-option'));
      });
    });

    // Lets go of every held feature but one.
    function release(kept) {
      features.forEach(function (other) {
        if (other !== kept) other.setAttribute('aria-pressed', 'false');
      });
    }

    features.forEach(function (feature) {
      feature.setAttribute('aria-pressed', 'false');
      feature.addEventListener('click', function () {
        var held = feature.getAttribute('aria-pressed') === 'true';
        release(null);
        if (!held) feature.setAttribute('aria-pressed', 'true');
      });
    });
    marking.forEach(function (feature) {
      feature.addEventListener('mouseenter', function () {
        release(feature);
      });
      feature.addEventListener('focus', function () {
        release(feature);
      });
    });

    root.setAttribute('data-ready', '');
    if (bar) bar.setAttribute('data-ready', '');
  });
})();
