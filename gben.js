// Règles du mode « Jeben gere3 ». Aucune dépendance : la page (et plus tard le serveur) utilisent ce même fichier.
// Carte = id 0..39 ; valeur = id % 10 (0 as, 1 deux … 6 sept, 7 valet, 8 cavalier, 9 roi) ; famille = id / 10 (0 bâtons, 1 épées, 2 argent, 3 bols)
// À 4 : 5 cartes chacun, une carte retournée sur la base, le reste fait la pioche (le deck).
// On joue une carte de la famille demandée, ou de la même valeur que la carte du dessus.
// As : le suivant passe son tour, sauf s'il rejette un as (le tour saute alors au suivant). 2 : le suivant pioche 2, sauf s'il rejette un 2 (alors le suivant pioche 4, etc.).
// Carte de départ : un as, un 2 ou un 7 retourne dans la pioche et on en retourne une autre.
// 7 : on choisit la famille qu'on joue ensuite. Rien à jouer : on pioche une carte et on passe.
// Dès qu'il reste 5 cartes dans la pioche, on y remélange la base. Celui qui vide sa main sort ; le dernier avec des cartes a perdu.
const Gben = (() => {
  const val = id => id % 10, fam = id => Math.floor(id / 10), N = 4, HAND = 5;
  // noms de la table : zerwata (bâtons), syouf (épées), floss (ors), jbaben (coupes) ; les cartes se disent par leur chiffre
  const FAM = ['zerwata', 'syouf', 'floss', 'jbaben'], DE = FAM, VAL = ['1', '2', '3', '4', '5', '6', '7', '10', '11', '12'];
  const name = id => `${VAL[val(id)]} ${FAM[fam(id)]}`;
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const alive = g => Array.from({ length: g.n }, (_, k) => k).filter(k => !g.out.includes(k));
  const after = (g, k) => { for (let i = 1; i <= g.n; i++) { const q = (k + i) % g.n; if (!g.out.includes(q)) return q; } return k; };
  const top = g => g.pile[g.pile.length - 1];
  // order : le paquet mélangé, dessus en dernier
  function fresh(order, first, n = N) { /* 4 ou 5 joueurs */
    const deck = order.slice(), hands = Array.from({ length: n }, () => []);
    for (let i = 0; i < HAND; i++) for (let k = 0; k < n; k++) hands[(first + 1 + k) % n].push(deck.pop());
    let t = deck.pop(); while ([0, 1, 6].includes(val(t))) { deck.unshift(t); t = deck.pop(); } return { kind: 'gben', n, hands, deck, pile: [t], fam: fam(t), turn: first, debt: 0, skip: false, out: [], over: null, dead: [] };
  }
  // jouable ? Pendant une dette de 2, seul un 2 répond ; après un as, seul un as répond
  const ok = (g, id) => g.debt ? val(id) === 1 : g.skip ? val(id) === 0 : fam(id) === g.fam || val(id) === val(top(g));
  const legal = (g, k) => g.hands[k].filter(id => ok(g, id));
  function leave(g, k) { if (!g.out.includes(k)) g.out.push(k); const a = alive(g); if (a.length === 1) g.over = a[0]; }
  // dès qu'il ne reste que 5 cartes dans la pioche, la base (sauf la carte du dessus) y est remélangée
  function refill(g) { if (g.deck.length > 5 || g.pile.length < 2) return false; const t = g.pile.pop(); g.deck = shuffle(g.deck.concat(g.pile)); g.pile = [t]; g.mixed = (g.mixed || 0) + 1; return true; }
  function pick(g, k, n) { const got = []; for (let i = 0; i < n; i++) { refill(g); if (!g.deck.length) break; const id = g.deck.pop(); g.hands[k].push(id); got.push(id); } return got; }
  function play(g, k, id, choice) {
    g.hands[k] = g.hands[k].filter(x => x !== id); g.pile.push(id); const v = val(id), ev = { k, id };
    g.fam = v === 6 && choice >= 0 && choice < 4 ? choice : fam(id); if (v === 6) ev.fam = g.fam;
    if (!g.hands[k].length) leave(g, k);
    let nx = after(g, k); if (g.over != null) return ev;
    g.skip = false; if (v === 0) { g.skip = true; ev.skip = nx; }
    else if (v === 1) { g.debt += 2; ev.debt = g.debt; }
    g.turn = nx; if (refill(g)) ev.mixed = true; return ev;
  }
  // rien à jouer (ou dette refusée) : on pioche et on passe ; après un as, on passe sans piocher
  function draw(g, k) { if (g.skip) { g.skip = false; g.turn = after(g, k); return []; } const n = g.debt || 1, got = pick(g, k, n); g.debt = 0; g.turn = after(g, k); refill(g); return got; }
  // ordinateur : garde les 7 pour la fin, punit le suivant s'il est près de sortir, choisit la famille qu'il a le plus
  function choose(g, k) {
    const L = legal(g, k); if (!L.length || ((g.debt || g.skip) && Math.random() < .2)) return null; const H = g.hands[k], nx = after(g, k), short = g.hands[nx].length <= 2;
    const score = id => { const v = val(id); let s = Math.random() * .5; if (v === 6) s -= 3; if ((v === 0 || v === 1) && short) s += 3; if (fam(id) === g.fam) s += 1; s += H.filter(x => fam(x) === fam(id)).length * .2; return s; };
    const id = L.sort((a, b) => score(b) - score(a))[0], rest = H.filter(x => x !== id), count = [0, 1, 2, 3].map(f => rest.filter(x => fam(x) === f).length);
    return { id, fam: count.indexOf(Math.max(...count)) };
  }
  return { N, HAND, FAM, DE, VAL, val, fam, name, top, fresh, ok, legal, play, draw, choose, alive, after };
})();
if (typeof module !== 'undefined') module.exports = Gben;
