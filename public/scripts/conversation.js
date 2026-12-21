// Plays the conversation window on /products/mcp
// (src/components/product/ConversationWindow.astro) and gives it its language
// menu. The HTML already holds every conversation in full, so nothing here is
// needed to read one: without this script the window shows the first
// language's two exchanges, one under the other.
//
// The menu works everywhere. The window plays only on a wide screen whose
// visitor has not asked for reduced motion; elsewhere it stays as the HTML
// has it. While it plays, the two exchanges share one frame and each part
// comes in at its turn: the person's words are typed, Legesher's answers and
// the assistant's reply appear, the program is written line by line, and the command
// is typed and prints its output. Then it starts again. The pause button
// stops and restarts it, the four moment buttons jump to a moment, and it
// rests while it is off screen. A paused window that is given a new language,
// or comes back to a wide screen, shows the first exchange finished. A part
// that has not come in is only made see-through, so a screen reader reads the
// whole conversation at any time.
(function () {
  var windows = document.querySelectorAll('[data-conversation-window]');
  if (!windows.length) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var wide = window.matchMedia('(min-width: 1024px)');

  var TYPE_MS = 20;
  var COMMAND_MS = 30;
  var LINE_MS = 80;
  var OUTPUT_MS = 160;
  var WAIT = { scene: 500, prompt: 800, check: 1000, clash: 1600, code: 600, reply: 1900, command: 450, run: 2800 };
  var HOLD_MS = 4500;

  // A person types a letter with its marks at once: split on those, not on
  // code points, so a Devanagari syllable or a pointed Arabic letter is whole.
  function lettersOf(text, language) {
    if (window.Intl && Intl.Segmenter) {
      var letters = [];
      var segments = new Intl.Segmenter(language || undefined, { granularity: 'grapheme' }).segment(text);
      for (var segment of segments) letters.push(segment.segment);
      return letters;
    }
    return Array.from(text);
  }

  function listen(query, handler) {
    if (query.addEventListener) query.addEventListener('change', handler);
    else if (query.addListener) query.addListener(handler);
  }

  windows.forEach(function (win) {
    var blocks = Array.prototype.slice.call(win.querySelectorAll('[data-conversation]'));
    var select = win.querySelector('[data-conversation-language]');
    var tag = win.querySelector('[data-language-tag]');
    var toggle = win.querySelector('[data-conversation-toggle]');
    var block = blocks[0];
    var plays = {};
    var actions = [];
    var at = 0;
    var timer = null;
    var playing = false;
    var paused = false;
    var visible = false;

    // What is typed: its letters, and the two halves it is shown as while it
    // is typed (done, and still to come).
    function typedOf(element) {
      if (!element.cwLetters) {
        var owner = element.closest('[lang]');
        element.cwLetters = lettersOf(element.textContent, owner && owner.getAttribute('lang'));
        element.cwDone = document.createElement('span');
        element.cwRest = document.createElement('span');
        element.cwRest.className = 'cw-rest';
      }
      return element;
    }
    function type(element, count) {
      typedOf(element);
      if (element.firstChild !== element.cwDone) {
        element.textContent = '';
        element.appendChild(element.cwDone);
        element.appendChild(element.cwRest);
      }
      element.cwDone.textContent = element.cwLetters.slice(0, count).join('');
      element.cwRest.textContent = element.cwLetters.slice(count).join('');
    }
    function whole(element) {
      if (element.cwLetters) element.textContent = element.cwLetters.join('');
    }

    // Every step of one conversation, in the order it plays: in each
    // exchange the person's words, Legesher's answers, the program line by
    // line, the assistant's reply, then the run. Each step names its exchange and
    // the moment it belongs to.
    function actionsOf(conversation) {
      var list = [];
      conversation.querySelectorAll('[data-scene]').forEach(function (scene) {
        function add(action, part) {
          action.scene = scene;
          action.moment = part.getAttribute('data-at');
          list.push(action);
        }
        function typing(element, part, ms, after) {
          var count = typedOf(element).cwLetters.length;
          for (var k = 1; k <= count; k++) add({ type: element, count: k, wait: k < count ? ms : after }, part);
        }
        var prompt = scene.querySelector('[data-beat="prompt"]');
        var words = prompt.querySelector('[data-typed]');
        add({ show: prompt, type: words, count: 0, wait: WAIT.scene }, prompt);
        typing(words, prompt, TYPE_MS, WAIT.prompt);
        scene.querySelectorAll('[data-beat="check"]').forEach(function (check) {
          add({ show: check, wait: check.getAttribute('data-check') === 'clash' ? WAIT.clash : WAIT.check }, check);
        });
        var code = scene.querySelector('[data-code][data-at]');
        var lines = code.querySelectorAll('[data-line]');
        lines.forEach(function (line, index) {
          add({ show: line, wait: index < lines.length - 1 ? LINE_MS : WAIT.code }, code);
        });
        var reply = scene.querySelector('[data-beat="reply"]');
        add({ show: reply, wait: WAIT.reply }, reply);
        var terminal = scene.querySelector('[data-terminal][data-at]');
        var command = terminal.querySelector('[data-command]');
        var typed = command.querySelector('[data-typed]');
        add({ show: command, type: typed, count: 0, wait: 300 }, terminal);
        typing(typed, terminal, COMMAND_MS, WAIT.command);
        var output = terminal.querySelectorAll('[data-output]');
        output.forEach(function (line, index) {
          add({ show: line, wait: index < output.length - 1 ? OUTPUT_MS : WAIT.run }, terminal);
        });
      });
      return list;
    }

    function mark(selector, name, on) {
      block.querySelectorAll(selector).forEach(function (element) {
        element.toggleAttribute(name, on(element));
      });
    }
    function point(action) {
      mark('[data-scene]', 'data-active', function (scene) { return scene === action.scene; });
      mark('[data-moment]', 'data-active', function (moment) { return moment.getAttribute('data-moment') === action.moment; });
      block.querySelectorAll('[data-moment-button]').forEach(function (button) {
        if (button.getAttribute('data-moment-button') === action.moment) button.setAttribute('aria-current', 'step');
        else button.removeAttribute('aria-current');
      });
    }
    function apply(action) {
      point(action);
      if (action.show) action.show.setAttribute('data-shown', '');
      if (action.type) type(action.type, action.count);
    }
    function clear() {
      block.querySelectorAll('[data-shown]').forEach(function (element) { element.removeAttribute('data-shown'); });
      block.querySelectorAll('[data-scene] [data-typed]').forEach(function (element) { type(element, 0); });
    }
    // Everything up to, and not including, step `end`.
    function showUpTo(end) {
      clear();
      for (var k = 0; k < end; k++) apply(actions[k]);
      if (end === 0) point(actions[0]);
    }

    function stop() {
      if (timer) clearTimeout(timer);
      timer = null;
    }
    function run() {
      stop();
      if (!playing || paused || !visible) return;
      if (at >= actions.length) at = 0;
      if (at === 0) showUpTo(0);
      var action = actions[at];
      apply(action);
      at += 1;
      timer = setTimeout(run, at >= actions.length ? HOLD_MS : action.wait);
    }

    // From the top. A paused window does not move, so it opens on the first
    // exchange finished: there is something to read, and play goes on from
    // the second.
    function start() {
      var code = block.getAttribute('data-conversation');
      actions = plays[code] || (plays[code] = actionsOf(block));
      at = 0;
      if (paused) {
        while (at < actions.length && actions[at].scene === actions[0].scene) at += 1;
      }
      showUpTo(at);
      run();
    }

    function rest() {
      stop();
      blocks.forEach(function (conversation) {
        conversation.querySelectorAll('[data-scene] [data-typed]').forEach(whole);
        conversation.querySelectorAll('[data-shown], [data-active]').forEach(function (element) {
          element.removeAttribute('data-shown');
          element.removeAttribute('data-active');
        });
        conversation.querySelectorAll('[data-moment-button]').forEach(function (button) {
          button.removeAttribute('aria-current');
        });
      });
    }

    // Called at the start and whenever the screen or the motion setting
    // changes; a change that leaves the window as it is restarts nothing.
    var mode = null;
    function applyMode() {
      var next = wide.matches && !reduce.matches;
      if (next === mode) return;
      mode = playing = next;
      win.toggleAttribute('data-playing', playing);
      if (toggle) toggle.toggleAttribute('data-ready', playing);
      if (playing) start();
      else rest();
    }

    if (select) {
      select.setAttribute('data-ready', '');
      if (tag) tag.setAttribute('data-ready', '');
      var show = function () {
        blocks.forEach(function (conversation) {
          var on = conversation.getAttribute('data-conversation') === select.value;
          conversation.hidden = !on;
          if (on) block = conversation;
        });
        if (playing) start();
      };
      select.addEventListener('change', show);
      // A page restored from history can come back with another language picked.
      if (select.value !== block.getAttribute('data-conversation')) show();
    }

    if (toggle) {
      toggle.addEventListener('click', function () {
        paused = !paused;
        toggle.setAttribute('aria-pressed', paused ? 'true' : 'false');
        if (paused) stop();
        else run();
      });
    }

    // A moment's button plays from that moment. While the window is paused it
    // shows the moment finished, so there is something to read.
    win.querySelectorAll('[data-moment-button]').forEach(function (button) {
      button.addEventListener('click', function () {
        if (!playing) return;
        var moment = button.getAttribute('data-moment-button');
        var first = actions.findIndex(function (action) { return action.moment === moment; });
        if (first < 0) return;
        var last = first;
        while (last < actions.length && actions[last].moment === moment) last += 1;
        stop();
        if (paused) {
          showUpTo(last);
          at = last;
        } else {
          showUpTo(first);
          at = first;
          run();
        }
      });
    });

    listen(reduce, applyMode);
    listen(wide, applyMode);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[entries.length - 1].isIntersecting;
        run();
      }, { threshold: 0.15 }).observe(win);
    } else {
      visible = true;
    }
    applyMode();
  });
})();
