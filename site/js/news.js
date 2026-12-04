/* Madar news page: headlines from public feeds via /api/news (cached). Top story hero,
   topic chips, uniform cards; every card opens the original article. Shows nothing if
   the feeds are unavailable. */
(function () {
  'use strict';
  var M = window.Madar, T = M.T, esc = M.esc;
  var $ = function (id) { return document.getElementById(id); };
  var TOPICS = ['all', 'sideload', 'signing', 'jailbreak', 'ios'];
  var LBL = { all: 'n.all', sideload: 'n.sideload', signing: 'n.signing', jailbreak: 'n.jailbreak', ios: 'n.ios' };
  var ICO = { all: 'star', sideload: 'layers', signing: 'shield', jailbreak: 'key', ios: 'phone' };
  var items = [], active = 'all';

  function ago(iso) { return M.date(iso, { month: 'short', day: 'numeric', year: new Date(iso).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); }
  function img(u, cls) { u = M.safeUrl(u); return u ? '<img class="' + cls + '" src="' + esc(u) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-hide>' : ''; }
  function card(it) {
    return '<a class="nc lux tap" href="' + esc(it.link) + '" target="_blank" rel="noopener noreferrer"><span class="nc-img">' + img(it.image, 'nimg') + '<i class="nc-ph">' + M.icon(ICO[it.topic] || 'news', 1.6) + '</i></span>' +
      '<span class="nc-body"><span class="nc-meta"><b>' + esc(T(LBL[it.topic])) + '</b><i>·</i>' + esc(it.source) + '</span><span class="nc-t">' + esc(it.title) + '</span><span class="nc-d">' + esc(ago(it.date)) + '</span></span></a>';
  }
  function render() {
    var list = active === 'all' ? items : items.filter(function (i) { return i.topic === active; });
    var hero = list.filter(function (i) { return i.top; })[0] || list[0];
    $('hero').hidden = !hero;
    if (hero) $('hero').outerHTML = '<a class="nh tap" id="hero" href="' + esc(hero.link) + '" target="_blank" rel="noopener noreferrer">' + img(hero.image, 'nh-img') +
      '<span class="nh-body"><span class="nh-tag">' + M.icon('sparkle', 2) + esc(T('n.top')) + ' · ' + esc(T(LBL[hero.topic])) + '</span><b>' + esc(hero.title) + '</b><small>' + esc(hero.source) + ' · ' + esc(ago(hero.date)) + '</small></span></a>';
    var rest = list.filter(function (i) { return i !== hero; });
    $('grid').innerHTML = rest.map(card).join('');
    $('none').hidden = !!list.length;
    $('chips').innerHTML = TOPICS.filter(function (t) { return t === 'all' || items.some(function (i) { return i.topic === t; }); }).map(function (t) {
      var n = t === 'all' ? items.length : items.filter(function (i) { return i.topic === t; }).length;
      return '<button class="chip' + (t === active ? ' on' : '') + '" type="button" data-t="' + t + '">' + M.icon(ICO[t]) + esc(T(LBL[t])) + '<b>' + M.num(n) + '</b></button>';
    }).join('');
  }
  $('chips').addEventListener('click', function (e) { var b = e.target.closest('[data-t]'); if (b) { active = b.dataset.t; render(); } });
  fetch('/api/news', { credentials: 'omit' }).then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
    .then(function (j) { items = (j && Array.isArray(j.items) ? j.items : []).filter(function (i) { return M.safeUrl(i.link) && i.title; }); })
    .catch(function () { items = []; })
    .then(function () { $('grid').removeAttribute('aria-busy'); render(); });
})();
