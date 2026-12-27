const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');

const web = http.createServer((q, r) => {
  r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  fs.createReadStream(path.join(__dirname, 'index.html')).pipe(r);
});
const rooms = new Map();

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

function deal(R) {
  const d = [...Array(32).keys()];
  for (let i = 31; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [d[i], d[j]] = [d[j], d[i]]; }
  R.hands = [0,1,2,3].map(() => d.splice(0, 5));
  Object.assign(R, { up: d.pop(), deck: d, phase: 'bid', turn: (R.dealer + 1) % 4, passes: 0,
    trump: null, taker: null, last: null, trick: [], pts: [0,0], tricks: [0,0], belote: -1 });
}

const PHRASES = ['Bonjour !','Bien joué !','Merci partenaire','Désolé…','À toi de jouer','Oh là là !','Belle donne','Bonne partie !'];
const dire = (R, s, text) => R.seats.forEach(p => p && p.ws && send(p.ws, { t: 'chat', from: s, text }));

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
}

function play(R, s, c) {
  if (!legal(R, s).includes(c)) return;
  R.hands[s] = R.hands[s].filter(x => x !== c);
  R.trick.push({ p: s, c });
  if (R.trick.length < 4) { R.turn = (s + 1) % 4; return; }
  R.phase = 'pause'; R.turn = -1;
  R.timer = setTimeout(() => {
    const w = best(R).p, team = w % 2;
    R.pts[team] += R.trick.reduce((n, x) => n + points(x.c, R.trump), 0);
    R.tricks[team]++; R.last = { trick: R.trick.slice(), w }; R.trick = []; R.turn = w; R.phase = 'play';
    if (!R.hands[0].length) { R.pts[team] += 10; finish(R); }
    update(R);
  }, 2600);
}

function finish(R) {
  const a = R.taker % 2, d = 1 - a, bel = [0,1].map(t => R.belote === t ? 20 : 0);
  let gain = [0,1].map(t => R.pts[t] + bel[t]), text;
  const capot = R.tricks.indexOf(8);
  if (capot >= 0) { gain = bel.slice(); gain[capot] += 252; text = 'Capot !'; }
  else if (gain[a] <= gain[d]) { gain[d] = 162 + bel[d]; gain[a] = bel[a]; text = 'Contrat chuté'; }
  else text = 'Contrat réussi';
  R.score = R.score.map((v, t) => v + gain[t]);
  R.msg = text; R.gain = gain; R.turn = -1;
  const over = Math.max(...R.score) >= 500 && R.score[0] !== R.score[1];
  R.phase = over ? 'over' : 'end';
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
  const ok = legal(R, s), t = R.trump;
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
  const host = R.seats.findIndex(human);
  R.seats.forEach((p, i) => human(p) && send(p.ws, {
    t: 'state', code: R.code, you: i, host: i === host, phase: R.phase, turn: R.turn,
    names: R.seats.map((x, j) => x ? x.name + (x.ws ? '' : ' (bot)') : 'Bot ' + (j + 1)),
    free: R.seats.map(x => !x), hand: R.hands?.[i] || [], counts: R.hands?.map(h => h.length),
    up: R.up, first: R.passes < 4, trump: R.trump, taker: R.taker, trick: R.trick || [], last: R.last, pts: R.pts, tricks: R.tricks, dealer: R.dealer,
    score: R.score, gain: R.gain, msg: R.msg,
    legal: R.phase === 'play' && R.turn === i ? legal(R, i) : []
  }));
  clearTimeout(R.botTimer);
  if ((R.phase === 'bid' || R.phase === 'play') && !human(R.seats[R.turn]))
    R.botTimer = setTimeout(() => { bot(R); update(R); }, R.phase === 'bid' ? (R.passes ? 1700 : 3000) : 1400);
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
  clearTimeout(R.auto); R.score = [0,0]; R.msg = ''; deal(R); update(R);
}

new WebSocketServer({ server: web, maxPayload: 1024 }).on('connection', ws => {
  let R, me;
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m) return;
    if (m.t === 'join') {
      if (R) return;
      let room = rooms.get(String(m.code || '').toUpperCase());
      const token = String(m.token);
      let i = room ? room.seats.findIndex(p => p && p.token === token) : -1;
      if (m.mode === 'code' && !room) return send(ws, { t: 'error', text: 'Table introuvable. Vérifiez le code.' });
      if (m.mode === 'bots' || m.mode === 'create') room = create(false);
      if (m.mode === 'quick') room = [...rooms.values()].find(x => x.public && x.phase === 'lobby' && x.seats.includes(null)) || create(true);
      if (i < 0) i = room.seats.indexOf(null);
      if (i < 0) return send(ws, { t: 'error', text: 'Cette table est complète.' });
      R = room; clearTimeout(R.trash);
      me = R.seats[i] = { ws, token, name: String(m.name || 'Joueur').slice(0, 16) };
      if (m.mode === 'bots') return start(R);
      if (m.mode === 'quick' && !R.auto) R.auto = setTimeout(() => start(R), 20000);
      if (R.public && !R.seats.includes(null) && R.phase === 'lobby') return start(R);
      return update(R);
    }
    if (!R) return;
    const s = R.seats.indexOf(me);
    if (s < 0) return;
    if (m.t === 'chat') {
      if (PHRASES[m.i] && !(Date.now() - me.parle < 3000)) { me.parle = Date.now(); dire(R, s, PHRASES[m.i]); }
      return;
    }
    const host = s === R.seats.findIndex(human);
    if (m.t === 'start' && host) return start(R);
    if (m.t === 'swap' && R.phase === 'lobby') {
      for (let k = 1; k < 4; k++) if (!R.seats[(s + k) % 4]) { R.seats[(s + k) % 4] = me; R.seats[s] = null; break; }
    }
    else if (m.t === 'bid' && R.phase === 'bid' && R.turn === s) bid(R, s, m.color);
    else if (m.t === 'play' && R.phase === 'play' && R.turn === s) play(R, s, m.c);
    else return;
    update(R);
  });
  ws.on('close', () => {
    if (!R || !me || me.ws !== ws) return;
    me.ws = null;
    if (R.phase === 'lobby') R.seats[R.seats.indexOf(me)] = null;
    if (R.seats.some(human)) return update(R);
    R.trash = setTimeout(() => { [R.timer, R.botTimer, R.auto].forEach(clearTimeout); rooms.delete(R.code); }, 120000);
  });
});

web.listen(process.env.PORT || 3000, () => console.log('Belote sur http://localhost:' + (process.env.PORT || 3000)));
