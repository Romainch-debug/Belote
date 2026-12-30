const { Chess } = require('chess.js');
const crypto = require('crypto');
const salles = new Map(), rangs = {};
const NOMS = ['Julien','Sophie','Nico31','Camille','Marco','Manon','Thomas','Léa','Didier','Sarah','Maxime','Inès','Lucas_31','Chloé','Antoine',
  'Jojo65','Émilie','Romain','Clem','Hugo','Nathalie','Kevin D.','Mélanie','Théo','PatLeChat','Aurélie','Yanis','Fanny','Seb82','Laura'];
const ATTENTE = 10000; // délai de recherche avant de compléter la table
const env = (ws, o) => ws && ws.readyState === 1 && ws.send(JSON.stringify(o));
const hasard = l => l[crypto.randomInt(l.length)];
let db;

// Dames 10x10 : 1 blanc, 2 noir, 3 et 4 dames ; prise maximale obligatoire
const DIRS = [[-1,-1],[-1,1],[1,-1],[1,1]], dans = (r, c) => r >= 0 && r < 10 && c >= 0 && c < 10;
function prises(b, pos, v, pris) {
  const res = [];
  for (const [dr, dc] of DIRS) {
    let r = (pos / 10 | 0) + dr, c = pos % 10 + dc;
    if (v > 2) while (dans(r, c) && !b[r * 10 + c]) { r += dr; c += dc; }
    const x = r * 10 + c;
    if (!dans(r, c) || !b[x] || b[x] % 2 === v % 2 || pris.includes(x)) continue;
    for (r += dr, c += dc; dans(r, c) && !b[r * 10 + c]; r += dr, c += dc) {
      const to = r * 10 + c, suite = prises(b, to, v, [...pris, x]);
      res.push(...(suite.length ? suite : [{ to, pris: [...pris, x] }]));
      if (v < 3) break;
    }
  }
  return res;
}
function coupsDames(b, camp) {
  const pr = [], simples = [];
  b.forEach((v, from) => {
    if (!v || (v - 1) % 2 !== camp) return;
    b[from] = 0;
    prises(b, from, v, []).forEach(p => pr.push({ from, ...p }));
    b[from] = v;
    for (const [dr, dc] of DIRS) {
      if (v < 3 && dr !== (camp ? 1 : -1)) continue;
      for (let r = (from / 10 | 0) + dr, c = from % 10 + dc; dans(r, c) && !b[r * 10 + c]; r += dr, c += dc) {
        simples.push({ from, to: r * 10 + c, pris: [] });
        if (v < 3) break;
      }
    }
  });
  const max = Math.max(0, ...pr.map(p => p.pris.length));
  return max ? pr.filter(p => p.pris.length === max) : simples;
}

// Poker Texas Hold’em en face à face
function force5(m) {
  const n = {}; m.forEach(c => n[c % 13] = (n[c % 13] || 0) + 1);
  const g = Object.entries(n).map(([r, q]) => [q, +r]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const couleur = m.every(c => (c / 13 | 0) === (m[0] / 13 | 0));
  let suite = g.length === 5 && g[0][1] - g[4][1] === 4;
  if (g.length === 5 && g[0][1] === 12 && g[1][1] === 3) { suite = true; g.push(g.shift()); }
  const cat = suite && couleur ? 8 : g[0][0] === 4 ? 7 : g[0][0] === 3 && g[1][0] === 2 ? 6 : couleur ? 5 : suite ? 4 : g[0][0] === 3 ? 3 : g[0][0] === 2 ? (g[1][0] === 2 ? 2 : 1) : 0;
  return [0,1,2,3,4].reduce((t, i) => t * 15 + (g[i]?.[1] ?? 0), cat);
}
function force(sept) {
  let best = 0;
  for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) best = Math.max(best, force5(sept.filter((_, k) => k !== i && k !== j)));
  return best;
}
const MAINS = ['Hauteur','Paire','Double paire','Brelan','Suite','Couleur','Full','Carré','Quinte flush'];
function donner(S) {
  const d = [...Array(52).keys()];
  for (let i = 51; i > 0; i--) { const j = crypto.randomInt(i + 1); [d[i], d[j]] = [d[j], d[i]]; }
  const e = S.etat; e.num++; e.d = d; e.mains = [d.splice(0, 2), d.splice(0, 2)]; e.table = []; e.mises = [0, 0]; e.pot = 0; e.agi = 0; e.montre = false;
  const petit = e.num % 2; miser(e, petit, 10); miser(e, 1 - petit, 20); S.tour = petit;
}
function miser(e, i, n) { n = Math.min(n, e.jetons[i]); e.jetons[i] -= n; e.mises[i] += n; e.pot += n; }
function abattre(S, gagnant) {
  const e = S.etat;
  if (gagnant === undefined) {
    while (e.table.length < 5) e.table.push(e.d.pop());
    const f = e.mains.map(m => force([...m, ...e.table]));
    gagnant = f[0] === f[1] ? -1 : f[0] > f[1] ? 0 : 1; e.montre = true;
    S.msg = MAINS[Math.floor(Math.max(...f) / 15 ** 5)];
  } else S.msg = 'Abandon de la main';
  if (gagnant < 0) { e.jetons[0] += e.pot / 2; e.jetons[1] += e.pot / 2; } else { e.jetons[gagnant] += e.pot; S.msg = S.joueurs[gagnant].nom + ' remporte le pot : ' + S.msg; }
  e.pot = 0; S.tour = -1;
  S.minuteur = setTimeout(() => {
    if (Math.min(...e.jetons) <= 0 || e.num >= 10) return fin(S, e.jetons[0] === e.jetons[1] ? -1 : e.jetons[0] > e.jetons[1] ? 0 : 1);
    S.msg = ''; donner(S); maj(S);
  }, 3500);
}
function poker(S, a) {
  const e = S.etat, i = S.tour, diff = e.mises[1 - i] - e.mises[i];
  if (a === 'f') return abattre(S, 1 - i);
  if (a === 'r' || a === 'a') { miser(e, i, a === 'a' ? e.jetons[i] : diff + Math.max(40, e.pot)); if (e.mises[i] > e.mises[1 - i]) e.agi = 0; }
  else miser(e, i, diff);
  e.agi++;
  const reste = e.mises[1 - i] - e.mises[i];
  if (reste > 0 && e.jetons[i] > 0) { S.tour = 1 - i; return; }
  if (reste > 0) { e.jetons[1 - i] += reste; e.pot -= reste; e.mises[1 - i] -= reste; }
  else if (e.agi < 2 && e.jetons[1 - i] > 0) { S.tour = 1 - i; return; }
  if (Math.min(...e.jetons) <= 0 || e.table.length === 5) return abattre(S);
  e.table.push(...e.d.splice(0, e.table.length ? 1 : 3)); e.mises = [0, 0]; e.agi = 0; S.tour = e.num % 2 ? 0 : 1;
}

const DIR8 = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
function retournes(b, i, camp) {
  if (b[i]) return [];
  return DIR8.flatMap(([dr, dc]) => {
    const l = []; let r = (i / 8 | 0) + dr, c = i % 8 + dc;
    while (r >= 0 && r < 8 && c >= 0 && c < 8 && b[r * 8 + c] === 2 - camp) { l.push(r * 8 + c); r += dr; c += dc; }
    return r >= 0 && r < 8 && c >= 0 && c < 8 && b[r * 8 + c] === camp + 1 ? l : [];
  });
}
const coupsOthello = (b, camp) => b.map((_, to) => ({ to, pris: retournes(b, to, camp) })).filter(c => c.pris.length);
const coupsP4 = b => [0,1,2,3,4,5,6].map(c => [5,4,3,2,1,0].map(r => r * 7 + c).find(i => !b[i])).filter(i => i !== undefined).map(to => ({ to, pris: [] }));
const aligne = (b, i, v, L = 7, H = 6, K = 4) => [[0,1],[1,0],[1,1],[1,-1]].some(([dr, dc]) => {
  let n = 1;
  for (const s of [1, -1]) for (let r = (i / L | 0) + dr * s, c = i % L + dc * s; r >= 0 && r < H && c >= 0 && c < L && b[r * L + c] === v; r += dr * s, c += dc * s) n++;
  return n >= K;
});
function flotte() {
  const pris = [];
  for (const t of [4, 3, 3, 2, 2]) for (;;) {
    const h = Math.random() < .5, r = Math.random() * (h ? 8 : 9 - t) | 0, c = Math.random() * (h ? 9 - t : 8) | 0;
    const b = Array.from({ length: t }, (_, k) => (r + (h ? 0 : k)) * 8 + c + (h ? k : 0));
    if (!b.some(x => pris.includes(x))) { pris.push(...b); break; }
  }
  return pris;
}
const vides = b => [...b.keys()].filter(i => !b[i]).map(to => ({ to, pris: [] }));
function coups(S) {
  if (S.jeu === 'gomoku') return vides(S.etat);
  if (S.jeu === 'bataille') return vides(S.etat.tirs[S.tour]);
  if (S.jeu === 'puissance4') return coupsP4(S.etat);
  if (S.jeu === 'othello') return coupsOthello(S.etat, S.tour);
  if (S.jeu === 'echecs') return S.etat.moves({ verbose: true }).filter(m => !m.promotion || m.promotion === 'q');
  return coupsDames(S.etat, S.tour);
}
const caseDe = s => (8 - s[1]) * 8 + s.charCodeAt(0) - 97;
function jouer(S, x) {
  if (S.jeu === 'poker') return poker(S, x);
  const c = coups(S)[x]; if (!c) return;
  if (S.jeu === 'echecs') {
    S.etat.move(c); S.dernier = [caseDe(c.from), caseDe(c.to)]; S.tour = 1 - S.tour;
    if (S.etat.isGameOver()) fin(S, S.etat.isCheckmate() ? 1 - S.tour : -1);
  } else if (S.jeu === 'gomoku') {
    const b = S.etat, v = S.tour + 1; b[c.to] = v; S.dernier = [c.to, c.to];
    if (aligne(b, c.to, v, 11, 11, 5)) fin(S, S.tour); else if (b.every(Boolean)) fin(S, -1); else S.tour = 1 - S.tour;
  } else if (S.jeu === 'bataille') {
    const { flottes, tirs } = S.etat, t = tirs[S.tour], touche = flottes[1 - S.tour].includes(c.to);
    t[c.to] = touche ? 2 : 1; S.msg = touche ? '💥 Touché !' : '💦 À l’eau';
    if (flottes[1 - S.tour].every(x => t[x] === 2)) fin(S, S.tour); else if (!touche) S.tour = 1 - S.tour;
  } else if (S.jeu === 'puissance4' || S.jeu === 'othello') {
    const b = S.etat, v = S.tour + 1; b[c.to] = v; c.pris.forEach(i => b[i] = v); S.dernier = [c.to, c.to];
    if (S.jeu === 'puissance4') {
      if (aligne(b, c.to, v)) fin(S, S.tour); else if (b.every(Boolean)) fin(S, -1); else S.tour = 1 - S.tour;
    } else if (coupsOthello(b, 1 - S.tour).length) S.tour = 1 - S.tour;
    else if (!coupsOthello(b, S.tour).length) {
      const d = b.filter(x => x === 1).length - b.filter(x => x === 2).length; fin(S, d > 0 ? 0 : d < 0 ? 1 : -1);
    }
  } else {
    const b = S.etat; let v = b[c.from]; b[c.from] = 0; c.pris.forEach(p => b[p] = 0);
    if (v < 3 && (c.to / 10 | 0) === (v === 1 ? 0 : 9)) v += 2;
    b[c.to] = v; S.dernier = [c.from, c.to]; S.tour = 1 - S.tour;
    S.calme = c.pris.length || v < 3 ? 0 : (S.calme || 0) + 1;
    if (!coupsDames(b, S.tour).length) fin(S, 1 - S.tour); else if (S.calme >= 50) fin(S, -1);
  }
}
// Force estimée de la main, de 0 à 1, sans regarder les cartes adverses
function confiance(main, table) {
  const [a, b] = main.map(c => c % 13);
  if (!table.length) return a === b ? .6 + a / 30 : (a + b) / 30 + (Math.abs(a - b) < 3 ? .08 : 0);
  const cartes = [...main, ...table];
  let best = 0;
  const choisir = (debut, m) => {
    if (m.length === 5) { best = Math.max(best, force5(m)); return; }
    for (let k = debut; k < cartes.length; k++) choisir(k + 1, [...m, cartes[k]]);
  };
  choisir(0, []);
  return [.2, .55, .75, .85, .9, .93, .97, 1, 1][Math.floor(best / 15 ** 5)];
}
function auto(S) {
  if (S.jeu === 'poker') {
    const i = S.tour, doit = S.etat.mises[1 - i] - S.etat.mises[i];
    if (S.joueurs[i].pid) return jouer(S, doit ? 'f' : 'c');
    const atout = confiance(S.etat.mains[i], S.etat.table), h = Math.random();
    if (atout > .75 && h < .6) return jouer(S, 'r');
    if (doit > 60 && atout < .35 && h < .7) return jouer(S, 'f');
    return jouer(S, h < .07 ? 'r' : 'c');
  }
  const l = coups(S), val = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  const note = c => {
    if (S.jeu === 'gomoku') {
      const serie = v => [5,4,3,2].find(k => aligne(S.etat, c.to, v, 11, 11, k)) || 1;
      return Math.max(serie(S.tour + 1) ** 4 * 1.2, serie(2 - S.tour) ** 4) - (Math.abs(c.to % 11 - 5) + Math.abs((c.to / 11 | 0) - 5)) * .1 + Math.random();
    }
    if (S.jeu === 'bataille') {
      const t = S.etat.tirs[S.tour], i = c.to, voisins = [i - 8, i + 8, i % 8 ? i - 1 : -1, i % 8 < 7 ? i + 1 : -1];
      return voisins.filter(x => t[x] === 2).length * 10 + ((i + (i / 8 | 0)) % 2) + Math.random();
    }
    if (S.jeu === 'puissance4') return (aligne(S.etat, c.to, S.tour + 1) ? 100 : aligne(S.etat, c.to, 2 - S.tour) ? 50 : 3 - Math.abs(c.to % 7 - 3)) + Math.random();
    if (S.jeu === 'othello') return c.pris.length * .2 + ([0,7,56,63].includes(c.to) ? 20 : [1,8,9,6,14,15,48,49,57,54,55,62].includes(c.to) ? -5 : 0);
    if (S.jeu === 'echecs') {
      S.etat.move(c);
      const n = S.etat.isCheckmate() ? 1000 : (val[c.captured] || 0) - Math.max(0, ...S.etat.moves({ verbose: true }).map(m => val[m.captured] || 0));
      S.etat.undo();
      const centre = 'cdef'.includes(c.to[0]) && '3456'.includes(c.to[1]) ? .3 : 0;
      return n + centre + ('nb'.includes(c.piece) && '18'.includes(c.from[1]) ? .25 : 0) + (c.san.startsWith('O-O') ? .6 : 0) - (c.piece === 'k' && !c.san.startsWith('O-O') ? .3 : 0);
    }
    const b = [...S.etat], v = b[c.from]; b[c.from] = 0; c.pris.forEach(x => b[x] = 0); b[c.to] = v;
    return c.pris.length - Math.max(0, ...coupsDames(b, 1 - S.tour).map(x => x.pris.length));
  };
  const notes = l.map(c => note(c) + Math.random() * .4);
  return jouer(S, notes.indexOf(Math.max(...notes)));
}
const semaine = () => Math.floor((Date.now() / 864e5 + 3) / 7);
async function classement(jeu) {
  if (!rangs[jeu]) { const v = await db('GET', 'rang:' + jeu); rangs[jeu] = new Map(v ? JSON.parse(v) : []); }
  return rangs[jeu];
}
async function fin(S, gagnant) {
  clearTimeout(S.minuteur); S.fini = true; S.gagnant = gagnant; S.tour = -1; maj(S);
  try {
    for (const cle of [S.jeu, S.jeu + ':' + semaine()]) {
    const t = await classement(cle);
    S.joueurs.forEach((p, i) => {
      if (!p.pid) return;
      const j = t.get(p.pid) || { points: 0, v: 0, n: 0 };
      Object.assign(j, { nom: p.nom, av: p.av, region: p.region }); j.n++;
      if (gagnant === i) { j.v++; j.points += 25; } else if (gagnant < 0) j.points += 5; else j.points = Math.max(0, j.points - 5);
      t.set(p.pid, j);
    });
    await db('SET', 'rang:' + cle, JSON.stringify([...t]));
    }
  } catch (e) { console.error(e.message); }
}
function vue(S, i) {
  const o = { t: 'etat', code: S.code, moi: i, tour: S.tour, msg: S.msg, fini: S.fini, gagnant: S.gagnant, dernier: S.dernier, attente: !S.etat, reste: S.fin - Date.now(), joueurs: S.joueurs.map(p => ({ nom: p.nom, av: p.av })) };
  const e = S.etat; if (!e) return o;
  if (S.jeu === 'poker') return { ...o, main: e.mains[i], autre: e.montre ? e.mains[1 - i] : null, table: e.table, pot: e.pot, jetons: e.jetons, doit: e.mises[1 - i] - e.mises[i], num: e.num };
  if (S.jeu === 'gomoku') return { ...o, cases: e.map(v => v ? (v === 1 ? 'w●' : 'b●') : ''), coups: S.tour === i ? coups(S).map(c => [c.to, c.to]) : [] };
  if (S.jeu === 'bataille') return { ...o, cases: e.tirs[i].map(v => v ? (v === 2 ? 'b✕' : 'w•') : ''), coups: S.tour === i ? coups(S).map(c => [c.to, c.to]) : [],
    flotte: Array.from({ length: 64 }, (_, k) => e.tirs[1 - i][k] === 2 ? 2 : e.flottes[i].includes(k) ? 1 : e.tirs[1 - i][k] ? 3 : 0) };
  if (S.jeu === 'puissance4' || S.jeu === 'othello') return { ...o, cases: e.map(v => v ? (v === 1 ? 'w●' : 'b●') : ''), coups: S.tour === i ? coups(S).map(c => [c.to, c.to]) : [] };
  const cases = S.jeu === 'echecs'
    ? e.board().flat().map(p => p ? p.color + { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' }[p.type] : '')
    : e.map(v => v ? (v % 2 ? 'w' : 'b') + (v > 2 ? '♛' : '●') : '');
  return { ...o, cases, coups: S.tour === i ? coups(S).map(c => S.jeu === 'echecs' ? [caseDe(c.from), caseDe(c.to)] : [c.from, c.to]) : [] };
}
function maj(S) {
  if (S.etat && !S.fini) {
    clearTimeout(S.tic);
    if (S.tour >= 0) {
      const humain = S.joueurs[S.tour].pid, delai = humain ? 45000 : 1200 + Math.random() * 2800 + (Math.random() < .12 ? 4000 : 0);
      S.fin = Date.now() + 45000;
      S.tic = setTimeout(() => { if (!S.fini) { auto(S); maj(S); } }, delai);
    }
  }
  S.joueurs.forEach((p, i) => env(p.ws, vue(S, i)));
}
function lancer(S) {
  clearTimeout(S.attente);
  if (S.joueurs.length < 2) {
    const libres = NOMS.filter(n => n.toLowerCase() !== S.joueurs[0].nom.toLowerCase());
    S.joueurs.push({ nom: hasard(libres), av: hasard(['🦊','🦁','🐺','🦉','🐯','🐻','🐼','🐸','🤠']) });
  }
  S.tour = 0; S.fin = Date.now() + 45000;
  if (S.jeu === 'gomoku') S.etat = Array(121).fill(0);
  else if (S.jeu === 'bataille') S.etat = { flottes: [flotte(), flotte()], tirs: [Array(64).fill(0), Array(64).fill(0)] };
  else if (S.jeu === 'puissance4') S.etat = Array(42).fill(0);
  else if (S.jeu === 'othello') { S.etat = Array(64).fill(0); S.etat[27] = S.etat[36] = 2; S.etat[28] = S.etat[35] = 1; }
  else if (S.jeu === 'echecs') S.etat = new Chess();
  else if (S.jeu === 'dames') S.etat = [...Array(100).keys()].map(i => ((i / 10 | 0) + i) % 2 ? (i < 40 ? 2 : i >= 60 ? 1 : 0) : 0);
  else { S.etat = { jetons: [1000, 1000], num: 0 }; donner(S); }
  maj(S);
}
function brancher(ws, S, p) {
  ws.on('close', () => {
    if (p.ws !== ws) return;
    p.ws = null;
    const vider = () => { if (!S.joueurs.some(x => x.ws)) { [S.attente, S.minuteur, S.tic].forEach(clearTimeout); salles.delete(S.code); } };
    if (!S.etat || S.fini) return vider();
    p.absent = setTimeout(() => { if (!S.fini) fin(S, 1 - S.joueurs.indexOf(p)); vider(); }, p.parti ? 0 : 60000);
  });
}
function message(ws, m) {
  if (m.t === 'g_join' && !ws.salle && ['echecs','dames','poker','puissance4','othello','gomoku','bataille'].includes(m.jeu)) {
    const ancienne = m.code && salles.get(String(m.code).toUpperCase());
    const retour = ancienne && ancienne.jeu === m.jeu && ancienne.joueurs.find(x => !x.ws && x.pid && x.pid === m.pid);
    if (retour) { retour.ws = ws; clearTimeout(retour.absent); ws.salle = ancienne; brancher(ws, ancienne, retour); return env(ws, vue(ancienne, ancienne.joueurs.indexOf(retour))); }
    const p = { ws, pid: String(m.pid || '').slice(0, 40), nom: String(m.nom || 'Joueur').slice(0, 16), av: String(m.av || '🦊').slice(0, 8), region: String(m.region || '').slice(0, 30) };
    let S = m.code ? salles.get(String(m.code).toUpperCase()) : m.mode === 'ligne' ? [...salles.values()].find(x => x.public && x.jeu === m.jeu && !x.etat && x.joueurs.length === 1) : null;
    if (m.code && (!S || S.joueurs.length > 1)) return env(ws, { t: 'erreur', msg: 'Table introuvable ou complète' });
    if (!S) {
      S = { code: crypto.randomBytes(3).toString('hex').toUpperCase(), jeu: m.jeu, joueurs: [], public: m.mode === 'ligne', msg: '' };
      salles.set(S.code, S);
      if (S.public) { S.fin = Date.now() + ATTENTE; S.attente = setTimeout(() => lancer(S), ATTENTE); }
    }
    ws.salle = S; S.joueurs.push(p);
    brancher(ws, S, p);
    return S.joueurs.length === 2 ? lancer(S) : maj(S);
  }
  const S = ws.salle; if (!S) return;
  const i = S.joueurs.findIndex(p => p.ws === ws);
  if (m.t === 'g_quit') { if (S.joueurs[i]) S.joueurs[i].parti = true; return; }
  if (m.t === 'g_dire' && i >= 0 && [0,1,2,3].includes(m.i)) {
    S.joueurs.forEach(p => env(p.ws, { t: 'dire', de: S.joueurs[i].nom, i: m.i }));
    const bot = S.joueurs.find(p => !p.pid);
    if (bot && Math.random() < .5) setTimeout(() => env(ws, { t: 'dire', de: bot.nom, i: hasard([0,1,3]) }), 2000 + Math.random() * 3000);
    return;
  }
  if (m.t === 'g_coup' && i === S.tour && !S.fini && S.etat && (S.jeu !== 'poker' || 'fcra'.includes(m.x))) { jouer(S, m.x); maj(S); }
}
module.exports = base => { db = base; return { message, classement }; };
