{
  const $ = id => document.getElementById(id), still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = (x, y, z, o = 'XYZ') => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, o));
  const CW = .64, CH = CW * 368 / 200;
  // ---- état : G = partie (règles dans rules.js), S = affichage ----
  const NAMES = [['as', 'as'], ['deux', 'deux'], ['trois', 'trois'], ['quatre', 'quatre'], ['cinq', 'cinq'], ['six', 'six'], ['sept', 'sept'], ['valet', 'valets'], ['cavalier', 'cavaliers'], ['roi', 'rois']];
  const NUM = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12], claim = (n, r) => `${n} × ${NUM[r]}`; // les cartes se disent par leur chiffre
  const S = { n: 4, byRank: true, gallery: false, zoom: null, ready: false, busy: true, started: false, sel: [], want: null, reveal: null, say: {}, msg: '', first: 0, net: false, wait: false, hold: false, me: 0, skip: false, game: (() => { try { return localStorage.getItem('kdoub-jeu') === 'gben' ? 'gben' : 'kdoub'; } catch (_) { return 'kdoub'; } })(), pend: null, tok: 0, dl: 0, mode: (() => { try { return localStorage.getItem('kdoub-mode') === '1'; } catch (_) { return false; } })() };
  const esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  let G = null, renderer, W3, seats = [], cards = [], hover = null, run = 0, clock = 0, last = 0;

  // ---- cartes 3D ----
  function roundRect(w, h, r) { const s = new THREE.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; }
  function tex(v) { const t = new THREE.CanvasTexture(v); t.encoding = THREE.sRGBEncoding; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t; }
  async function buildCards(onStep) {
    const sh = roundRect(CW, CH, .035), T = .009, front = new THREE.ShapeGeometry(sh, 6), uv = front.attributes.uv, p = front.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / CW + .5, p.getY(i) / CH + .5);
    const body = new THREE.ExtrudeGeometry(sh, { depth: T * .8, bevelEnabled: false, curveSegments: 4 }); body.translate(0, 0, -T * .4);
    const bt = tex(Cards.back(2)), bm = new THREE.MeshStandardMaterial({ map: bt, roughness: .55, emissive: '#fff', emissiveMap: bt, emissiveIntensity: .12 }), em = new THREE.MeshStandardMaterial({ color: '#f3ecd8', roughness: .8 });
    for (let j = 0; j < Cards.decoys; j++) { const t = tex(Cards.decoy(j, 1.8)); fakes.push(new THREE.MeshStandardMaterial({ map: t, roughness: .55, emissive: '#fff', emissiveMap: t, emissiveIntensity: .16, color: '#cfcfcf' })); }
    let k = 0;
    for (let s = 0; s < 4; s++) for (const r of Cards.RANKS) {
      const t = tex(Cards.draw(s, r, 2.5)), g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ map: t, roughness: .55, emissive: '#fff', emissiveMap: t, emissiveIntensity: .55, color: '#d6d6d6' });
      const a = new THREE.Mesh(front, m), b = new THREE.Mesh(front, bm), e = new THREE.Mesh(body, em); a.position.z = T / 2; b.position.z = -T / 2; b.rotation.y = Math.PI; e.castShadow = true; a.receiveShadow = b.receiveShadow = true; g.add(a, b, e);
      const c = { id: k, s, r, g, m, face: a, hide: -1, tw: null }; a.userData.card = b.userData.card = c; cards.push(c); W3.scene.add(g);
      if (++k % 4 === 0) { onStep(k); await new Promise(f => setTimeout(f)); }
    }
  }
  // face cachée : la vraie image n'est posée que sur vos cartes et sur celles qu'on retourne. Ailleurs, un dessin au hasard
  // de la place (pas de la carte), donc tourner la caméra n'apprend rien.
  const fakes = []; function mask(c, j, now) { c.hide = j; if (now || j < 0) c.face.material = j < 0 ? c.m : fakes[j % fakes.length]; }
  // place une carte : parent (scène ou caméra), position, rotation, échelle ; animation avec petit arc
  function go(c, o) {
    if (c.g.parent !== o.parent) { c.g.updateWorldMatrix(true, false); o.parent.updateWorldMatrix(true, false); o.parent.attach(c.g); }
    const key = [o.parent.uuid, ...o.p.toArray(), ...o.q.toArray(), o.s].map(x => x.toFixed ? x.toFixed(4) : x).join();
    if (c.key === key) { if (c.hide >= 0 && !c.tw) mask(c, c.hide, true); return; } c.key = key;
    c.tw = { p0: c.g.position.clone(), q0: c.g.quaternion.clone(), s0: c.g.scale.x, p1: o.p, q1: o.q, s1: o.s || 1, t: -(o.delay || 0), d: still ? .01 : (o.d || .28), arc: o.arc || 0, snd: o.snd };
  }
  const view = () => { const c = W3.camera, h = Math.tan(c.fov * Math.PI / 360); return { h, w: h * c.aspect }; };
  function handDims(n, big = S.big) { // rangées si la main est grosse
    const D = 3, { h, w } = view(), pw = 2 * w * D * .95, s0 = innerWidth < 760 && !big ? Math.min(.6 * h / .455, pw * .33 / CW) : Math.min((big ? .72 : .48) * h / .455, pw * (big ? .36 : .28) / CW), minStep = 27 / innerWidth * 2 * w * D; let s = s0, rows = 1, per = n;
    for (rows = 1; rows < 5; rows++) { s = s0 * (1 - (rows - 1) * .13); per = Math.ceil(n / rows); if (CW * s + (per - 1) * minStep <= pw) break; }
    const step = Math.min((big ? .56 : .5) * s, (pw - CW * s) / Math.max(1, per - 1)), low = big ? .5 : .46;
    return { D, h, s, w: ((per - 1) * step + CW * s) / (2 * w * D) * innerWidth, rows, per, step, low, top: (CH * s * (low + .5) + (rows - 1) * CH * s * .34) / (2 * h * D) * innerHeight };
  }
  function handSlot(i, n) { // éventail devant la caméra
    const d = handDims(n), row = Math.floor(i / d.per), cnt = Math.min(d.per, n - row * d.per), u = i - row * d.per - (cnt - 1) / 2, a = -u * Math.min(.05, .42 / cnt), back = d.rows - 1 - row, id = G.hands[0][i], up = S.sel.includes(id) || S.pend === id ? 1 : hover && hover.id === id ? .35 : 0;
    return { parent: W3.camera, p: V(u * d.step, -d.h * d.D + CH * d.s * (d.low + back * .34 + up * .2) - Math.abs(u * a) * d.step * .5, -d.D + i * .011 + (hover && hover.id === id ? .14 : up * .004)), q: Q(-.06, 0, a), s: d.s * (hover && hover.id === id ? (S.big ? 1.07 : 1.15) : 1) };
  }
  function seatSlot(k, i, n) {
    const s = seats[k], f = V(Math.sin(s.ry), 0, Math.cos(s.ry)), r = V(Math.cos(s.ry), 0, -Math.sin(s.ry)), u = i - (n - 1) / 2, sp = Math.min(.1, .72 / n), a = u * Math.min(.13, .95 / n);
    const p = s.pos.clone().addScaledVector(f, 1.22 - i * .01).addScaledVector(r, u * sp).add(V(0, .63 - u * u * .004, 0));
    return { parent: W3.scene, p, q: new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), s.ry + Math.PI).multiply(Q(-.18, 0, 0)).multiply(Q(0, 0, a)), s: .42 };
  }
  // Jeben gere3 : base face visible au centre, pioche à côté
  const gb = () => !!(G && G.kind === 'gben');
  function gPileSlot(id, i, n) { const a = (id * 37 % 13) / 13 - .5; return { parent: W3.scene, p: V(-.12 + a * .14 * (i < n - 1), .012 + i * .006, -.3 + (id * 17 % 7) / 7 * .1 * (i < n - 1)), q: Q(-Math.PI / 2, 0, Math.PI + a * (i < n - 1 ? 1.4 : .3)), s: .86, arc: .5, d: .4 }; }
  function deckSlot(i) { return { parent: W3.scene, p: V(.95, .012 + i * .0095, -.45), q: Q(Math.PI / 2, 0, .5), s: .8, d: .35 }; }
  function pileSlot(id, i) { const a = id * 2.4 + i, r = .1 + (id * 37 % 11) / 11 * .42; return { parent: W3.scene, p: V(Math.cos(a) * r, .012 + i * .0105, -.5 + Math.sin(a) * r * .7), q: Q(Math.PI / 2, 0, id * 1.7 % 6.28), s: .86, arc: .6, d: .42 }; }
  // cimetière : un petit tas de 4 par valeur morte, rangés sur la planche
  function deadSlot(r, i) { const n = G.dead.indexOf(r), b = W3.grave, o = V((n % 5 - 2) * .232 + (i - 1.5) * .012, .062 + i * .006, (Math.floor(n / 5) - .5) * .36 - .035 + (i - 1.5) * .01).applyAxisAngle(V(0, 1, 0), b.ry); return { parent: W3.scene, p: V(b.x + o.x, o.y, b.z + o.z), q: new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), b.ry + (i - 1.5) * .05).multiply(Q(-Math.PI / 2, 0, 0)), s: .3, arc: .8, d: .6, delay: i * .09 }; }
  function revealSlot(i, n) { const { w, h } = view(), f = Math.min(1.15, w / h * 1.5); return { parent: W3.scene, p: V((i - (n - 1) / 2) * .7 * f, .95, .35 + i * .003), q: Q(-.62, 0, 0), s: f, arc: .2, d: .4, delay: i * .12 }; }
  function gallerySlot(i) {
    const D = 4, { h, w } = view(), wide = w > h * 1.05, cols = wide ? 10 : 5, rows = 40 / cols, top = ($('hd').offsetHeight + 14) / innerHeight * 2 * h * D, bot = 40 / innerHeight * 2 * h * D, aw = w * D * 2 * .95, ah = h * D * 2 - top - bot;
    const s = Math.min(aw / (cols * CW * 1.09), ah / (rows * CH * 1.06)), c = i % cols, r = Math.floor(i / cols);
    if (S.zoom === i) { const z = Math.min(h * 3 * 1.5 / CH, w * 3 * 1.8 / CW); return { parent: W3.camera, p: V(0, -(top - bot) / 2 * .75, -3), q: Q(0, 0, 0), s: z, d: .3 }; }
    return { parent: W3.camera, p: V((c - (cols - 1) / 2) * CW * 1.09 * s, -((top - bot) / 2) + ((rows - 1) / 2 - r) * CH * 1.06 * s, -D), q: Q(0, 0, 0), s: s * (hover && hover.id === i ? 1.06 : 1), d: .35 };
  }
  function layout(extra = {}) {
    dock(); if (S.gallery) return cards.forEach((c, i) => { mask(c, -1); go(c, { ...gallerySlot(i), delay: extra.stagger ? i * .012 : 0 }); });
    if (!G) return; G.hands.forEach((h, k) => h.forEach((id, i) => { mask(cards[id], k ? k * 2 + i : -1); go(cards[id], { ...(k ? seatSlot(k, i, h.length) : handSlot(i, h.length)), ...extra }); }));
    (G.dead || []).forEach(r => [0, 1, 2, 3].forEach(i => { const c = cards[r + i * 10]; mask(c, -1); go(c, { ...deadSlot(r, i), ...(extra.d && extra.d < .1 ? extra : {}) }); }));
    if (gb()) { G.deck.forEach((id, i) => { mask(cards[id], i); go(cards[id], { ...deckSlot(i), ...extra }); }); const tp = Gben.top(G), big = (hover && hover.id === tp) || S.bz; G.pile.forEach((id, i) => { mask(cards[id], -1); go(cards[id], id === tp && big ? { parent: W3.camera, p: V(0, .12, -3), q: Q(0, 0, 0), s: view().h * 3 * .62 / CH, d: .2 } : { ...gPileSlot(id, i, G.pile.length), ...extra }); }); return labels(); }
    G.pile.forEach((id, i) => { const j = S.reveal ? S.reveal.indexOf(id) : -1; mask(cards[id], j >= 0 ? -1 : i); go(cards[id], { ...(j >= 0 ? revealSlot(j, S.reveal.length) : pileSlot(id, i)), ...extra }); }); labels();
  }
  const sortHand = () => G.hands[0].sort((a, b) => S.byRank ? a % 10 - b % 10 || a - b : a - b);
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // minuterie de la partie : annulée par une nouvelle partie, en attente pendant « 40 cartes » ou les règles
  function after(ms, fn) { const id = run; (function go() { setTimeout(() => { if (id !== run) return; if (!S.net && (S.gallery || !$('rules').hidden)) { ms = 350; return go(); } fn(); }, still ? ms * .7 : ms); })(); }
  function stack(deck = shuffle(cards.map(c => c.id))) { deck.forEach((id, i) => { const c = cards[id]; c.key = null; c.tw = null; mask(c, i, true); W3.scene.attach(c.g); c.g.scale.setScalar(.8); c.g.position.set(0, .012 + (39 - i) * .0095, 0); c.g.quaternion.copy(Q(Math.PI / 2, 0, .06 + (i % 3) * .015)); }); return deck; }
  // ---- distribution : toutes les cartes, une par une ----
  // given (en ligne) : mains déjà décidées par le serveur
  function deal(given) {
    if (S.game === 'gben' && !S.net && !given) return gDeal();
    if (!given || !given.hands) given = null; if (!given) W3.shuffleKits(); run++; Object.assign(S, { gallery: false, zoom: null, sel: [], want: null, reveal: null, say: {}, busy: true, started: true, msg: 'Distribution…' }); hover = null; S.wait = S.hold = false; $('end').hidden = true; $('rules').hidden = true;
    const deck = given ? given.order : stack(), hands = Array.from({ length: S.n }, () => []); if (given) stack(deck);
    const plan = deck.map((id, i) => { const k = given ? given.hands.findIndex(h => h.includes(id)) : (i + 1) % S.n; hands[k].push(id); return { id, k, i, j: hands[k].length - 1 }; });
    G = Rules.fresh(S.n, hands, S.first % S.n, S.net ? S.skip : S.mode); const count = S.shown = Array(S.n).fill(0), per = .06; ui();
    plan.forEach(({ id, k, i, j }) => mask(cards[id], k ? k * 2 + j : -1, true)); plan.forEach(({ id, k, i, j }) => go(cards[id], { ...(k ? seatSlot(k, j, hands[k].length) : handSlot(j, hands[k].length)), delay: still ? 0 : .3 + i * per, d: .4, arc: k ? .7 : 0, snd: () => { count[k]++; labels(); Music.flick(); } }));
    const id = run; setTimeout(() => { if (id !== run) return; S.shown = null; sortHand(); layout(); const list = given ? given.bury : G.hands.flatMap((h, k) => Rules.full(G, k).map(r => [k, r])); after(list.length ? 900 : 350, () => burials(list, turn)); }, still ? 80 : (.3 + 40 * per + .5) * 1000);
  }

  // les 4 cartes d'une valeur quittent la main, l'une après l'autre, pour le cimetière
  function burials(list, done) {
    if (!list || !list.length || G.over != null) { S.busy = false; return done(); } S.busy = true; const [k, r] = list[0];
    if (S.net) own(k, [r, r + 10, r + 20, r + 30]); Rules.bury(G, k, r); S.sel = []; S.say = { [k]: { t: `4 × ${NUM[r]} à ME9BARA`, dead: 1 } }; S.talk = k; S.msg = `${poss(k, 'met', 'mettez')} les 4 « ${NUM[r]} » à ME9BARA`; Music.hit(); layout(); ui();
    after(1700, () => { S.say = {}; S.talk = null; burials(list.slice(1), done); });
  }
  const own = (k, ids) => { const H = G.hands[k], miss = ids.filter(id => !H.includes(id)), spare = H.filter(id => !ids.includes(id)); miss.forEach((id, i) => spare[i] != null && swap(spare[i], id)); };

  // ---- gestes : un bouton et une touche chacun, une fois par minute. En ligne, toute la table les voit ----
  const REST = 60, ready = {}; let machAt = 0; // machAt : dernier son de machette, pour ne jamais en superposer deux // ready[siège:geste] = moment où il redevient possible
  function gesture(k, g, force) { if (!S.started || !G || !S.ready) return false; const key = k + ':' + g, now = Date.now(); if (!force && (ready[key] || 0) > now) return false; if (!still && !W3.act(k ? seats[k].body : null, g, { char: S.char || 0, kit: (S.net ? S.kit : seats[0].kit) || 0, snd: Music.fx })) return false; ready[key] = now + REST * 1000; if (g === 0 && now - machAt > 6000) { machAt = now; setTimeout(() => Music.meme('machette.mp3'), 300); } return true; } // la machette a son propre son
  function myGesture(g) { if (S.gallery || !gesture(0, g)) return; if (S.net) Net.send({ t: 'geste', g }); restUI(); }
  const botGesture = (k, p, g) => { if (!S.net && k && Math.random() < p) gesture(k, g == null ? (Math.random() < .15 ? 2 : +(Math.random() < .6)) : g); };
  function restUI() { ['ges0', 'ges1', 'ges2'].forEach((id, g) => { const left = Math.max(0, ((ready['0:' + g] || 0) - Date.now()) / 1000), b = $(id); b.disabled = left > 0; b.style.setProperty('--r', left / REST); b.lastElementChild.textContent = left > 0 ? Math.ceil(left) : b.dataset.k; }); }

  // ---- déroulement ----
  const who = k => k ? seats[k].name : 'Vous', poss = (k, a, b) => k ? `${who(k)} ${a}` : `Vous ${b}`;
  function turn() {
    S.hold = false; tickTimer();
    if (G.over != null) return finish(); const k = G.turn;
    if (!k) { if (!G.last) S.msg = 'À vous d’ouvrir : choisissez vos cartes et ce que vous annoncez'; else S.msg = `${who(G.last.k)} annonce ${claim(G.last.ids.length, G.rank)}. Vous le croyez ?`; return ui(); }
    ui(); if (S.net) return; after((1300 + Math.random() * 1300) * (G.out.includes(0) ? .5 : 1), () => { if (G.last && Rules.doubt(G, k)) return accuse(k); const c = Rules.choose(G, k); cast(k, c.ids, c.rank); });
  }
  // en solo, la page tire elle-même les sons, avec les mêmes règles que le serveur
  const MEMES = window.MEMES || ['meme-1.mp3', 'meme-2.mp3', 'meme-3.mp3', 'meme-4.mp3'], mst = {}, memeOf = (kind, n) => Rules.meme(mst, MEMES, performance.now(), kind, n);
  function cast(k, ids, rank, mm) {
    if (S.busy) return; S.hold = true; const was = G.out.length; Rules.play(G, k, ids, rank); if (G.out.length > was) left(was); if (G.over != null) return finish();
    if (Object.keys(G.claims).length === 1) S.say = {}; S.say[k] = { t: claim(ids.length, G.rank) }; S.talk = k; S.msg = `${poss(k, 'jette', 'jetez')} ${claim(ids.length, G.rank)}`; if (!k) { S.sel = []; S.want = null; S.wait = false; } hover = null;
    Music.flick(); if (G.loud) Music.three(); else { const f = S.net ? mm : memeOf('cast', ids.length); if (f) setTimeout(() => Music.meme(f), 350); } botGesture(k, .07); layout(); ui(); after(k ? 500 : 700, turn);
  }
  function accuse(k) {
    if (S.busy || !G.last) return; S.busy = true; S.wait = false; tickTimer(); const t = G.last.k, n = G.last.ids.length, r = G.rank; S.say[k] = { t: 'TMENS !', hot: 1 }; S.talk = k; S.sel = []; hover = null; S.msg = `${poss(k, 'dit', 'dites')} « tmens » à ${t ? who(t) : 'vous'}`.replace('à vous', 'contre vous'); Music.hit(); ui(); labels();
    after(900, () => { S.reveal = G.last.ids.slice(); layout(); after(900 + n * 120, () => {
      const size = G.pile.length, lie = Rules.lied(G); Music.hit(); { const f = S.net ? S.meme : (lie && memeOf('tmens', n)) || memeOf('pile', size); if (f) setTimeout(() => Music.meme(f), 250); } S.msg = (lie ? poss(t, 'a menti', 'avez menti') : poss(t, 'disait vrai', 'disiez vrai')) + ` : ${lie ? (t ? 'il' : 'vous') : k ? who(k) : 'vous'} ${(lie ? t : k) ? 'ramasse' : 'ramassez'} ${size} carte${size > 1 ? 's' : ''}`; S.say[t] = { t: lie ? 'Menteur !' : 'C’était vrai', hot: lie, vrai: !lie }; S.talk = t; botGesture(lie ? k : t, .3, 0); ui();
      after(2300, () => { const was = G.out.length, { loser } = Rules.settle(G, k); let list = []; if (S.net) { list = S.bury.map(r => [loser, r]); fixHand(loser ? S.after : S.after.concat(S.bury.flatMap(r => [r, r + 10, r + 20, r + 30]))); } else list = Rules.full(G, loser).map(r => [loser, r]);
        S.reveal = null; S.say = {}; S.talk = null; sortHand(); layout({ arc: .4, d: .6 }); if (G.out.length > was) left(was); ui(); after(list.length ? 1000 : 900, () => burials(list, turn)); }); }); });
  }
  // ---- Jeben gere3 (solo) ----
  const gWord = id => Gben.name(id);
  function gDeal(given) {
    run++; if (!given && S.n > 5) { S.n = 5; seats = W3.setPlayers(5); } Object.assign(S, { gallery: false, zoom: null, sel: [], want: null, reveal: null, say: {}, busy: true, started: true, pend: null, msg: 'Distribution…' }); hover = null; S.wait = S.hold = false; $('end').hidden = true; $('rules').hidden = true;
    const deck = stack(), first = given ? given.first : Math.floor(Math.random() * S.n); G = given ? given.G : Gben.fresh(deck.slice().reverse(), first, S.n); if (given) stack([...G.deck, ...G.hands.flat(), ...G.pile]); const count = S.shown = Array(S.n).fill(0); ui();
    // le paquet est posé au centre : on le déplace sur la pioche, puis 5 cartes chacun et une sur la base
    const plan = []; G.hands.forEach((h, k) => h.forEach((id, j) => plan.push({ id, k, j }))); plan.sort((a, b) => a.j - b.j || (a.k - first + 3) % 4 - (b.k - first + 3) % 4);
    G.deck.forEach((id, i) => go(cards[id], { ...deckSlot(i), delay: 0, d: .5 })); plan.forEach(({ id, k, j }, i) => { mask(cards[id], k ? k * 2 + j : -1, true); go(cards[id], { ...(k ? seatSlot(k, j, 5) : handSlot(j, 5)), delay: still ? 0 : .6 + i * .09, d: .4, arc: k ? .7 : 0, snd: () => { count[k]++; labels(); Music.flick(); } }); });
    const t = G.pile[0]; mask(cards[t], -1, true); go(cards[t], { ...gPileSlot(t, 0, 1), delay: still ? 0 : .6 + plan.length * .09 + .2 });
    const id = run; setTimeout(() => { if (id !== run) return; S.shown = null; S.busy = false; sortHand(); layout(); S.msg = `Sur la base : ${gWord(t)}. ${first ? who(first) + ' commence' : 'Vous commencez'}`; ui(); after(1300, gTurn); }, still ? 80 : (.6 + plan.length * .09 + .9) * 1000);
  }
  function gTurn() {
    S.hold = false; if (G.over != null) return finish(); const k = G.turn;
    const tok = ++S.tok, attack = G.debt || G.skip;
    if (!k) {
      S.msg = G.debt ? `${G.debt} cartes pour vous` : G.skip ? 'On vous fait passer votre tour' : Gben.legal(G, 0).length ? 'À vous' : 'Rien à jouer : piochez une carte';
      // après un 2 ou un as : quelques secondes pour répondre, sinon on subit
      if (attack) { S.dl = Date.now() + 4000; if (!S.net) after(4000, () => S.tok === tok && mine() && gDraw(0)); }
      layout({ d: .2 }); return ui();
    }
    ui(); if (S.net) return; after(attack ? 1500 + Math.random() * 1500 : 1100 + Math.random() * 1100, () => { const c = Gben.choose(G, k); c ? gPlay(k, c.id, c.fam) : gDraw(k); });
  }
  function gPlay(k, id, choice) {
    if (S.busy && k) return; S.tok++; S.dl = 0; S.wait = false; S.hold = true; const was = G.out.length, ev = Gben.play(G, k, id, choice), v = Gben.val(id); S.pend = null; hover = null;
    let t = gWord(id); if (v === 6) t += ` → ${Gben.FAM[G.fam]}`; S.say = { [k]: { t, hot: v === 0 || v === 1 } }; S.talk = k;
    S.msg = `${poss(k, 'joue', 'jouez')} ${gWord(id)}` + (v === 6 ? ` : on joue ${Gben.FAM[G.fam]}` : ev.skip != null ? ` : ${ev.skip ? who(ev.skip) + ' doit passer son tour' : 'vous devez passer votre tour'}` : ev.debt ? ` : ${ev.debt} cartes pour ${G.turn ? who(G.turn) : 'vous'}` : '');
    if (ev.mixed) S.msg += '. La base est remélangée dans la pioche'; Music.flick(); if (v === 0 || v === 1) Music.hit(); botGesture(k, .05);
    if (G.out.length > was) left(was); sortHand(); layout(); ui(); if (G.over != null) return after(900, finish); after(k ? 700 : 600, gTurn);
  }
  function gDraw(k, real, hand) {
    S.tok++; S.dl = 0; S.wait = false; S.hold = true; const mixed = G.mixed, got = Gben.draw(G, k); if (real) { const want = real.filter(r => !G.hands[0].includes(r)), bad = got.filter(x => !real.includes(x)); want.forEach((r, i) => bad[i] != null && swap(bad[i], r)); got.splice(0, got.length, ...real); if (hand) fixHand(hand); } /* les vraies cartes piochées remplacent celles tirées au hasard, sans en perdre une */ S.say = { [k]: { t: got.length ? `Pioche ${got.length}` : 'Passe' } }; S.talk = k; S.msg = `${poss(k, got.length > 1 ? `pioche ${got.length} cartes` : got.length ? 'pioche' : 'passe', got.length > 1 ? `piochez ${got.length} cartes` : got.length ? 'piochez' : 'passez')}`;
    if (!k && got.length) S.msg += ' : ' + got.map(gWord).join(', '); if (G.mixed !== mixed) S.msg += '. La base est remélangée dans la pioche'; Music.flick(); sortHand(); layout({ arc: .3, d: .45 }); ui(); after(k ? 800 : 1000, gTurn);
  }
  // en solo on joue tout de suite ; en ligne on demande au serveur, qui renvoie le coup à toute la table
  function gAct(id, fam) { if (!S.net) return id == null ? gDraw(0) : gPlay(0, id, fam); S.wait = true; S.dl = 0; ui(); Net.send(id == null ? { t: 'gdraw' } : { t: 'gplay', id, fam }); const tok = S.wtok = (S.wtok || 0) + 1; setTimeout(() => { if (S.wait && S.wtok === tok && gb()) { S.wait = false; Net.send({ t: 'sync' }); ui(); } }, 6000); } // pas de réponse : on redemande l'état de la partie au serveur
  function gNetGame(m, fresh) { // mains des autres et pioche : des cartes quelconques, échangées quand la vraie carte apparaît
    const counts = Array(4).fill(0); m.counts.forEach((c, k) => counts[rel(k)] = c); const pile = fresh ? [m.top] : m.pile, rest = shuffle(cards.map(c => c.id).filter(id => !m.hand.includes(id) && !pile.includes(id)));
    const hands = counts.map((c, k) => k ? rest.splice(0, c) : m.hand.slice()); const g = { kind: 'gben', n: S.n, hands, deck: rest, pile: pile.slice(), fam: fresh ? Gben.fam(m.top) : m.fam, turn: rel(fresh ? m.first : m.turn), debt: m.debt || 0, skip: !!m.skip, out: (m.out || []).map(rel), over: null, dead: [] }; return g; }
  // la serveuse : un clic sur elle, et elle vous apporte une bière (une toutes les 20 secondes)
  let beerAt = 0;
  function askBeer() { const now = Date.now(); if (now - beerAt < 20000) { S.msg = 'Elle arrive, patience'; return ui(); } if (!W3.orderBeer(0)) return; beerAt = now; S.msg = 'Une bière, elle arrive'; ui(); if (S.net) Net.send({ t: 'biere' }); }
  function left(from) { G.out.slice(from).forEach(k => { S.say[k] = { t: 'Sorti !', vrai: 1 }; S.msg = `${poss(k, 'est sorti', 'êtes sorti')}`; }); labels(); }
  function finish() {
    run++; S.busy = true; S.first = G.over; S.msg = ''; S.say = {}; ui(); layout(); $('win').textContent = G.over ? `${who(G.over)} a perdu` : 'Vous avez perdu';
    $('rank').innerHTML = [...G.out, G.over].map((k, i) => `<li class="${k === G.over ? 'perd' : ''}"><b>${esc(who(k))}</b><span>${k === G.over ? 'a perdu' : i ? `${i + 1}e sorti` : '1er sorti'}</span></li>`).join(''); $('again').textContent = S.net ? 'Retour au salon' : 'Rejouer'; $('end').hidden = false; $('again').focus(); Music.hit();
  }

  // ---- interface ----
  const mine = () => G && !S.busy && G.over == null && G.turn === 0 && !G.out.includes(0) && S.started && !S.wait;
  const rankNow = () => G.rank != null ? G.rank : S.want != null ? S.want : S.sel.length ? Rules.val(S.sel[0]) : 0;
  // en ligne : compte à rebours visible seulement dans les dernières secondes
  let clockT; function tickTimer() { clearInterval(clockT); $('timer').hidden = true; if (!S.net || !G || G.turn || S.busy || G.over != null) return; const end = Date.now() + 60000; clockT = setInterval(() => { const s = Math.ceil((end - Date.now()) / 1000); $('timer').hidden = s > 15 || !mine(); $('timer').textContent = Math.max(0, s); if (s < 0) clearInterval(clockT); }, 250); }
  // c'est à moi : un mot qui apparaît puis s'efface, et une lueur dorée en bas tant que le tour dure
  function myTurn() { const on = !!(G && S.started && !S.busy && !S.gallery && G.over == null && G.turn === 0 && !G.out.includes(0)); if (on && !S.wasMy) { const t = $('tour'); t.classList.remove('go'); void t.offsetWidth; t.classList.add('go'); } S.wasMy = on; document.body.classList.toggle('myturn', on); }
  function ui() {
    myTurn();
    document.querySelectorAll('#n button').forEach(b => { b.setAttribute('aria-pressed', +b.value === S.n); b.disabled = S.game === 'gben' && !S.net && +b.value > 5; }); $('sort').textContent = S.byRank ? 'Par famille' : 'Par valeur'; $('all').setAttribute('aria-pressed', S.gallery); $('all').textContent = S.gallery ? 'Retour' : '40 cartes'; $('tags').hidden = S.gallery || !S.started;
    if (!G) { $('gact').hidden = $('couleur').hidden = true; }
    const my = mine() && !S.gallery, n = S.sel.length, open = my && G.rank == null; $('glow').classList.toggle('on', !!my); $('st').classList.toggle('show', S.gallery || !!(G && S.started && G.over == null && G.out.includes(0)));
    const g = gb(); $('gact').hidden = !g || !my || S.pend != null || (!G.debt && !G.skip && Gben.legal(G, 0).length > 0); /* piocher seulement quand rien ne passe */ $('couleur').hidden = !g || !my || S.pend == null; if (g) { { const s = S.dl ? Math.max(0, Math.ceil((S.dl - Date.now()) / 1000)) : 0; $('pioche').textContent = (G.skip ? 'Passer' : G.debt ? `Piocher ${G.debt}` : 'Piocher') + (s ? ` (${s})` : ''); } $('act').hidden = true; $('st').classList.toggle('show', !S.gallery && G.over == null); status(); labels(); dock(); return; }
    $('act').hidden = !my || !(n || G.last); $('tmens').hidden = !my || !G.last; $('jet').hidden = !n; $('less').hidden = $('more').hidden = true; dire(my && open && n > 0); if (n && G) $('throw').textContent = `Jeter ${claim(n, rankNow())}`; status(); labels(); dock();
  }
  function dire(on) { /* à l'ouverture, on annonce la valeur qu'on veut, même sans l'avoir : mentir est permis */
    const el = $('dire'); el.hidden = !on; if (!on) return; const r = rankNow();
    if (!el.firstChild) { el.innerHTML = '<b>Je dis :</b>' + NUM.map((v, i) => `<button value="${i}">${v}</button>`).join(''); el.onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; S.want = +b.value; ui(); }; }
    el.querySelectorAll('button').forEach(b => { b.disabled = G.dead.includes(+b.value); b.setAttribute('aria-pressed', +b.value === r); });
  }
  function status() { const t = !S.ready || !S.started && !S.gallery ? '' : S.gallery ? (S.zoom != null ? Cards.name(cards[S.zoom].s, cards[S.zoom].r) : hover ? Cards.name(hover.s, hover.r) : 'Touchez une carte pour l’agrandir') : (G && G.out.includes(0) ? 'Vous êtes sorti. ' : '') + S.msg; if ($('st').textContent !== t) $('st').textContent = t; }
  function dock() { const gb = $('gestes'); gb.hidden = !S.started || !G || S.gallery || !$('end').hidden; gb.style.bottom = G ? Math.round(handDims(Math.max(1, G.hands[0].length), innerWidth >= 760).top + 14) + 'px' : '0';  $('dock').style.bottom = S.gallery || !G ? '8px' : (d => Math.round(d.top + 10 + (S.sel.length ? CH * d.s * .2 / (2 * d.h * d.D) * innerHeight : 0)) + 'px')(handDims(Math.max(1, G.hands[0].length))); }
  function labels() { if (!seats.length) return; const c = S.shown || (G ? G.hands.map(h => h.length) : []); $('tags').innerHTML = seats.map((s, i) => i ? `<div class="${G && !S.busy && G.turn === i ? 'on' : ''}">${S.say[i] ? `<q class="${S.say[i].hot ? 'hot' : S.say[i].vrai ? 'vrai' : S.say[i].dead ? 'mort' : S.talk === i ? 'new' : ''}">${S.say[i].t}</q>` : ''}<span><b>${esc(s.name)}</b> ${G && G.out.includes(i) ? 'sorti' : c[i] || 0}</span></div>` : '').join(''); placeTags(); }
  // loupe au coin de la planche ME9BARA : un clic pour voir les cartes mortes de près, un autre pour revenir
  const gzv = [];
  function loupe() {
    const el = $('gzoom'), on = S.started && G && !gb() && !S.gallery && S.ready; if (!on && cam.tg) graveView(false); el.hidden = !on; if (!on) return;
    const b = W3.grave, o = V(.6, .03, .43).applyAxisAngle(V(0, 1, 0), b.ry); (gzv[0] || (gzv[0] = V(0, 0, 0))).set(b.x + o.x, o.y, b.z + o.z).project(W3.camera); const v = gzv[0];
    if (cam.tg) { el.style.left = ''; el.style.top = ''; el.classList.add('back'); return; } el.classList.remove('back'); const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight; el.style.visibility = v.z > 1 || x < 0 || y < 0 || x > innerWidth || y > innerHeight ? 'hidden' : ''; el.style.left = Math.round(Math.min(x, innerWidth - 92)) + 'px'; el.style.top = Math.round(y) + 'px';
  }
  function graveView(v) { cam.tg = v ? 1 : 0; const el = $('gzoom'); el.setAttribute('aria-pressed', v); el.setAttribute('aria-label', v ? 'Revenir à la table' : 'Voir ME9BARA de près'); el.title = el.getAttribute('aria-label'); el.textContent = v ? 'Revenir' : ''; if (!v) el.append(lens); }
  const lens = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  function placeTags() { const v = V(0, 0, 0); seats.forEach((s, i) => { const el = $('tags').children[i - 1]; if (!i || !el) return; v.copy(s.pos).setY(2.1).project(W3.camera); if (v.z < 1 && Math.abs(v.x) > .96) v.copy(s.pos).setY(.95).project(W3.camera); const w = el.offsetWidth / 2 + 6, side = i < seats.length / 2 ? -1 : 1, back = v.z >= 1, x = back ? (side < 0 ? w : innerWidth - w) : Math.max(w, Math.min(innerWidth - w, (v.x * .5 + .5) * innerWidth)), top = $('hd').offsetHeight + (S.say[i] ? (S.say[i].hot ? 78 : 68) : 34); el.style.transform = `translate(${x}px,${Math.max(top, Math.min(innerHeight * .62, (-v.y * .5 + .5) * innerHeight))}px) translate(-50%,-100%)`; }); }

  // ---- caméra ----
  const cam = { yaw: 0, pitch: 0, ty: 0, tp: 0, z: 1, g: 0, tg: 0 };
  function aim() { const p = innerWidth / innerHeight, c = W3.camera, far = p < 1 ? 1 + (1 - p) * .55 : 1, r = 7.1 * far * cam.z; c.fov = p < 1 ? 49 + (1 - p) * 30 : 49; const el = .43 + cam.pitch + (p < 1 ? .08 : 0); c.position.set(Math.sin(cam.yaw) * Math.cos(el) * r, Math.sin(el) * r, Math.cos(cam.yaw) * Math.cos(el) * r); const ly = p < 1 ? Math.max(.1, .95 - (1 - p) * 1.7) : .62 + Math.max(0, 1.4 - p) * .8, b = W3.grave, k = cam.g * cam.g * (3 - 2 * cam.g); if (k > .001) { const d = p < 1 ? 2.4 / Math.min(1, p * 1.4) : 2.05; c.position.lerp(V(b.x + Math.sin(b.ry) * .45 * d, d, b.z + Math.cos(b.ry) * .45 * d), k); c.fov += (Math.min(c.fov, 52) - c.fov) * k; } c.lookAt(V(0, ly, 0).lerp(V(b.x, 0, b.z - (p < 1 ? .18 : .1)), k)); c.updateProjectionMatrix(); c.updateMatrixWorld(); }
  function resize() { renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(innerWidth, innerHeight, false); W3.camera.aspect = innerWidth / innerHeight; W3.fit(innerWidth / innerHeight); aim(); W3.camera.updateProjectionMatrix(); if (S.ready) { if (G && !S.shown) layout({ d: .15, arc: 0 }); ui(); } }

  // ---- pointeur ----
  const ray = new THREE.Raycaster(), m = new THREE.Vector2(); let down = null;
  function pick(e) { m.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(m, W3.camera); const hits = ray.intersectObjects(cards.map(c => c.g), true).filter(h => h.object.userData.card); let hit = hits[0]; if (!hit) return null; if (gb() && !G.hands[0].includes(hit.object.userData.card.id)) hit = hits.find(h => h.object.userData.card.id === Gben.top(G)) || hit; /* la base : la carte du dessus, même si une autre dépasse */ const c = hit.object.userData.card; return S.gallery ? (S.zoom != null && S.zoom !== c.id ? null : c) : G && (G.hands[0].includes(c.id) || (gb() && c.id === Gben.top(G))) ? c : null; }
  function setHover(c) { if (hover === c) return; hover = c; if (!S.shown) layout({ d: .16, arc: 0, delay: 0 }); $('c').style.cursor = c ? 'pointer' : 'grab'; status(); }
  let soundOn;
  // à la souris, toute la main grandit quand on la survole, et reste grande tant qu'on est dessus ou sur ses boutons
  function zoomHand(v) { v = !!v; if (!!S.big === v || S.gallery) return; S.big = v; if (!S.shown && G) layout({ d: .2, arc: 0, delay: 0 }); else dock(); }
  function overHand(e, c) { if (!G || S.gallery) return false; if (c && !G.hands[0].includes(c.id)) return false; if (!S.big) return !!c; const d = handDims(G.hands[0].length); return e.clientY > innerHeight - d.top - ($('act').hidden ? 24 : 84) && Math.abs(e.clientX - innerWidth / 2) < d.w / 2 + 30; }
  function bind() {
    const el = $('c');
    el.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, yaw: cam.ty, p: cam.tp, moved: false }; try { el.setPointerCapture(e.pointerId); } catch (_) { } });
    el.addEventListener('pointermove', e => { if (down) { const dx = e.clientX - down.x, dy = e.clientY - down.y; if (Math.hypot(dx, dy) > 9) down.moved = true; if (down.moved && cam.tg) graveView(false); if (down.moved && !S.gallery) { cam.ty = Math.max(-1.1, Math.min(1.1, down.yaw - dx * .005)); cam.tp = Math.max(-.28, Math.min(.75, down.p + dy * .004)); } } else if (e.pointerType === 'mouse' && S.ready && !S.reveal) { const c = pick(e); zoomHand(overHand(e, c)); setHover(c); } });
    el.addEventListener('pointerup', e => { const d = down; down = null; if (!d || d.moved || S.shown || !S.ready) return; const c = pick(e); if (!c && window.Net && !S.gallery && W3.tv.hit(ray)) return Net.tapTv(); if (!c && !S.gallery && W3.beerHit(ray)) { Music.flick(); if (S.net) Net.send({ t: 'boire' }); return; } if (!c && !S.gallery && W3.ladyHit(ray)) return askBeer(); tap(c); if (e.pointerType !== 'mouse') hover = null; });
    el.addEventListener('pointercancel', () => down = null); el.addEventListener('pointerleave', e => { if (down) return; setHover(null); if (!(e.relatedTarget && $('dock').contains(e.relatedTarget))) zoomHand(false); }); document.documentElement.addEventListener('pointerleave', () => zoomHand(false));
    el.addEventListener('wheel', e => { e.preventDefault(); cam.z = Math.max(.72, Math.min(1.2, cam.z + e.deltaY * .0006)); }, { passive: false });
    $('n').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !S.ready || S.gallery || S.net) return; S.n = +b.value; S.first = 0; seats = W3.setPlayers(S.n); if (S.started) deal(); else ui(); });
    const sound = soundOn = (v = true) => { const on = Music.toggle(v); $('snd').setAttribute('aria-pressed', on); $('snd').textContent = on ? 'Son' : 'Son coupé'; }; $('vol').value = Math.round(Music.volume * 100); $('vol').oninput = e => { Music.setVolume(e.target.value / 100); if (!$('vol').dataset.t) { $('vol').dataset.t = 1; sound(true); } };
    Music.watch(m => { $('song').children[0].textContent = m.title; $('song').children[1].textContent = m.state === 'load' ? 'Chargement…' : m.state === 'err' ? 'Illisible, suivante…' : m.artist; $('song').title = m.title + ', ' + m.artist; });
    const skip = d => { Music.skip(d); sound(true); }; $('next').onclick = () => skip(1); $('prev').onclick = () => skip(-1);
    $('deal').onclick = () => { if (!S.ready || !S.started) return; S.net ? Net.leave() : deal(); }; $('again').onclick = () => S.net ? Net.lobby() : deal(); $('snd').onclick = () => { sound(!Music.on); try { localStorage.setItem('kdoub-son', Music.on ? 1 : 0); } catch (_) { } };
    $('sort').onclick = () => { S.byRank = !S.byRank; if (G && !S.shown) { sortHand(); layout(); } ui(); };
    // mode de jeu : choisi ici en solo, par le créateur de la table en ligne
    const mode = () => { const on = S.net && G ? !!G.skip : S.mode, jb = S.game === 'gben' && !S.net; $('mode').querySelectorAll('button').forEach(b => { b.setAttribute('aria-pressed', b.value === 'g' ? jb : !jb && (b.value === '1') === on); b.disabled = S.net && (b.value === 'g' || !!b.closest('#mode')); }); $('rk').hidden = jb; $('rg').hidden = !jb; $('rtitle').textContent = jb ? 'Jeben gere3' : 'Kdoub'; if (S.started && !S.net && (jb !== gb())) $('play').textContent = 'Nouvelle partie'; $('mrule').textContent = on ? 'Ensuite, c’est au joueur après celui qui a dit tmens de relancer.' : 'Ensuite, c’est à celui qui a dit tmens de relancer.'; };
    $('mode').onclick = e => { const b = e.target.closest('button'); if (!b || S.net) return; S.game = b.value === 'g' ? 'gben' : 'kdoub'; try { localStorage.setItem('kdoub-jeu', S.game); } catch (_) { } if (b.value === 'g') return mode(); S.mode = b.value === '1'; if (G) G.skip = S.mode; try { localStorage.setItem('kdoub-mode', S.mode ? 1 : 0); } catch (_) { } mode(); }; mode();
    $('play').onclick = () => { if (S.started && !S.net && (S.game === 'gben') !== gb()) return deal(); if (S.started || window.Net) { $('rules').hidden = true; return; } sound(true); deal(); }; $('help').onclick = () => { if (!S.ready) return; mode(); $('play').textContent = S.started ? 'Reprendre' : window.Net ? 'Fermer' : 'Jouer'; $('rules').classList.remove('bare'); $('rules').hidden = false; $('play').focus(); };
    lens.setAttribute('viewBox', '0 0 24 24'); lens.innerHTML = '<circle cx="10" cy="10" r="6.5" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M15 15l6 6" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>'; graveView(false); $('gzoom').onclick = e => { e.stopPropagation(); graveView(!cam.tg); };
    $('all').onclick = () => { if (!S.ready || S.shown || !$('end').hidden) return; S.gallery = !S.gallery; S.big = false; S.zoom = null; hover = null; if (!S.gallery && !G) stack(); ui(); layout({ stagger: 1 }); if (!window.Net) $('rules').hidden = S.gallery || S.started; };
    const shift = d => { let r = rankNow(); do r = (r + d + 10) % 10; while (G.dead.includes(r)); S.want = r; ui(); }; $('less').onclick = () => shift(-1); $('more').onclick = () => shift(1);
    $('throw').onclick = () => { if (!mine() || !S.sel.length) return; const ids = S.sel.slice(), rank = rankNow(); if (!S.net) return cast(0, ids, rank); S.wait = true; ui(); Net.send({ t: 'cast', ids, rank }); }; $('tmens').onclick = () => { if (!mine() || !G.last) return; if (!S.net) return accuse(0); S.wait = true; ui(); Net.send({ t: 'accuse' }); };
    $('pioche').onclick = () => { if (gb() && mine()) gAct(); }; $('couleur').onclick = e => { const b = e.target.closest('button'); if (b && gb() && mine() && S.pend != null) gAct(S.pend, +b.value); };
    $('ges0').onclick = () => myGesture(0); $('ges1').onclick = () => myGesture(1); $('ges2').onclick = () => myGesture(2); setInterval(() => { restUI(); if (S.dl && gb()) ui(); }, 500); restUI();
    addEventListener('keydown', e => { if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target.matches && e.target.matches('input:not([type=range]),textarea'))) { const q = e.key.toLowerCase(); if (q === 'm') myGesture(0); if (q === 'c') myGesture(1); if (q === 'j') myGesture(2); } if (e.key === 'Escape' && cam.tg) return graveView(false); if (e.key === 'Escape' && S.gallery) { if (S.zoom != null) { S.zoom = null; layout(); status(); } else $('all').click(); } });
    addEventListener('resize', resize);
  }
  function tap(c) {
    if (S.gallery) { S.zoom = S.zoom != null ? null : c ? c.id : null; layout(); return status(); }
    if (gb()) { if (c && c.id === Gben.top(G)) { S.bz = !S.bz; return layout({ d: .2 }); } if (S.bz) { S.bz = false; layout({ d: .2 }); } if (!c || !G.hands[0].includes(c.id)) return; if (!mine()) { S.msg = 'Attendez votre tour'; return ui(); } if (!Gben.ok(G, c.id)) { S.msg = 'Cette carte ne passe pas'; return ui(); } if (Gben.val(c.id) === 6) { S.pend = S.pend === c.id ? null : c.id; S.msg = S.pend == null ? 'À vous' : 'Quelle famille ?'; layout({ d: .16 }); return ui(); } return gAct(c.id); }
    if (!c) return; const i = S.sel.indexOf(c.id); if (i >= 0) S.sel.splice(i, 1); else if (S.sel.length < Rules.MAX) S.sel.push(c.id); else { S.msg = '5 cartes maximum'; }
    Music.flick(); layout({ d: .16 }); ui();
  }

  // ---- en ligne : le serveur décide, on rejoue ses événements. Les cartes des autres sont inconnues : des cartes
  // quelconques les représentent, échangées (dos contre dos, donc invisible) quand la vraie identité arrive. ----
  const queue = [], rel = k => (k - S.me + S.n) % S.n;
  function swap(a, b) {
    if (a === b) return; const A = cards[a], B = cards[b], t = o => ({ p: o.g.position.clone(), q: o.g.quaternion.clone(), s: o.g.scale.x, parent: o.g.parent, tw: o.tw, key: o.key, hide: o.hide }), x = t(A), y = t(B), put = (o, v) => { v.parent.add(o.g); o.g.position.copy(v.p); o.g.quaternion.copy(v.q); o.g.scale.setScalar(v.s); o.tw = v.tw; o.key = v.key; mask(o, v.hide, true); }; put(A, y); put(B, x);
    for (const l of [...G.hands, G.pile, G.deck || [], G.last ? G.last.ids : [], S.reveal || []]) l.forEach((v, i) => { if (v === a) l[i] = b; else if (v === b) l[i] = a; });
  }
  function fixHand(real) { if (!real) return; const want = real.filter(id => !G.hands[0].includes(id)), bad = G.hands[0].filter(id => !real.includes(id)); want.forEach((id, i) => bad[i] != null && swap(bad[i], id)); }
  function seatNet(m) { S.n = m.n; S.me = m.me; S.char = m.seats[m.me].char; S.kit = m.seats[m.me].kit; seats = W3.setPlayers(m.n, Array.from({ length: m.n - 1 }, (_, i) => { const s = m.seats[(m.me + 1 + i) % m.n]; return { name: s.off ? s.name + ' (absent)' : s.name, char: s.char, kit: s.kit }; })); $('n').hidden = true; $('deal').textContent = 'Quitter'; }
  function unknown(counts, mine, dead = []) { const rest = shuffle(cards.map(c => c.id).filter(id => !mine.includes(id) && !dead.includes(id % 10))); return counts.map((c, k) => k ? rest.splice(0, c) : mine.slice()); }
  function netEvent(m) {
    if (m.t === 'seats') { if (S.net && S.started && m.n === S.n) { seatNet(m); labels(); } return; }
    if (m.t === 'geste') { if (S.net && S.started && rel(m.k)) gesture(rel(m.k), m.g, true); return; }
    if (m.t === 'boire') { if (S.net && rel(m.k)) W3.drink(rel(m.k)); return; }
    if (m.t === 'biere') { if (S.net && rel(m.k)) W3.orderBeer(rel(m.k)); return; }
    if (m.t === 'nope') { S.wait = false; if (gb()) Net.send({ t: 'sync' }); return ui(); }
    if (m.t === 'gstart') { queue.length = 0; S.net = true; seatNet(m); return gDeal({ G: gNetGame(m, true), first: rel(m.first) }); }
    if (m.t === 'gstate') { queue.length = 0; run++; S.net = true; seatNet(m); G = gNetGame(m, false); Object.assign(S, { gallery: false, zoom: null, sel: [], want: null, reveal: null, say: {}, busy: false, started: true, shown: null, wait: false, hold: false, pend: null }); $('end').hidden = true; stack([...G.deck, ...G.hands.flat(), ...G.pile]); sortHand(); cards.forEach(c => c.key = null); layout({ d: .01 }); return gTurn(); }
    if (m.t === 'start') { queue.length = 0; S.net = true; S.skip = m.skip; seatNet(m); S.first = rel(m.first); const counts = Array(m.n).fill(0); m.counts.forEach((c, k) => counts[rel(k)] = c); const hands = unknown(counts, m.hand), it = hands.map(h => h.slice()), order = []; for (let k = 1; order.length < 40; k = (k + 1) % m.n) if (it[k].length) order.push(it[k].shift()); return deal({ hands, order, bury: m.bury.map(([k, r]) => [rel(k), r]) }); }
    if (m.t === 'state') { // retour dans une partie en cours
      queue.length = 0; run++; S.net = true; seatNet(m); const counts = Array(m.n).fill(0); m.counts.forEach((c, k) => counts[rel(k)] = c); const hands = unknown([...counts, m.pile], m.hand, m.dead), pile = hands.pop();
      Object.assign(S, { gallery: false, zoom: null, sel: [], want: null, reveal: null, say: {}, busy: false, started: true, shown: null, wait: false, hold: false }); $('end').hidden = true;
      G = Rules.fresh(m.n, hands, rel(m.turn), m.skip); Object.assign(G, { pile, out: m.out.map(rel), dead: m.dead, rank: m.rank, total: m.pile, big: m.big, last: m.last ? { k: rel(m.last.k), ids: pile.slice(-m.last.n) } : null }); Object.entries(m.claims).forEach(([k, n]) => { G.claims[rel(+k)] = n; S.say[rel(+k)] = { t: claim(n, m.rank) }; }); S.talk = G.last && G.last.k; sortHand(); cards.forEach(c => c.key = null); layout({ d: .01 }); return turn(); }
    queue.push(m);
  }
  function pump() { if (!queue.length || !S.ready || S.busy || S.hold || !G) return; const m = queue.shift(), k = rel(m.k);
    if (gb() && m.t === 'gplay') { if (k) own(k, [m.id]); return gPlay(k, m.id, m.fam); } if (gb() && m.t === 'gdraw') return gDraw(k, k ? null : m.ids, k ? null : m.hand); if (gb() && m.t === 'over') { G.over = k; return finish(); }
    if (m.t === 'cast') cast(k, k ? G.hands[k].slice(-m.n) : m.ids, m.rank, m.meme); else if (m.t === 'accuse') { m.ids.forEach((id, i) => swap(G.last.ids[i], id)); S.after = m.hand; S.bury = m.bury; S.meme = m.meme; accuse(k); } else if (m.t === 'over') { Rules.confirm(G); G.over = k; finish(); } }
  function quitNet() { run++; queue.length = 0; G = null; Object.assign(S, { char: 0, net: false, started: false, busy: true, wait: false, hold: false, sel: [], say: {}, msg: '', shown: null, reveal: null, gallery: false }); $('end').hidden = true; $('n').hidden = false; $('deal').textContent = 'Nouvelle partie'; S.n = 4; seats = W3.setPlayers(4); tickTimer(); stack(); ui(); }

  // ---- boucle ----
  const ease = x => x < .5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
  function step(dt) {
    for (const c of cards) { const w = c.tw; if (!w) continue; const was = w.t; w.t += dt; if (w.t < 0) continue; if (was <= 0 && w.snd) { w.snd(); w.snd = null; } const x = Math.min(1, w.t / w.d), k = ease(x); c.g.position.lerpVectors(w.p0, w.p1, k); c.g.position.y += Math.sin(x * Math.PI) * w.arc; c.g.quaternion.slerpQuaternions(w.q0, w.q1, k); c.g.scale.setScalar(w.s0 + (w.s1 - w.s0) * k); if (x > .5 && c.hide >= 0) mask(c, c.hide, true); if (x === 1) c.tw = null; c.off = null; }
    if (G && !S.gallery) for (let k = 1; k < seats.length; k++) { const o = W3.offset(seats[k].body); for (const id of G.hands[k] || []) { const c = cards[id]; if (c.off) c.g.position.sub(c.off); c.off = o; if (o) c.g.position.add(o); } }
    const f = still ? 1 : 1 - Math.exp(-dt * 9); cam.yaw += (cam.ty - cam.yaw) * f; cam.pitch += (cam.tp - cam.pitch) * f; cam.g += (cam.tg - cam.g) * (still ? 1 : 1 - Math.exp(-dt * 5)); aim(); loupe(); if (!still) W3.tick(clock, Music.levels()); placeTags();
  }
  function frame(now) { requestAnimationFrame(frame); if (window.__stop) return; const dt = Math.min(.05, (now - last) / 1000 || 0); last = now; clock += dt; step(dt); draw(); }
  // la vidéo de la table est une vraie page placée derrière l'image 3D, vue par l'écran percé de la télé
  function draw() { if (window.Net) Net.tv(W3); renderer.render(W3.scene, W3.camera); }

  async function start(saved) {
    try { renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, alpha: !!window.Net, powerPreference: 'high-performance' }); } catch (_) { $('msg').textContent = 'La 3D (WebGL) n’est pas disponible dans ce navigateur. Essayez avec un autre navigateur ou un autre appareil.'; return; }
    renderer.outputEncoding = THREE.sRGBEncoding; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    await new Promise(f => setTimeout(f, 30)); try { await Promise.race([Promise.all([document.fonts.load('700 21px "Roboto Slab"'), document.fonts.load('40px Lalezar', 'قهوة الحومة HOUMA 123')]), new Promise(f => setTimeout(f, 4000))]); } catch (_) { }
    W3 = makeScene(); if (saved && [4, 5, 6].includes(saved.n)) S.n = saved.n;
    $('bar').style.width = '30%'; await buildCards(k => $('bar').style.width = 30 + k / 40 * 70 + '%');
    seats = W3.setPlayers(S.n); W3.tick(0); bind(); resize(); S.ready = true; $('load').hidden = true; last = performance.now();
    if (saved && saved.G && saved.G.out && saved.G.over == null) { G = saved.G; Object.assign(S, { started: true, busy: false, byRank: saved.byRank }); Object.entries(G.claims).forEach(([k, n]) => S.say[k] = { t: claim(n, G.rank) }); layout({ d: .01 }); turn(); } else { stack(); $('rules').hidden = !!window.Net; }
    if (window.Net) { const pics = W3.names.map((_, i) => W3.portrait(renderer, i)); resize(); setInterval(pump, 80); Net.init({ event: netEvent, quit: quitNet, solo() { S.net = false; deal(); }, sound: () => soundOn(), pics, names: W3.names, playing: () => S.net && S.started && G && G.over == null }); }
    ui(); requestAnimationFrame(frame); window.__game = { S, cards, tapId: id => tap(cards[id]), get hover() { return hover; }, burials, ui, labels, finish, W3, seats: () => seats, get G() { return G; }, step, render: draw, info: () => renderer.info.render };
  }
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ n: S.n, G: S.started ? G : null, byRank: S.byRank }));
  if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
}
