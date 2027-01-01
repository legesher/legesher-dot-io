// A code window that changes language as you watch: the home page's editor (src/components/CodeEditor.astro), the
// picture at the end of /features (src/components/features/CodeWindow.astro), and on Legesher for Education the
// hero's editor (src/components/EducationEditor.astro) and the window of every language with a pack
// (src/components/LanguagePackWindow.astro). The window stays still. Every version
// of its code has the same pieces on the same lines, so each word fades into its own word in the next language while
// the pieces that stay the same (brackets, operators, digits written alike) slide along to their new place. Between
// a left-to-right and a right-to-left file the words of a line change order, so there each line crosses the window
// whole, from the side it starts on to the other, and turns into its own line on the way.
//
// - [data-cycle] is the window. A [data-cycle-item] in it is one version of some code: it holds a [dir] block of
//   lines, and a line's children are its pieces. The versions share one place (.win-turns in globals.css), and the
//   one with data-on shows. A window can hold several such places; they change together.
// - A [data-cycle-name] is one version of a name in a title bar, stacked the same way. It changes only where the next
//   one reads differently.
// - A window can open on a version it does not come back to (data-cycle-once): the home page's file in English. That
//   version is a step of the animation, so under reduced motion the window rests on the one after it.
// - The [data-cycle-toggle] button pauses the window (WCAG 2.2.2). The window also holds still while a mouse is on it,
//   while keyboard focus is in it (except on the button), while some of its text is selected, so it can be copied,
//   while the tab is in the background, and whenever the visitor asks for reduced motion. The versions not on show are
//   inert, so the keyboard never lands on one.
// - A tap leaves hover and focus behind on what it touched. Neither holds the window, or play would do nothing after a
//   tap on pause.
// - A version that starts `hidden` is brought in one step before its turn, so a page opens without the fonts of
//   scripts it does not show yet. The first of them comes in when the page has loaded. A window with
//   data-cycle-early brings it in as soon as this script runs, so its first change does not wait for the rest of the
//   page; only the hero of Legesher for Education asks for that. Either way the window changes once no font the page
//   has started to load is still on its way.
// - A [data-cycle-pick] button anywhere on the page, whose aria-controls is the window's id, shows the version at its
//   data-index and holds the window there; play goes on from it. aria-pressed marks the button of the version on
//   show. Under reduced motion the version changes at once, with nothing moving.
// - A window further down the page than this script starts once the page has been read.
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var slice = function (list) { return Array.prototype.slice.call(list); };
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
  function codeOf(item) { return item.querySelector('[dir]'); }
  function piecesOf(item) { return slice(codeOf(item).children).map(function (line) { return slice(line.children); }); }
  /** The middle of what a line shows, its indent left out. */
  function middleOf(line) {
    var shown = line.filter(function (piece) { return piece.textContent.trim(); }).map(function (piece) { return piece.getBoundingClientRect(); });
    return (Math.min.apply(null, shown.map(function (rect) { return rect.left; })) + Math.max.apply(null, shown.map(function (rect) { return rect.right; }))) / 2;
  }
  /** What moves when one version of some code turns into another. It only measures, so the page is laid out once. */
  function changeOf(from, to) {
    var turns = codeOf(from).dir !== codeOf(to).dir;
    var how = turns ? LINE : WORD;
    var next = piecesOf(to);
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
    return { from: from, pairs: pairs, how: how };
  }
  function play(change) {
    var how = change.how;
    change.pairs.forEach(function (pair) {
      if (pair.same) hide(pair.from, how); else { fadeOut(pair.from, how); fadeIn(pair.to, how); }
      if (!pair.by) return;
      slide(pair.from, 0, pair.by, how);
      slide(pair.to, -pair.by, 0, how);
    });
    // The version that leaves is hidden from now on; it stays on show until its words have faded.
    change.from.animate([{ opacity: 1 }, { opacity: 1 }], { duration: how.time * 0.7 });
  }
  /** The versions a selector finds, one list for each place they share. */
  function placesOf(cycle, selector) {
    var parents = [];
    var places = [];
    slice(cycle.querySelectorAll(selector)).forEach(function (version) {
      if (parents.indexOf(version.parentNode) < 0) { parents.push(version.parentNode); places.push([]); }
      places[parents.indexOf(version.parentNode)].push(version);
    });
    return places;
  }

  var started = [];
  function start(cycle) {
    if (started.indexOf(cycle) >= 0) return;
    started.push(cycle);
    var codes = placesOf(cycle, '[data-cycle-item]');
    var names = placesOf(cycle, '[data-cycle-name]');
    var all = codes.concat(names);
    var toggle = cycle.querySelector('[data-cycle-toggle]');
    var count = codes[0].length;
    if (count < 2 || !toggle.animate) return;
    var first = codes[0][0].hasAttribute('data-cycle-once') ? 1 : 0;
    var at = 0;
    var paused = false;
    var touched = false;
    function after(i) { return i + 1 < count ? i + 1 : first; }
    /** Puts a version on show, and takes the last one off it and out of the keyboard's way. */
    function show(next) {
      all.forEach(function (place) {
        place[at].removeAttribute('data-on');
        place[at].inert = true;
        place[next].hidden = false;
        place[next].inert = false;
        place[next].setAttribute('data-on', '');
      });
      at = next;
      picks().forEach(function (pick) { pick.setAttribute('aria-pressed', indexOf(pick) === at ? 'true' : 'false'); });
    }
    /** The buttons elsewhere on the page that pick a version of this window. */
    function picks() { return cycle.id ? slice(document.querySelectorAll('[data-cycle-pick]')).filter(function (pick) { return pick.getAttribute('aria-controls') === cycle.id; }) : []; }
    function indexOf(pick) { return Number(pick.getAttribute('data-index')); }
    /** Turns the version on show into another one. */
    function turn(next) {
      codes.map(function (place) { return changeOf(place[at], place[next]); }).forEach(play);
      names.forEach(function (place) {
        if (place[at].textContent === place[next].textContent) return;
        fadeOut(place[at], WORD);
        fadeIn(place[next], WORD);
      });
      show(next);
      prepare();
    }
    function pause(on) {
      paused = on;
      toggle.setAttribute('aria-pressed', paused ? 'true' : 'false');
    }
    function rest() { if (reduce.matches && at < first) show(first); }
    /** Brings the next version in, still out of sight, so its fonts load before its turn. */
    function prepare() {
      if (!reduce.matches) all.forEach(function (place) { place[after(at)].hidden = false; });
    }
    function ready() { toggle.toggleAttribute('data-ready', !reduce.matches); }
    function selected() {
      var selection = window.getSelection();
      return !selection.isCollapsed && selection.containsNode(cycle, true);
    }
    /** Whether a visitor is on the window: with a mouse, with the keyboard, or with some of its text selected. */
    function inUse() {
      var focus = cycle.querySelector(':focus-visible');
      return (cycle.matches(':hover') && !touched) || (focus && focus !== toggle) || selected();
    }
    ready();
    rest();
    if (reduce.addEventListener) reduce.addEventListener('change', function () { ready(); rest(); prepare(); });
    if (cycle.hasAttribute('data-cycle-early') || document.readyState === 'complete') prepare(); else window.addEventListener('load', prepare);
    cycle.addEventListener('pointerover', function (event) { touched = event.pointerType === 'touch'; });
    toggle.addEventListener('click', function () {
      pause(!paused);
      // Text selected before play would go on holding the window.
      if (!paused && selected()) window.getSelection().removeAllRanges();
    });
    // The buttons may come after the window in the page, and so after this script: the page listens for them.
    if (cycle.id) document.addEventListener('click', function (event) {
      var pick = event.target.closest && event.target.closest('[data-cycle-pick]');
      if (!pick || pick.getAttribute('aria-controls') !== cycle.id) return;
      var next = indexOf(pick);
      if (!(next >= 0 && next < count)) return;
      pause(true);
      if (next === at) return;
      if (reduce.matches) { show(next); return; }
      // A change that is still on its way ends here, so two versions never leave at once.
      if (cycle.getAnimations) cycle.getAnimations({ subtree: true }).forEach(function (animation) { animation.cancel(); });
      all.forEach(function (place) { place[next].hidden = false; });
      turn(next);
    });
    setInterval(function () {
      if (paused || document.hidden || reduce.matches || inUse()) return;
      var next = after(at);
      if (all.some(function (place) { return place[next].hidden; }) || (document.fonts && document.fonts.status === 'loading')) return;
      turn(next);
    }, HOLD);
  }
  function scan() { slice(document.querySelectorAll('[data-cycle]')).forEach(start); }
  scan();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scan);
})();
