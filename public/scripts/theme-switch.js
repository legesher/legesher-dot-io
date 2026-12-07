// The footer's theme control (ThemeSwitch.astro): an icon button showing the
// mode in use, which opens a menu of System, Light and Dark. The control is
// rendered hidden, so a visitor without scripts never sees one that does
// nothing; this shows it and runs the menu. public/scripts/theme.js (loaded
// in <head>) owns the choice; this only wires the control to it.
//
// Keyboard, as a menu button: Enter, Space, ArrowDown or ArrowUp on the button
// opens the menu on the chosen item; the arrows move, Home and End jump,
// Enter or Space chooses and closes, Escape closes and returns to the button,
// Tab closes. A click outside closes it too.
(function () {
  var theme = window.legesherTheme;
  if (!theme) return;
  var roots = document.querySelectorAll('[data-theme-switch]');
  if (!roots.length) return;
  var LABELS = { system: 'System', light: 'Light', dark: 'Dark' };
  var controls = [];

  function show(choice) {
    controls.forEach(function (control) {
      control.show(choice);
    });
  }

  roots.forEach(function (root) {
    var trigger = root.querySelector('[data-theme-trigger]');
    var menu = root.querySelector('[data-theme-menu]');
    if (!trigger || !menu) return;
    var items = Array.prototype.slice.call(menu.querySelectorAll('[data-theme-choice]'));
    var icons = Array.prototype.slice.call(trigger.querySelectorAll('[data-theme-icon]'));

    function isOpen() {
      return trigger.getAttribute('aria-expanded') === 'true';
    }

    function chosenItem() {
      for (var i = 0; i < items.length; i++) {
        if (items[i].getAttribute('aria-checked') === 'true') return items[i];
      }
      return items[0];
    }

    function open() {
      menu.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      chosenItem().focus();
    }

    function close(returnFocus) {
      if (!isOpen()) return;
      menu.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
      if (returnFocus) trigger.focus();
    }

    function focusAt(index) {
      var count = items.length;
      items[((index % count) + count) % count].focus();
    }

    trigger.addEventListener('click', function () {
      if (isOpen()) close(false);
      else open();
    });

    trigger.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        open();
      }
    });

    menu.addEventListener('keydown', function (event) {
      var at = items.indexOf(document.activeElement);
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        focusAt(at + 1);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        focusAt(at - 1);
      } else if (event.key === 'Home') {
        event.preventDefault();
        focusAt(0);
      } else if (event.key === 'End') {
        event.preventDefault();
        focusAt(items.length - 1);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        close(true);
      } else if (event.key === 'Tab') {
        close(false);
      }
    });

    // Enter and Space on an item reach here as a click, as on any button.
    items.forEach(function (item) {
      item.addEventListener('click', function () {
        show(theme.choose(item.getAttribute('data-theme-choice')));
        close(true);
      });
    });

    document.addEventListener('click', function (event) {
      if (isOpen() && !root.contains(event.target)) close(false);
    });

    controls.push({
      show: function (choice) {
        items.forEach(function (item) {
          item.setAttribute('aria-checked', String(item.getAttribute('data-theme-choice') === choice));
        });
        icons.forEach(function (icon) {
          icon.hidden = icon.getAttribute('data-theme-icon') !== choice;
        });
        trigger.setAttribute('aria-label', 'Theme: ' + (LABELS[choice] || LABELS.system));
      },
    });
    root.hidden = false;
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
