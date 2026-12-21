// /features (src/pages/features.astro): one small state engine for the page,
// the feature pop-ups, and the plans' lists that open one at a time.
//
// - [data-init] on the root holds the opening state ("lang:hi plan:community").
// - A [data-set="key:value"] button sets one key; every
//   [data-when="key:a|b key2:c"] element shows only while its conditions hold.
// - A [data-pop] word opens the pop-up of its feature (#pop-<group>): on hover
//   where there is hover, pinned on click or tap, closed with Escape.
// - An open [data-acc] item of a list outlines the words its [data-hl] names in the
//   window beside it.
(function () {
  var root = document.querySelector('[data-features]');
  if (!root) return;
  var slice = function (list) { return Array.prototype.slice.call(list); };
  var state = {};
  (root.getAttribute('data-init') || '').split(' ').forEach(function (pair) {
    if (!pair) return;
    var kv = pair.split(':');
    state[kv[0]] = kv[1];
  });
  var whens = slice(root.querySelectorAll('[data-when]'));
  var setters = slice(root.querySelectorAll('[data-set]'));

  function holds(el) {
    return el.getAttribute('data-when').split(' ').every(function (cond) {
      var kv = cond.split(':');
      return kv[1].split('|').indexOf(state[kv[0]]) > -1;
    });
  }

  // quiet: the scroll changed the plan, so a pinned pop-up or highlight stays.
  function render(quiet) {
    whens.forEach(function (el) { el.hidden = !holds(el); });
    setters.forEach(function (button) {
      var kv = button.getAttribute('data-set').split(':');
      var on = state[kv[0]] === kv[1] ? 'true' : 'false';
      button.setAttribute(button.getAttribute('role') === 'tab' ? 'aria-selected' : 'aria-pressed', on);
    });
    Object.keys(state).forEach(function (key) { root.setAttribute('data-s-' + key, state[key]); });
    var english = state.en === 'on';
    slice(root.querySelectorAll('[data-local]')).filter(function (word) { return !word.closest('[data-cycle]'); }).forEach(function (word) {
      word.textContent = english ? word.getAttribute('data-en') : word.getAttribute('data-local');
    });
    if (quiet) return;
    hidePop();
  }

  // Pop-ups.
  var current = null;
  var pinned = false;
  var timer = 0;
  function popOf(button) { return document.getElementById('pop-' + button.getAttribute('data-group')); }
  function hidePop() {
    clearTimeout(timer);
    if (current) { try { current.hidePopover(); } catch (e) { /* already closed */ } }
    current = null;
    pinned = false;
  }
  function showPop(button) {
    var pop = popOf(button);
    if (!pop || !pop.showPopover) return;
    clearTimeout(timer);
    if (current && current !== pop) { try { current.hidePopover(); } catch (e) { /* closed */ } }
    var written = button.getAttribute('data-written') || '';
    pop.querySelector('[data-pop-written]').textContent = written;
    pop.querySelector('[data-pop-written-line]').hidden = !written;
    var note = button.getAttribute('data-note') || '';
    var noteEl = pop.querySelector('[data-pop-note]');
    noteEl.textContent = note;
    noteEl.hidden = !note;
    if (!pop.matches(':popover-open')) pop.showPopover();
    current = pop;
    var rect = button.getBoundingClientRect();
    var width = pop.offsetWidth;
    var height = pop.offsetHeight;
    var left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
    var top = rect.bottom + 8;
    if (top + height > window.innerHeight - 8) top = Math.max(8, rect.top - height - 8);
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
  }
  var hover = window.matchMedia('(hover: hover)').matches;

  // The plan switch takes a ground once it sticks under the header.
  var bar = root.querySelector('[data-switchbar]');
  var sentinel = root.querySelector('[data-stuck-sentinel]');
  if (bar && sentinel) {
    var ticking = false;
    var checkStuck = function () {
      ticking = false;
      bar.classList.toggle('is-stuck', sentinel.getBoundingClientRect().top < parseFloat(getComputedStyle(bar).top) + 1);
    };
    window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(checkStuck); } }, { passive: true });
    checkStuck();
  }

  // The heading docks under the header once it reaches it; its band takes the page's ground there.
  var dock = root.querySelector('[data-dock]');
  var dockMark = root.querySelector('[data-dock-sentinel]');
  if (dock && dockMark) {
    var dockTicking = false;
    var checkDock = function () {
      dockTicking = false;
      dock.classList.toggle('is-docked', dockMark.getBoundingClientRect().top < parseFloat(getComputedStyle(dock).top) - 0.5);
    };
    window.addEventListener('scroll', function () { if (!dockTicking) { dockTicking = true; requestAnimationFrame(checkDock); } }, { passive: true });
    checkDock();
  }

  // From a laptop up, the plans run one after another on one sheet: the plan whose top has reached the line where
  // the rows stay in place is the plan in view, and the sheet and its tab take its colour (the switch happens at
  // the top, so the plan above has left by then). A tab scrolls to its plan; the plan holds until the
  // scroll stops, so the tabs between do not flash on the way. On a phone a tab just switches the plan.
  var blocks = slice(root.querySelectorAll('[data-plan-block]'));
  var desk = window.matchMedia('(min-width: 1024px)');
  var workspace = root.querySelector('.ft-sheet');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var locked = false;
  var lockTimer = 0;
  var spying = false;
  function spy() {
    spying = false;
    if (!blocks.length || !desk.matches) return;
    var line = (bar ? parseFloat(getComputedStyle(bar).top) : 0) + 2;
    var active = blocks[0];
    blocks.forEach(function (block) { if (block.getBoundingClientRect().top <= line) active = block; });
    var plan = active.getAttribute('data-plan-block');
    if (!locked && state.plan !== plan) { state.plan = plan; render(true); }
    spyTracks();
  }
  function unlock() { clearTimeout(lockTimer); locked = false; spy(); }
  function goToPlan(plan) {
    var block = root.querySelector('[data-plan-block="' + plan + '"]');
    if (!block) return false;
    state.plan = plan;
    render();
    if (!desk.matches) {
      if (workspace && bar && workspace.getBoundingClientRect().top < bar.getBoundingClientRect().bottom) workspace.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      return true;
    }
    locked = true;
    clearTimeout(lockTimer);
    lockTimer = setTimeout(unlock, 1400);
    if ('onscrollend' in window) window.addEventListener('scrollend', unlock, { once: true });
    block.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    return true;
  }
  window.addEventListener('scroll', function () { if (!spying) { spying = true; requestAnimationFrame(spy); } }, { passive: true });
  window.addEventListener('resize', function () { if (!spying) { spying = true; requestAnimationFrame(spy); } });

  // The language menu of the heading: "your language" opens it; a pick closes it.
  var menuButton = root.querySelector('[data-menu]');
  var menuList = root.querySelector('[data-menu-list]');
  function setMenu(open) {
    if (!menuButton) return;
    menuList.hidden = !open;
    menuButton.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      var chosen = menuList.querySelector('[aria-pressed="true"]') || menuList.querySelector('button');
      if (chosen) chosen.focus();
    }
  }
  document.addEventListener('click', function (event) {
    if (menuButton && !menuList.hidden && !event.target.closest('[data-menu-root]')) setMenu(false);
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && menuButton && !menuList.hidden) { setMenu(false); menuButton.focus(); }
  });

  root.addEventListener('click', function (event) {
    if (event.target.closest('[data-menu]')) { setMenu(menuList.hidden); return; }
    var set = event.target.closest('[data-set]');
    if (set) {
      var kv = set.getAttribute('data-set').split(':');
      if (kv[0] === 'plan' && goToPlan(kv[1])) return;
      state[kv[0]] = kv[1];
      if (kv[0] === 'lang') { state.chose = 'yes'; setMenu(false); menuButton.focus(); }
      render();
      return;
    }
    var word = event.target.closest('[data-pop]');
    if (word) {
      var pop = popOf(word);
      if (pinned && current === pop && pop.getAttribute('data-from') === String(wordIndex(word))) { hidePop(); return; }
      showPop(word);
      pop.setAttribute('data-from', String(wordIndex(word)));
      pinned = true;
      return;
    }
    var head = event.target.closest('[data-acc-head]');
    if (head) { choose(head.closest('[data-acc]')); return; }
  });
  var words = slice(root.querySelectorAll('[data-pop]'));
  function wordIndex(word) { return words.indexOf(word); }
  document.addEventListener('click', function (event) {
    if (!current) return;
    if (event.target.closest('[data-pop]') || event.target.closest('.ft-pop')) return;
    hidePop();
  });
  document.addEventListener('keydown', function (event) { if (event.key === 'Escape') hidePop(); });
  window.addEventListener('scroll', function () { if (!pinned) hidePop(); }, { passive: true });
  if (hover) {
    root.addEventListener('mouseover', function (event) {
      var word = event.target.closest('[data-pop]');
      if (word && !pinned) showPop(word);
    });
    root.addEventListener('mouseout', function (event) {
      var word = event.target.closest('[data-pop]');
      if (word && !pinned) { timer = setTimeout(hidePop, 180); }
    });
    document.addEventListener('mouseover', function (event) { if (event.target.closest('.ft-pop')) clearTimeout(timer); });
  }
  root.addEventListener('focusin', function (event) {
    var word = event.target.closest('[data-pop]');
    if (word && !pinned && event.target.matches(':focus-visible')) showPop(word);
  });
  // A word of a right-to-left file is a span with the role of a button (a <button> would break the line's order),
  // so Enter and Space open its pop-up as a click does.
  root.addEventListener('keydown', function (event) {
    var word = event.target.closest('[data-pop][role="button"]');
    if (word && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); word.click(); }
  });

  // The features of a plan open one at a time. From a laptop up the plan's block stays in place while
  // the page scrolls through its track, and the feature whose share of the track you have reached opens; a head
  // scrolls to its feature's share. On a phone a tap opens a feature and closes the one that was open. The open
  // feature's words are outlined in the window beside it.
  var tracks = slice(root.querySelectorAll('[data-track]'));
  // The row stays in place only where the window is tall enough for the editor and the terminal together
  // (the same query as the styles); elsewhere a feature opens on a tap, as on a phone.
  var stick = window.matchMedia('(min-width: 1024px) and (min-height: 760px)');
  var trackLock = false;
  var trackTimer = 0;
  function itemsOf(list) { return slice(list.querySelectorAll('[data-acc]')); }
  function openIn(list, item) {
    itemsOf(list).forEach(function (other) {
      var on = other === item;
      if (on) other.setAttribute('data-open', ''); else other.removeAttribute('data-open');
      other.querySelector('[data-acc-head]').setAttribute('aria-expanded', on ? 'true' : 'false');
    });
    var pin = list.closest('[data-pin]');
    if (!pin) return;
    var kv = item ? item.getAttribute('data-hl').split(':') : null;
    // An error's feature outlines its words in the terminal only (both windows are on screen together).
    var scope = item && item.getAttribute('data-hl-in') === 'term' ? pin.querySelector('.ft-pinterm') : null;
    var any = false;
    slice(pin.querySelectorAll('[data-pop]')).forEach(function (word) {
      var on = !!kv && word.getAttribute('data-' + kv[0]) === kv[1] && (!scope || scope.contains(word));
      word.classList.toggle('is-hl', on);
      if (on) any = true;
    });
    if (any) pin.setAttribute('data-hl-on', ''); else pin.removeAttribute('data-hl-on');
  }
  function shareOf(track) {
    var pin = track.querySelector('[data-pin]');
    var rect = track.getBoundingClientRect();
    return { top: parseFloat(getComputedStyle(pin).top) || 0, rect: rect, range: rect.height - pin.offsetHeight };
  }
  // A plan's features are two lists, the editor's and the error's. One feature of the two is open.
  function scopeOf(el) { return el.closest('[data-pin]') || el.closest('[data-acc-list]'); }
  function spyTracks() {
    if (!stick.matches || trackLock) return;
    tracks.forEach(function (track) {
      var list = track.querySelector('[data-pin]');
      var items = itemsOf(list);
      if (items.length < 2) return;
      var share = shareOf(track);
      if (share.range < 2) return;
      var at = Math.min(items.length - 1, Math.max(0, Math.floor(((share.top - share.rect.top) / share.range) * items.length)));
      if (!items[at].hasAttribute('data-open')) openIn(list, items[at]);
    });
  }
  function choose(item) {
    var list = scopeOf(item);
    var items = itemsOf(list);
    var track = item.closest('[data-track]');
    if (stick.matches && track && items.length > 1) {
      var share = shareOf(track);
      if (share.range >= 2) {
        var at = items.indexOf(item);
        openIn(list, item);
        trackLock = true;
        clearTimeout(trackTimer);
        var release = function () { clearTimeout(trackTimer); trackLock = false; spyTracks(); };
        trackTimer = setTimeout(release, 1400);
        if ('onscrollend' in window) window.addEventListener('scrollend', release, { once: true });
        window.scrollTo({ top: window.scrollY + share.rect.top - share.top + ((at + 0.5) / items.length) * share.range, behavior: reduce ? 'auto' : 'smooth' });
        return;
      }
    }
    openIn(list, item.hasAttribute('data-open') && !stick.matches ? null : item);
  }
  slice(root.querySelectorAll('[data-acc-list]')).forEach(function (list) {
    var scope = scopeOf(list);
    openIn(scope, scope.querySelector('[data-acc][data-open]'));
  });

  // The sign-up picture: a cut of the file, shifting from language to language. It holds still for a
  // visitor who asks for reduced motion, and while the tab is in the background.
  slice(root.querySelectorAll('[data-cycle]')).forEach(function (cycle) {
    var items = slice(cycle.querySelectorAll('[data-cycle-item]'));
    if (items.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var at = 0;
    setInterval(function () {
      if (document.hidden) return;
      items[at].removeAttribute('data-on');
      items[at].setAttribute('aria-hidden', 'true');
      at = (at + 1) % items.length;
      items[at].setAttribute('data-on', '');
      items[at].removeAttribute('aria-hidden');
    }, 2600);
  });

  render();
  spy();
  root.setAttribute('data-ready', '');
})();
