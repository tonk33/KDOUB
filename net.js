// En ligne : entrée (nom, personnage), salon, connexion au serveur. Le déroulement de la partie est dans game.js.
window.TRACKS = [['instru.mp3', 'Derb, instru', 'Musique du jeu', -2]];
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
    if (m.t === 'in') { code = m.code; token = m.token; seated = true; char = m.char; tab('place-' + code, token); mem('place-' + code, token); history.replaceState(null, '', url()); busy(false); say(''); }
    else if (m.t === 'err') { busy(false); const was = seated; seated = false; quitting = true; ws.close(); if (m.why === 'table' || m.why === 'pleine') { mem('place-' + code, null); code = ''; history.replaceState(null, '', url()); label(); } if (was) T.quit(); $('off').hidden = true; show('home'); say(ERR[m.why] || ERR.reseau); }
    else if (m.t === 'moved') { seated = false; quitting = true; T.quit(); show('home'); say('Vous avez continué la partie sur un autre écran.'); }
    else if (m.t === 'lobby') { last = m; if (!T.playing() && $('end').hidden) lobby(); else if (!$('lobby').hidden) lobby(); }
    else { if (m.t === 'start' || m.t === 'state') show(null); T.event(m); }
  }
  let last = null;
  function lobby() {
    const m = last; $('end').hidden = true; if (!m) return; show('lobby'); $('lcode').textContent = 'Table ' + m.code; $('link').value = url(); $('who').textContent = '';
    for (let i = 0; i < m.n; i++) { const s = m.seats[i], li = document.createElement('li'); if (s && !s.bot) { const im = new Image(); im.src = T.pics[s.char]; im.alt = ''; const b = document.createElement('b'); b.textContent = s.name; const t = document.createElement('span'); t.textContent = i === m.me ? 'vous' : s.off ? 'déconnecté' : ''; li.append(im, b, t); } else { li.className = 'vide'; li.textContent = 'Place libre, jouée par l’ordinateur'; } $('who').append(li); }
    const hum = m.seats.filter(s => !s.bot).length; $('size').hidden = !m.host; $('size').querySelectorAll('button').forEach(b => { b.setAttribute('aria-pressed', +b.value === m.n); b.disabled = +b.value < hum; }); $('launch').hidden = !m.host; $('waiting').hidden = m.host;
  }
  function pickChar(i) { char = i; mem('perso', i); $('chars').querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-checked', k === i)); }
  // musiques du joueur, gardées dans son navigateur
  const store = (mode, fn) => new Promise((ok, no) => { const q = indexedDB.open('kdoub', 1); q.onupgradeneeded = () => q.result.createObjectStore('sons', { autoIncrement: true }); q.onerror = () => no(); q.onsuccess = () => { const t = q.result.transaction('sons', mode), r = fn(t.objectStore('sons')); t.oncomplete = () => ok(r && r.result); t.onerror = () => no(); }; });
  return {
    send, lobby() { T.quit(); lobby(); send({ t: 'lobby' }); },
    leave() { quitting = true; if (seated) { send({ t: 'leave' }); mem('place-' + code, null); } seated = false; token = null; clearInterval(beat); if (ws) ws.close(); code = ''; history.replaceState(null, '', url()); T.quit(); label(); show('home'); },
    init(t) {
      T = t; $('nom').value = mem('nom') || ''; $('chars').innerHTML = T.pics.map((p, i) => `<button type="button" role="radio" aria-label="Personnage ${i + 1}" aria-checked="false"><img src="${p}" alt=""></button>`).join(''); $('chars').onclick = e => { const b = e.target.closest('button'); if (b) pickChar([...$('chars').children].indexOf(b)); }; pickChar(char >= 0 && char < 6 ? char : 0); label(); show('home');
      $('hf').onsubmit = e => { e.preventDefault(); const name = $('nom').value.trim(); if (!name) { $('nom').focus(); return say(ERR.nom); } mem('nom', name); say(''); busy(true); T.sound(); const mineTab = code && tab('place-' + code), old = code && mem('place-' + code); open(() => code ? { t: 'join', code, name, char, token: mineTab || old, fresh: !mineTab } : { t: 'create', name, char }); };
      $('mine').onclick = () => { code = ''; history.replaceState(null, '', url()); label(); }; $('solo').onclick = () => { show(null); T.sound(); T.solo(); };
      $('copy').onclick = async () => { try { await navigator.clipboard.writeText(url()); } catch (_) { $('link').select(); document.execCommand('copy'); } $('copy').textContent = 'Copié'; setTimeout(() => $('copy').textContent = 'Copier', 1800); }; $('share').hidden = !navigator.share; $('share').onclick = () => navigator.share({ title: 'Kdoub', text: 'Viens jouer à Kdoub', url: url() }).catch(() => { });
      $('size').onclick = e => { const b = e.target.closest('button'); if (b) send({ t: 'size', n: +b.value }); }; $('launch').onclick = () => send({ t: 'start' }); $('out').onclick = () => Net.leave();
      $('plus').onclick = () => $('files').click(); $('files').onchange = () => { const f = [...$('files').files].filter(x => x.type.startsWith('audio/')); if (!f.length) return; Music.add(f, true); T.sound(); store('readwrite', s => f.forEach(x => s.add(x))).catch(() => { }); $('files').value = ''; };
      store('readonly', s => s.getAll()).then(f => f && f.length && Music.add(f, false)).catch(() => { });
      const mineTab = code && tab('place-' + code); if (mineTab && mem('nom')) { seated = true; token = mineTab; open(() => ({ t: 'join', code, token, back: 1 })); } // page rechargée en pleine partie
      addEventListener('online', () => seated && ws.readyState > 1 && (tries = 0, clearTimeout(retry), open(() => ({ t: 'join', code, token, back: 1 })))); document.addEventListener('visibilitychange', () => { if (!document.hidden && seated && ws.readyState > 1) { tries = 0; clearTimeout(retry); open(() => ({ t: 'join', code, token, back: 1 })); } });
    }
  };
})();
