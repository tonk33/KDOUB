// Son : playlist de fond (LIST), clip « 5 cartes » (trois-cartes.mp3) et petits bruitages synthétisés.
const Music = (() => {
  let ac, master, bg, noise, tune, clip, on = false, vol = .35, duck, wantDuck = 1, held = false, beat = false;
  // db = correction pour que tous les morceaux sonnent au même niveau
  const LIST = window.TRACKS || [['musique.mp3', 'La Faute Dyalé', 'Cheb Zebi', 0], ['mechatni.mp3', 'Mechatni', 'Bilel Tacchini', -7.6], ['choufou.mp3', 'Choufou l’amour madar fiya', 'Bilel Tacchini', -6.5], ['chawala.mp3', 'Chawala Hada', 'Cheb Bilal', -7.6], ['saragossa.mp3', 'Saragossa', 'Cheb Bilal', -3.5], ['drahem.mp3', 'Gaa Nabghou Drahem', 'Cheb Bilal', -7.6], ['kalem.mp3', 'Di Ayza Kalem', 'Cheb Bilal', -5.8]];
  let ana, bins, slow = 0, kick = 0, peak = .05; const bars = Array(9).fill(0);
  let cur = 0, ready = false, trim, ask = 0, fails = 0, onChange = () => { }; const urls = new Map(), memes = new Map(), GAP = 90000; let lastClip = -1e9; // GAP : au plus un son (meme, machette ou 5 cartes) toutes les 1 min 30
  try { const i = LIST.findIndex(m => m[0] === localStorage.getItem('tmens-morceau')); if (i > 0) cur = i; } catch (_) { }
  try { const v = parseFloat(localStorage.getItem('tmens-volume')); if (v >= 0 && v <= 1) vol = v; } catch (_) { }
  const CLIP = .5, level = () => vol * vol * .8 * wantDuck; // courbe douce : beaucoup de finesse dans le bas
  // chargés en mémoire : le réglage passe par le gain, donc il marche aussi sur iPhone
  const grab = u => fetch(u).then(r => { if (!r.ok) throw r.status; return r.arrayBuffer(); });
  const files = { clip: grab('trois-cartes.mp3') }; files.clip.catch(() => { });
  // un morceau n'est téléchargé que lorsqu'on en a besoin ; on garde le courant et ses deux voisins
  function load(i) { if (LIST[i][4]) return Promise.resolve(LIST[i][4]); if (!urls.has(i)) { const p = grab(LIST[i][0]).then(b => URL.createObjectURL(new Blob([b], { type: 'audio/mpeg' }))); urls.set(i, p); p.catch(() => urls.delete(i)); } return urls.get(i); }
  function tidy() { const n = LIST.length; urls.forEach((p, i) => { if (i !== cur && i !== (cur + 1) % n && i !== (cur + n - 1) % n) { urls.delete(i); p.then(u => URL.revokeObjectURL(u)).catch(() => { }); } }); }
  const info = state => onChange(!LIST.length ? { title: 'Pas de musique', artist: 'Touchez +', state } : { title: LIST[cur][1], artist: LIST[cur][2], state });
  function select(i) {
    if (!LIST.length) return info('ok');
    cur = (i + LIST.length) % LIST.length; ready = false; const id = ++ask; try { localStorage.setItem('tmens-morceau', LIST[cur][0]); } catch (_) { } info('load'); if (!ac) return; tune.pause();
    load(cur).then(u => { if (id !== ask) return; trim.gain.value = 10 ** (LIST[cur][3] / 20); tune.src = u; tune.loop = false; ready = true; fails = 0; if (on && !held) tune.play().catch(() => { }); info('ok'); tidy();
      try { navigator.mediaSession.metadata = new MediaMetadata({ title: LIST[cur][1], artist: LIST[cur][2] }); navigator.mediaSession.setActionHandler('nexttrack', () => select(cur + 1)); navigator.mediaSession.setActionHandler('previoustrack', () => select(cur - 1)); } catch (_) { } })
      .catch(() => { if (id !== ask) return; info('err'); if (++fails < 3) setTimeout(() => id === ask && select(cur + 1), 1500); });
  }
  const SILENCE = () => { const b = new Uint8Array(844), v = new DataView(b.buffer), w = (o, s) => [...s].forEach((c, i) => b[o + i] = c.charCodeAt(0)); w(0, 'RIFF'); v.setUint32(4, 836, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, 800, true); b.fill(128, 44); return URL.createObjectURL(new Blob([b], { type: 'audio/wav' })); };
  function setup() {
    ac = new (window.AudioContext || webkitAudioContext)(); master = ac.createGain(); master.connect(ac.destination); bg = ac.createGain(); bg.gain.value = level(); bg.connect(master);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    tune = new Audio(); trim = ac.createGain(); trim.connect(bg); ana = ac.createAnalyser(); ana.fftSize = 1024; ana.smoothingTimeConstant = .55; trim.connect(ana); bins = new Uint8Array(ana.frequencyBinCount); ac.createMediaElementSource(tune).connect(trim);
    tune.src = SILENCE(); tune.loop = true; tune.play().catch(() => { }); // débloque la lecture sur iPhone pendant le toucher
    tune.addEventListener('ended', () => ready && select(cur + 1)); tune.addEventListener('timeupdate', () => { if (LIST.length && ready && tune.duration - tune.currentTime < 45) load((cur + 1) % LIST.length).catch(() => { }); });
    select(cur);
    files.clip.then(b => new Promise((ok, no) => ac.decodeAudioData(b, ok, no))).then(b => clip = b).catch(() => { });
    document.addEventListener('visibilitychange', () => { if (!on) return; if (document.hidden) { tune.pause(); ac.suspend(); } else { ac.resume(); if (!held) tune.play().catch(() => { }); } });
  }
  const ramp = () => bg && bg.gain.setTargetAtTime(level(), ac.currentTime, .08);
  const env = (t, a, peak, d) => { const g = ac.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); g.connect(master); return g; };
  function hiss(t, len, f, vol) { const s = ac.createBufferSource(), b = ac.createBiquadFilter(); s.buffer = noise; b.type = 'bandpass'; b.frequency.value = f; s.connect(b).connect(env(t, .002, vol, len)); s.start(t, Math.random() * .5, len + .05); }
  return {
    get volume() { return vol; }, get on() { return on; },
    setVolume(v) { vol = v; try { localStorage.setItem('tmens-volume', v); } catch (_) { } ramp(); },
    toggle(v = !on) { if (v === on) return on; try { if (!ac) setup(); } catch (_) { return false; } on = v; if (on) { ac.resume(); if (!held) tune.play().catch(() => { }); } else { tune.pause(); ac.suspend(); } return on; },
    skip(d) { const first = !ac; select(cur + d); if (!on) this.toggle(true); return first; },
    // la table écoute YouTube : la musique locale se tait, les bruitages restent. b : la vidéo tourne
    hold(v, b) { beat = b; if (v === held) return; held = v; if (ac) v ? tune.pause() : on && tune.play().catch(() => { }); if (!v) info('ok'); }, get ducked() { return wantDuck < 1; },
    watch(fn) { onChange = fn; info('ok'); },
    // niveau du morceau, mesuré avant le volume : la radio bouge pareil même quand la musique est basse
    levels() { if (held && on && beat) { const t = performance.now() / 1000; kick = Math.exp(-((t * 1.65) % 1) * 5) * .9; for (let i = 0; i < 9; i++) bars[i] += (Math.max(0, .35 + .3 * Math.sin(t * (2.1 + i * .63) + i * 2) * Math.sin(t * .9 + i) + kick * (.5 - i * .045)) - bars[i]) * .4; return { on: true, kick, bars }; } if (!on || !ana || !ready || tune.paused) { kick *= .9; bars.forEach((v, i) => bars[i] = v * .88); return { on: false, kick, bars }; } ana.getByteFrequencyData(bins); let b = 0; for (let i = 1; i < 5; i++) b += bins[i] / 1020; slow += (b - slow) * .06; const hit = Math.max(0, b - slow); peak = Math.max(peak * .997, hit, .012); kick = Math.max(kick * .87, hit > peak * .3 ? Math.min(1, hit / peak) ** 1.3 : 0); for (let i = 0; i < 9; i++) { const lo = Math.floor(1.75 ** i) + i, hi = Math.floor(1.75 ** (i + 1)) + i + 1; let m = 0; for (let q = lo; q < hi; q++) m = Math.max(m, bins[q] || 0); bars[i] = m / 255; } return { on: true, kick, bars }; },
    flick() { if (on) hiss(ac.currentTime, .05, 2600, .22); },
    hit() { if (!on) return; const t = ac.currentTime, o = ac.createOscillator(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(36, t + .5); o.connect(env(t, .004, .5, .9)); o.start(t); o.stop(t + 1); hiss(t, .09, 1500, .25); },
    // bruitages des gestes
    fx(k) { if (!on) return; const t = ac.currentTime; if (k === 'swing') { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; b.type = 'bandpass'; b.Q.value = 2.2; b.frequency.setValueAtTime(500, t); b.frequency.exponentialRampToValueAtTime(2600, t + .11); b.frequency.exponentialRampToValueAtTime(600, t + .24); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.32, t + .1); g.gain.exponentialRampToValueAtTime(.0001, t + .26); s.connect(b).connect(g).connect(master); s.start(t, Math.random() * .5, .3); } else if (k === 'light') { hiss(t, .03, 4200, .4); hiss(t + .09, .035, 3600, .45); hiss(t + .12, .5, 900, .12); } else if (k === 'puff') hiss(t, .9, 1100, .16); else hiss(t, .06, 2200, .14); },
    // premier gros coup de la base : la musique baisse le temps du clip
    three() { if (!on || !clip || performance.now() - lastClip < GAP) return false; lastClip = performance.now(); const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = clip; g.gain.value = CLIP; s.connect(g).connect(master); s.start(); wantDuck = .35; ramp(); clearTimeout(duck); duck = setTimeout(() => { wantDuck = 1; ramp(); }, clip.duration * 1000); return true; },
    // petit son de meme, joué une fois : la musique baisse le temps qu'il passe
    meme(f) {
      if (!on || !f || performance.now() - lastClip < GAP) return; lastClip = performance.now(); const plain = () => { const a = new Audio(f); a.volume = .18; a.play().catch(() => { }); }; // secours : simple lecteur audio du navigateur
      if (!ac) return plain(); const wake = ac.state === 'running' ? Promise.resolve() : ac.resume();
      const b = memes.get(f) || grab(f).then(x => new Promise((ok, no) => ac.decodeAudioData(x, ok, no))); memes.set(f, b);
      Promise.all([b, wake]).then(([buf]) => { if (ac.state !== 'running') throw 0; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf; g.gain.value = .18; s.connect(g).connect(master); s.start(); wantDuck = .3; ramp(); clearTimeout(duck); duck = setTimeout(() => { wantDuck = 1; ramp(); }, buf.duration * 1000 + 200); }).catch(() => { memes.delete(f); plain(); });
    },
    debug: () => ({ on, cur, ready, dur: tune && tune.duration, trim: trim && trim.gain.value, held: [...urls.keys()], seek: s => tune.currentTime = s, gain: bg && bg.gain.value, t: tune && tune.currentTime, paused: tune && tune.paused, clip: clip && clip.duration, tune })
  };
})();
