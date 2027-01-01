// The interface theme: Light, Dark or System (follow the device).
//
// Layout.astro loads this file first in <head>, before the stylesheet, so a
// pinned theme is on <html> before anything paints. The choice lives in this
// browser's localStorage under one key and is never sent anywhere. System is
// no key at all, so a visitor who never chooses stores nothing; anything else
// under the key also counts as System.
//
// The colours themselves are CSS: globals.css applies dark under
// prefers-color-scheme unless data-theme is light, and always when data-theme
// is dark, so a stored choice wins over the device setting. With scripts off
// the device setting still applies. The footer's switch
// (public/scripts/theme-switch.js) calls choose() below.
// src/lib/theme.test.ts runs this file against stand-in pages.
(function () {
  var KEY = 'legesher-theme';

  // What a stored value means: 'light' or 'dark', or 'system' for anything else.
  function chosen(value) {
    return value === 'light' || value === 'dark' ? value : 'system';
  }

  function storage() {
    try {
      return window.localStorage || null;
    } catch (error) {
      return null;
    }
  }

  function read() {
    var store = storage();
    if (!store) return 'system';
    try {
      return chosen(store.getItem(KEY));
    } catch (error) {
      return 'system';
    }
  }

  function apply(choice) {
    var root = document.documentElement;
    if (choice === 'light' || choice === 'dark') root.setAttribute('data-theme', choice);
    else root.removeAttribute('data-theme');
    var meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.setAttribute('content', choice === 'light' || choice === 'dark' ? choice : 'light dark');
  }

  function choose(value) {
    var choice = chosen(value);
    var store = storage();
    try {
      if (store && choice === 'system') store.removeItem(KEY);
      else if (store) store.setItem(KEY, choice);
    } catch (error) {
      // Storage refused (a private window, blocked site data): the choice
      // still holds for this page.
    }
    apply(choice);
    return choice;
  }

  window.legesherTheme = { key: KEY, chosen: chosen, read: read, apply: apply, choose: choose };
  apply(read());
})();
