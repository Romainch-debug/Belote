const crypto = require('crypto');
module.exports = db => {
  const pubDe = pid => crypto.createHash('sha256').update(pid).digest('hex').slice(0, 8).toUpperCase();
  const vus = new Map(), invits = new Map(); let base;
  return async d => {
    base ||= JSON.parse((await db('GET', 'social')) || '{"amis":{},"dem":{},"noms":{}}');
    const moi = pubDe(String(d.pid)), c = String(d.cible || '').toUpperCase(), { amis, dem, noms } = base;
    const avant = JSON.stringify(base);
    noms[moi] = { nom: String(d.nom).slice(0, 16), av: String(d.av).slice(0, 8) }; vus.set(moi, Date.now());
    const ajoute = (t, k, v) => t[k] = [...new Set([...(t[k] || []), v])], ote = (t, k, v) => t[k] = (t[k] || []).filter(x => x !== v);
    let erreur = '';
    if (d.action === 'demander') { if (!noms[c] || c === moi) erreur = 'Code inconnu'; else ajoute(dem, c, moi); }
    if (d.action === 'accepter' && dem[moi]?.includes(c)) { ajoute(amis, moi, c); ajoute(amis, c, moi); ote(dem, moi, c); }
    if (d.action === 'refuser') ote(dem, moi, c);
    if (d.action === 'retirer') { ote(amis, moi, c); ote(amis, c, moi); }
    if (d.action === 'inviter' && amis[moi]?.includes(c) && ['belote','poker','dames','echecs','puissance4','othello','gomoku','bataille'].includes(d.jeu))
      invits.set(c, { de: noms[moi].nom, jeu: d.jeu, code: String(d.code).replace(/\W/g, '').slice(0, 8), t: Date.now() });
    if (d.action === 'vu') invits.delete(moi);
    if (JSON.stringify(base) !== avant) await db('SET', 'social', JSON.stringify(base));
    const fiche = id => ({ id, ...noms[id], enLigne: Date.now() - vus.get(id) < 20000 });
    const i = invits.get(moi);
    return { moi, erreur, amis: (amis[moi] || []).map(fiche), demandes: (dem[moi] || []).map(fiche), invitation: i && Date.now() - i.t < 120000 ? i : null };
  };
};
