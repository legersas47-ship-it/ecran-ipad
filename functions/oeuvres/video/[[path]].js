// Cloudflare Pages : répond aux demandes « Range » pour les vidéos du diaporama.
// Pages renvoie toujours le fichier entier, alors que Safari exige des morceaux (206) pour lire une vidéo.
// Sans effet sur GitHub Pages, qui gère déjà ces demandes.

// Renvoie { debut, fin }, 'hors' si la plage n'existe pas, ou null s'il faut envoyer tout le fichier.
function lirePlage(entete, taille) {
  const m = /^bytes=(\d*)-(\d*)$/.exec((entete || '').trim());
  if (!m || (!m[1] && !m[2])) return null;
  if (!m[1]) return +m[2] === 0 ? 'hors' : { debut: Math.max(0, taille - +m[2]), fin: taille - 1 };
  const debut = +m[1], fin = m[2] ? Math.min(+m[2], taille - 1) : taille - 1;
  if (m[2] && +m[2] < debut) return null;
  return debut >= taille ? 'hors' : { debut, fin };
}

export async function onRequest({ request, env }) {
  const range = request.headers.get('Range');
  const demande = new Headers(request.headers);
  demande.delete('Range');
  demande.delete('If-Range');
  const fichier = await env.ASSETS.fetch(new Request(request.url, { method: request.method, headers: demande }));
  // Une vidéo absente donne la page d'accueil (réponse par défaut de Pages) : en faire une vraie erreur.
  if (fichier.status === 200 && !/^video\//.test(fichier.headers.get('Content-Type') || '')) return new Response('Vidéo introuvable', { status: 404 });

  const entetes = new Headers(fichier.headers);
  entetes.set('Accept-Ranges', 'bytes');
  const siRange = request.headers.get('If-Range');
  if (request.method !== 'GET' || fichier.status !== 200 || !range || (siRange && siRange !== fichier.headers.get('ETag'))) {
    return new Response(fichier.body, { status: fichier.status, headers: entetes });
  }

  // Pages n'annonce pas la taille du fichier : on le lit en mémoire (25 Mo au plus) avant de découper.
  const octets = await fichier.arrayBuffer(), taille = octets.byteLength, plage = lirePlage(range, taille);
  if (!plage) return new Response(octets, { status: 200, headers: entetes });
  if (plage === 'hors') {
    entetes.set('Content-Range', 'bytes */' + taille);
    return new Response(null, { status: 416, headers: entetes });
  }
  entetes.set('Content-Range', 'bytes ' + plage.debut + '-' + plage.fin + '/' + taille);
  return new Response(new Uint8Array(octets, plage.debut, plage.fin - plage.debut + 1), { status: 206, headers: entetes });
}
