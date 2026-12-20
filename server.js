// Serveur de Kdoub : sert la page et arbitre les parties. Lui seul connaît toutes les cartes ;
// chaque joueur ne reçoit que les siennes, donc personne ne peut tricher en regardant le code.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { WebSocketServer } = require('ws');
// si le dossier « public » a été déposé à plat sur GitHub, le jeu marche quand même
const PUB = fs.existsSync(path.join(__dirname, 'public', 'rules.js')) ? path.join(__dirname, 'public') : __dirname;
const Rules = require(path.join(PUB, 'rules.js')), Gben = require(path.join(PUB, 'gben.js'));

const PORT = process.env.PORT || 3000, FAST = +process.env.KDOUB_FAST || 1; // FAST : tests seulement
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mp3': 'audio/mpeg' };
const FILES = new Map(fs.readdirSync(PUB).filter(f => TYPES[path.extname(f)] && f !== 'server.js' && f !== 'test.js').map(f => ['/' + f, f]));
const server = http.createServer((q, r) => {
  const u = q.url.split('?')[0];
  if (/^\/(api\/)?(sante|health|healthz|healthcheck|ready|status|ping|up)\/?$/.test(u)) { r.writeHead(200); return r.end('ok'); }
  if (u === '/tables') { r.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); return r.end(JSON.stringify(openTables())); }
  const f = u === '/' ? 'index.html' : FILES.get(u);
  if (!f || !['GET', 'HEAD'].includes(q.method)) { r.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); return r.end('Introuvable'); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': /mp3$|three/.test(f) ? 'public, max-age=604800' : 'no-cache', 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' });
  q.method === 'HEAD' ? r.end() : fs.createReadStream(path.join(PUB, f)).pipe(r);
});

const BOTS = ['Moha', 'Bilal', 'Karim', 'Reda', 'Zak', 'Samir'], TURN_MS = 63000;
const rooms = new Map(), id = n => { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; return Array.from(crypto.randomBytes(n), b => A[b % A.length]).join(''); };
const clean = v => String(v || '').replace(/[\p{C}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14);
const put = (ws, m) => ws && ws.readyState === 1 && ws.send(JSON.stringify(m));
const freeChar = (room, want, self) => { const used = new Set(room.seats.filter(s => s !== self && !s.bot).map(s => s.char)); return Number.isInteger(want) && want >= 0 && want < 6 && !used.has(want) ? want : [0, 1, 2, 3, 4, 5].find(c => !used.has(c)); };
const seatsOf = room => room.seats.map(s => ({ name: s.name, char: s.char, kit: s.kit ?? null, bot: !!s.bot, off: !s.bot && !s.ws }));
const each = (room, fn) => room.seats.forEach((s, k) => s.ws && put(s.ws, fn(s, k)));
const humans = room => room.seats.filter(s => !s.bot);

// tables qu'on peut rejoindre depuis l'accueil : quelqu'un est connecté et il reste une place
function openTables() {
  return [...rooms.values()].filter(r => r.seats.some(s => s.ws) && (r.phase === 'play' ? r.seats.some((s, q) => s.bot && !r.g.out.includes(q)) : humans(r).length < 6)).slice(-8).reverse()
    .map(r => ({ code: r.code, names: humans(r).filter(s => s.ws).map(s => s.name), playing: r.phase === 'play' }));
}

const gbOn = room => room.game === 'gben' && humans(room).length <= 5, gN = room => Math.max(room.n >= 5 ? 5 : 4, humans(room).filter(s => s.ws).length); /* Jeben : 4 ou 5 places */
function lobby(room) { each(room, (s, k) => ({ t: 'lobby', code: room.code, n: gbOn(room) ? gN(room) : room.n, skip: !!room.skip, game: gbOn(room) ? 'gben' : 'kdoub', me: k, host: room.host === s.token, seats: seatsOf(room), playing: room.phase === 'play' })); }
function seatsChanged(room) { if (room.phase === 'play') each(room, (s, k) => ({ t: 'seats', n: room.g.n, me: k, seats: seatsOf(room) })); else lobby(room); }
function newHost(room) { const h = humans(room), was = room.host, own = h.find(s => s.token === room.owner && s.ws); if (own) room.host = own.token; else if (!h.some(s => s.token === room.host && s.ws)) { const s = h.find(s => s.ws); if (s) room.host = s.token; } if (was !== room.host && room.yt) each(room, s => ytMsg(room, s)); } // le créateur garde la main dès qu'il est là

function start(room) {
  room.seats = humans(room).filter(s => s.ws); while (room.seats.length < room.n) { const c = freeChar({ seats: room.seats.map(s => ({ ...s, bot: false })) }, -1); room.seats.push({ bot: true, char: c, name: BOTS[c] }); }
  const kits = [0, 1, 2, 3, 4, 5, 6]; for (let i = 6; i > 0; i--) { const j = crypto.randomInt(i + 1); [kits[i], kits[j]] = [kits[j], kits[i]]; } room.seats.forEach((s, i) => s.kit = kits[i]); // un maillot au hasard chacun, tous différents
  const deck = Array.from({ length: 40 }, (_, i) => i); for (let i = 39; i > 0; i--) { const j = crypto.randomInt(i + 1); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  if (gbOn(room)) return gStart(room);
  const n = room.n, first = room.next != null ? room.seats.findIndex(s => s.token === room.next) : -1, f = first >= 0 ? first : crypto.randomInt(n), hands = Array.from({ length: n }, () => []); deck.forEach((c, i) => hands[(f + i) % n].push(c));
  room.g = Rules.fresh(n, hands, f, room.skip); room.phase = 'play'; room.until = Date.now() + 4300 / FAST;
  const pre = room.g.hands.map(h => h.slice()), bury = pre.flatMap((h, k) => Rules.full(room.g, k).map(r => [k, r])); bury.forEach(([k, r]) => Rules.bury(room.g, k, r)); if (bury.length) room.until += (900 + bury.length * 1750) / FAST;
  each(room, (s, k) => ({ t: 'start', n, skip: room.g.skip, me: k, first: f, hand: pre[k], counts: pre.map(h => h.length), bury, seats: seatsOf(room) })); next(room);
}
function state(room, k) { const g = room.g; if (g.kind === 'gben') return put(room.seats[k].ws, { t: 'gstate', n: g.n, me: k, seats: seatsOf(room), hand: g.hands[k], counts: g.hands.map(h => h.length), pile: g.pile, deck: g.deck.length, turn: g.turn, fam: g.fam, debt: g.debt, skip: g.skip, out: g.out }); put(room.seats[k].ws, { t: 'state', n: g.n, skip: g.skip, me: k, seats: seatsOf(room), hand: g.hands[k], counts: g.hands.map(h => h.length), pile: g.pile.length, last: g.last && { k: g.last.k, n: g.last.ids.length }, rank: g.rank, turn: g.turn, big: g.big, claims: g.claims, out: g.out, dead: g.dead }); }

// musique de la table (liens YouTube) : le serveur tient la liste et l'heure, chaque page lit la vidéo au même endroit
const ytPos = y => y.pos + (y.play ? (Date.now() - y.at) / 1000 : 0), ytMsg = (room, s) => ({ t: 'yt', host: room.host === s.token, boss: (room.seats.find(x => x.token && x.token === room.host) || {}).name, list: room.yt.list.map(v => ({ id: v.id, by: v.by, bad: v.bad, done: v.done, mine: v.who === s.token })), i: room.yt.i, seq: room.yt.seq, play: room.yt.play, pos: ytPos(room.yt) });
function ytDo(room, seat, m) {
  const y = room.yt || (room.yt = { list: [], i: -1, seq: 0, play: false, pos: 0, at: 0 }), n = y.list.length;
  const go = i => { if (y.list[y.i]) y.list[y.i].done = true; y.i = i; y.seq++; y.pos = 0; y.at = Date.now(); y.play = i >= 0; };
  const step = d => { for (let q = 1; q <= y.list.length; q++) { const i = (y.i + d * q + y.list.length * q) % y.list.length; if (!y.list[i].bad) return go(i); } go(-1); };
  // tout le monde ajoute des liens ; le reste est réservé à celui qui a créé la table
  if (m.a !== 'add' && m.a !== 'end' && room.host !== seat.token && !(m.a === 'del' && y.list.some((v, i) => v.id === m.id && v.who === seat.token && i !== y.i))) return;
  if (m.a === 'add') { const ids = (Array.isArray(m.ids) ? m.ids : []).filter(x => typeof x === 'string' && /^[\w-]{11}$/.test(x) && !y.list.some(v => v.id === x)).slice(0, 40 - n); if (!ids.length) return; let p = y.i < 0 ? n : y.i + 1; while (y.list[p] && !y.list[p].done) p++; y.list.splice(p, 0, ...[...new Set(ids)].map(x => ({ id: x, by: seat.name, who: seat.token }))); if (y.i < 0) go(p); } // file d'attente : après ceux qui attendent, avant ceux déjà joués
  else if (m.a === 'go') { if (!Number.isInteger(m.i) || !y.list[m.i]) return; delete y.list[m.i].bad; go(m.i); }
  else if (m.a === 'del') { const i = y.list.findIndex(v => v.id === m.id); if (i < 0) return; y.list.splice(i, 1); if (i < y.i) y.i--; else if (i === y.i) { y.i = i - 1; y.list.length ? step(1) : go(-1); } }
  else if (m.a === 'next' || m.a === 'prev') { if (!n) return; step(m.a === 'next' ? 1 : -1); }
  else if (m.a === 'pause') { if (!y.play) return; y.pos = ytPos(y); y.play = false; }
  else if (m.a === 'play') { if (y.play || !n) return; if (y.i < 0) step(1); else { y.at = Date.now(); y.play = true; } }
  else if (m.a === 'seek') { if (m.seq !== y.seq || !(m.pos >= 0 && m.pos < 1e5)) return; y.pos = m.pos; y.at = Date.now(); }
  else if (m.a === 'end' || m.a === 'bad') { if (m.seq !== y.seq || y.i < 0) return; if (m.a === 'bad') y.list[y.i].bad = true; step(1); } // seule la première annonce compte
  else return;
  each(room, s => ytMsg(room, s));
}

// geste (machette ou cigarette) : une fois par minute et par siège, montré au reste de la table
function geste(room, k, g) { const s = room.seats[k], now = Date.now(); s.rest = s.rest || [0, 0, 0]; if (s.rest[g] > now) return; s.rest[g] = now + 58000; room.seats.forEach((x, q) => q !== k && put(x.ws, { t: 'geste', k, g })); }
const auto = (room, k, p, g) => { if (room.seats[k].bot && Math.random() < p) setTimeout(() => room.phase === 'play' && room.seats[k] && geste(room, k, g ?? (Math.random() < .15 ? 2 : +(Math.random() < .6))), 1200 / FAST); };
// ---- Jeben gere3 en ligne : même fichier de règles que la page (gben.js) ----
function gStart(room) {
  const n = Math.min(5, gN(room)); room.seats = humans(room).filter(s => s.ws); while (room.seats.length < n) { const c = freeChar({ seats: room.seats.map(s => ({ ...s, bot: false })) }, -1); room.seats.push({ bot: true, char: c, name: BOTS[c] }); }
  const kits = [0, 1, 2, 3, 4, 5, 6]; for (let i = 6; i > 0; i--) { const j = crypto.randomInt(i + 1); [kits[i], kits[j]] = [kits[j], kits[i]]; } room.seats.forEach((s, i) => s.kit = kits[i]);
  const deck = Array.from({ length: 40 }, (_, i) => i); for (let i = 39; i > 0; i--) { const j = crypto.randomInt(i + 1); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  const f = crypto.randomInt(n), g = room.g = Gben.fresh(deck, f, n); room.phase = 'play'; room.until = Date.now() + 4800 / FAST;
  each(room, (s, k) => ({ t: 'gstart', n, me: k, first: f, hand: g.hands[k], counts: g.hands.map(h => h.length), top: g.pile[0], deck: g.deck.length, seats: seatsOf(room) })); next(room);
}
function gPlay(room, k, id, fam) { const g = room.g; Gben.play(g, k, id, fam); room.until = Date.now() + 750 / FAST; each(room, () => ({ t: 'gplay', k, id, fam: g.fam })); if (g.over != null) each(room, () => ({ t: 'over', k: g.over })); next(room); }
function gDraw(room, k) { const g = room.g, got = Gben.draw(g, k); room.until = Date.now() + 1000 / FAST; each(room, (s, q) => ({ t: 'gdraw', k, n: got.length, ...(q === k ? { ids: got, hand: g.hands[k] } : {}) })); next(room); }
function gNext(room) {
  const g = room.g, s = room.seats[g.turn], attack = g.debt || g.skip, ms = s.bot ? (attack ? 1500 : 1100) + Math.random() * 1400 : s.ws ? (attack ? 4300 : TURN_MS) : 3000;
  room.timer = setTimeout(() => { const k = g.turn; if (!s.bot && attack) return gDraw(room, k); const c = Gben.choose(g, k); c ? gPlay(room, k, c.id, c.fam) : gDraw(room, k); }, Math.max(0, room.until - Date.now()) + ms / FAST);
}
// programme la suite : ordinateur, joueur absent, ou joueur présent trop lent
function next(room) {
  if (room.g && room.g.kind === 'gben') { clearTimeout(room.timer); if (room.phase !== 'play') return; if (room.g.over != null) { room.phase = 'over'; room.next = room.seats[room.g.over].token; return; } return gNext(room); }
  clearTimeout(room.timer); const g = room.g; if (room.phase !== 'play') return;
  if (g.over != null) { room.phase = 'over'; room.next = room.seats[g.over].token; return; }
  const s = room.seats[g.turn], ms = s.bot ? 1500 + Math.random() * 1500 : s.ws ? TURN_MS : 9000;
  room.timer = setTimeout(() => { const k = g.turn; if (g.last && Rules.doubt(g, k)) return accuse(room, k); const c = Rules.choose(g, k); cast(room, k, c.ids, c.rank); }, Math.max(0, room.until - Date.now()) + ms / FAST);
}
// sons de memes : tous les MP3 dont le nom commence par « meme » (on peut en ajouter sans rien changer d'autre)
const MEMES = fs.readdirSync(PUB).filter(f => /^meme.*\.mp3$/i.test(f)), memeOf = (room, kind, n) => Rules.meme(room.mst || (room.mst = {}), MEMES, Date.now(), kind, n);
function cast(room, k, ids, rank) {
  const g = room.g; auto(room, k, .07); Rules.play(g, k, ids, rank);
  if (g.over != null) each(room, () => ({ t: 'over', k: g.over })); else { const mm = !g.loud ? memeOf(room, 'cast', ids.length) : null; room.until = Date.now() + 700 / FAST; each(room, (s, q) => ({ t: 'cast', k, n: ids.length, rank: g.rank, ...(mm ? { meme: mm } : {}), ...(q === k ? { ids } : {}) })); }
  next(room);
}
function accuse(room, k) {
  const g = room.g, ids = g.last.ids.slice(), t = g.last.k, size = g.pile.length, caught = Rules.lied(g), { loser } = Rules.settle(g, k), mm = (caught && memeOf(room, 'tmens', ids.length)) || memeOf(room, 'pile', size), bury = []; auto(room, loser === k ? t : k, .3, 0); if (g.over == null) for (const r of Rules.full(g, loser)) if (g.over == null) { Rules.bury(g, loser, r); bury.push(r); } room.until = Date.now() + (5000 + ids.length * 120 + bury.length * 1800) / FAST;
  each(room, (s, q) => ({ t: 'accuse', k, ids, bury, hand: g.hands[q], ...(mm ? { meme: mm } : {}) })); next(room);
}
function bye(room, s, forever) {
  s.ws = null; if (room.phase === 'play') { if (forever) { Object.assign(s, { bot: true, token: null, name: BOTS[s.char] }); } newHost(room); seatsChanged(room); if (room.seats[room.g.turn] === s) next(room); }
  else { const drop = () => { if (s.ws || room.phase === 'play') return; room.seats = room.seats.filter(x => x !== s); newHost(room); lobby(room); }; newHost(room); if (forever) drop(); else { lobby(room); setTimeout(drop, 40000); } }
  if (!room.seats.some(x => x.ws)) { clearTimeout(room.end); room.end = setTimeout(() => { if (room.seats.some(x => x.ws)) return; clearTimeout(room.timer); rooms.delete(room.code); }, 10 * 60000); }
}

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 2048, verifyClient: ({ req }) => { const o = req.headers.origin; try { return !o || new URL(o).host === req.headers.host; } catch (_) { return false; } } });
wss.on('connection', ws => {
  if (wss.clients.size > 600) return ws.close(); let room = null, seat = null, budget = 30; ws.alive = true; ws.on('pong', () => ws.alive = true); ws.on('error', () => { }); const refill = setInterval(() => budget = Math.min(30, budget + 6), 1000);
  const sit = (r, s) => { if (s.ws && s.ws !== ws) { const old = s.ws; s.ws = null; put(old, { t: 'moved' }); old.close(); } room = r; seat = s; s.ws = ws; clearTimeout(r.end); newHost(r); put(ws, { t: 'in', code: r.code, token: s.token, char: s.char }); if (r.yt) put(ws, ytMsg(r, s)); };
  ws.on('message', raw => {
    if (--budget < 0) return; let m; try { m = JSON.parse(raw); } catch (_) { return; } if (!m || typeof m !== 'object') return;
    if (m.t === 'ping') return put(ws, { t: 'pong' });
    if (!seat) {
      const name = clean(m.name);
      if (m.t === 'create') { if (!name) return put(ws, { t: 'err', why: 'nom' }); if (rooms.size > 400) return put(ws, { t: 'err', why: 'serveur' }); let code; do code = id(5); while (rooms.has(code)); const r = { code, n: 4, seats: [], phase: 'lobby', until: 0 }; rooms.set(code, r); const s = { token: id(20), name, char: freeChar(r, m.char) }; r.seats.push(s); r.host = r.owner = s.token; sit(r, s); return lobby(r); }
      if (m.t !== 'join') return; const r = rooms.get(String(m.code || '').toUpperCase()); if (!r) return put(ws, { t: 'err', why: 'table' });
      const back = m.token && r.seats.find(s => !s.bot && s.token === m.token);
      if (back && !(back.ws && m.fresh)) { sit(r, back); if (r.phase === 'play') { seatsChanged(r); state(r, r.seats.indexOf(back)); if (r.seats[r.g.turn] === back) next(r); } else lobby(r); return; }
      if (m.back) return put(ws, { t: 'err', why: 'table' }); if (!name) return put(ws, { t: 'err', why: 'nom' });
      if (r.phase === 'play') { const s = r.seats.find((s, q) => s.bot && !r.g.out.includes(q)); if (!s) return put(ws, { t: 'err', why: 'pleine' }); const c = freeChar(r, m.char); const other = r.seats.find(x => x.bot && x !== s && x.char === c); if (other) { other.char = s.char; other.name = BOTS[other.char]; } Object.assign(s, { bot: false, token: id(20), name, char: c }); sit(r, s); seatsChanged(r); state(r, r.seats.indexOf(s)); if (r.seats[r.g.turn] === s) next(r); return; }
      if (r.phase === 'over') r.seats = humans(r); if (r.seats.length >= 6) return put(ws, { t: 'err', why: 'pleine' }); const s = { token: id(20), name, char: freeChar(r, m.char) }; r.seats.push(s); r.n = Math.max(r.n, r.seats.length); sit(r, s); return lobby(r);
    }
    const k = room.seats.indexOf(seat), g = room.g; if (k < 0) return;
    if (m.t === 'leave') { const r = room, s = seat; room = seat = null; return bye(r, s, true); }
    if (m.t === 'yt') return ytDo(room, seat, m);
    if (m.t === 'lobby') return room.phase !== 'play' && put(ws, { t: 'lobby', code: room.code, n: gbOn(room) ? gN(room) : room.n, skip: !!room.skip, game: gbOn(room) ? 'gben' : 'kdoub', me: k, host: room.host === seat.token, seats: seatsOf(room), playing: false });
    if (m.t === 'size' && room.host === seat.token && room.phase !== 'play' && [4, 5, 6].includes(m.n)) { if (m.n >= humans(room).length) room.n = m.n; return lobby(room); }
    if (m.t === 'mode' && room.host === seat.token && room.phase !== 'play') { if (m.game === 'gben') room.game = 'gben'; else { room.game = 'kdoub'; room.skip = m.skip === true; } return lobby(room); }
    if (m.t === 'start' && room.host === seat.token && room.phase !== 'play') return start(room);
    if (m.t === 'sync') { if (room.phase === 'play' && room.g) state(room, k); return; }
    if (m.t === 'boire') { const now = Date.now(); if (room.phase === 'play' && (seat.sip || 0) < now) { seat.sip = now + 2500; room.seats.forEach((x, q) => q !== k && put(x.ws, { t: 'boire', k })); } return; }
    if (m.t === 'biere') { const now = Date.now(); if (room.phase === 'play' && (seat.beer || 0) < now) { seat.beer = now + 19000; room.seats.forEach((x, q) => q !== k && put(x.ws, { t: 'biere', k })); } return; }
    if (m.t === 'geste') { if (room.phase === 'play' && [0, 1, 2].includes(m.g)) geste(room, k, m.g); return; }
    if (m.t === 'gplay' || m.t === 'gdraw') {
      const go = () => { if (!seat || room.phase !== 'play' || room.g !== g || !g || g.kind !== 'gben' || g.turn !== k || g.over != null) return put(ws, { t: 'nope' }); if (m.t === 'gdraw') return gDraw(room, k); if (!Number.isInteger(m.id) || !g.hands[k].includes(m.id) || !Gben.ok(g, m.id)) return put(ws, { t: 'nope' }); gPlay(room, k, m.id, Number.isInteger(m.fam) ? m.fam : -1); };
      const wait = room.until - Date.now(); return wait > 0 ? setTimeout(go, wait) : go();
    }
    if (g && g.kind === 'gben') return;
    if (m.t !== 'cast' && m.t !== 'accuse') return;
    const go = () => {
      if (room !== (seat && room) || !seat || room.phase !== 'play' || room.g !== g || g.turn !== k || g.over != null) return put(ws, { t: 'nope' });
      if (m.t === 'accuse') return g.last ? accuse(room, k) : put(ws, { t: 'nope' });
      const ids = m.ids, ok = Array.isArray(ids) && ids.length >= 1 && ids.length <= Rules.MAX && new Set(ids).size === ids.length && ids.every(i => g.hands[k].includes(i)) && (g.rank != null || (Number.isInteger(m.rank) && m.rank >= 0 && m.rank < 10 && !g.dead.includes(m.rank)));
      ok ? cast(room, k, ids, m.rank) : put(ws, { t: 'nope' });
    }; const wait = room.until - Date.now(); wait > 0 ? setTimeout(go, wait) : go();
  });
  ws.on('close', () => { clearInterval(refill); if (seat && seat.ws === ws) bye(room, seat, false); });
});
setInterval(() => wss.clients.forEach(ws => { if (!ws.alive) return ws.terminate(); ws.alive = false; ws.ping(); }), 25000);
server.listen(PORT, () => console.log('Kdoub sur le port ' + server.address().port));
