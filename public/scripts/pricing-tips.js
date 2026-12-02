// The feature descriptions in the pricing table open when the pointer is on
// the feature's name or the name has focus (CSS only). A tap on a row focuses its
// feature, since touch screens have no hover and Safari does not focus a
// button on click. Escape hides an open description without moving the
// pointer or the focus; it comes back once the pointer or focus leaves.
(function () {
  var rows = document.querySelectorAll('[data-feature-tip]');
  if (!rows.length) return;
  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;
    rows.forEach(function (row) {
      if (row.matches(':hover') || row.contains(document.activeElement)) row.setAttribute('data-dismissed', '');
    });
  });
  rows.forEach(function (row) {
    var reset = function () { row.removeAttribute('data-dismissed'); };
    row.addEventListener('mouseleave', reset);
    row.addEventListener('focusout', reset);
    var button = row.querySelector('button');
    // preventScroll: on a narrow screen the table keeps the column being read;
    // the feature name stays in view in its sticky column.
    if (button) row.addEventListener('click', function () { button.focus({ preventScroll: true }); });
  });
})();
