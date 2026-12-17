// The menu on a product page's file window: the languages of the example file
// (src/components/product/FileWindow.astro), or the clients of a config file
// (src/components/product/ConfigWindow.astro). The HTML holds every version
// and shows one, with a tag naming it; this script swaps the tag for the menu
// and shows the version picked, with its file name where each version has its
// own. Without it the page still shows the version the window opens on.
(function () {
  document.querySelectorAll('[data-file-window]').forEach(function (panel) {
    var menu = panel.querySelector('[data-file-language]');
    var tag = panel.querySelector('[data-file-tag]');
    var bodies = panel.querySelectorAll('[data-file-body]');
    var names = panel.querySelectorAll('[data-file-name]');
    if (!menu || !bodies.length) return;
    function show() {
      bodies.forEach(function (body) {
        body.hidden = body.getAttribute('data-file-body') !== menu.value;
      });
      names.forEach(function (name) {
        name.hidden = name.getAttribute('data-file-name') !== menu.value;
      });
    }
    menu.addEventListener('change', show);
    show();
    menu.setAttribute('data-ready', '');
    if (tag) tag.setAttribute('data-ready', '');
  });
})();
