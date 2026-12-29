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
      // A plan tab marks the plan in view; every other switch says whether it is on.
      button.setAttribute(button.hasAttribute('data-current') ? 'aria-current' : 'aria-pressed', on);
    });
    Object.keys(state).forEach(function (key) { root.setAttribute('data-s-' + key, state[key]); });
    var english = state.en === 'on';
    slice(root.querySelectorAll('[data-local]')).filter(function (word) { return !word.closest('[data-cycle]'); }).forEach(function (word) {
      if (!word.hasAttribute('data-lang')) word.setAttribute('data-lang', word.getAttribute('lang') || '');
      word.textContent = english ? word.getAttribute('data-en') : word.getAttribute('data-local');
      word.setAttribute('lang', english ? 'en' : word.getAttribute('data-lang'));
    });
    // Another language shows other windows: outline the open feature's words in the ones now on show.
    slice(root.querySelectorAll('[data-pin]')).forEach(outline);
    if (quiet) return;
    hidePop();
  }

  // Pop-ups.
  var current = null;
  var currentWord = null;
  var pinned = false;
  var timer = 0;
  function popOf(button) { return document.getElementById('pop-' + button.getAttribute('data-group')); }
  function hidePop() {
    clearTimeout(timer);
    if (current) { try { current.hidePopover(); } catch (e) { /* already closed */ } }
    if (currentWord) currentWord.setAttribute('aria-expanded', 'false');
    current = null;
    currentWord = null;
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
    if (!pop.matches(':popover-open')) pop.showPopover();
    if (currentWord && currentWord !== button) currentWord.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-expanded', 'true');
    current = pop;
    currentWord = button;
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
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  // 'auto' would take the page's own smooth scrolling, so reduced motion asks for an instant jump.
  function scrolling() { return reduce.matches ? 'instant' : 'smooth'; }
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
      if (workspace && bar && workspace.getBoundingClientRect().top < bar.getBoundingClientRect().bottom) workspace.scrollIntoView({ behavior: scrolling(), block: 'start' });
      return true;
    }
    locked = true;
    clearTimeout(lockTimer);
    lockTimer = setTimeout(unlock, 1400);
    if ('onscrollend' in window) window.addEventListener('scrollend', unlock, { once: true });
    block.scrollIntoView({ behavior: scrolling(), block: 'start' });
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
  window.addEventListener('scroll', function () {
    if (!current) return;
    if (!pinned) { hidePop(); return; }
    // A pinned pop-up stays while its word is on screen.
    var rect = currentWord.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > window.innerHeight) hidePop();
  }, { passive: true });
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
    document.addEventListener('mouseout', function (event) {
      if (!pinned && event.target.closest('.ft-pop') && !(event.relatedTarget && event.relatedTarget.closest && event.relatedTarget.closest('.ft-pop'))) timer = setTimeout(hidePop, 180);
    });
  }
  root.addEventListener('focusin', function (event) {
    var word = event.target.closest('[data-pop]');
    if (word && !pinned && event.target.matches(':focus-visible')) showPop(word);
  });
  root.addEventListener('focusout', function (event) {
    if (!pinned && event.target === currentWord && !(event.relatedTarget && current && current.contains(event.relatedTarget))) hidePop();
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
  // under the header (the same query as the styles); elsewhere a feature opens on a tap, as on a phone.
  var stick = window.matchMedia('(min-width: 1024px) and (min-height: 840px)');
  var trackLock = false;
  var trackTimer = 0;
  function itemsOf(list) { return slice(list.querySelectorAll('[data-acc]')); }
  function openIn(list, item) {
    itemsOf(list).forEach(function (other) {
      var on = other === item;
      if (on) other.setAttribute('data-open', ''); else other.removeAttribute('data-open');
      other.querySelector('[data-acc-head]').setAttribute('aria-expanded', on ? 'true' : 'false');
      // A closed feature's body is only clipped, so it is made inert to leave the accessibility tree too.
      other.querySelector('.ft-accbody').inert = !on;
    });
    var pin = list.closest('[data-pin]');
    if (pin) outline(pin);
  }
  // The open feature of a block outlines its words in the windows on show and dims the rest. A feature with no
  // word there (native digits in a language written with 0 to 9) dims nothing.
  function outline(pin) {
    var item = pin.querySelector('[data-acc][data-open]');
    var kv = item ? item.getAttribute('data-hl').split(':') : null;
    // An error's feature outlines its words in the terminal only (both windows are on screen together).
    var scope = item && item.getAttribute('data-hl-in') === 'term' ? pin.querySelector('.ft-pinterm') : null;
    var any = false;
    slice(pin.querySelectorAll('[data-pop]')).forEach(function (word) {
      var on = !!kv && word.getAttribute('data-' + kv[0]) === kv[1] && (!scope || scope.contains(word)) && !word.closest('[hidden]');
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
        window.scrollTo({ top: window.scrollY + share.rect.top - share.top + ((at + 0.5) / items.length) * share.range, behavior: scrolling() });
        return;
      }
    }
    openIn(list, item.hasAttribute('data-open') && !stick.matches ? null : item);
  }
  slice(root.querySelectorAll('[data-acc-list]')).forEach(function (list) {
    var scope = scopeOf(list);
    openIn(scope, scope.querySelector('[data-acc][data-open]'));
  });

  // The sign-up picture: one window whose code changes from language to language. Every version has the same
  // pieces on the same lines, so each word fades into its own word in the next language while the pieces that
  // stay the same (brackets, operators, digits written alike) slide along to their new place. Between a
  // left-to-right and a right-to-left file the words of a line change order, so there each line crosses the window
  // whole, from the side it starts on to the other, and turns into its own line on the way.
  // The pause button in its title bar stops it (WCAG 2.2.2). It also holds still while the pointer is on it,
  // while keyboard focus is in it (except on the pause button), while the tab is in the background, and whenever
  // the visitor asks for reduced motion. The versions not on show are inert, so the keyboard never lands on one.
  var HOLD = 2800;
  // How long a change takes, and how far out of focus the two words are where they cross, so they read as one word
  // changing and not as two on top of each other. A line that crosses the window has further to go, and the move
  // already carries the change, so it takes longer and stays sharper.
  var WORD = { time: 800, blur: 'blur(4px)' };
  var LINE = { time: 1000, blur: 'blur(1.5px)' };
  function fadeOut(el, how) { el.animate([{ opacity: 1, filter: 'blur(0)' }, { opacity: 0, filter: how.blur, offset: 0.65 }, { opacity: 0, filter: how.blur }], { duration: how.time }); }
  function fadeIn(el, how) { el.animate([{ opacity: 0, filter: how.blur }, { opacity: 0, filter: how.blur, offset: 0.1 }, { opacity: 1, filter: 'blur(0)', offset: 0.8 }, { opacity: 1, filter: 'blur(0)' }], { duration: how.time }); }
  // A piece that stays the same is drawn once, by the version that comes in.
  function hide(el, how) { el.animate([{ opacity: 0 }, { opacity: 0 }], { duration: how.time }); }
  function slide(el, from, to, how) { el.animate([{ transform: 'translateX(' + from + 'px)' }, { transform: 'translateX(' + to + 'px)' }], { duration: how.time, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' }); }
  function piecesOf(item) { return slice(item.querySelectorAll('.ft-line')).map(function (line) { return slice(line.children); }); }
  /** The middle of what a line shows, its indent left out. */
  function middleOf(line) {
    var shown = line.filter(function (piece) { return piece.textContent.trim(); }).map(function (piece) { return piece.getBoundingClientRect(); });
    return (Math.min.apply(null, shown.map(function (rect) { return rect.left; })) + Math.max.apply(null, shown.map(function (rect) { return rect.right; }))) / 2;
  }
  function changeCode(from, to) {
    var turns = from.querySelector('.ft-code').dir !== to.querySelector('.ft-code').dir;
    var how = turns ? LINE : WORD;
    var next = piecesOf(to);
    // Measure everything first, then move it, so the page is laid out once.
    var pairs = [];
    piecesOf(from).forEach(function (line, at) {
      if (!line.length) return;
      if (turns) {
        pairs.push({ from: line[0].parentNode, to: next[at][0].parentNode, same: false, by: middleOf(next[at]) - middleOf(line) });
        return;
      }
      line.forEach(function (piece, i) {
        var other = next[at][i];
        pairs.push({ from: piece, to: other, same: piece.textContent === other.textContent, by: other.getBoundingClientRect().left - piece.getBoundingClientRect().left });
      });
    });
    pairs.forEach(function (pair) {
      if (pair.same) hide(pair.from, how); else { fadeOut(pair.from, how); fadeIn(pair.to, how); }
      if (!pair.by) return;
      slide(pair.from, 0, pair.by, how);
      slide(pair.to, -pair.by, 0, how);
    });
    // The version that leaves is hidden from now on; it stays on show until its words have faded.
    from.animate([{ opacity: 1 }, { opacity: 1 }], { duration: how.time * 0.7 });
  }
  slice(root.querySelectorAll('[data-cycle]')).forEach(function (cycle) {
    var items = slice(cycle.querySelectorAll('[data-cycle-item]'));
    var names = slice(cycle.querySelectorAll('[data-cycle-name]'));
    var toggle = cycle.querySelector('[data-cycle-toggle]');
    if (items.length < 2 || !items[0].animate) return;
    var at = 0;
    var paused = false;
    function ready() { toggle.toggleAttribute('data-ready', !reduce.matches); }
    ready();
    if (reduce.addEventListener) reduce.addEventListener('change', ready);
    toggle.addEventListener('click', function () {
      paused = !paused;
      toggle.setAttribute('aria-pressed', paused ? 'true' : 'false');
    });
    setInterval(function () {
      var focus = document.activeElement;
      if (paused || document.hidden || reduce.matches || cycle.matches(':hover') || (cycle.contains(focus) && focus !== toggle)) return;
      var was = at;
      at = (at + 1) % items.length;
      changeCode(items[was], items[at]);
      fadeOut(names[was], WORD);
      fadeIn(names[at], WORD);
      [items, names].forEach(function (list) { list[was].removeAttribute('data-on'); list[at].setAttribute('data-on', ''); });
      items[was].inert = true;
      items[at].inert = false;
    }, HOLD);
  });

  render();
  spy();
  root.setAttribute('data-ready', '');
})();
