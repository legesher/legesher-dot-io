// The footer's theme switch (ThemeSwitch.astro): three buttons, Light, Dark
// and System, with aria-pressed on the one in use. The switch is rendered
// hidden, so a visitor without scripts never sees a control that does
// nothing; this shows it. public/scripts/theme.js (loaded in <head>) owns the
// choice; this only wires the buttons to it.
(function () {
  var theme = window.legesherTheme;
  if (!theme) return;
  var switches = document.querySelectorAll('[data-theme-switch]');
  if (!switches.length) return;

  function show(choice) {
    switches.forEach(function (group) {
      group.querySelectorAll('[data-theme-choice]').forEach(function (button) {
        button.setAttribute('aria-pressed', String(button.getAttribute('data-theme-choice') === choice));
      });
    });
  }

  switches.forEach(function (group) {
    group.querySelectorAll('[data-theme-choice]').forEach(function (button) {
      button.addEventListener('click', function () {
        show(theme.choose(button.getAttribute('data-theme-choice')));
      });
    });
    group.hidden = false;
  });

  // A choice made in another tab of the site applies here too.
  window.addEventListener('storage', function (event) {
    if (event.key !== theme.key) return;
    var choice = theme.chosen(event.newValue);
    theme.apply(choice);
    show(choice);
  });

  show(theme.read());
})();
