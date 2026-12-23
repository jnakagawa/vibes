/* Mah Jongg Parlor: screens, input and the live table.
   One player's page runs the table (G) and shares its state; everyone else sends one move at a time.
   If that player leaves, another player's page carries the same state on. */
{
  const M = window.MJ, A = window.ART, $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const mem = {};
  const store = {
    get(k) { try { const v = localStorage.getItem('mjp.' + k); return v ? JSON.parse(v) : mem[k]; } catch { return mem[k]; } },
    set(k, v) { mem[k] = v; try { v == null ? localStorage.removeItem('mjp.' + k) : localStorage.setItem('mjp.' + k, JSON.stringify(v)); } catch {} }
  };
  const WEB = !!window.MJ_LINK;                          // on its own website, every table is a link
  const slugify = x => String(x || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').slice(0, 40).replace(/^-+|-+$/g, '');
  const uid = () => [...crypto.getRandomValues(new Uint8Array(WEB ? 16 : 6))].map(b => b.toString(16).padStart(2, '0')).join('');
  const clean = s => String(s ?? '').replace(/[^\p{L}\p{N} .'-]/gu, '').trim().slice(0, 14);

  const set = Object.assign({ size: 0, look: 'std', classic: 0, sound: 1, voice: 0, helper: 1, splash: 1 }, store.get('set'));
  const prof = Object.assign({ n: '', av: Math.random() * 8 | 0, cid: uid(), by: '' }, store.get('prof'));
  let signed = !!store.get('signed') && !!prof.n;
  let G = null, V = null, at = store.get('at') || null;       // hosted table, table shown, table id joined
  let room = null, live = 'wait', peers = [], me = '', seen = {}, seq = 0, lostAt = 0, up = 0, hb = 0;
  let rack = [], sel = new Set(), ru = 0, busy = -1, mute = false, ln = 0, lastV = '', shown = '', dlgKind = '', dlgFrom = null;

  /* ---------- sound and speech ---------- */
  let ac = null;
  function beep(list) {
    if (!set.sound || !ac) return;
    list.forEach(([f, t, d]) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(.14, ac.currentTime + t); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + t + d); o.connect(g).connect(ac.destination); o.start(ac.currentTime + t); o.stop(ac.currentTime + t + d); });
  }
  const SND = { clack: [[900, 0, .05], [420, .02, .07]], turn: [[660, 0, .18], [880, .14, .28]], call: [[880, 0, .14], [880, .2, .14], [1100, .4, .25]], win: [[523, 0, .2], [659, .16, .2], [784, .32, .2], [1047, .48, .6]] };
  addEventListener('pointerdown', () => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch {} });
  function tell(x, cut) {
    if (!x) return;
    $('live').textContent = x;
    if (set.voice && window.speechSynthesis) { if (cut) speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(x); u.rate = 1.05; speechSynthesis.speak(u); }
  }
  let tt = 0;
  function toast(x) { $('toast').textContent = x; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => $('toast').hidden = true, 4500); tell(x); }

  /* ---------- live table ---------- */
  const okStr = s => typeof s === 'string' && /^[0-9a-z]*$/.test(s) && s.length < 160;
  const good = new WeakMap();
  function table(p) {                                    // a peer's shared table, or null if it is not well formed
    const t = p.presence && p.presence.tb;
    if (!t || typeof t !== 'object') return null;
    if (good.has(t)) return good.get(t);
    let ok = false;
    try {
      ok = typeof t.id === 'string' && /^[0-9a-z-]{1,40}$/.test(t.id) && okStr(t.wall) && okStr(t.disc) && okStr(t.drawn) && ['wait', 'char', 'vote', 'play', 'call', 'over'].includes(t.ph) && Array.isArray(t.seats) && t.seats.length === 4 && Array.isArray(t.log) && t.log.every(x => typeof x === 'string')
        && [t.ep, t.v, t.ln, t.turn, t.dealer, t.step, t.gm].every(Number.isFinite) && t.turn >= 0 && t.turn < 4 && t.cfg && typeof t.opts === 'object' && typeof t.resp === 'object'
        && t.seats.every(s => typeof s.n === 'string' && okStr(s.h) && okStr(s.got) && (s.pick === null || okStr(s.pick)) && Number.isFinite(s.sc) && Array.isArray(s.e) && s.e.every(e => okStr(e.t) && e.k >= 0 && e.k < 35))
        && (!t.last || (t.last.k >= 0 && t.last.k < 36 && t.last.by >= 0 && t.last.by < 4)) && (t.ph !== 'over' || (t.over && Array.isArray(t.over.pay) && (t.over.w < 0 || M.HANDS[t.over.hi])));
    } catch {}
    const r = ok ? t : null;
    good.set(t, r);
    return r;
  }
  const who = p => ({ n: clean(p.presence.n) || 'Player', av: p.presence.av | 0, cid: String(p.presence.cid || '').slice(0, 40), by: p.by || '' });
  const mine = () => ({ n: prof.n, av: prof.av, cid: prof.cid, by: prof.by });
  const pub = x => { if (room) room.presence(x).catch(() => {}); };
  const copy = x => JSON.parse(JSON.stringify(x));
  const others = () => peers.filter(p => p.peer !== me && p.kind !== 'agent' && p.presence && p.presence.n);
  const newer = (a, ap, b, bp) => (a.ep - b.ep || a.gm - b.gm || a.ln - b.ln || (ap < bp ? 1 : -1)) > 0;   // of two copies of a table, which one stands
  const hostOf = id => { let h = null; for (const p of others()) { const t = table(p); if (t && t.id === id && (!h || newer(t, p.peer, h.t, h.p.peer))) h = { p, t }; } return h; };
  const seatPeer = (s, list) => list.find(p => { const w = who(p); return w.cid === s.cid || (w.by && w.by === s.by); });

  function share() { if (!WEB || !want) store.set('g', G); if (G) pub({ tb: G }); V = G; draw(); }
  function send(a) {
    if (!V) return;
    if (G) {
      const e = M.act(G, M.seatOf(G, mine()), a, Date.now());
      if (e) toast(e); else share();
    } else { busy = V.v; pub({ act: Object.assign({ n: ++seq, tb: V.id }, a) }); setTimeout(() => { if (busy >= 0) { busy = -1; draw(); } }, 5000); draw(); }
  }
  function track() {
    const now = Date.now(), ids = {};
    for (const p of others()) { ids[p.peer] = 1; const s = seen[p.peer] || (seen[p.peer] = { hb: -1, at: now }); if (s.hb !== p.presence.hb) { s.hb = p.presence.hb; s.at = now; } }
    for (const k in seen) if (!ids[k]) delete seen[k];
  }
  const fresh = (p, ms) => seen[p.peer] && Date.now() - seen[p.peer].at < ms;

  function net() {                                       // runs on every room change and four times a second
    track();
    const now = Date.now(), all = others();
    up = room && room.connected() ? up || now : 0;
    const held = WEB && want && G && !up && G.seats.some((s, i) => !s.bot && !s.away && i !== M.seatOf(G, mine()));   // offline with friends at the table: pause
    if (G) {
      const rival = hostOf(G.id);
      if (rival && !rival.t.ho && newer(rival.t, rival.p.peer, G, me)) { G = null; store.set('g', null); pub({ tb: null }); }
    }
    if (held) { /* wait for the connection */ }
    else if (G) {
      let ch = false;
      for (const p of all) {
        const a = p.presence.act;
        if (!a || a.tb !== G.id || !(a.n > (G.seq[p.peer] || 0))) continue;
        G.seq[p.peer] = a.n; ch = true;
        const w = who(p);
        if (a.t === 'sit') { if (!G.cfg.lock || M.seatOf(G, w) >= 0) M.sit(G, w); continue; }
        const i = M.seatOf(G, w);
        if (i < 0) continue;
        if (a.t === 'cfg') { setCfg(a.k, a.v); continue; }
        if (a.t === 'leave') M.leave(G, i); else M.act(G, i, a, now);
      }
      // remember who has left too, so a brief dropout cannot replay an old move
      const ids = Object.keys(G.seq); if (ids.length > 24) for (const k of ids) if (!all.some(p => p.peer === k)) delete G.seq[k];
      G.seats.forEach((s, i) => {
        if (s.bot || i === M.seatOf(G, mine())) { if (s.away) { s.away = 0; ch = true; } return; }
        const p = seatPeer(s, all), here = p && fresh(p, 75000);
        if (here) { s.gone = 0; if (s.away) { s.away = 0; G.v++; ch = true; } }
        else if (!s.away) { if (!s.gone) s.gone = now; else if (now - s.gone > 12000) { s.away = 1; s.gone = 0; G.log.push(s.n + ' lost connection. The computer is filling in'); G.ln++; if (G.log.length > 7) G.log.shift(); G.v++; ch = true; } }
      });
      if (G.ph !== 'wait' && M.tick(G, now)) ch = true;
      if (ch) share();
    } else if (at) {
      const h = hostOf(at);
      if (h) {
        const lost = h.t.ho || !fresh(h.p, 30000), was = lostAt;
        if (!lost) lostAt = 0;                            // clear this first, or the screen keeps saying it is reconnecting
        if (V !== h.t || (was && !lostAt)) { V = h.t; if (busy !== V.v) busy = -1; draw(); }
        if (lost) heir(h.p, h.t.ho ? 0 : 1);
      } else if (V && V.id === at) {
        if (!lostAt || !room || !room.connected()) lostAt = now;
        if (now - lostAt > 8000 && live === 'on' && room.connected()) heir(null, 1);
      }
    }
    if (WEB) { settle(); keep(); return; }
    if (!at) lobby();
  }
  function heir(old, gone) {                             // the first player still here carries the table on
    if (document.hidden || (gone && !(up && Date.now() - up > 6000))) return;   // never take over while our own connection is in doubt
    const all = others().filter(p => p !== old && fresh(p, 40000)), oc = old && who(old).cid;
    for (const s of V.seats) {
      if (s.bot || s.cid === oc) continue;
      if (s.cid === prof.cid || (prof.by && s.by === prof.by)) {
        G = copy(V); G.ep++; G.v++; G.seq = {}; G.t = Date.now(); delete G.ho;
        for (const p of others()) if (p.presence.act) G.seq[p.peer] = p.presence.act.n | 0;
        if (gone && oc) { const x = G.seats.find(q => q.cid === oc); if (x) x.away = 1; }
        lostAt = 0; share(); return;
      }
      if (seatPeer(s, all)) return;
    }
  }
  setInterval(() => { const now = Date.now(); if (now - hb > 5000) { hb = now; pub({ hb: Math.floor(now / 1000) }); } if (signed) net(); }, 250);

  const CFG = { char: [0, 1], skill: [0, 1], pace: [0, 1, 2], timer: [0, 20, 45], lock: [0, 1] };
  function setCfg(k, v) { if (Object.hasOwn(CFG, k) && CFG[k].includes(v) && (G.ph === 'wait' || k === 'lock')) { G.cfg[k] = v; G.v++; } }
  function enter(id) { at = id; store.set('at', id); rack = []; sel.clear(); ln = 0; lastV = ''; lostAt = 0; busy = -1; shown = ''; }
  function host(quick) {
    G = M.table(uid(), mine(), store.get('cfg'));
    enter(G.id); if (quick) M.deal(G, Date.now()); share();
  }
  function join(id) {
    const h = hostOf(id);
    if (!h) return toast('That table has just closed.');
    if (M.seatOf(h.t, mine()) < 0 && !h.t.seats.some(s => s.bot)) return toast('That table already has four players.');
    enter(id); V = h.t; pub({ act: { n: ++seq, tb: id, t: 'sit' } }); draw();
  }
  function leave() {
    if (G) {
      M.leave(G, M.seatOf(G, mine()));
      if (G.seats.some(s => !s.bot && !s.away)) { G.ho = 1; G.v++; pub({ tb: G }); const id = G.id; setTimeout(() => { if (!G || G.id === id) pub({ tb: null }); }, 9000); }
      else pub({ tb: null });
    } else if (V) pub({ act: { n: ++seq, tb: V.id, t: 'leave' } });
    if (WEB) { if (want) store.set('t.' + want, null); hang(); front(); }
    G = V = null; store.set('g', null); enter(null); draw();
  }

  /* ---------- website tables: one link each ---------- */
  let want = '', wmsg = '', began = 0, since = 0, asked = 0, kept = '';
  const link = () => location.origin + location.pathname + '#' + want;
  const front = () => { if (location.hash) history.pushState(null, '', location.pathname); };
  function hang() { const r = room; room = null; want = ''; peers = []; seen = {}; live = 'off'; if (r) setTimeout(() => r.leave(), 1500); }
  function visit(slug, push) {                            // go to a table by its link
    if (room) hang();
    G = V = null; store.set('g', null); wmsg = ''; enter(slug); want = slug; live = 'wait'; began = Date.now(); since = 0; asked = 0; kept = '';
    if (push) history.pushState(null, '', '#' + slug);
    store.set('recent', [slug, ...(store.get('recent') || []).filter(x => x !== slug)].slice(0, 5));
    const r = room = window.MJ_LINK.join(slug);
    r.onConnection(c => { if (r !== room) return; live = c ? 'on' : 'wait'; if (c && !since) since = Date.now(); draw(); });
    r.onPeers(({ peers: p }) => { if (r !== room) return; peers = p; me = p[0].peer; net(); });
    hello(); draw();
  }
  function settle() {                                     // find the table behind the link, or open it
    if (room && !since && !wmsg && Date.now() - began > 15000) { wmsg = 'Still trying to connect. Check that this device is online.'; shown = ''; draw(); }
    if (!room || G || !since) return;
    const now = Date.now(), h = hostOf(want);
    if (!h) {
      if (V || now - since < 3500 || !room.connected()) return;
      const k = store.get('t.' + want), old = k && now - k.at < 12 * 3600e3 && M.seatOf(k.v, mine()) >= 0;
      if (old) { G = k.v; G.t = now; G.seq = {}; delete G.ho; } else G = M.table(want, mine(), store.get('cfg'));
      G.id = want; share(); return;
    }
    if (M.seatOf(h.t, mine()) >= 0) return;
    if (h.t.cfg.lock || !h.t.seats.some(s => s.bot)) { wmsg = h.t.cfg.lock ? 'This table is locked. Ask someone at the table to unlock it.' : 'This table already has four players.'; const x = want; hang(); V = null; enter(x); draw(); return; }
    if (now - asked > 2500) { asked = now; pub({ act: { n: ++seq, tb: want, t: 'sit' } }); }
  }
  const keep = () => { if (!want || !V || M.seatOf(V, mine()) < 0) return; const k = V.ep + '.' + V.v; if (k !== kept) { kept = k; store.set('t.' + want, { v: V, at: Date.now() }); } };
  function route() {
    const slug = slugify(location.hash.slice(1));
    if (slug.length > 2) { if (signed) { if (want !== slug) visit(slug); } else { at = slug; shown = ''; draw(); } return; }
    if (want) hang();
    const g = store.get('g'); live = 'off'; V = null;
    if (g && signed) { G = V = g; G.t = Date.now(); at = g.id; } else { G = null; enter(null); }
    shown = ''; draw();
  }
  if (WEB) { addEventListener('popstate', route); addEventListener('hashchange', route); }
  async function copyLink() {
    try { await navigator.clipboard.writeText(link()); toast('Link copied. Paste it in a text to your friends.'); }
    catch { const f = document.querySelector('#dlg[open] .lnk') || document.querySelector('.lnk'); if (f) { f.focus(); f.select(); } toast('Press and hold the link to copy it.'); }
  }
  const linkBox = () => `<div class="linkbox"><label><b>Your table’s link</b><input class="lnk" type="text" readonly value="${esc(link())}"></label><div class="row">${btn('copy', 'Copy link', 'go')}${navigator.share ? btn('sharelink', 'Send link…') : ''}</div></div>`;

  async function connect() {
    if (WEB) { route(); return; }
    const cap = window.claude && window.claude.use ? window.claude : null;
    const saved = store.get('g');
    const resume = () => { if (saved && at === saved.id && !G && !hostOf(at)) { G = saved; G.t = Date.now(); share(); } else if (at && !V && !hostOf(at)) { enter(null); draw(); } };
    if (!cap) { live = 'off'; resume(); draw(); return; }
    const slow = setTimeout(() => { if (live === 'wait') { live = 'off'; resume(); draw(); } }, 8000);
    cap.use('user').then(async u => {
      if (!u) return;
      const m = await u.me();
      prof.by = m.id || '';
      const f = $('nm');
      if (m.name && f && !f.value) f.value = clean(m.name.split(' ')[0]);
      if (m.name && $('cl')) $('cl').textContent = 'You are signed in to Claude as ' + m.name + '. This is the name friends will see at the table.';
    }).catch(() => {});
    room = await cap.use('room').catch(() => null);
    clearTimeout(slow);
    if (!room) { live = 'off'; resume(); draw(); return; }
    let first = true;
    const dead = () => { live = 'off'; room = null; draw(); };
    room.onConnection(c => { live = c ? 'on' : 'wait'; draw(); }, dead);
    room.onPeers(({ peers: p }) => {
      peers = p; const s = p.find(x => x.sameTab); if (s) me = s.peer;
      if (first) { first = false; if (signed) hello(); setTimeout(() => { resume(); if (at && !G && hostOf(at)) join(at); }, 2500); }
      if (signed) net();
    });
  }
  const hello = () => pub({ n: prof.n, av: prof.av, cid: prof.cid, hb: Math.floor(Date.now() / 1000), tb: G || null });

  /* ---------- screens ---------- */
  function put(el, html) {                                // redraw only what changed, and keep the keyboard focus
    if (!el || el._h === html) return;
    const f = document.activeElement, key = f && el.contains(f) ? f.dataset.k || f.id : '', top = el.scrollTop;
    el._h = html; el.innerHTML = html; el.scrollTop = top;
    if (key) { const n = [...el.querySelectorAll('[data-k],[id]')].find(x => x.dataset.k === key || x.id === key); if (n) n.focus({ preventScroll: true }); }
  }
  const btn = (a, label, cls, k) => `<button data-a="${a}" data-k="${esc(k || a)}" class="${cls || ''}">${label}</button>`;
  const bar = t => `<div class="bar"><span>${t}</span></div>`;
  function apply() {
    const r = document.documentElement; r.dataset.size = set.size; r.dataset.look = set.look;
    $('sprite').innerHTML = A.sprite(set.classic); store.set('set', set); cols();
  }
  const cols = () => { const w = innerWidth, n = w > 900 ? (set.size > 1 && w < 1250 ? 7 : 14) : w > 620 ? (set.size ? 7 : 14) : [7, 6, 5][set.size]; document.documentElement.style.setProperty('--cols', n); };
  addEventListener('resize', cols);

  function draw() {
    const scr = !signed ? 'logon' : at && V ? 'table' : WEB && at ? 'door' : 'lobby';
    if (scr !== shown) { shown = scr; $('desk').className = scr === 'table' ? 'play' : ''; $('desk').innerHTML = ({ logon, table: frame, lobby: WEB ? foyer : hall, door })[scr](); if (scr === 'logon') pics(); }
    if (scr === 'lobby') WEB ? turl() : lobby(); if (scr === 'table') game();
    if (WEB) { const h = V && want ? V.seats.filter(s => !s.bot && !s.away).length : 0; $('stat').textContent = h && live === 'on' ? h + (h === 1 ? ' person' : ' people') + ' at this table' : want ? 'Connecting…' : 'Ready'; return; }
    $('stat').textContent = !signed ? 'Ready' : live === 'on' ? 'Online: ' + (others().length + 1) + (others().length ? ' players' : ' player') : live === 'wait' ? 'Connecting…' : 'Offline';
  }

  function logon() {
    return `<section class="win" id="logon" aria-label="Log on">${bar('Log On to Mah Jongg Parlor')}
    <div class="poster" aria-hidden="true">${[19, 31, 4, 34, 35, 13, 28].map((k, i) => A.tile(k).replace('class="t "', `class="t" style="--i:${i - 3}"`)).join('')}</div>
    <form class="pad" id="lf"><h2>${WEB && at ? 'You’re invited to “' + esc(at.replace(/-/g, ' ')) + '”' : 'Welcome to Mah Jongg Parlor'}</h2><p id="cl">Type the name your friends will see at the table.</p>
    <p><label for="nm"><b>Your name</b></label><input id="nm" type="text" maxlength="14" autocomplete="nickname" value="${esc(prof.n)}"></p>
    <fieldset><legend>Your picture</legend><div class="pics" id="pics"></div></fieldset>
    <fieldset><legend>Size of words and tiles</legend><div class="row">${['Standard', 'Large', 'Extra large'].map((x, i) => `<button type="button" data-a="size" data-x="${i}" data-k="size${i}" aria-pressed="${set.size === i}">${x}</button>`).join('')}</div></fieldset>
    <div class="row"><button class="go" type="submit">${WEB && at ? 'Sit down and play' : 'OK, log on'}</button></div></form></section>`;
  }
  const pics = () => put($('pics'), A.AV.map(([n, s], i) => `<button type="button" data-a="av" data-x="${i}" data-k="av${i}" aria-label="${n}" aria-pressed="${prof.av === i}">${s}</button>`).join(''));

  const IDEAS = ['friday-night', 'lucky-dragons', 'kitchen-table', 'three-flowers', 'jokers-wild', 'maj-and-tea'];
  function foyer() {
    const idea = IDEAS[Math.random() * IDEAS.length | 0] + '-' + (10 + Math.random() * 90 | 0), rec = store.get('recent') || [];
    return `<section class="win" id="lobby" aria-label="Lobby">${bar('Mah Jongg Parlor')}
    <div class="pad"><h2>Hello, ${esc(prof.n)}</h2><div class="two"><div>
    <form id="tf" class="up pad"><h3>Make a link for your table</h3><p><label for="tn">Name your table. Friends who open the link sit down with you.</label><input id="tn" type="text" maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" value="${idea}"></p><p class="url" id="turl"></p><button class="go" type="submit">Open this table</button></form>
    ${rec.length ? `<h3 style="margin-top:16px">Your tables</h3><ul class="list in" style="min-height:0">${rec.map(x => `<li><span class="g"><b>${esc(x)}</b></span><button data-a="visit" data-x="${esc(x)}">Sit down</button></li>`).join('')}</ul>` : ''}</div>
    <div><button class="big" data-a="quick">${A.ICON.game}<span>Practice alone<small>You against three computer players</small></span></button>
    <button class="big" data-a="card">${A.ICON.card}<span>See the card</span></button>
    <button class="big" data-a="rules">${A.ICON.help}<span>How to play</span></button>
    <button class="big" data-a="disp">${A.ICON.view}<span>Display and sound</span></button></div></div></div></section>`;
  }
  const turl = () => { if ($('turl')) $('turl').textContent = location.host + location.pathname + '#' + (slugify($('tn').value) || '…'); };
  const door = () => `<section class="win" id="logon">${bar('Mah Jongg Parlor')}<div class="pad"><h2>${esc(at.replace(/-/g, ' '))}</h2><p>${wmsg ? esc(wmsg) : 'Finding your table…'}</p><div class="row">${wmsg ? btn('again', 'Try again', 'go') : ''}${btn('home', 'Go to the front page')}</div></div></section>`;

  function hall() {
    return `<section class="win" id="lobby" aria-label="Lobby">${bar('Mah Jongg Parlor')}
    <div class="pad"><h2 id="hi"></h2><div class="two"><div>
    <h3>Tables open now</h3><ul class="list in" id="tabs"></ul>
    <button class="big go" data-a="host">${A.ICON.game}<span>Open a table<small>Friends join you. Computers fill empty chairs.</small></span></button>
    <button class="big" data-a="quick">${A.ICON.game}<span>Practice alone<small>You against three computer players</small></span></button></div>
    <div><h3>Players here</h3><ul class="list in" id="ppl"></ul>
    <button class="big" data-a="invite">${A.ICON.people}<span>Invite friends</span></button>
    <button class="big" data-a="card">${A.ICON.card}<span>See the card</span></button>
    <button class="big" data-a="rules">${A.ICON.help}<span>How to play</span></button>
    <button class="big" data-a="disp">${A.ICON.view}<span>Display and sound</span></button></div></div></div></section>`;
  }
  function lobby() {
    if (shown !== 'lobby') return;
    put($('hi'), 'Hello, ' + esc(prof.n));
    const ts = {};
    others().forEach(p => { const t = table(p); if (t && !t.ho && fresh(p, 75000)) ts[t.id] = t; });
    put($('tabs'), Object.values(ts).map(t => {
      const hum = t.seats.filter(s => !s.bot), full = hum.length === 4 && M.seatOf(t, mine()) < 0;
      return `<li>${A.avatar(hum[0] || t.seats[0])}<span class="g"><b>${esc((hum[0] || t.seats[0]).n)}’s table</b>${esc(hum.map(s => s.n).join(', '))}. ${t.ph === 'wait' ? 'Waiting to start' : 'Game ' + t.gm + ' in progress'}</span>${full ? 'Full' : `<button class="go" data-a="join" data-x="${esc(t.id)}" data-k="j${esc(t.id)}">Sit down</button>`}</li>`;
    }).join('') || `<li>${live === 'on' ? 'No tables yet. Open one and your friends will see it here.' : live === 'wait' ? 'Looking for tables…' : 'Online play is not available in this view. You can still practice alone.'}</li>`);
    put($('ppl'), `<li>${A.avatar(prof)}<span class="g"><b>${esc(prof.n)}</b>You</span></li>` + others().filter(p => fresh(p, 75000)).map(p => { const w = who(p); return `<li>${A.avatar(w)}<span class="g"><b>${esc(w.n)}</b>${table(p) || p.presence.act && p.presence.act.t !== 'leave' ? 'At a table' : 'In the lobby'}</span></li>`; }).join(''));
  }

  function frame() {
    return `<section class="win" id="table" aria-label="Game table">${bar('Mah Jongg Parlor')}
    <nav class="menu" aria-label="Game menu">${[['card', 'The card'], ['rules', 'How to play'], ['disp', 'Display and sound'], ['invite', 'Invite'], ['say', 'Say something'], ['leave', 'Leave table']].map(([a, l]) => btn(a, l)).join('')}</nav>
    <div id="felt"><div class="seat" id="s-l"></div><div class="seat" id="s-a"></div><div class="seat" id="s-r"></div><div id="mid"></div><div id="wait" class="up" hidden></div>
    <section id="me" aria-label="Your tiles"><div id="say" class="in" aria-live="off"></div><div id="acts"></div><div id="mine"></div><div id="rack" role="group" aria-label="Your rack"></div><div id="help" class="up"></div></section></div></section>`;
  }

  const setHtml = e => `<span role="img" aria-label="${esc(e.t.length + ' ' + M.name(e.k) + (e.t.includes('z') ? ', with a joker' : ''))}">${[...e.t].map(c => A.tile(M.kind(c))).join('')}</span>`;
  function seatHtml(i, my) {
    const s = V.seats[i], ch = passing(), on = ch ? V.ph === 'char' && i === target(my) : V.ph === 'play' && V.turn === i;
    const p = s.bot ? null : seatPeer(s, others()), q = p && p.presence.say, b = q && Date.now() / 1000 - q.t < 9 ? String(q.x).slice(0, 60) : '';
    return [on, `<div class="nm">${A.avatar(s)}<span>${esc(s.n)}</span>${V.dealer === i ? '<b>East</b>' : ''}</div><div class="in2">${on && ch ? '<div class="gets">Gets your tiles</div>' : ''}${b ? `<div class="bub">${esc(b)}</div>` : ''}<div>${ch ? (s.pick === null ? 'Choosing' : 'Ready') : s.bot ? 'Computer' : s.away ? 'Away' : ['You', 'On your right', 'Across from you', 'On your left'][(i - my + 4) % 4]}, <span class="nb"><b>${s.sc}</b> points</span></div><div class="backs" aria-hidden="true">${A.tile(-1).repeat(s.h.length)}</div><div class="sets">${s.e.map(setHtml).join('')}</div></div>`];
  }

  /* ---------- the Charleston panel ---------- */
  const passing = () => V.ph === 'char' || V.ph === 'vote';
  const target = my => (my + { right: 1, across: 2, left: 3, courtesy: 2 }[M.STEPS[V.step]]) % 4;
  function charleston(s, my, ps) {
    const vote = V.ph === 'vote', cur = vote ? 3 : V.step, dir = M.STEPS[V.step], tn = esc(V.seats[target(my)].n), done = s.pick !== null;
    const AR = { right: '→', across: '↑', left: '←', courtesy: '⇅' };
    const chip = i => `<li class="${i === V.step && !vote ? 'cur' : i < cur ? 'did' : ''}" ${i === V.step && !vote ? 'aria-current="step"' : ''} aria-label="${M.STEPS[i]}${i < cur ? ', done' : ''}"><i>${i < cur ? '✓' : AR[M.STEPS[i]]}</i></li>`;
    const track = [['First', [0, 1, 2]], ['Second', [3, 4, 5]], ['Trade', [6]]].map(([n, l]) => `<div><b>${n}</b><ol>${l.map(chip).join('')}</ol></div>`).join('');
    const blind = V.step === 2 || V.step === 5, tiles = done && !vote ? [...s.pick].map(c => A.tile(M.kind(c))) : ps.map(r => `<button data-a="tile" data-x="${r.u}" data-k="s${r.u}" aria-label="Take back ${M.name(M.kind(r.c))}">${A.tile(M.kind(r.c))}</button>`);
    const slots = [0, 1, 2].map(i => tiles[i] ? `<span class="slot">${tiles[i]}</span>` : `<span class="slot empty">${blind ? '?' : i + 1}</span>`).join('');
    const head = vote ? 'First round finished' : dir === 'courtesy' ? `Courtesy trade with ${tn}` : `Pass ${dir} to ${tn}`;
    return `<section class="char up" aria-label="The Charleston"><div class="bar"><span>The Charleston</span></div><div class="cbody"><div class="track">${track}</div><div class="tray"><h2>${head}</h2>${vote ? '<p>Everyone must agree to go round again.</p>' : `<div class="slots"><span class="arrow" aria-hidden="true">${AR[dir]}</span>${slots}</div>`}</div></div></section>`;
  }

  function syncRack(s) {
    const left = [...s.h];
    rack = rack.filter(r => { const i = left.indexOf(r.c); if (i < 0) { sel.delete(r.u); return false; } left.splice(i, 1); r.nw = false; return true; });
    if (!rack.length && left.length > 5) left.sort((a, b) => ord(a) - ord(b));
    const fresh = left.length < 5; left.forEach(c => rack.push({ u: ++ru, c, nw: fresh }));
    if (passing()) { const g = [...s.got]; rack.forEach(r => { const i = g.indexOf(r.c); r.nw = i >= 0; if (r.nw) g.splice(i, 1); }); }
    if (left.length && V.ph !== 'play') rack.sort((a, b) => ord(a.c) - ord(b.c));
  }
  const ord = c => { const k = M.kind(c); return k === M.JK ? -2 : k === M.FL ? -1 : k; };
  const picked = () => rack.filter(r => sel.has(r.u));

  function game() {
    if (shown !== 'table' || !V) return;
    const my = M.seatOf(V, mine());
    if (my < 0) { $('say').textContent = 'Taking your seat…'; return; }
    const s = V.seats[my], playing = V.ph !== 'wait', key = V.id + '.' + V.ep + '.' + V.v, news = key !== lastV, was = lastV; lastV = key;
    if (news) { syncRack(s); if (V.ph === 'play' && V.turn === my) mute = false; }
    ['r', 'a', 'l'].forEach((d, j) => { const [on, h] = seatHtml((my + j + 1) % 4, my), el = $('s-' + d); put(el, h); el.classList.toggle('on', on); });
    $('wait').hidden = playing; $('mid').hidden = !playing; $('me').hidden = !playing;
    $('s-l').hidden = $('s-a').hidden = $('s-r').hidden = !playing;
    if (!playing) { waiting(my); return; }

    const L = V.last, from = L && V.seats[L.by];
    const ps = picked(), ch = passing();
    $('felt').classList.toggle('charl', ch); $('mid').classList.toggle('wide', ch);
    put($('mid'), ch ? charleston(s, my, ps) : `<div class="last">${L ? A.tile(L.k) + `<div>${L.by === my ? 'You' : esc(from.n)} threw<big>${M.name(L.k)}</big>` : A.tile(-1) + '<div>The wall'}<span>${V.wall.length} left</span></div></div><div class="pool" id="pool" role="group" aria-label="${V.disc.length} discarded tiles">${[...V.disc].map((c, i) => A.tile(M.kind(c), i === V.disc.length - 1 && V.ph === 'call' ? 'now' : '')).join('') || `<p class="open">${V.cfg.char ? 'The Charleston is over. ' : ''}${V.dealer === my ? 'You are' : esc(V.seats[V.dealer].n) + ' is'} East and ${V.dealer === my ? 'throw' : 'throws'} first.</p>`}</div>`);
    if (news && $('pool')) $('pool').scrollTop = 1e6;

    const names = ps.map(r => M.name(M.kind(r.c))), b = [];
    const wait = busy >= 0;
    let msg = '', cue = '';
    const dir = M.STEPS[V.step], to = target(my), tn = esc(V.seats[to].n);
    if (V.ph === 'char') {
      if (s.pick !== null) msg = 'Waiting for the others to pass…';
      else if (dir === 'courtesy') { msg = `Courtesy pass: choose up to three tiles to trade with ${tn}, or none.`; b.push(btn('pass', ps.length ? `Offer ${ps.length} to ${tn}` : 'Trade none', 'go')); }
      else {
        const blind = V.step === 2 || V.step === 5;
        msg = (s.got ? `You received ${[...s.got].map(c => M.name(M.kind(c))).join(', ')}. ` : '') + `<span class="${s.got ? 'dup' : ''}">Choose three tiles to pass ${dir} to ${tn}.</span>` + (blind ? ' You may choose fewer and pass the rest blind.' : '');
        if (ps.length === 3) b.push(btn('pass', `Pass these 3 ${dir}`, 'go')); else if (blind) b.push(btn('pass', `Pass ${ps.length} and ${3 - ps.length} blind`));
      }
      cue = s.pick === null ? 'pick' + V.step : '';
    } else if (V.ph === 'vote') {
      if (s.pick === null) { msg = 'Do you want a second Charleston? One “no” from anyone stops it.'; b.push(btn('yes', 'Yes, pass again', 'go'), btn('no', 'No, stop here')); cue = 'vote'; }
      else msg = 'Waiting for the others to decide…';
    } else if (V.ph === 'play' && V.turn === my) {
      const won = M.wins(s.h, s.e), sw = M.swaps(V, my);
      msg = (V.drawn ? `You drew ${M.name(M.kind(V.drawn))}. ` : '') + (won ? 'You have Mah Jongg!' : ps.length === 1 ? 'Throw it, or choose another.' : V.drawn ? 'Choose a tile to throw.' : 'Your turn. Choose a tile to throw.');
      if (won) b.push(btn('mj', 'Mah Jongg!', 'win1'));
      if (ps.length === 1) b.push(btn('throw', 'Throw ' + names[0], 'go'));
      sw.forEach((w, j) => b.push(`<button data-a="swap" data-x="${w.a}.${w.b}" data-k="sw${j}">Swap ${M.name(w.k)} for ${w.a === my ? 'your' : esc(V.seats[w.a].n) + '’s'} joker</button>`));
      cue = 'turn' + V.v;
    } else if (V.ph === 'call') {
      const o = V.opts[my], done = V.resp[my] !== undefined, nm = M.name(L.k);
      if (o && !done) {
        if (mute && !o.mj) { if (!wait) setTimeout(() => send({ t: 'resp', x: 'pass' }), 0); msg = `${esc(from.n)} threw ${nm}.`; }
        else {
          msg = `${esc(from.n)} threw ${nm}. Do you want it?` + (V.cfg.timer ? ` You have ${V.cfg.timer | 0} seconds.` : '');
          if (o.mj) b.push(btn('rmj', 'Mah Jongg!', 'win1'));
          (o.n || []).forEach(n => b.push(`<button class="go" data-a="take" data-x="${n | 0}" data-k="tk${n | 0}">Take for a set of ${n | 0}</button>`));
          b.push(btn('rpass', 'No, thanks'), btn('mute', 'Skip until my turn'));
          cue = 'call' + V.v;
        }
      } else msg = L.by === my ? `You threw ${nm}.` : `${esc(from.n)} threw ${nm}.` + (Object.keys(V.opts).some(p => V.resp[p] === undefined) ? ' Someone is thinking about it.' : '');
    } else if (V.ph === 'play') msg = `${esc(V.seats[V.turn].n)} is choosing a tile to throw.`;
    else if (V.ph === 'over') { msg = V.over.w < 0 ? 'The wall is empty. Nobody wins this game.' : `${V.over.w === my ? 'You have' : esc(V.seats[V.over.w].n) + ' has'} Mah Jongg!`; b.push(btn('deal', 'Deal the next game', 'go'), btn('result', 'See the winning hand')); }
    if ((lostAt && Date.now() - lostAt > 2500) || (WEB && want && live !== 'on')) msg = 'Reconnecting to the table…';
    b.push(btn('sort', 'Sort tiles')); if (ps.length === 1) b.push(btn('ml', '◀ Move'), btn('mr', 'Move ▶'));
    put($('say'), msg); put($('acts'), b.join(''));
    if (wait) $('acts').querySelectorAll('button').forEach(x => { if (!['sort', 'ml', 'mr'].includes(x.dataset.a)) x.disabled = true; }); else $('acts').querySelectorAll('button').forEach(x => x.disabled = false);
    put($('mine'), s.e.length ? `<div class="sets">${s.e.map(setHtml).join('')}</div>` : '');
    put($('rack'), rack.map(r => { const n = M.name(M.kind(r.c)); return `<button data-a="tile" data-x="${r.u}" data-k="t${r.u}" class="${r.nw ? 'new' : ''}" aria-pressed="${sel.has(r.u)}" aria-label="${n}${r.nw ? ', new' : ''}">${A.tile(M.kind(r.c))}</button>`; }).join(''));
    helper(s);

    if (news) {
      const add = Math.min(V.log.length, V.ln - ln), fresh = ln && add > 0 ? V.log.slice(-add) : [];
      ln = V.ln;
      const mineNow = cue && cue !== game.cue;
      game.cue = cue;
      const plain = $('say').textContent;
      if (V.ph === 'over' && was) { if (dlgKind !== 'result') result(); beep(SND.win); tell(plain, true); if (V.over.w === my) cascade(); }
      else {
        if (fresh.length && V.ph === 'call') beep(SND.clack);
        if (mineNow) beep(cue[0] === 'c' ? SND.call : SND.turn);
        tell([...fresh.filter(x => !mineNow || !/ threw /.test(x)), mineNow ? plain : ''].filter(Boolean).join('. '), mineNow);
      }
      if (V.ph !== 'over' && dlgKind === 'result') shut();
    }
  }

  function waiting(my) {
    const c = V.cfg, opt = (k, l, o) => `<p><label for="o-${k}"><b>${l}</b></label><select id="o-${k}" data-c="${k}">${o.map(([v, t]) => `<option value="${v}"${c[k] === v ? ' selected' : ''}>${t}</option>`).join('')}</select></p>`;
    const hum = V.seats.filter(s => !s.bot).length;
    put($('wait'), `${WEB && want ? linkBox() : ''}<h2>Who is playing</h2><div class="chairs">${V.seats.map((s, i) => `<div class="in">${A.avatar(s)}<span><b>${esc(s.n)}</b><br>${i === my ? 'You' : s.bot ? 'Computer, until a friend sits' : 'Ready'}</span></div>`).join('')}</div>
    ${G || WEB ? `<div class="two" style="grid-template-columns:repeat(auto-fit,minmax(13rem,1fr));gap:0 16px">${opt('char', 'Charleston', [[1, 'Yes, pass tiles first'], [0, 'No, start right away']])}${opt('skill', 'Computer players', [[1, 'Play well'], [0, 'Go easy on us']])}${opt('pace', 'Computer speed', [[0, 'Slow'], [1, 'Medium'], [2, 'Quick']])}${opt('timer', 'Time to call a tile', [[0, 'No limit'], [45, '45 seconds'], [20, '20 seconds']])}${WEB && want ? opt('lock', 'Who can sit down', [[0, 'Anyone with the link'], [1, 'Nobody new']]) : ''}</div>` : '<p>Anyone can deal when everybody is here.</p>'}
    <div class="row">${btn('deal', hum > 1 ? `Deal for ${hum} players` : 'Deal the tiles', 'go')}${WEB ? '' : btn('invite', 'Invite friends')}</div>`);
  }

  /* Closest hands, drawn as the tiles you hold (solid) and still need (faded) */
  function fill(H, h, exps) {
    const c = M.counts(h), out = H.groups.map(g => ({ k: g[0], n: g[1], have: 0, j: 0, up: 0 }));
    exps.forEach(e => { const g = out.find(x => !x.up && x.k === e.k && x.n === e.t.length); if (g) { g.up = 1; g.have = g.n; } });
    for (const small of [1, 0]) out.forEach(g => { if (!g.up && (g.n < 3) === !!small) { g.have = Math.min(g.n, c[g.k]); c[g.k] -= g.have; } });
    out.forEach(g => { if (!g.up && g.n > 2) { g.j = Math.min(g.n - g.have, c[M.JK]); c[M.JK] -= g.j; } });
    return out.map(g => `<span>${Array.from({ length: g.n }, (_, i) => i < g.have ? A.tile(g.k) : i < g.have + g.j ? A.tile(M.JK) : A.tile(g.k, 'no')).join('')}</span>`).join('');
  }
  function closest(s, n) { const seenLi = {}, out = []; for (const r of M.rank(s.h, s.e, M.visible(V))) if (!seenLi[r.H.li]) { seenLi[r.H.li] = 1; out.push(r); if (out.length >= n) break; } return out; }
  let helpKey = '';
  function helper(s) {
    $('help').hidden = V.ph === 'over';
    const k = [set.helper, V.id, V.gm, s.h, s.e.map(e => e.t).join(), V.disc.length].join('|');
    if (k === helpKey && $('help')._h) return; helpKey = k;
    put($('help'), `<label class="chk"><input type="checkbox" id="hp" data-s="helper"${set.helper ? ' checked' : ''}><b>Show my closest hands</b></label>` + (set.helper ? closest(s, 8).map(r => `<div class="near"><b>${r.d === 0 ? 'Complete' : r.d === 1 ? 'Needs 1 tile' : 'Needs ' + r.d + ' tiles'}</b><div>${fill(r.H, s.h, s.e)}</div></div>`).join('') || '<p>No hand on the card fits these tiles any more.</p>' : ''));
  }

  /* ---------- windows ---------- */
  function open(kind, title, body, btns) {
    dlgKind = $('dlg').dataset.kind = kind; $('dtitle').textContent = title; $('dbody').innerHTML = body; $('dbody')._h = null; $('dbtn').innerHTML = (btns || '') + btn('close', kind === 'result' ? 'Look at the table' : 'Close');
    if (!$('dlg').open) { dlgFrom = document.activeElement; $('dlg').showModal(); } $('dbody').scrollTop = 0;
  }
  function shut() { dlgKind = ''; if ($('dlg').open) $('dlg').close(); if (dlgFrom && dlgFrom.isConnected) dlgFrom.focus({ preventScroll: true }); dlgFrom = null; }
  $('dlg').addEventListener('close', () => dlgKind = '');

  function card() {
    const s = V && at && V.ph !== 'wait' ? V.seats[M.seatOf(V, mine())] : null, near = {};
    if (s) for (const r of M.rank(s.h, s.e, M.visible(V))) if (near[r.H.li] === undefined) near[r.H.li] = r.d;
    const low = s ? Math.min(...Object.values(near)) : 0;
    let li = 0;
    const word = w => { const m = /^(.*?)([abc]?)$/.exec(w), t = m[1].replace(/[xyzwv]/g, c => 'xyzwv'.indexOf(c) + 1); return `<span class="${m[2] ? 's' + m[2] : ''}">${t}</span>`; };
    open('card', 'The Parlor Card', `<p>Each line is one winning hand of 14 tiles. Numbers with the <span class="pat" style="display:inline"><span class="sa">same</span></span> color and underline are one suit; a different underline means a different suit.</p><p><b>F</b> flower, <b>D</b> the dragon that matches that suit (red with Crak, green with Bam, Soap with Dot), <b>0</b> Soap, <b>N E W S</b> winds. Jokers can stand in for any tile in a set of three or more, never in a single or a pair.</p>` +
      M.CARD.map(([cat, rows]) => `<h3 class="cardcat">${cat}</h3>` + rows.map(([t, p, c]) => {
        const i = li++, v = Math.max(-1, ...[...t].map(x => 'xyzwv'.indexOf(x))), su = new Set((t.match(/[abc](?= |$)/g) || [])).size;
        const note = [v === 0 ? 'any number' : v > 0 ? `any ${v + 1} numbers in a row` : '', su ? su + (su > 1 ? ' suits' : ' suit') : '', c ? 'keep it concealed' : '', cat === 'Singles and pairs' ? 'no jokers' : ''].filter(Boolean).join(', ');
        return `<div class="ln"><div class="pat">${t.split(' ').map(word).join('')}</div><div class="pt">${p}</div><small>${note}</small>${s ? `<small class="${near[i] === low ? 'close' : ''}">${near[i] === undefined ? 'Out of reach' : near[i] ? 'You need ' + near[i] : 'Complete'}</small>` : ''}</div>`;
      }).join('')).join(''));
  }
  function rules() {
    open('rules', 'How to play', `<div id="rules"><h2>Be first to match a hand on the card</h2><p>Four players each build a 14-tile hand. Every winning hand is listed on the card.</p>
    <ol><li><b>Charleston.</b> Before play, pass three tiles you don’t want right, then across, then left. A second round goes left, across, right if everyone agrees. Then you may trade up to three with the player across. Jokers are never passed.</li>
    <li><b>Your turn.</b> A tile is drawn for you. Choose one tile in your rack, then press Throw.</li>
    <li><b>Calling.</b> When someone throws a tile you need, you can take it to finish a set of three or more. The set is shown to everyone. You can take a tile for a single or a pair only when it completes Mah Jongg.</li>
    <li><b>Jokers.</b> There are eight. They fill in for any tile in a set of three or more. On your turn, if you hold the real tile, you can swap it for a joker in any set on the table.</li>
    <li><b>Mah Jongg.</b> When your 14 tiles match a hand, a yellow Mah Jongg button appears.</li></ol>
    <h3>Points</h3><ul><li>The player who threw the winning tile pays double. The other two pay the hand’s value.</li><li>If you draw the winning tile yourself, everyone pays double.</li><li>A win with no jokers is worth twice as much, except in Singles and pairs.</li></ul>
    <h3>The tiles</h3><div class="show">${[4, 13, 22, 28, 31, 32, 33, 34, 35].map(k => `<span style="flex-direction:column;align-items:center">${A.tile(k)}<b>${M.name(k)}</b></span>`).join('')}</div>
    <p style="margin-top:1em">This game uses its own card of 43 hands. It is not the National Mah Jongg League card, which changes every year and is sold by the League.</p></div>`);
  }
  function disp() {
    const r = (k, l, o) => `<fieldset><legend>${l}</legend><div class="row">${o.map(([v, t]) => `<button data-a="set" data-x="${k}.${v}" data-k="${k}${v}" aria-pressed="${String(set[k]) === String(v)}">${t}</button>`).join('')}</div></fieldset>`;
    const h = r('size', 'Size of words and tiles', [[0, 'Standard'], [1, 'Large'], [2, 'Extra large']]) + r('look', 'Colors', [['std', 'Classic'], ['night', 'High contrast, dark'], ['day', 'High contrast, light']]) + r('classic', 'Tile faces', [[0, 'Big numbers'], [1, 'Traditional']]) +
      `<div class="show" style="margin-bottom:14px">${[2, 13, 24, 28, 31, 34, 35].map(k => A.tile(k)).join('')}</div>` + r('sound', 'Sounds', [[1, 'On'], [0, 'Off']]) + r('voice', 'Read the game aloud', [[1, 'On'], [0, 'Off']]) + (window.MJ_SPLASH ? r('splash', 'Opening animation', [[1, 'On'], [0, 'Off']]) + btn('opening', 'Play it now') : '');
    if (dlgKind === 'disp') put($('dbody'), h); else { open('disp', 'Display and sound', ''); put($('dbody'), h); }
  }
  function invite() {
    if (WEB) return !want ? open('invite', 'Invite friends', '<p>Go to the front page and make a link for a table. Then text it to your friends.</p>') : open('invite', 'Invite friends', linkBox() + '<p style="margin-top:1em">Text this link to your friends. They open it, type a name, and sit down. There is nothing to install and no account to make.</p><p>The link keeps working, so you can use the same one every week.</p>' + `<label class="chk"><input type="checkbox" id="lk" data-c="lock"${V && V.cfg.lock ? ' checked' : ''}>Lock the table so nobody new can sit down</label>`);
    open('invite', 'Invite friends', `<h2>Bring friends to the table</h2><ol style="padding-left:1.4em"><li>Press <b>Share</b> and add each friend by email. A public link lets people look, but it does not let them play.</li><li>Your friend opens the link in the email and signs in to Claude. A free account is enough.</li><li>They type a name, press OK, and sit down at your table from the lobby.</li></ol><p>It works in the browser on a Windows PC, a Mac, an iPhone or an Android phone, with nothing to install.</p><claude-share hidden><button class="go">Share…</button></claude-share>`);
  }
  const LINES = ['Good luck, everyone!', 'Nice one!', 'Sorry, still thinking…', 'Back in a minute', 'Oh no!', 'Good game!'];
  function chat() { open('say', 'Say something', `<div class="row">${LINES.map((x, i) => `<button data-a="chat" data-x="${i}">${x}</button>`).join('')}</div>`); }
  function result() {
    if (!V || !V.over) return;
    const o = V.over, w = V.seats[o.w], my = M.seatOf(V, mine());
    let h = '';
    if (w) {
      const H = M.HANDS[o.hi], L = M.LINES[H.li];
      h = `<h2>${o.w === my ? 'You win this game!' : esc(w.n) + ' wins this game'}</h2><div class="show">${fill(H, w.h, w.e)}</div><p style="margin-top:1em">${L.cat}, ${L.pts} points. ${o.from === null ? 'Drew the winning tile, so everyone pays double.' : esc(V.seats[o.from].n) + ' threw the winning tile and pays double.'}${o.plain ? ' No jokers, so the hand is worth twice as much.' : ''}</p>`;
    } else h = '<h2>Nobody wins this one</h2><p>The wall ran out of tiles. No points change hands.</p>';
    h += `<table class="pay"><tr><th>Player</th><th>This game</th><th>Total</th></tr>${V.seats.map((s, i) => `<tr><td>${esc(s.n)}${i === my ? ' (you)' : ''}</td><td>${o.pay[i] > 0 ? '+' : ''}${+o.pay[i]}</td><td><b>${s.sc}</b></td></tr>`).join('')}</table>`;
    open('result', w ? 'Mah Jongg!' : 'Game over', h, btn('deal', 'Deal the next game', 'go'));
  }

  /* The bouncing-cards finish, with tiles */
  function cascade() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cv = document.createElement('canvas'); cv.id = 'fx'; document.body.append(cv);
    const d = Math.min(2, devicePixelRatio || 1), W = cv.width = innerWidth * d, H = cv.height = innerHeight * d, x = cv.getContext('2d'), w = 54 * d, h = 74 * d, C = ['#b0101c', '#0a6630', '#1238a0'];
    let n = 0, p = null; const t0 = performance.now();
    const next = () => { n++; p = { x: Math.random() * W * .8 + W * .1, y: 0, vx: (Math.random() < .5 ? -1 : 1) * (2.5 + Math.random() * 4) * d, vy: 0, s: n % 3, v: 1 + (n * 4) % 9 }; };
    next();
    const step = t => {
      if (t - t0 > 7000 || !cv.isConnected || dlgKind !== 'result') { cv.remove(); return; }
      for (let r = 0; r < 2; r++) {
        p.vy += .5 * d; p.x += p.vx; p.y += p.vy; if (p.y > H - h) { p.y = H - h; p.vy *= -.82; }
        x.fillStyle = '#0b6a4c'; x.fillRect(p.x, p.y + 5 * d, w, h - 5 * d); x.fillStyle = '#fffdf2'; x.fillRect(p.x, p.y, w, h - 5 * d); x.strokeStyle = '#4d4a3a'; x.strokeRect(p.x, p.y, w, h - 5 * d);
        x.fillStyle = C[p.s]; x.font = `700 ${44 * d}px 'Atkinson Hyperlegible',sans-serif`; x.textAlign = 'center'; x.fillText(p.v, p.x + w / 2, p.y + 50 * d);
        if (p.x < -w || p.x > W) next();
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /* ---------- input ---------- */
  function startMenu(on) {
    $('start').hidden = !on; $('startb').setAttribute('aria-expanded', on);
    if (on) { $('start').innerHTML = `<i>Mah Jongg Parlor</i><div>${[['card', 'The card', 'card'], ['rules', 'How to play', 'help'], ['disp', 'Display and sound', 'view'], ['invite', 'Invite friends', 'people'], ...(at ? [['leave', 'Leave table', 'game']] : []), ...(signed ? [['logoff', 'Log off ' + esc(prof.n), 'off']] : [])].map(([a, l, i]) => `<button data-a="${a}">${A.ICON[i]}${l}</button>`).join('')}</div>`; $('start').querySelector('button').focus(); }
  }
  $('startb').innerHTML = A.ICON.game + 'Start';
  const DO = {
    opening() { shut(); window.MJ_SPLASH.play({ clack: () => beep(SND.clack) }); }, start: () => startMenu($('start').hidden), close: shut, card, rules, disp, invite, say: chat, result,
    size(x) { set.size = +x; apply(); document.querySelectorAll('[data-a=size]').forEach(b => b.setAttribute('aria-pressed', b.dataset.x === x)); },
    av(x) { prof.av = +x; pics(); },
    set(x) { const [k, v] = x.split('.'); set[k] = k === 'look' ? v : +v; apply(); disp(); if (k === 'voice' && +v) tell('I will read the game to you.', true); if (k === 'sound' && +v) beep(SND.turn); },
    copy: copyLink, sharelink: () => navigator.share({ title: 'Mah Jongg', text: 'Come play Mah Jongg with me', url: link() }).catch(() => {}),
    visit: x => visit(x, true), again: () => visit(at), home() { hang(); G = V = null; enter(null); front(); draw(); },
    host: () => host(false), quick: () => { host(true); }, join,
    leave() { open('leave', 'Leave the table', '<p>A computer player will take over your tiles. You can sit down again while the table is open.</p>', btn('leave2', 'Leave table', 'go')); },
    leave2() { shut(); leave(); },
    logoff() { if (at && V) leave(); else if (WEB) { hang(); enter(null); front(); } signed = false; store.set('signed', 0); pub({ n: null, tb: null, act: null }); draw(); },
    chat(x) { shut(); pub({ say: { t: Math.floor(Date.now() / 1000), x: LINES[x] } }); toast('You said: ' + LINES[x]); },
    tile(x) {
      const u = +x, one = !(V.ph === 'char'), r = rack.find(t => t.u === u);
      if (!r) return;
      if (sel.has(u)) sel.delete(u);
      else { if (one) sel.clear(); else if (r.c === 'z') return toast('Jokers cannot be passed.'); else if (sel.size >= 3) sel.delete([...sel][0]); sel.add(u); if (set.voice) tell(M.name(M.kind(r.c)), true); }
      game();
    },
    sort() { rack.sort((a, b) => ord(a.c) - ord(b.c)); game(); },
    ml() { shift(-1); }, mr() { shift(1); },
    pass() { const x = picked().map(r => r.c).join(''); send({ t: 'pick', x }); sel.clear(); game(); },
    yes: () => send({ t: 'vote', x: 1 }), no: () => send({ t: 'vote', x: 0 }),
    throw() { const r = picked()[0]; if (r) { sel.clear(); send({ t: 'disc', x: r.c }); } },
    mj: () => send({ t: 'mj' }), rmj: () => send({ t: 'resp', x: 'mj' }), rpass: () => send({ t: 'resp', x: 'pass' }),
    mute() { mute = true; send({ t: 'resp', x: 'pass' }); }, take: x => send({ t: 'resp', x: +x }),
    swap(x) { const [a, b] = x.split('.').map(Number); send({ t: 'swap', a, b }); },
    deal() { shut(); send({ t: 'deal' }); }
  };
  function shift(d) { const i = rack.findIndex(r => sel.has(r.u)), j = i + d; if (i >= 0 && j >= 0 && j < rack.length) { [rack[i], rack[j]] = [rack[j], rack[i]]; game(); } }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-a]');
    if (!$('start').hidden && !(b && b.dataset.a === 'start')) startMenu(false);
    if (b && !b.disabled && DO[b.dataset.a]) DO[b.dataset.a](b.dataset.x);
  });
  document.addEventListener('submit', e => {
    e.preventDefault();
    if (e.target.id === 'tf') { const s = slugify($('tn').value); if (s.length < 3) { toast('Give your table a name of at least three letters.'); $('tn').focus(); return; } visit(s, true); return; }
    const n = clean($('nm').value);
    if (!n) { toast('Please type a name first.'); $('nm').focus(); return; }
    prof.n = n; signed = true; store.set('prof', prof); store.set('signed', 1); hello(); if (WEB) route(); else draw(); tell('Welcome, ' + n);
  });
  document.addEventListener('change', e => {
    const c = e.target.dataset.c, s = e.target.dataset.s;
    if (c) { const v = e.target.type === 'checkbox' ? +e.target.checked : +e.target.value; if (G) { setCfg(c, v); store.set('cfg', { ...G.cfg, lock: 0 }); share(); } else send({ t: 'cfg', k: c, v }); }
    if (s) { set[s] = e.target.checked ? 1 : 0; store.set('set', set); game(); }
  });
  document.addEventListener('input', e => { if (e.target.id === 'tn') turl(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !$('start').hidden) { startMenu(false); $('startb').focus(); }
    const t = e.target.closest && e.target.closest('#rack button');
    if (t && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); const n = e.key === 'ArrowRight' ? t.nextElementSibling : t.previousElementSibling; if (n) n.focus(); }
  });

  const clock = () => $('clock').textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  clock(); setInterval(clock, 5000);
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ prof, signed, at, g: G, nm: $('nm') ? $('nm').value : '' }));
  const boot = d => {
    if (d && d.prof && !store.get('prof')) { Object.assign(prof, d.prof); signed = !!d.signed; at = d.at || null; if (d.g) mem.g = d.g; }
    store.set('prof', prof); apply(); draw(); if (d && d.nm && $('nm')) $('nm').value = d.nm; connect();
  };
  if (hot && hot.ready) hot.ready(boot); else boot((hot && hot.data) || {});
}
