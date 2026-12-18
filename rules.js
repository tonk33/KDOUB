// Règles de Kdoub et jeu de l'ordinateur. Aucune dépendance : le serveur et la page utilisent ce même fichier.
// Une carte = id 0..39 ; valeur = id % 10 (0 as … 6 sept, 7 valet, 8 cavalier, 9 roi)
// out : joueurs sortis (main vide), dans l'ordre. dead : valeurs au cimetière. over : le perdant, dernier à avoir des cartes.
const Rules = (() => {
  const MAX = 5, val = id => id % 10, rnd = Math.random, pickOne = a => a[Math.floor(rnd() * a.length)];
  // skip : mode « non classique »
  const fresh = (n, hands, first, skip) => ({ n, skip: !!skip, hands, pile: [], last: null, rank: null, turn: first, claims: {}, total: 0, big: false, out: [], dead: [], over: null });
  const lied = g => g.last.ids.some(id => val(id) !== g.rank);
  const alive = g => Array.from({ length: g.n }, (_, k) => k).filter(k => !g.out.includes(k));
  const after = (g, k) => { for (let i = 1; i <= g.n; i++) { const q = (k + i) % g.n; if (!g.out.includes(q)) return q; } return k; };
  function leave(g, k) { if (!g.out.includes(k)) g.out.push(k); const a = alive(g); if (a.length === 1) g.over = a[0]; }
  // personne n'a accusé celui qui a posé ses dernières cartes : il est sorti
  function confirm(g) { if (g.last && !g.hands[g.last.k].length) leave(g, g.last.k); }
  function play(g, k, ids, rank) {
    confirm(g); if (g.over != null) return g;
    if (g.rank == null) g.rank = rank; g.loud = !g.big && ids.length >= MAX; if (g.loud) g.big = true; // premier à jeter 5 cartes sur cette base : déclenche l'audio
    g.hands[k] = g.hands[k].filter(id => !ids.includes(id)); g.pile.push(...ids); g.last = { k, ids: ids.slice() }; g.claims[k] = ids.length; g.total += ids.length; g.turn = after(g, k); return g;
  }
  // accuser : le menteur ramasse la base ; accusation fausse, l'accusateur ramasse. Ensuite, mode classique : l'accusateur relance ; non classique : le joueur après l'accusateur
  function settle(g, k) {
    const lie = lied(g), t = g.last.k, loser = lie ? t : k; g.hands[loser].push(...g.pile); if (!lie && !g.hands[t].length) leave(g, t);
    Object.assign(g, { pile: [], last: null, rank: null, claims: {}, total: 0, big: false, loud: false, turn: g.skip ? after(g, k) : k }); return { lie, loser };
  }
  // sons de memes : un quart des fois (40 % pour une base de 15 cartes), jamais deux à moins de 45 s, sans répéter les derniers
  // cast : jet de 3 cartes ou plus avec mensonge ; tmens : menteur de 3 cartes ou plus démasqué ; pile : on ramasse 10 cartes ou plus
  function meme(st, list, now, kind, n) {
    const p = kind === 'pile' ? (n >= 15 ? .4 : n >= 10 ? .25 : 0) : n >= 3 ? .25 : 0;
    if (!p || !list.length || now - (st.at || -1e12) < 45000 || rnd() > p) return;
    const seen = st.seen || (st.seen = []), pool = list.filter(f => !seen.includes(f)), f = pickOne(pool.length ? pool : list);
    seen.push(f); while (seen.length > Math.min(list.length - 1, 3)) seen.shift(); st.at = now; return f;
  }
  // cimetière : les 4 cartes d'une même valeur dans une main sont mortes
  const full = (g, k) => Array.from({ length: 10 }, (_, r) => r).filter(r => g.hands[k].filter(id => val(id) === r).length === 4);
  function bury(g, k, r) { g.hands[k] = g.hands[k].filter(id => val(id) !== r); g.dead.push(r); if (!g.hands[k].length) { leave(g, k); if (g.turn === k) g.turn = after(g, k); } }
  const nerve = [0, .1, .2, .05, .15, .12]; // tempérament de chaque joueur
  function doubt(g, k) {
    const own = g.hands[k].filter(id => val(id) === g.rank).length, n = g.last.ids.length, exit = !g.hands[g.last.k].length;
    if (n + own > 4 || (exit && alive(g).length === 2)) return true;
    return rnd() < .06 + nerve[k] + (n - 1) * .13 + own * .1 + (g.total + own > 4 ? .22 : 0) + (exit ? .5 : g.hands[g.last.k].length < 3 ? .2 : 0) - Math.min(.16, g.pile.length * .008);
  }
  function choose(g, k) {
    const h = g.hands[k], by = Array.from({ length: 10 }, () => []); h.forEach(id => by[val(id)].push(id));
    let rank = g.rank;
    if (rank == null) { const held = by.map((a, i) => i).filter(i => by[i].length), top = Math.max(...by.map(a => a.length)); rank = rnd() < .65 ? pickOne(held.filter(i => by[i].length === top)) : pickOne(held); }
    const real = by[rank], junk = h.filter(id => val(id) !== rank).sort((a, b) => by[val(a)].length - by[val(b)].length || rnd() - .5);
    let ids; if (real.length) { ids = real.slice(0, rnd() < .85 ? 4 : 1); if (ids.length < 3 && junk.length && rnd() < .25) ids.push(junk[0]); } else { const r = rnd(); ids = junk.slice(0, r < .6 ? 1 : r < .9 ? 2 : 3); }
    return { ids, rank };
  }
  return { meme, MAX, val, fresh, play, settle, confirm, alive, full, bury, lied, doubt, choose };
})();
if (typeof module !== 'undefined') module.exports = Rules;
