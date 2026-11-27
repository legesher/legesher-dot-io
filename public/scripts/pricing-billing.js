// The Individual card's "Billed yearly" switch. It rolls the price between
// the monthly and the yearly amount, one character at a time: up when the
// amount grows, down when it shrinks. Without this script the card shows the
// yearly price as a line under the monthly one instead.
(function () {
  var price = document.querySelector('[data-billing-price]');
  var fallback = document.querySelector('[data-billing-fallback]');
  if (!price || !fallback) return;
  var amount = price.querySelector('.price-amount');
  var per = price.querySelector('.price-per');
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // The switch and its spoken announcement replace the fallback line.
  var toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'billing-switch';
  toggle.setAttribute('role', 'switch');
  toggle.setAttribute('aria-checked', 'false');
  toggle.innerHTML = '<span class="billing-track" aria-hidden="true"><span class="billing-thumb"></span></span><span>Billed yearly</span>';
  var announce = document.createElement('p');
  announce.className = 'sr-only';
  announce.setAttribute('aria-live', 'polite');
  fallback.hidden = true;
  fallback.after(toggle, announce);

  var value = function (text) { return parseFloat(text.replace(/[^0-9.]/g, '')) || 0; };

  // `from` is the value last asked for, never the text on screen, which holds
  // old and new digits together while a roll is running.
  function roll(el, from, to) {
    el.dataset.target = to;
    if (from === to) { el.textContent = to; return; }
    if (still || !el.animate) { el.textContent = to; return; }
    var up = value(to) > value(from);
    // The currency sign stays put; only the digits roll, aligned on the right.
    var lead = 0;
    while (lead < from.length && lead < to.length && from[lead] === to[lead] && !/[0-9]/.test(from[lead])) lead += 1;
    el.textContent = from.slice(0, lead);
    from = from.slice(lead);
    var rest = to.slice(lead);
    var size = Math.max(from.length, rest.length);
    var a = from.padStart(size, ' ');
    var b = rest.padStart(size, ' ');
    var last = 0;
    for (var i = 0; i < size; i += 1) {
      if (a[i] === b[i]) { el.appendChild(document.createTextNode(b[i])); continue; }
      var slot = document.createElement('span');
      slot.className = 'roll-slot';
      var next = document.createElement('span');
      next.style.display = 'block';
      if (b[i] === ' ') {
        // A digit that goes away keeps its width while it rolls out.
        next.textContent = a[i];
        next.style.visibility = 'hidden';
      } else {
        next.textContent = b[i];
      }
      slot.appendChild(next);
      if (a[i] !== ' ') {
        var old = document.createElement('span');
        old.className = 'roll-old';
        old.textContent = a[i];
        slot.appendChild(old);
        old.animate(
          [{ transform: 'translateY(0)', opacity: 1, filter: 'blur(0)' },
           { transform: 'translateY(' + (up ? '-100%' : '100%') + ')', opacity: 0, filter: 'blur(2px)' }],
          { duration: 320, delay: i * 45, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'forwards' }
        );
      }
      if (b[i] !== ' ') next.animate(
        [{ transform: 'translateY(' + (up ? '100%' : '-100%') + ')', opacity: 0, filter: 'blur(2px)' },
         { transform: 'translateY(0)', opacity: 1, filter: 'blur(0)' }],
        { duration: 320, delay: i * 45, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' }
      );
      el.appendChild(slot);
      last = i * 45 + 320;
    }
    window.setTimeout(function () { if (el.dataset.target === to) el.textContent = to; }, last + 30);
  }

  // Like the amount, the label keeps the value last asked for, so a quick
  // second click can never leave the first click's words on screen.
  function fade(el, to) {
    if (!el || !to) return;
    var shown = el.dataset.target || el.textContent.trim();
    el.dataset.target = to;
    if (shown === to && !el.getAnimations().length) return;
    if (still || !el.animate) { el.textContent = to; return; }
    el.getAnimations().forEach(function (running) { running.cancel(); });
    el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' }).onfinish = function () {
      el.textContent = el.dataset.target;
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, fill: 'forwards' });
    };
  }

  toggle.addEventListener('click', function () {
    var yearly = toggle.getAttribute('aria-checked') !== 'true';
    toggle.setAttribute('aria-checked', String(yearly));
    var key = yearly ? 'yearly' : 'monthly';
    var to = amount.dataset[key];
    roll(amount, amount.dataset.target || amount.textContent, to);
    fade(per, per && per.dataset[key]);
    if (announce) announce.textContent = to + ' ' + (per ? per.dataset[key] : '');
  });
})();
