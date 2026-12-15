// The language menu on a product page's file window
// (src/components/product/FileWindow.astro). The HTML holds the file in every
// language and shows one, with a tag naming its language; this script swaps
// the tag for the menu and shows the version picked. Without it the page still
// shows the file, in the language the window opens in.
(function () {
  document.querySelectorAll('[data-file-window]').forEach(function (panel) {
    var menu = panel.querySelector('[data-file-language]');
    var tag = panel.querySelector('[data-file-tag]');
    var bodies = panel.querySelectorAll('[data-file-body]');
    if (!menu || !bodies.length) return;
    function show() {
      bodies.forEach(function (body) {
        body.hidden = body.getAttribute('data-file-body') !== menu.value;
      });
    }
    menu.addEventListener('change', show);
    show();
    menu.setAttribute('data-ready', '');
    if (tag) tag.setAttribute('data-ready', '');
  });
})();
