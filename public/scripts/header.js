// The site header (Header.astro) and the footer's Legal menu (Footer.astro).
// Two jobs:
//
// 1. The bar: transparent at the top of the page, the page colour once the page
//    scrolls (the dark theme keeps it solid throughout, in globals.css).
// 2. The menus: the header menus, the phone menu and the footer's Legal menu
//    are <details> elements, so they open from the keyboard and work with no
//    script. This adds the ways a visitor expects to close one: Escape (focus
//    returns to its toggle), a click outside, following one of its links, or
//    focus moving out of it. Opening one closes the others. A menu marked
//    data-hover-open also opens while a mouse is over it, on devices that
//    hover; touch and pen never hover-open it.
(function () {
  var header = document.getElementById('main-header');
  if (!header) return;

  var navLinks = header.querySelectorAll('.nav-link');

  function updateHeader() {
    var scrolled = window.scrollY > 0;
    header.toggleAttribute('data-scrolled', scrolled);
    navLinks.forEach(function (link) {
      link.classList.toggle('scrolled', scrolled);
      link.classList.toggle('top', !scrolled);
    });
  }

  updateHeader();
  window.addEventListener('scroll', updateHeader, { passive: true });

  // The script runs where the header is, before the footer is parsed; the
  // menus are wired once the whole page is there.
  function wireMenus() {
    var menus = Array.prototype.slice.call(document.querySelectorAll('details[data-nav-menu]'));
    var hovers = !!(window.matchMedia && window.matchMedia('(hover: hover)').matches);

    function close(menu, returnFocus) {
      if (!menu.open) return;
      menu.open = false;
      if (returnFocus) {
        var toggle = menu.querySelector('summary');
        if (toggle) toggle.focus();
      }
    }

    menus.forEach(function (menu) {
      menu.addEventListener('toggle', function () {
        if (!menu.open) return;
        menus.forEach(function (other) {
          if (other !== menu) close(other, false);
        });
      });

      menu.querySelectorAll('a').forEach(function (link) {
        link.addEventListener('click', function () {
          close(menu, false);
        });
      });

      // Hover is a mouse's alone: a touchscreen laptop can report that it
      // hovers, but a tap there must open the menu once, not twice. The
      // click that follows a hover-open keeps the menu open instead of
      // toggling it shut, and the mouse leaving does not close a menu that
      // holds keyboard focus.
      if (hovers && menu.hasAttribute('data-hover-open')) {
        var openedByHover = false;
        var toggle = menu.querySelector('summary');
        menu.addEventListener('pointerenter', function (event) {
          if (event.pointerType !== 'mouse' || menu.open) return;
          menu.open = true;
          openedByHover = true;
        });
        menu.addEventListener('pointerleave', function (event) {
          if (event.pointerType !== 'mouse') return;
          openedByHover = false;
          if (!menu.querySelector(':focus-visible')) close(menu, false);
        });
        if (toggle) {
          toggle.addEventListener('click', function (event) {
            // Only the first click after a hover-open is kept from closing
            // it. detail is 0 for a click the keyboard makes (Enter or
            // Space), which toggles as usual even while a mouse rests on it.
            var keepOpen = openedByHover && event.detail !== 0;
            openedByHover = false;
            if (keepOpen) event.preventDefault();
          });
        }
      }

      menu.addEventListener('focusout', function (event) {
        var next = event.relatedTarget;
        if (next && !menu.contains(next)) close(menu, false);
      });
    });

    // Escape closes every open menu; focus returns to the toggle of the menu it
    // was in (or, when nothing has focus, to the toggle of each menu it just
    // closed, of which only a visible one can take it).
    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape') return;
      var active = document.activeElement;
      var nowhere = !active || active === document.body;
      menus.forEach(function (menu) {
        close(menu, nowhere || menu.contains(active));
      });
    });

    document.addEventListener('click', function (event) {
      menus.forEach(function (menu) {
        if (!menu.contains(event.target)) close(menu, false);
      });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wireMenus);
  else wireMenus();
})();
