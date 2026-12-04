// The copy button beside an install command on the product pages. The button
// shows only once this script has run and the browser can write to the
// clipboard; the command itself is always on the page to select by hand.
(function () {
  if (!navigator.clipboard || !navigator.clipboard.writeText) return;
  document.querySelectorAll('[data-copy]').forEach(function (button) {
    var source = document.getElementById(button.getAttribute('data-copy'));
    var status = button.parentElement.querySelector('[data-copy-status]');
    if (!source) return;
    var timer = null;
    var say = function (text) {
      if (status) status.textContent = text;
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () {
        button.removeAttribute('data-copied');
        if (status) status.textContent = '';
      }, 2000);
    };
    button.setAttribute('data-ready', '');
    button.addEventListener('click', function () {
      navigator.clipboard.writeText(source.textContent.trim()).then(
        function () {
          button.setAttribute('data-copied', '');
          say('Copied');
        },
        function () {
          button.removeAttribute('data-copied');
          say('Could not copy. Select the command to copy it.');
        },
      );
    });
  });
})();
