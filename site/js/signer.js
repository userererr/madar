/* Madar signer page controller. */
(function () {
  'use strict';
  var CFG = window.MADAR_CONFIG || { api: '/api', maxIpaMB: 2048 };
  var FILES = (CFG.files || CFG.api).replace(/\/+$/, '');
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var LTR = function (x) { return '\u2066' + x + '\u2069'; };
  var mb = function (n) {
    n = Number(n) || 0;
    var t = n >= 1073741824 ? (n / 1073741824).toFixed(2) + ' GB'
      : n >= 1048576 ? (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB'
      : Math.max(1, Math.round(n / 1024)) + ' KB';
    return LTR(t);
  };
  var safeUrl = function (v) { try { var u = new URL(v); return u.protocol === 'https:' ? u.href : ''; } catch (e) { return ''; } };

  var MSG = {
    cert: 'الشهادة أو كلمة المرور غير صحيحة',
    issuer: 'جهة إصدار الشهادة غير مدعومة',
    notipa: 'الملف ليس IPA صالحًا',
    zip: 'تعذّر فتح ملف IPA',
    bundle: 'بنية التطبيق غير صالحة',
    sign: 'تعذّر التوقيع',
    cors: 'تعذّر تنزيل الملف',
    fetch: 'التنزيل مو متاح حالياً',
    gone: 'الملف مو متوفر حالياً',
    net: 'تحقق من الاتصال',
    rate: 'محاولات كثيرة، حاول بعد قليل',
    toobig: 'الملف أكبر من الحد',
    memory: 'الذاكرة لا تكفي لهذا الملف على هذا الجهاز',
    upload: 'تعذّر رفع الملف للتثبيت',
    profile: 'ملف mobileprovision غير صالح',
    input: 'تحقق من الخيارات المتقدمة'
  };

  var state = { ipa: null, app: null, p12: null, prov: null, ent: null, saved: null, worker: null, url: null, icon: null };

  /* ---------- icon ---------- */
  function iconHTML(src, letter) {
    var u = /^blob:/.test(src || '') ? src : safeUrl(src || '');
    return u ? '<img class="ico" src="' + esc(u) + '" alt="" data-l="' + esc(letter) + '">' : '<span class="ico fb">' + esc(letter) + '</span>';
  }
  document.addEventListener('error', function (e) {
    var i = e.target;
    if (i.tagName === 'IMG' && i.dataset.l !== undefined) { var s = document.createElement('span'); s.className = i.className + ' fb'; s.textContent = i.dataset.l; i.replaceWith(s); }
  }, true);

  /* ---------- recent library apps (this device only) ---------- */
  var RK = 'madar.recent';
  function recentList() { try { var l = JSON.parse(localStorage.getItem(RK) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
  function saveRecent(l) { try { localStorage.setItem(RK, JSON.stringify(l.slice(0, 8))); } catch (e) {} }
  function addRecent(a) {
    if (!a || a.id == null) return;
    var l = recentList().filter(function (x) { return String(x.id) !== String(a.id); });
    l.unshift({ id: String(a.id), name: String(a.name || '').slice(0, 60), icon: safeUrl(a.icon || '') });
    saveRecent(l);
  }
  function renderRecent() {
    var l = state.ipa || state.app ? [] : recentList(), box = $('recent');
    $('recentBox').hidden = !l.length; box.textContent = '';
    l.forEach(function (x) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'rc'; b.dataset.id = x.id;
      b.innerHTML = iconHTML(x.icon, String(x.name || '?').slice(0, 1)) + '<span>' + esc(x.name) + '</span>';
      box.appendChild(b);
    });
  }
  $('recent').addEventListener('click', async function (e) {
    var b = e.target.closest('.rc'); if (!b) return;
    var a = await loadCatalogApp(b.dataset.id);
    if (a && safeUrl(a.url)) { state.ipa = null; setIcon(null); state.app = a; showErr(''); showSource(); }
    else { saveRecent(recentList().filter(function (x) { return x.id !== b.dataset.id; })); renderRecent(); }
  });

  function setIcon(u) { if (state.icon && state.icon !== u) URL.revokeObjectURL(state.icon); state.icon = u; }

  /* ---------- source: catalog app or own file ---------- */
  function showSource() {
    var has = !!(state.ipa || state.app);
    $('ipaDrop').hidden = has; $('ipaChosen').hidden = !has; renderRecent();
    if (state.app) {
      var a = state.app, letter = String(a.name || '?').trim().slice(0, 1).toUpperCase();
      $('ipaIcon').innerHTML = iconHTML(a.icon, letter);
      $('ipaName').textContent = a.name;
      $('ipaSub').textContent = 'من المكتبة' + (a.version && a.version !== '—' ? ' · ' + LTR(a.version) : '') + (a.size ? ' · ' + mb(a.size) : '');
    } else if (state.ipa) {
      $('ipaIcon').innerHTML = state.icon ? iconHTML(state.icon, 'IPA') : '<span class="ico fb">IPA</span>';
      $('ipaName').textContent = state.ipa.name;
      $('ipaSub').textContent = mb(state.ipa.size);
    }
    refresh();
  }
  $('ipaInput').addEventListener('change', function () {
    var f = this.files && this.files[0]; if (!f) return;
    if (!/\.ipa$/i.test(f.name)) { showErr(MSG.notipa); this.value = ''; return; }
    if (f.size > CFG.maxIpaMB * 1048576) { showErr(MSG.toobig); this.value = ''; return; }
    state.ipa = f; state.app = null; showErr(''); showSource();
    setIcon(null);
    if (window.MadarIpaIcon && window.fflate) MadarIpaIcon.extract(f).then(function (u) { if (state.ipa === f) { setIcon(u); showSource(); } else if (u) URL.revokeObjectURL(u); });
    if (history.replaceState && location.search) history.replaceState(null, '', location.pathname);
  });
  $('ipaClear').addEventListener('click', function () {
    state.ipa = null; state.app = null; setIcon(null); $('ipaInput').value = ''; showSource();
    if (history.replaceState && location.search) history.replaceState(null, '', location.pathname);
  });
  dropify('ipaDrop', 'ipaInput');

  function loadCatalogApp(id) {
    return window.MadarCatalog.load().then(function (cat) {
      var apps = (cat && cat.apps) || [];
      for (var i = 0; i < apps.length; i++) if (String(apps[i].id) === String(id)) return apps[i];
      return null;
    }, function () { return null; });
  }

  /* ---------- certificate ---------- */
  function readBuf(f) { return f.arrayBuffer(); }
  function setDrop(dropId, file) {
    var d = $(dropId), sm = d.querySelector('small');
    d.classList.toggle('has', !!file);
    if (!sm.dataset.def) sm.dataset.def = sm.textContent;
    sm.textContent = file ? file.name : sm.dataset.def; sm.style.color = '';
  }
  $('p12Input').addEventListener('change', function () { state.p12 = this.files[0] || null; setDrop('p12Drop', state.p12); refresh(); });
  $('provInput').addEventListener('change', async function () {
    var f = this.files[0] || null; state.prov = null; setDrop('provDrop', null);
    if (f) {
      try {
        var pi = MadarCerts.describe(await readBuf(f)); state.prov = f; setDrop('provDrop', f); showErr('');
        var l = left(pi && pi.expires), sm = $('provDrop').querySelector('small');
        if (l) { sm.textContent = l.t; sm.style.color = l.c; }
      }
      catch (e) { showErr(MSG.profile); this.value = ''; }
    }
    refresh();
  });
  dropify('p12Drop', 'p12Input'); dropify('provDrop', 'provInput');

  function fmtDate(iso) { try { return new Date(iso).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { year: 'numeric', month: 'short', day: 'numeric' }); } catch (e) { return ''; } }
  /* days left on the certificate (from the profile's ExpirationDate) */
  function left(iso) {
    var t = iso ? new Date(iso).getTime() : NaN; if (!isFinite(t)) return null;
    var d = Math.ceil((t - Date.now()) / 86400000);
    if (t <= Date.now()) return { t: 'الشهادة منتهية', c: 'var(--bad)' };
    var n = d <= 1 ? 'تنتهي اليوم' : d === 2 ? 'باقي يومين' : d <= 10 ? 'باقي ' + d + ' أيام' : 'باقي ' + d + ' يوم';
    return { t: n, c: d <= 7 ? 'var(--peach)' : 'var(--ok)' };
  }
  function showSaved(info) {
    state.saved = info;
    $('certSaved').hidden = !info; $('certForm').hidden = !!info;
    if (info) {
      $('certTeam').textContent = info.team || info.name || 'شهادة محفوظة';
      var l = left(info.expires);
      $('certSub').textContent = l ? l.t : 'محفوظة على جهازك';
      $('certSub').style.color = l ? l.c : '';
    }
    refresh();
  }
  $('certRemove').addEventListener('click', async function () {
    await MadarCerts.clear(); showSaved(null);
  });

  /* ---------- advanced ---------- */
  $('oEnt').addEventListener('change', function () {
    state.ent = this.files[0] || null;
    $('oEntName').textContent = state.ent ? state.ent.name : 'اختر ملف plist';
  });
  async function readOptions() {
    var o = {}, v;
    v = $('oBundle').value.trim(); if (v) { if (!/^[A-Za-z0-9.-]{1,155}$/.test(v)) throw code('input'); o.bundleId = v; }
    v = $('oName').value.trim(); if (v) o.name = v.replace(/[\u0000-\u001f]/g, '').slice(0, 64);
    v = $('oVersion').value.trim(); if (v) { if (!/^[0-9A-Za-z.-]{1,32}$/.test(v)) throw code('input'); o.version = v; }
    v = $('oMinOS').value.trim(); if (v) { if (!/^\d{1,2}(\.\d{1,2}){0,2}$/.test(v)) throw code('input'); o.minOS = v; }
    if (state.ent) o.entitlements = await readBuf(state.ent);
    o.removeExtensions = $('tExt').checked; o.removeWatch = $('tWatch').checked;
    o.removeSupportedDevices = $('tDevices').checked; o.fileSharing = $('tFiles').checked; o.sha256Only = $('tSha').checked;
    o.clone = $('tClone').checked;
    return o;
  }
  function code(c) { var e = new Error(c); e.code = c; return e; }

  /* ---------- button state ---------- */
  function hasCert() { return !!state.saved || !!(state.p12 && state.prov); }
  function refresh() {
    var b = $('signBtn');
    if (!state.ipa && !state.app) { b.disabled = true; b.textContent = 'اختر ملف IPA أولًا'; }
    else if (!hasCert()) { b.disabled = true; b.textContent = 'أضف الشهادة'; }
    else { b.disabled = false; b.textContent = 'توقيع وتثبيت'; }
  }
  function showErr(t) { $('formErr').hidden = !t; $('formErr').textContent = t || ''; }
  function view(name) { ['form', 'busy', 'done'].forEach(function (v) { $(v).hidden = v !== name; }); }

  /* ---------- progress ---------- */
  var ORDER = ['download', 'read', 'sign', 'pack', 'upload'];
  var WEIGHT = { download: 30, read: 15, sign: 20, pack: 15, upload: 20 };
  var LABEL = { download: 'جارٍ التنزيل…', read: 'جارٍ القراءة…', sign: 'جارٍ التوقيع…', pack: 'جارٍ التجهيز…', upload: 'جارٍ الرفع للتثبيت…' };
  var skip = {};
  function progress(phase, frac, extra) {
    var total = 0, sum = 0;
    ORDER.forEach(function (p) {
      if (skip[p]) return; total += WEIGHT[p];
      var i = ORDER.indexOf(p), cur = ORDER.indexOf(phase);
      if (i < cur) sum += WEIGHT[p]; else if (i === cur) sum += WEIGHT[p] * Math.max(0, Math.min(1, frac || 0));
    });
    var pct = Math.round(sum / total * 100);
    $('bPct').textContent = pct + '%'; $('bBar').style.width = pct + '%';
    $('bPhase').textContent = LABEL[phase] + (extra ? ' ' + extra : '');
    Array.prototype.forEach.call($('steps').children, function (s) {
      var i = ORDER.indexOf(s.dataset.s), cur = ORDER.indexOf(phase);
      s.className = skip[s.dataset.s] ? 'skip' : i < cur ? 'ok' : i === cur ? 'on' : '';
    });
  }

  /* ---------- sign ---------- */
  $('signBtn').addEventListener('click', start);
  $('cancelBtn').addEventListener('click', function () { stopWorker(); view('form'); });
  $('againBtn').addEventListener('click', function () {
    if (state.url) { URL.revokeObjectURL(state.url); state.url = null; }
    view('form');
  });
  /* per-host memory of whether a direct (CORS) download works, so a host without CORS
     goes straight to the proxy next time. Re-checked after a week. */
  var CORS_KEY = 'madar.cors', CORS_TTL = 7 * 864e5;
  function corsMap() { try { return JSON.parse(localStorage.getItem(CORS_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function corsGet(url) {
    try { var h = new URL(url).hostname, v = corsMap()[h]; return v && Date.now() - v.t < CORS_TTL ? !!v.ok : undefined; } catch (e) { return undefined; }
  }
  function corsSet(host, ok) {
    if (!host) return;
    try {
      var m = corsMap(), keys = Object.keys(m);
      if (keys.length > 200) keys.slice(0, keys.length - 200).forEach(function (k) { delete m[k]; });
      m[host] = { ok: !!ok, t: Date.now() };
      localStorage.setItem(CORS_KEY, JSON.stringify(m));
    } catch (e) {}
  }

  function stopWorker() { if (state.worker) { state.worker.terminate(); state.worker = null; } }

  async function start() {
    showErr('');
    var opts, cert;
    try { opts = await readOptions(); } catch (e) { showErr(MSG.input); return; }
    try {
      if (state.saved) cert = await MadarCerts.load();
      else cert = { p12: await readBuf(state.p12), prov: await readBuf(state.prov), password: $('pw').value };
      if (!cert) throw code('cert');
    } catch (e) { showErr(MSG.cert); return; }

    skip = { download: !!state.ipa, upload: false };
    var a = state.app;
    $('bApp').innerHTML = a ? iconHTML(a.icon, String(a.name).slice(0, 1)) : (state.icon ? iconHTML(state.icon, 'IPA') : '<span class="ico fb">IPA</span>');
    $('bName').textContent = a ? a.name : state.ipa.name;
    view('busy'); progress(skip.download ? 'read' : 'download', 0);

    var w = new Worker('js/signer-worker.js');
    state.worker = w;
    var firstSave = !state.saved && $('saveCert').checked;
    w.onmessage = async function (ev) {
      var m = ev.data;
      if (m.type === 'cors') { corsSet(m.host, m.ok); return; }
      if (m.type === 'progress') {
        progress(m.phase, m.frac, m.phase === 'download' && m.bytes ? LTR('(' + mb(m.bytes) + (m.total ? ' / ' + mb(m.total) : '') + ')') : '');
      } else if (m.type === 'error') {
        stopWorker(); view('form'); showErr(MSG[m.code] || MSG.sign);
      } else if (m.type === 'done') {
        stopWorker();
        if (firstSave) { try { showSaved(await MadarCerts.save(cert)); } catch (e) {} }
        cert = null;
        await finish(m.blob, m.meta);
      }
    };
    w.onerror = function () { stopWorker(); view('form'); showErr(MSG.memory); };
    var msg = { type: 'sign', p12: cert.p12, prov: cert.prov, password: cert.password, options: opts, proxy: FILES + '/proxy' };
    if (state.ipa) msg.file = state.ipa; else { msg.url = a.url; msg.size = a.size || 0; msg.direct = corsGet(a.url); }
    w.postMessage(msg);
  }

  /* ---------- upload + install ---------- */
  // itms-services:// installs only work from Safari on iOS; other iOS browsers (Chrome, Firefox,
  // Edge, in-app browsers…) ignore the link, so point those users to Safari.
  function iosNotSafari() {
    var ua = navigator.userAgent || '';
    var ios = /iP(hone|od|ad)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    return ios && /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|YaBrowser|GSA\/|DuckDuckGo|Brave|FBAN|FBAV|Instagram|Line\/|Snapchat|Twitter|MicroMessenger|TikTok|musical_ly/i.test(ua);
  }
  // Upload goes straight from the browser to Madar's file worker (Cloudflare) in fixed-size
  // parts, using the one-file upload token minted by /upload (exact size, expires with the link).
  function putPart(url, body, onProgress) {
    return new Promise(function (resolve, reject) {
      var x = new XMLHttpRequest();
      x.open('PUT', url);
      x.setRequestHeader('Content-Type', 'application/octet-stream');
      x.upload.onprogress = function (e) { onProgress(e.loaded || 0); };
      x.onload = function () { x.status >= 200 && x.status < 300 ? resolve() : reject(code(x.status === 429 ? 'rate' : 'upload')); };
      x.onerror = x.ontimeout = function () { reject(code('upload')); };
      x.send(body);
    });
  }
  async function uploadBlob(u, blob) {
    var up = u && u.upload;
    if (!up || !up.base || !up.partSize) throw code('upload');
    var total = blob.size, n = up.parts, done = new Array(n).fill(0), next = 0;
    function report() {
      var got = 0; for (var i = 0; i < n; i++) got += done[i];
      progress('upload', got / total, LTR('(' + mb(got) + ' / ' + mb(total) + ')'));
    }
    async function lane() {
      while (next < n) {
        var i = next++, a = i * up.partSize, part = blob.slice(a, Math.min(total, a + up.partSize));
        for (var t = 0; ; t++) {
          try { await putPart(up.base + i + '?' + up.query, part, function (l) { done[i] = l; report(); }); break; }
          catch (e) { done[i] = 0; if (e.code === 'rate' || t >= 2) throw e; await new Promise(function (r) { setTimeout(r, 600 * (t + 1)); }); }
        }
        done[i] = part.size; report();
      }
    }
    var lanes = []; for (var k = 0; k < Math.min(3, n); k++) lanes.push(lane());
    await Promise.all(lanes);
    var r = await fetch(up.base + 'done?' + up.query, { method: 'POST', credentials: 'omit' });
    if (!r.ok) throw code('upload');
  }
  async function finish(blob, meta) {
    if (state.app) addRecent(state.app);
    if (state.url) URL.revokeObjectURL(state.url);
    state.url = URL.createObjectURL(blob);
    var fname = (meta.name || 'app').replace(/[^\w\u0600-\u06FF.-]+/g, '_').slice(0, 60) + '-signed.ipa';
    $('dlBtn').href = state.url; $('dlBtn').setAttribute('download', fname);
    var a = state.app;
    $('dApp').innerHTML = a ? iconHTML(a.icon, String(meta.name).slice(0, 1)) : (state.icon ? iconHTML(state.icon, String(meta.name).slice(0, 1)) : '<span class="ico fb">' + esc(String(meta.name).slice(0, 1)) + '</span>');
    $('dName').textContent = meta.name;
    var sub = $('dSub'); sub.textContent = '';
    [['bid', meta.bundleId], ['', meta.version], ['', mb(blob.size).replace(/[\u2066\u2069]/g, '')]].forEach(function (p, i) {
      if (i) { var d = document.createElement('span'); d.className = 'sep'; d.textContent = '·'; sub.appendChild(d); }
      var e = document.createElement('bdi'); e.dir = 'ltr'; if (p[0]) e.className = p[0]; e.textContent = p[1]; sub.appendChild(e);
    });
    var install = $('installBtn');
    install.hidden = true;

    progress('upload', 0);
    try {
      var r = await fetch(FILES + '/upload', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'omit',
        body: JSON.stringify({ size: blob.size, bundleId: meta.bundleId, version: meta.version, name: meta.name })
      });
      if (r.status === 429) throw code('rate');
      if (r.status === 413) throw code('toobig');
      if (!r.ok) throw code(r.status === 404 || r.status === 501 ? 'off' : 'upload');
      var u = await r.json();
      await uploadBlob(u, blob);
      install.href = u.installUrl; install.hidden = false;
      $('dNote').textContent = '';
    } catch (e) {
      $('dNote').textContent = e.code === 'off' ? 'التثبيت المباشر غير مفعّل بعد · نزّل الملف' : (MSG[e.code] || MSG.upload) + ' · نزّل الملف بدلًا من ذلك';
    }
    view('done');
  }

  /* ---------- drag & drop ---------- */
  function dropify(dropId, inputId) {
    var d = $(dropId);
    ['dragenter', 'dragover'].forEach(function (t) { d.addEventListener(t, function (e) { e.preventDefault(); d.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (t) { d.addEventListener(t, function () { d.classList.remove('over'); }); });
    d.addEventListener('drop', function (e) {
      e.preventDefault();
      var f = e.dataTransfer.files; if (!f || !f.length) return;
      var inp = $(inputId), dt = new DataTransfer(); dt.items.add(f[0]); inp.files = dt.files;
      inp.dispatchEvent(new Event('change'));
    });
  }

  /* ---------- init ---------- */
  (async function () {
    try { showSaved(await MadarCerts.info()); } catch (e) { showSaved(null); }
    var id = new URLSearchParams(location.search).get('app');
    if (id) {
      var a = await loadCatalogApp(id);
      if (a && safeUrl(a.url)) { state.app = a; showSource(); }
    }
    renderRecent(); refresh();
  })();
})();
