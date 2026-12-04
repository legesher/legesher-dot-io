// The copy button beside an install command on the product pages. The button
// shows only once this script has run and the browser can write to the
// clipboard; the command itself is always on the page to select by hand.
(function () {
  if (!navigator.clipboard || !navigator.clipboard.writeText) return;
  document.querySelectorAll('[data-copy]').forEach(function (button) {
    var source = document.getElementById(button.getAttribute('data-copy'));
    var status = button.parentElement.querySelector('[data-copy-status]');
    if (!source) return;
    button.setAttribute('data-ready', '');
    button.addEventListener('click', function () {
      navigator.clipboard.writeText(source.textContent.trim()).then(function () {
        button.setAttribute('data-copied', '');
        if (status) status.textContent = 'Copied';
        setTimeout(function () {
          button.removeAttribute('data-copied');
          if (status) status.textContent = '';
        }, 2000);
      });
    });
  });
})();
