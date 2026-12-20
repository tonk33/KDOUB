// En ligne : entrée (nom, personnage), salon, connexion au serveur. Le déroulement de la partie est dans game.js.
window.TRACKS = []; // pas de musique fournie : la table choisit avec un lien YouTube
// Musique de la table : lecteur YouTube officiel, calé sur l'heure du serveur. Tout le monde entend la même chose en même temps.
const Yt = (() => {
  const $ = i => document.getElementById(i), names = {}, tell = t => { $('yerr').textContent = t || ''; }, name = v => names[v.id] || 'Vidéo YouTube';
  let st = null, P = null, ready = false, asked = false, applied = -1, played = false, big = false, asking = false, box = null, key = '', since = 0, jumped = 0, vol = -1, mute = null, order = 0;
  const now = () => performance.now() / 1000, want = () => st.pos + (st.play ? now() - st.t0 : 0), cur = () => st && st.i >= 0 && st.list[st.i], state = () => ready && P.getPlayerState ? P.getPlayerState() : -1, send = m => Net.send({ t: 'yt', ...m });
  const ids = t => [...new Set(t.split(/[\s,]+/).map(s => { const m = s.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|embed\/|live\/|v\/))([\w-]{11})(?![\w-])/i); return m && m[1]; }).filter(Boolean))].slice(0, 20);
  function title(id) { if (names[id] !== undefined) return; names[id] = ''; fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id)).then(r => r.json()).then(j => { if (j.title) { names[id] = j.title; list(); } }).catch(() => { }); }
  function list() {
    const on = Net.seated(); $('yf').hidden = !on; $('yno').hidden = on; const ul = $('ylist'); ul.textContent = ''; $('ypp').hidden = !cur() || !st.host; $('yboss').hidden = !st || !st.list.length || st.host; if (st && !st.host) $('yboss').textContent = 'La musique est contrôlée par ' + (st.boss || 'le créateur de la table') + '. Vous pouvez ajouter des liens à la file.'; const lead = !cur() || st.host; $('prev').hidden = $('next').hidden = !lead; $('pp').hidden = !cur() || !st.host; $('ppi').setAttribute('d', st && st.play ? 'M6 5h4v14H6zM14 5h4v14h-4z' : 'M7 5v14l12-7z'); if (cur()) $('ypp').textContent = st.play ? 'Mettre en pause pour tous' : 'Reprendre pour tous';
    (st ? st.list : []).forEach((v, i) => { title(v.id); const li = document.createElement('li'), t = document.createElement('button'), im = new Image(), d = document.createElement('div'), b = document.createElement('b'), s = document.createElement('small'), x = document.createElement('button'); li.className = i === st.i ? 'now' : ''; t.className = 't'; x.className = 'x'; im.alt = ''; im.onerror = () => im.style.visibility = 'hidden'; im.src = 'https://i.ytimg.com/vi/' + v.id + '/default.jpg'; b.textContent = name(v); s.textContent = v.bad ? 'Refusée par YouTube, choisissez une autre version' : i === st.i ? 'En cours, ajoutée par ' + v.by : (v.done ? 'Déjà jouée, ajoutée par ' : 'En attente, ajoutée par ') + v.by; x.textContent = '✕'; x.setAttribute('aria-label', 'Retirer ' + name(v)); t.disabled = !st.host; x.hidden = !(st.host || (v.mine && i !== st.i)); t.onclick = () => send({ a: 'go', i }); x.onclick = () => send({ a: 'del', id: v.id }); d.append(b, s); t.append(im, d); li.append(t, x); ul.append(li); });
  }
  function boot() {
    if (asked) return; asked = true; window.onYouTubeIframeAPIReady = () => { P = new YT.Player('ytp', { width: '100%', height: '100%', playerVars: { playsinline: 1, rel: 0, origin: location.origin }, events: { onReady() { ready = true; apply(); }, onStateChange: e => change(e.data), onAutoplayBlocked: () => ask(true), onError: e => { if ([2, 5, 100, 101, 150].includes(e.data)) { if (cur()) { tell(st.host ? 'YouTube refuse cette vidéo : on passe à la suivante.' : 'YouTube refuse cette vidéo sur votre appareil.'); if (st.host) send({ a: 'bad', seq: applied }); } } else tell('YouTube ne répond pas (erreur ' + e.data + ').'); } } }); };
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { asked = false; s.remove(); tell('YouTube est inaccessible. Vérifiez la connexion ou le bloqueur de publicité.'); }; document.head.append(s);
  }
  const look = () => { const e = $('yt').classList; e.toggle('ask', asking); e.toggle('big', asking || big); e.toggle('look', !asking && !(st && st.host)); key = ''; }, ask = v => { if (asking !== v) { asking = v; look(); } };
  const lead = () => st && st.host;
  function jump() { const d = P.getDuration(), live = P.getVideoData && P.getVideoData().isLive; if (live || !d || now() - jumped < 8) return; if (Math.abs(P.getCurrentTime() - want()) > 2.5) { jumped = now(); P.seekTo(Math.min(want(), d), true); } }
  function apply() {
    const v = cur(); if (!v) { if (ready && applied >= 0) P.stopVideo(); applied = -1; asking = big = false; look(); $('yt').hidden = true; Music.hold(false, false); return; }
    $('yt').hidden = false; Music.hold(true, false); boot(); if (!ready) return;
    if (applied !== st.seq) { applied = st.seq; played = false; since = now(); jumped = now() - 5; order = now(); if (st.play) P.loadVideoById({ videoId: v.id, startSeconds: want() }); else P.cueVideoById({ videoId: v.id, startSeconds: want() }); }
    else if (!st.play) { order = now(); P.pauseVideo(); ask(false); } else { if (state() !== 1) { since = order = now(); P.playVideo(); } else if (!st.host) { jumped = 0; jump(); } }
  }
  // celui qui contrôle peut aussi se servir de la vidéo elle-même : pause, lecture ou déplacement valent pour tous
  function change(s) {
    if (!cur()) return; since = now(); const free = now() - order > 1.5, seq = applied;
    if (s === 1) {
      ask(false); const first = !played; played = true;
      if (!st.play) { if (lead() && free) send({ a: 'play' }); else { order = now(); P.pauseVideo(); } }
      else if (lead() && !first) { if (Math.abs(P.getCurrentTime() - want()) > 3 && now() - jumped > 3) { jumped = now(); send({ a: 'seek', seq, pos: P.getCurrentTime() }); } } else jump();
      const d = P.getVideoData && P.getVideoData(); if (d && d.title && d.video_id === cur().id) { names[d.video_id] = d.title; list(); }
    }
    if (s === 2 && st.play && played && free && lead()) setTimeout(() => { if (state() === 2 && cur() && st.play && applied === seq && !document.hidden) send({ a: 'pause' }); }, 400);
    if (s === 0 && st.play) send({ a: 'end', seq });
  }
  // place la page vidéo exactement derrière l'écran de la télé (projection des quatre coins)
  function tv(W) {
    const on = !!cur() && ready && state() !== 5 && !(asking || big); W.tv.show(on); if (!on) return; const w = innerWidth, h = innerHeight, p = (box = W.tv.corners(box || [])).map(v => { v.project(W.camera); return [(v.x + 1) * w / 2, (1 - v.y) * h / 2, v.z]; }), b = $('ytb'), k = p.map(q => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(); if (k === key) return; key = k;
    if (p.some(q => q[2] > 1 || Math.abs(q[0]) > 6 * w || Math.abs(q[1]) > 6 * h)) { b.style.visibility = 'hidden'; return; } b.style.visibility = '';
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = p, dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3, D = dx1 * dy2 - dx2 * dy1, g = (dx3 * dy2 - dx2 * dy3) / D, q = (dx1 * dy3 - dx3 * dy1) / D, X = 480, Y = 360;
    b.style.transform = 'matrix3d(' + [(x1 - x0 + g * x1) / X, (y1 - y0 + g * y1) / X, 0, g / X, (x3 - x0 + q * x3) / Y, (y3 - y0 + q * y3) / Y, 0, q / Y, 0, 0, 1, 0, x0, y0, 0, 1].map(v => +v.toFixed(8)).join() + ')';
  }
  setInterval(() => {
    const v = cur(); if (!v) return; const s = state(); Music.hold(true, s === 1); const a = $('song').children, l = st.play ? 'Pour toute la table' : 'En pause'; if (a[0].textContent !== name(v)) a[0].textContent = name(v); if (a[1].textContent !== l) a[1].textContent = l; $('song').title = name(v);
    if (!ready) return;
    const q = Math.round(Music.volume * 100 * (Music.ducked ? .35 : 1)), m = !Music.on || !q; if (q !== vol) P.setVolume(vol = q); if (m !== mute) (mute = m) ? P.mute() : P.unMute();
    if (st.play && !document.hidden) { if (s === 1) { if (!st.host) jump(); } else if (s !== 3 && now() - since > 4) { if (s === 2 && played && !st.host) { since = now() - 2; played = false; P.playVideo(); } else ask(true); } }
  }, 400);
  return {
    set(m) { st = { ...m, t0: now() }; list(); apply(); }, stop() { st = null; list(); apply(); }, active: () => !!cur(), list, tv, tap() { if (!cur()) return $('plus').click(); big = true; look(); }, debug: () => ({ st, applied, played, want: cur() && want(), s: state() }),
    init() {
      const open = () => { tell(''); list(); $('mus').hidden = false; if (Net.seated() && matchMedia('(hover:hover)').matches) $('yl').focus(); }, shut = () => $('mus').hidden = true; $('plus').onclick = $('lmus').onclick = open; $('mok').onclick = shut; $('mus').onclick = e => { if (e.target === $('mus')) shut(); }; $('mus').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') shut(); });
      $('yf').onsubmit = e => { e.preventDefault(); const f = ids($('yl').value); if (!f.length) return tell('Collez le lien d’une vidéo YouTube, par exemple https://youtu.be/…'); if (st && f.every(i => st.list.some(v => v.id === i))) return tell('Déjà dans la liste.'); boot(); send({ a: 'add', ids: f }); $('yl').value = ''; tell(cur() ? f.length > 1 ? f.length + ' vidéos ajoutées à la file d’attente.' : 'Ajoutée à la file d’attente.' : 'C’est parti, toute la table écoute.'); };
      $('ypp').onclick = $('pp').onclick = () => send({ a: st.play ? 'pause' : 'play' }); const back = () => { big = asking = false; since = now(); look(); }; $('ytx').onclick = back; $('yt').onclick = e => { if (e.target === $('yt')) back(); };
      $('pl').addEventListener('click', e => { const b = e.target.closest('#prev,#next'); if (!b) return; e.stopPropagation(); cur() ? send({ a: b.id }) : open(); }, true); // pendant l'écoute commune, les flèches changent le morceau de tous
    }
  };
})();
const Net = window.Net = (() => {
  const $ = i => document.getElementById(i), mem = (k, v) => { try { if (v === undefined) return localStorage.getItem('kdoub-' + k); v === null ? localStorage.removeItem('kdoub-' + k) : localStorage.setItem('kdoub-' + k, v); } catch (_) { } return null; }, tab = (k, v) => { try { if (v === undefined) return sessionStorage.getItem('kdoub-' + k); sessionStorage.setItem('kdoub-' + k, v); } catch (_) { } return null; };
  const ERR = { nom: 'Tapez d’abord votre nom.', table: 'Cette table n’existe plus. Créez-en une nouvelle.', pleine: 'Cette table est complète. Rejoignez-en une autre ou créez la vôtre.', serveur: 'Le serveur est plein, réessayez dans un moment.', reseau: 'Connexion impossible. Vérifiez internet et réessayez.' };
  let T, ws, code = (new URLSearchParams(location.search).get('table') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5), token = null, char = +(mem('perso') || 0), seated = false, tries = 0, quitting = false, beat, retry;
  const show = id => { ['home', 'lobby'].forEach(x => $(x).hidden = x !== id); if (id === 'home') tables(); }, say = (t, id = 'herr') => { $(id).textContent = t || ''; };
  const send = m => ws && ws.readyState === 1 && ws.send(JSON.stringify(m));
  function open(first) {
    clearTimeout(retry); quitting = false; const s = ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
    s.onopen = () => { tries = 0; $('off').hidden = true; s.send(JSON.stringify(first())); clearInterval(beat); beat = setInterval(() => send({ t: 'ping' }), 20000); };
    s.onmessage = e => { if (s !== ws) return; const m = JSON.parse(e.data); on(m); };
    s.onclose = () => { if (s !== ws || quitting) return; clearInterval(beat); if (!seated) { busy(false); return say(ERR.reseau); } $('off').hidden = false; retry = setTimeout(() => open(() => ({ t: 'join', code, token, back: 1 })), Math.min(6000, 500 * 2 ** tries++)); };
  }
  const busy = b => { $('go').disabled = b; if (b) $('go').textContent = 'Connexion…'; else label(); }, label = () => { $('go').textContent = code ? 'Rejoindre la table' : 'Créer une table'; $('inv').textContent = code ? 'Vous êtes invité à la table ' + code + '.' : 'Créez une table, puis envoyez le lien à vos amis.'; $('mine').hidden = !code; tables(); };
  // accueil : les tables ouvertes s'affichent, un clic suffit pour s'asseoir
  let seen = ''; const draw = list => { const box = $('tabs'), ul = box.querySelector('ul'), key = JSON.stringify(list); box.hidden = !!code || !list.length; $('go').classList.toggle('second', !box.hidden); if (!code) $('inv').textContent = list.length ? 'Une table est ouverte : tapez votre nom, puis rejoignez-la.' : 'Créez une table : vos amis la verront en ouvrant le jeu.'; if (key === seen) return; seen = key; ul.textContent = ''; list.forEach(r => { const li = document.createElement('li'), b = document.createElement('button'), d = document.createElement('div'), n = document.createElement('b'), s = document.createElement('small'), go = document.createElement('i'); b.type = 'button'; n.textContent = 'Table de ' + r.names[0]; s.textContent = (r.names.length > 1 ? 'avec ' + r.names.slice(1).join(', ') : 'attend des joueurs') + (r.playing ? ' · partie en cours' : ''); go.textContent = 'Rejoindre'; d.append(n, s); b.append(d, go); b.onclick = () => { if ($('go').disabled) return; if (!$('nom').value.trim()) { $('nom').focus(); return say(ERR.nom); } code = r.code; $('hf').requestSubmit ? $('hf').requestSubmit() : $('go').click(); }; li.append(b); ul.append(li); }); };
  function tables() { if (code) return draw([]); if ($('home').hidden || document.hidden) return; fetch('tables', { cache: 'no-store' }).then(r => r.ok ? r.json() : []).then(l => !$('go').disabled && draw(code ? [] : l)).catch(() => { }); }
  setInterval(tables, 3000);
  const url = () => location.origin + location.pathname + (code ? '?table=' + code : '');
  function on(m) {
    if (m.t === 'yt') return Yt.set(m);
    if (m.t === 'in') { if (code !== m.code || !seated) Yt.stop(); code = m.code; token = m.token; seated = true; char = m.char; tab('place-' + code, token); mem('place-' + code, token); history.replaceState(null, '', url()); busy(false); say(''); }
    else if (m.t === 'err') { busy(false); const was = seated; seated = false; Yt.stop(); quitting = true; ws.close(); if (m.why === 'table' || m.why === 'pleine') { mem('place-' + code, null); code = ''; history.replaceState(null, '', url()); label(); } if (was) T.quit(); $('off').hidden = true; show('home'); say(ERR[m.why] || ERR.reseau); }
    else if (m.t === 'moved') { seated = false; Yt.stop(); quitting = true; T.quit(); show('home'); say('Vous avez continué la partie sur un autre écran.'); }
    else if (m.t === 'lobby') { last = m; if (!T.playing() && $('end').hidden) lobby(); else if (!$('lobby').hidden) lobby(); }
    else { if (['start', 'state', 'gstart', 'gstate'].includes(m.t)) show(null); T.event(m); }
  }
  let last = null;
  function lobby() {
    const m = last; $('end').hidden = true; if (!m) return; show('lobby'); $('lcode').textContent = 'Table ' + m.code; $('link').value = url(); $('who').textContent = '';
    for (let i = 0; i < m.n; i++) { const s = m.seats[i], li = document.createElement('li'); if (s && !s.bot) { const im = new Image(); im.src = T.pics[s.char]; im.alt = ''; const b = document.createElement('b'); b.textContent = s.name; const t = document.createElement('span'); t.textContent = i === m.me ? 'vous' : s.off ? 'déconnecté' : ''; li.append(im, b, t); } else { li.className = 'vide'; li.textContent = 'Place libre, jouée par l’ordinateur'; } $('who').append(li); }
    const hum = m.seats.filter(s => !s.bot).length; $('size').hidden = !m.host; const jb = m.game === 'gben'; $('size').querySelectorAll('button').forEach(b => { b.setAttribute('aria-pressed', +b.value === m.n); b.disabled = +b.value < hum || (jb && +b.value > 5); }); /* Jeben : 4 ou 5 places */ $('lmode').querySelectorAll('button').forEach(b => { b.setAttribute('aria-pressed', b.value === 'g' ? jb : !jb && (b.value === '1') === !!m.skip); b.disabled = !m.host || (b.value === 'g' && hum > 5); }); $('ltxt').textContent = jb ? 'Jeben gere3 : 4 ou 5 joueurs, 5 cartes chacun. Le dernier avec des cartes a perdu.' : m.skip ? 'Après un tmens, c’est au joueur suivant de jouer, pas à celui qui l’a dit.' : 'Après un tmens, c’est à celui qui l’a dit de jouer.'; $('launch').hidden = !m.host; $('waiting').hidden = m.host;
  }
  function pickChar(i) { char = i; mem('perso', i); $('chars').querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-checked', k === i)); }
  return {
    send, seated: () => seated, tv: Yt.tv, tapTv: Yt.tap, lobby() { T.quit(); lobby(); send({ t: 'lobby' }); },
    leave() { quitting = true; if (seated) { send({ t: 'leave' }); mem('place-' + code, null); } seated = false; token = null; Yt.stop(); clearInterval(beat); if (ws) ws.close(); code = ''; history.replaceState(null, '', url()); T.quit(); label(); show('home'); },
    init(t) {
      T = t; $('nom').value = mem('nom') || ''; $('chars').innerHTML = T.pics.map((p, i) => `<button type="button" role="radio" aria-label="Personnage ${i + 1}" aria-checked="false"><img src="${p}" alt=""></button>`).join(''); $('chars').onclick = e => { const b = e.target.closest('button'); if (b) pickChar([...$('chars').children].indexOf(b)); }; pickChar(char >= 0 && char < 6 ? char : 0); label(); show('home');
      $('hf').addEventListener('submit', () => { try { if (!Music.on && localStorage.getItem('kdoub-son') !== '0') T.sound(); } catch (_) { T.sound(); } }, true);
    $('hf').onsubmit = e => { e.preventDefault(); const name = $('nom').value.trim(); if (!name) { $('nom').focus(); return say(ERR.nom); } mem('nom', name); say(''); busy(true); T.sound(); const mineTab = code && tab('place-' + code), old = code && mem('place-' + code); open(() => code ? { t: 'join', code, name, char, token: mineTab || old, fresh: !mineTab } : { t: 'create', name, char }); };
      $('mine').onclick = () => { code = ''; history.replaceState(null, '', url()); label(); }; $('solo').onclick = () => { show(null); T.sound(); T.solo(); };
      $('copy').onclick = async () => { try { await navigator.clipboard.writeText(url()); } catch (_) { $('link').select(); document.execCommand('copy'); } $('copy').textContent = 'Copié'; setTimeout(() => $('copy').textContent = 'Copier', 1800); }; $('share').hidden = !navigator.share; $('share').onclick = () => navigator.share({ title: 'Kdoub', text: 'Viens jouer à Kdoub', url: url() }).catch(() => { });
      $('size').onclick = e => { const b = e.target.closest('button'); if (b) send({ t: 'size', n: +b.value }); }; $('lmode').onclick = e => { const b = e.target.closest('button'); if (b) send(b.value === 'g' ? { t: 'mode', game: 'gben' } : { t: 'mode', skip: b.value === '1' }); }; $('launch').onclick = () => send({ t: 'start' }); $('out').onclick = () => Net.leave();
      Yt.init();
      const mineTab = code && tab('place-' + code); if (mineTab && mem('nom')) { seated = true; token = mineTab; open(() => ({ t: 'join', code, token, back: 1 })); } // page rechargée en pleine partie
      addEventListener('online', () => seated && ws.readyState > 1 && (tries = 0, clearTimeout(retry), open(() => ({ t: 'join', code, token, back: 1 })))); document.addEventListener('visibilitychange', () => { if (!document.hidden && seated && ws.readyState > 1) { tries = 0; clearTimeout(retry); open(() => ({ t: 'join', code, token, back: 1 })); } });
    }
  };
})();
