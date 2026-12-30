const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');

const jeux = require('./jeux')((...c) => db(...c)), invitations = new Map();
const social = require('./social')((...c) => db(...c));
const web = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/commun.js') { r.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }); return r.end(fs.readFileSync(path.join(__dirname, 'commun.js'))); }
  if (u.pathname === '/robots.txt') { r.writeHead(200, { 'Content-Type': 'text/plain' }); return r.end('User-agent: *\nAllow: /\n'); }
  if (u.pathname === '/apercu.png') { r.writeHead(200, { 'Content-Type': 'image/png' }); return r.end(fs.readFileSync(path.join(__dirname, 'apercu.png'))); }
  if (u.pathname === '/manifest.json') { r.writeHead(200, { 'Content-Type': 'application/manifest+json' }); return r.end(JSON.stringify({ name: 'Le Salon des Jeux', short_name: 'Salon', start_url: '/', display: 'standalone', background_color: '#081020', theme_color: '#081020', icons: [{ src: '/icone.svg', sizes: 'any', type: 'image/svg+xml' }] })); }
  if (u.pathname === '/icone.svg') { r.writeHead(200, { 'Content-Type': 'image/svg+xml' }); return r.end('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#081020"/><text x="50" y="72" font-size="64" text-anchor="middle" fill="#f4c04e">♠</text></svg>'); }
  if (u.pathname === '/social' && q.method === 'POST') {
    let corps = '';
    q.on('data', d => { corps += d; if (corps.length > 2000) q.destroy(); });
    q.on('end', async () => {
      try { const d = JSON.parse(corps); if (typeof d.pid !== 'string') throw 0; r.end(JSON.stringify(await social(d))); }
      catch { r.writeHead(400); r.end('null'); }
    });
    return;
  }
  if (u.pathname === '/rangs' && ['echecs','dames','poker','puissance4','othello','gomoku','bataille'].includes(u.searchParams.get('jeu')))
    return jeux.classement(u.searchParams.get('jeu') + (u.searchParams.has('semaine') ? ':' + Math.floor((Date.now() / 864e5 + 3) / 7) : '')).then(t => r.end(JSON.stringify([...t.values()].sort((a, b) => b.points - a.points).slice(0, 200)))).catch(() => r.end('[]'));
  if (q.url === '/compte' && q.method === 'POST') {
    let corps = '';
    q.on('data', d => { corps += d; if (corps.length > 9000) q.destroy(); });
    q.on('end', () => compte(corps).then(x => r.end(JSON.stringify(x))).catch(() => { r.writeHead(500); r.end('{"erreur":"Erreur du serveur"}'); }));
    return;
  }
  if (q.url === '/profil' && q.method === 'POST') {
    let corps = '';
    q.on('data', d => { corps += d; if (corps.length > 8000) q.destroy(); });
    q.on('end', async () => {
      try {
        const { pid, data } = JSON.parse(corps);
        if (!/^[\w-]{10,60}$/.test(pid)) throw 0;
        if (data) await db('SET', 'profil:' + pid, JSON.stringify(data));
        r.end(data ? '{}' : (await db('GET', 'profil:' + pid)) || 'null');
      } catch { r.writeHead(400); r.end('null'); }
    });
    return;
  }
  if (q.url === '/amis' && q.method === 'POST') {
    let corps = '';
    q.on('data', d => { corps += d; if (corps.length > 2000) q.destroy(); });
    q.on('end', () => {
      try { const d = JSON.parse(corps); if (typeof d.pid !== 'string') throw 0; const rep = amis(d), inv = d.inviter;
        if (inv) invitations.set(String(inv.a), { de: String(d.nom).slice(0, 16), jeu: ['belote','echecs','dames','poker'].includes(inv.jeu) ? inv.jeu : 'belote', code: String(inv.code).replace(/\W/g, '').slice(0, 8), t: Date.now() });
        const recue = invitations.get(rep.moi);
        r.end(JSON.stringify({ ...rep, invitation: recue && Date.now() - recue.t < 90000 ? recue : null })); }
      catch { r.writeHead(400); r.end('null'); }
    });
    return;
  }
  if (q.url === '/classement') {
    r.writeHead(200, { 'Content-Type': 'application/json' });
    return r.end(JSON.stringify([...classement.values()].sort((a, b) => b.points - a.points).slice(0, 500)));
  }
  r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  fs.createReadStream(path.join(__dirname, u.pathname === '/belote' || u.searchParams.has('table') ? 'index.html' : u.pathname === '/jeux' ? 'jeux.html' : 'hub.html')).pipe(r);
});
const rooms = new Map(), presence = new Map();
const pubDe = pid => require('crypto').createHash('sha256').update(pid).digest('hex').slice(0, 8).toUpperCase();
function amis({ pid, nom, av, liste, region, club }) {
  if (charge && typeof region === 'string' && typeof club === 'string') {
    const r = region.slice(0, 30), c = club.trim().slice(0, 20), j = classement.get(pid);
    if (j ? (j.region || '') !== r || (j.club || '') !== c : r || c) {
      classement.set(pid, { points: 0, v: 0, n: 0, ...j, nom: String(nom).slice(0, 16), av: String(av).slice(0, 8), region: r, club: c });
      db('SET', 'classement', JSON.stringify([...classement])).catch(e => console.error(e.message));
    }
  }
  const moi = pubDe(pid), points = id => [...classement].find(([p]) => pubDe(p) === id)?.[1];
  presence.set(moi, { nom: String(nom).slice(0, 16), av: String(av).slice(0, 8), vu: Date.now() });
  return { moi, points: classement.get(pid)?.points || 0, liste: (Array.isArray(liste) ? liste : []).slice(0, 30).map(id => {
    const p = presence.get(id), j = points(id);
    const table = [...rooms.values()].find(R => R.seats.some(x => x && x.ws && x.pid && pubDe(x.pid) === id))?.code;
    return { id, nom: p?.nom || j?.nom || '?', av: p?.av || j?.av || '👤', points: j?.points || 0, enLigne: !!table || Date.now() - p?.vu < 40000, table };
  }) };
}
let classement = new Map();
const BASE = process.env.UPSTASH_REDIS_REST_URL, CLE = process.env.UPSTASH_REDIS_REST_TOKEN;
const memoire = new Map();
async function db(...cmd) {
  if (!BASE) return cmd[0] === 'SET' ? memoire.set(cmd[1], cmd[2]) : cmd[0] === 'DEL' ? memoire.delete(cmd[1]) : memoire.get(cmd[1]);
  const r = await fetch(BASE, { method: 'POST', headers: { Authorization: 'Bearer ' + CLE }, body: JSON.stringify(cmd) });
  if (!r.ok) throw new Error('Base de données : ' + r.status);
  return (await r.json()).result;
}
const crypto = require('crypto'), essais = new Map();
const hacher = (mdp, sel) => new Promise((ok, non) => crypto.scrypt(mdp, sel, 64, (e, h) => e ? non(e) : ok(h)));
async function compte(corps) {
  const { action, email, mdp, pid, data } = JSON.parse(corps);
  const mail = String(email || '').trim().toLowerCase(), cle = 'compte:' + mail, secret = String(mdp || '');
  if (!BASE && process.env.RENDER) return { erreur: 'Comptes indisponibles : la base de données n’est pas configurée.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail) || mail.length > 100) return { erreur: 'Adresse e-mail invalide' };
  if (secret.length < 8 || secret.length > 100) return { erreur: 'Mot de passe : 8 caractères minimum' };
  const e = essais.get(mail), bloque = e && Date.now() - e.t < 900000;
  if (bloque && e.n >= 5) return { erreur: 'Trop d’essais, réessayez dans 15 minutes' };
  const c = JSON.parse((await db('GET', cle)) || 'null');
  if (action === 'creer') {
    if (c) return { erreur: 'Un compte existe déjà avec cette adresse' };
    if (!/^[\w-]{10,60}$/.test(pid)) return { erreur: 'Profil introuvable' };
    const sel = crypto.randomBytes(16).toString('hex');
    await db('SET', 'profil:' + pid, JSON.stringify(data));
    await db('SET', cle, JSON.stringify({ sel, hash: (await hacher(secret, sel)).toString('hex'), pid }));
    return { email: mail };
  }
  if (!c || !crypto.timingSafeEqual(await hacher(secret, c.sel), Buffer.from(c.hash, 'hex'))) {
    essais.set(mail, { n: bloque ? e.n + 1 : 1, t: Date.now() });
    return { erreur: 'E-mail ou mot de passe incorrect' };
  }
  essais.delete(mail);
  if (action === 'supprimer') { await db('DEL', cle); return {}; }
  return { email: mail, data: JSON.parse((await db('GET', 'profil:' + c.pid)) || 'null') || { pid: c.pid } };
}
let charge = false;
const charger = () => db('GET', 'classement').then(v => { if (v) classement = new Map(JSON.parse(v)); charge = true; })
  .catch(e => { console.error(e.message); setTimeout(charger, 10000); });
charger();
function noter(R) {
  const humains = R.seats.filter(p => p && p.ws && p.pid), gagnant = R.score[0] > R.score[1] ? 0 : 1;
  R.seats.forEach((p, i) => {
    if (!humains.includes(p)) return;
    const j = classement.get(p.pid) || { points: 0, v: 0, n: 0 };
    j.nom = p.name; j.av = p.av; j.n++;
    const camp = i % 2;
    if (camp === gagnant) { j.v++; j.points += Math.round(R.score[camp] / 5); }
    else j.points = Math.max(0, j.points - Math.round(R.score[1 - camp] / 20));
    classement.set(p.pid, j);
  });
  if (charge) db('SET', 'classement', JSON.stringify([...classement])).catch(e => console.error(e.message));
}

// Carte = 0..31 : couleur = c>>3, rang = c&7 (7,8,9,10,V,D,R,A)
const FORCE = [0,1,2,6,3,4,5,7], FORCE_A = [0,1,6,4,7,2,3,5];
const PTS = [0,0,0,10,2,3,4,11], PTS_A = [0,0,14,10,20,3,4,11];
const suit = c => c >> 3, rank = c => c & 7;
const power = (c, t, lead) => suit(c) === t ? 100 + FORCE_A[rank(c)] : suit(c) === lead ? FORCE[rank(c)] : -1;
const points = (c, t) => (suit(c) === t ? PTS_A : PTS)[rank(c)];
const best = R => R.trick.reduce((a, b) => power(b.c, R.trump, suit(R.trick[0].c)) > power(a.c, R.trump, suit(R.trick[0].c)) ? b : a);

function legal(R, s) {
  const h = R.hands[s], t = R.trump;
  if (!R.trick.length) return h;
  const lead = suit(R.trick[0].c), same = h.filter(c => suit(c) === lead);
  const top = Math.max(0, ...R.trick.filter(x => suit(x.c) === t).map(x => power(x.c, t)));
  const over = list => { const o = list.filter(c => power(c, t) > top); return o.length ? o : list; };
  if (same.length) return lead === t ? over(same) : same;
  const trumps = h.filter(c => suit(c) === t);
  if (!trumps.length || best(R).p === (s + 2) % 4) return h;
  return over(trumps);
}

function melange() {
  const d = [...Array(32).keys()];
  for (let i = 31; i > 0; i--) { const j = require('crypto').randomInt(i + 1); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}
const contraste = d => [0,1,2,3].reduce((total, i) => {
  const main = [...d.slice(i * 5, i * 5 + 5), ...d.slice(20 + i * 3, 23 + i * 3)];
  return total + [0,1,2,3].reduce((n, c) => n + main.filter(x => suit(x) === c).length ** 2, 0);
}, 0);

// Joueurs automatiques des parties en ligne
const PRENOMS = ['Julien','Sophie','Nico31','Camille','Marco','Lulu','Thomas','Manon','Kévin','Papy Jo','Sarah','Max_82','Chloé','Didier','Léa','Fred'];
const hasard = liste => liste[Math.random() * liste.length | 0];
function inconnu(R, j) {
  R.faux ||= [];
  if (R.faux[j]) return R.faux[j];
  const pris = [...R.seats, ...R.faux].map(x => x?.name);
  const points = Math.round((R.points || 0) * (.7 + Math.random() * .6) + Math.random() * 60), v = Math.ceil(points / 90);
  return R.faux[j] = { name: hasard(PRENOMS.filter(n => !pris.includes(n))), av: hasard(['🦊','🦁','🐺','🐻','🦉','🐸','🤠','👑','🐯','🐼']),
    titre: hasard(points < 300 ? ['Débutant','Tapeur de cartons'] : ['Fan de belote','Roi du pli','Maître atout']), cadre: '', points, v, n: v * 2 + (Math.random() * 4 | 0) };
}

function deal(R) {
  const d = [melange(), melange(), melange()].sort((a, b) => contraste(b) - contraste(a))[0];
  R.hands = [0,1,2,3].map(() => d.splice(0, 5));
  Object.assign(R, { up: d.pop(), deck: d, phase: 'bid', turn: (R.dealer + 1) % 4, passes: 0,
    trump: null, taker: null, last: null, trick: [], pts: [0,0], tricks: [0,0], belote: -1, ann: [0,0], vus: [], cle: '' });
}

const PHRASES = ['Bonjour !','Bien joué !','Merci partenaire','Désolé…','À toi de jouer','Oh là là !','Belle donne','Bonne partie !'];
const dire = (R, s, text) => [...R.seats.map(p => p?.ws), ...(R.voyeurs || [])].forEach(w => w && send(w, { t: 'chat', from: s, text }));

function annonces(h, atout) {
  const a = [];
  for (let c = 0; c < 4; c++) for (let k = 0, n = 0; k <= 8; k++) {
    if (k < 8 && h.includes(c * 8 + k)) { n++; continue; }
    if (n >= 3) { const pts = n >= 5 ? 100 : n === 4 ? 50 : 20; a.push({ pts, force: pts * 100 + (k - 1) * 2 + (c === atout), nom: n >= 5 ? 'Cent' : n === 4 ? 'Cinquante' : 'Tierce' }); }
    n = 0;
  }
  [4, 2, 7, 3, 6, 5].forEach((r, i) => {
    if ([0,1,2,3].every(c => h.includes(c * 8 + r))) { const pts = r === 4 ? 200 : r === 2 ? 150 : 100; a.push({ pts, force: pts * 100 + 60 - i, nom: 'Carré' }); }
  });
  return a;
}

function bid(R, s, color) {
  if (color === null) {
    dire(R, s, 'Je passe'); R.passes++; R.turn = (s + 1) % 4;
    if (R.passes === 8) { R.dealer = (R.dealer + 1) % 4; deal(R); R.msg = 'Tout le monde passe : nouvelle donne'; }
    return;
  }
  const first = R.passes < 4;
  if (first ? color !== suit(R.up) : ![0,1,2,3].includes(color) || color === suit(R.up)) return;
  R.trump = color; R.taker = s; R.msg = '';
  dire(R, s, 'Je prends ' + ['♠','♥','♦','♣'][color]);
  R.hands.forEach((h, i) => {
    if (i === s) h.push(R.up, ...R.deck.splice(0, 2)); else h.push(...R.deck.splice(0, 3));
    if (h.includes(color * 8 + 5) && h.includes(color * 8 + 6)) R.belote = i % 2;
  });
  R.phase = 'play'; R.turn = (R.dealer + 1) % 4;
  const toutes = R.hands.map(h => annonces(h, color)), forces = toutes.map(a => Math.max(0, ...a.map(x => x.force)));
  const fort = Math.max(...forces);
  if (fort) {
    const camp = forces.indexOf(fort) % 2;
    toutes.forEach((a, i) => {
      if (i % 2 !== camp || !a.length) return;
      R.ann[camp] += a.reduce((n, x) => n + x.pts, 0);
      setTimeout(() => dire(R, i, a.map(x => x.nom + ' ' + x.pts).join(', ')), 2600);
    });
  }
}

function play(R, s, c) {
  if (!legal(R, s).includes(c)) return;
  R.hands[s] = R.hands[s].filter(x => x !== c);
  R.trick.push({ p: s, c }); R.vus.push(c);
  if (R.trick.length < 4) { R.turn = (s + 1) % 4; return; }
  R.phase = 'pause'; R.turn = -1;
  R.timer = setTimeout(() => {
    const w = best(R).p, team = w % 2;
    R.pts[team] += R.trick.reduce((n, x) => n + points(x.c, R.trump), 0);
    R.tricks[team]++; R.last = { trick: R.trick.slice(), w }; R.trick = []; R.turn = w; R.phase = 'play';
    if (!R.hands[0].length) { R.pts[team] += 10; finish(R); }
    update(R);
  }, 1300);
}

function finish(R) {
  const a = R.taker % 2, d = 1 - a, bel = [0,1].map(t => R.belote === t ? 20 : 0);
  const plus = [0,1].map(t => bel[t] + R.ann[t]);
  let gain = [0,1].map(t => R.pts[t] + plus[t]), text;
  const capot = R.tricks.indexOf(8);
  if (capot >= 0) { gain = plus.slice(); gain[capot] += 252; text = 'Capot !'; }
  else if (gain[a] <= gain[d]) { gain[d] = 162 + bel[d] + R.ann[0] + R.ann[1]; gain[a] = bel[a]; text = 'Contrat chuté'; }
  else text = 'Contrat réussi';
  R.score = R.score.map((v, t) => v + gain[t]);
  R.msg = text; R.gain = gain; R.turn = -1;
  const over = Math.max(...R.score) >= 500 && R.score[0] !== R.score[1];
  R.phase = over ? 'over' : 'end';
  if (over) noter(R);
  if (!over) R.timer = setTimeout(() => { R.dealer = (R.dealer + 1) % 4; R.msg = ''; deal(R); update(R); }, 6000);
}

function bot(R) {
  const s = R.turn, h = R.hands[s];
  if (R.phase === 'bid') {
    const value = col => [...h, R.up].filter(c => suit(c) === col).reduce((n, c) => n + PTS_A[rank(c)] + 10, 0)
      + h.filter(c => suit(c) !== col && rank(c) === 7).length * 10;
    const options = R.passes < 4 ? [suit(R.up)] : [0,1,2,3].filter(x => x !== suit(R.up));
    const col = options.sort((x, y) => value(y) - value(x))[0];
    return bid(R, s, value(col) >= (R.passes < 4 ? 70 : 62) ? col : null);
  }
  const ok = legal(R, s), t = R.trump, niveau = R.niveau ?? 1;
  if (niveau === 0 && Math.random() < .45) return play(R, s, ok[Math.random() * ok.length | 0]);
  if (niveau === 2 && !R.trick.length) {
    const maitre = ok.find(c => suit(c) !== t && [0,1,2,3,4,5,6,7].every(k => FORCE[k] <= FORCE[rank(c)] || R.vus.includes(suit(c) * 8 + k)));
    if (maitre !== undefined) return play(R, s, maitre);
  }
  const low = [...ok].sort((x, y) => points(x, t) - points(y, t) || power(x, t, suit(x)) - power(y, t, suit(y)));
  if (!R.trick.length) {
    const jack = R.taker % 2 === s % 2 && ok.find(c => c === t * 8 + 4);
    const ace = ok.find(c => rank(c) === 7 && suit(c) !== t);
    return play(R, s, jack !== false && jack !== undefined ? jack : ace ?? low[0]);
  }
  const lead = suit(R.trick[0].c), top = best(R);
  if (top.p === (s + 2) % 4) {
    const give = low.filter(c => suit(c) !== t);
    return play(R, s, give.length ? give[give.length - 1] : low[0]);
  }
  const win = ok.filter(c => power(c, t, lead) > power(top.c, t, lead)).sort((x, y) => power(x, t, lead) - power(y, t, lead));
  play(R, s, win[0] ?? low[0]);
}

const human = p => p && p.ws;
const send = (ws, o) => ws.readyState === 1 && ws.send(JSON.stringify(o));

function update(R) {
  clearTimeout(R.botTimer);
  let reste = 0;
  if (R.phase === 'bid' || R.phase === 'play') {
    const humain = human(R.seats[R.turn]), cle = [R.phase, R.turn, R.passes, R.hands[R.turn].length].join();
    if (cle !== R.cle) { R.cle = cle; R.fin = Date.now() + (R.phase === 'bid' && !R.passes ? 26000 : 20000); }
    if (humain || R.public) reste = Math.max(0, R.fin - Date.now());
    R.botTimer = setTimeout(() => { bot(R); update(R); }, humain ? reste : R.phase === 'bid' ? (R.passes ? 1500 + Math.random() * 1500 : 6000) : R.public ? 900 + Math.random() * 1800 : 1100);
  }
  const host = R.seats.findIndex(human);
  const etat = i => ({
    reste, public: R.public, profils: R.seats.map((p, j) => p && p.ws ? { av: p.av, titre: p.titre, cadre: p.cadre, ...(({ points = 0, v = 0, n = 0 }) => ({ points, v, n }))(classement.get(p.pid) || {}) } : R.public && R.phase !== 'lobby' ? inconnu(R, j) : null),
    t: 'state', code: R.code, you: i, host: i === host, phase: R.phase, turn: R.turn,
    names: R.seats.map((x, j) => x ? x.name + (x.ws || R.public ? '' : ' (bot)') : R.public && R.phase !== 'lobby' ? inconnu(R, j).name : 'Bot ' + (j + 1)),
    free: R.seats.map(x => !x), hand: R.hands?.[i] || [], counts: R.hands?.map(h => h.length),
    up: R.up, first: R.passes < 4, trump: R.trump, taker: R.taker, trick: R.trick || [], last: R.last, pts: R.pts, tricks: R.tricks, dealer: R.dealer,
    score: R.score, gain: R.gain, msg: R.msg,
    legal: R.phase === 'play' && R.turn === i ? legal(R, i) : []
  });
  R.seats.forEach((p, i) => human(p) && send(p.ws, etat(i)));
  R.voyeurs?.forEach(w => send(w, { ...etat(0), hand: [], legal: [], host: false, spec: true }));
}

function create(isPublic) {
  let code;
  do code = Math.random().toString(36).slice(2, 7).toUpperCase(); while (rooms.has(code));
  const R = { code, public: isPublic, seats: [null,null,null,null], phase: 'lobby', score: [0,0], dealer: Math.random() * 4 | 0, msg: '' };
  rooms.set(code, R);
  return R;
}
function start(R) {
  if (R.phase !== 'lobby' && R.phase !== 'over') return;
  clearTimeout(R.auto); R.score = [0,0];
  if (R.public) {
    R.points = classement.get(R.seats.find(human)?.pid)?.points || 0;
    R.niveau = R.points < 100 ? 0 : R.points < 800 ? 1 : 2;
    R.faux = [];
    R.seats.forEach((p, i) => p || inconnu(R, i));
  } R.msg = ''; deal(R); update(R);
}

new WebSocketServer({ server: web, maxPayload: 1024 }).on('connection', ws => {
  let R, me;
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m) return;
    if (String(m.t).startsWith('g_')) return jeux.message(ws, m);
    if (m.t === 'join') {
      if (R) return;
      let room = rooms.get(String(m.code || '').toUpperCase());
      const token = String(m.token);
      let i = room ? room.seats.findIndex(p => p && p.token === token) : -1;
      if (m.mode === 'voir') {
        if (!room) return send(ws, { t: 'error', text: 'Table introuvable.' });
        R = room; (R.voyeurs ||= new Set()).add(ws);
        return update(R);
      }
      if (m.mode === 'code' && !room) return send(ws, { t: 'error', text: 'Table introuvable. Vérifiez le code.' });
      if (m.mode === 'bots' || m.mode === 'create') { room = create(false); room.niveau = [0,1,2].includes(m.niveau) ? m.niveau : 1; }
      if (m.mode === 'quick') room = [...rooms.values()].find(x => x.public && x.phase === 'lobby' && x.seats.includes(null)) || create(true);
      if (i < 0) i = room.seats.indexOf(null);
      if (i < 0) return send(ws, { t: 'error', text: 'Cette table est complète.' });
      R = room; clearTimeout(R.trash);
      me = R.seats[i] = { ws, token, name: String(m.name || 'Joueur').slice(0, 16), pid: String(m.pid || '').slice(0, 40), av: String(m.av || '').slice(0, 8), titre: String(m.titre || '').slice(0, 30), cadre: /^#[0-9a-f]{3,8}$/i.test(m.cadre) ? m.cadre : '' };
      if (m.mode === 'bots') return start(R);
      if (m.mode === 'quick' && !R.auto) R.auto = setTimeout(() => start(R), 10000);
      if (R.public && !R.seats.includes(null) && R.phase === 'lobby') return start(R);
      return update(R);
    }
    if (!R) return;
    const s = R.seats.indexOf(me);
    if (s < 0) return;
    if (m.t === 'quit') {
      if (R.public && R.phase !== 'lobby') (R.faux ||= [])[s] = { name: me.name, av: me.av, titre: me.titre, cadre: '', points: 0, v: 0, n: 0 };
      R.seats[s] = null;
      if (R.seats.some(human)) update(R);
      else { [R.timer, R.botTimer, R.auto].forEach(clearTimeout); rooms.delete(R.code); }
      R = me = null;
      return;
    }
    if (m.t === 'chat') {
      if (PHRASES[m.i] && !(Date.now() - me.parle < 3000)) { me.parle = Date.now(); dire(R, s, PHRASES[m.i]); }
      return;
    }
    const host = s === R.seats.findIndex(human);
    if (m.t === 'start' && host && !(R.public && R.phase === 'lobby')) return start(R);
    if (m.t === 'swap' && R.phase === 'lobby') {
      for (let k = 1; k < 4; k++) if (!R.seats[(s + k) % 4]) { R.seats[(s + k) % 4] = me; R.seats[s] = null; break; }
    }
    else if (m.t === 'bid' && R.phase === 'bid' && R.turn === s) bid(R, s, m.color);
    else if (m.t === 'play' && R.phase === 'play' && R.turn === s) play(R, s, m.c);
    else return;
    update(R);
  });
  ws.on('close', () => {
    R?.voyeurs?.delete(ws);
    if (!R || !me || me.ws !== ws) return;
    me.ws = null;
    if (R.phase === 'lobby') R.seats[R.seats.indexOf(me)] = null;
    if (R.seats.some(human)) return update(R);
    R.trash = setTimeout(() => { [R.timer, R.botTimer, R.auto].forEach(clearTimeout); rooms.delete(R.code); }, 120000);
  });
});

web.listen(process.env.PORT || 3000, () => console.log('Belote sur http://localhost:' + (process.env.PORT || 3000)));
