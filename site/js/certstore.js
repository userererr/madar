/* Madar cert store: keeps the user's .p12, password and .mobileprovision ONLY in this
   browser's IndexedDB, encrypted with a non-extractable AES-GCM key that also lives
   only in this browser. Nothing here ever touches the network. */
(function (root) {
  'use strict';
  var DB = 'madar-signer', STORE = 'kv';

  function db() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(STORE); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function tx(mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(STORE, mode), s = t.objectStore(STORE), out = fn(s);
        t.oncomplete = function () { d.close(); res(out ? out.result : undefined); };
        t.onerror = function () { d.close(); rej(t.error); };
      });
    });
  }
  function get(k) { return tx('readonly', function (s) { return s.get(k); }); }
  function put(k, v) { return tx('readwrite', function (s) { s.put(v, k); }); }
  function del(k) { return tx('readwrite', function (s) { s.delete(k); }); }

  async function key() {
    var k = await get('key');
    if (!k) {
      k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      await put('key', k);
    }
    return k;
  }

  /* Summary shown in the UI, read from the profile (no secrets in it). */
  function describe(provBytes) {
    var p = root.MadarPlist.parseProfile(new Uint8Array(provBytes));
    var ent = p.Entitlements || {};
    var exp = p.ExpirationDate && p.ExpirationDate.$date ? p.ExpirationDate.$date : '';
    return {
      name: String(p.Name || ''),
      team: String(p.TeamName || (p.TeamIdentifier || [])[0] || ''),
      teamId: String((p.TeamIdentifier || [])[0] || ''),
      appId: String(ent['application-identifier'] || ''),
      expires: exp,
      devices: Array.isArray(p.ProvisionedDevices) ? p.ProvisionedDevices.length : 0,
      allDevices: !!p.ProvisionsAllDevices
    };
  }

  async function save(c) {
    var k = await key(), iv = crypto.getRandomValues(new Uint8Array(12));
    var body = new Blob([
      new Uint32Array([c.p12.byteLength, c.prov.byteLength]).buffer, c.p12, c.prov, new TextEncoder().encode(c.password || '')
    ]);
    var plain = await body.arrayBuffer();
    var ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, plain);
    var info = describe(c.prov);
    await put('cert', { v: 1, iv: iv, ct: ct, info: info, savedAt: Date.now() });
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
    return info;
  }

  async function info() { var r = await get('cert'); return r ? r.info : null; }

  async function load() {
    var r = await get('cert'); if (!r) return null;
    var k = await get('key'); if (!k) return null;
    var plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: r.iv }, k, r.ct));
    var lens = new Uint32Array(plain.slice(0, 8).buffer), a = 8 + lens[0], b = a + lens[1];
    return {
      p12: plain.slice(8, a).buffer, prov: plain.slice(a, b).buffer,
      password: new TextDecoder().decode(plain.slice(b)), info: r.info
    };
  }

  async function clear() { await del('cert'); await del('key'); }

  root.MadarCerts = { save: save, load: load, info: info, clear: clear, describe: describe };
})(window);
