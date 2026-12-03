/* Madar signer — presentation only: step pills and the progress ring.
   Reads the DOM state signer.js already sets; never touches signing. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var card = $('card'), flow = $('flow'), ring = $('ring'), bar = $('bBar');
  if (!card || !flow) return;
  var items = {};
  Array.prototype.forEach.call(flow.children, function (li) { items[li.dataset.k] = li; });
  function set(el, cls) { if (el.className !== cls) el.className = cls; }
  function sync() {
    var busy = !$('busy').hidden, done = !$('done').hidden;
    var ipa = !$('ipaChosen').hidden;
    var cert = !$('certSaved').hidden || ($('p12Drop').classList.contains('has') && $('provDrop').classList.contains('has'));
    set(items.ipa, ipa || busy || done ? 'ok' : 'cur');
    set(items.cert, cert || busy || done ? 'ok' : ipa ? 'cur' : '');
    set(items.go, done ? 'ok' : busy || (ipa && cert) ? 'cur' : '');
  }
  new MutationObserver(sync).observe(card, { subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });
  sync();
  if (ring && bar) {
    new MutationObserver(function () { ring.style.setProperty('--p', parseFloat(bar.style.width) || 0); })
      .observe(bar, { attributes: true, attributeFilter: ['style'] });
  }
})();
