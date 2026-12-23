// Pages du PC : chiffre un texte avec le code de l'iPad et le dépose pour dessin.js (guetter)
window.coffre = {
  code: function (t) { return t.toLowerCase().replace(/[^a-z0-9]/g, ''); },
  deposer: function (texte, code) {
    var T = new TextEncoder(), S = window.crypto.subtle, sel = window.crypto.getRandomValues(new Uint8Array(16)), iv = window.crypto.getRandomValues(new Uint8Array(12));
    function b64(o) { return btoa(String.fromCharCode.apply(null, new Uint8Array(o))); }
    return S.importKey('raw', T.encode(code), 'PBKDF2', false, ['deriveKey']).then(function (m) {
      return S.deriveKey({ name: 'PBKDF2', salt: sel, iterations: 300000, hash: 'SHA-256' }, m, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
    }).then(function (k) { return S.encrypt({ name: 'AES-GCM', iv: iv }, k, T.encode(texte)); }).then(function (o) {
      return fetch('https://textdb.dev/api/data/ecran-cle-' + code.slice(0, 4), { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ sel: b64(sel), iv: b64(iv), boite: b64(o) }) });
    }).then(function (r) { if (!r.ok) { throw new Error('Envoi impossible, réessaie.'); } });
  }
};
