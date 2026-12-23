/* American Mah Jongg rules engine. Pure functions over one plain-JSON table state.
   Kinds 0-8 Crak, 9-17 Bam, 18-26 Dot, 27-30 N E W S, 31 Red 32 Green 33 Soap, 34 Flower, 35 Joker.
   A hand is a string with one base-36 character per tile. */
(function (root) {
  const K = '0123456789abcdefghijklmnopqrstuvwxyz', FL = 34, JK = 35, J = 'z';
  const SUIT = ['Crak', 'Bam', 'Dot'], HON = ['North', 'East', 'West', 'South', 'Red Dragon', 'Green Dragon', 'Soap', 'Flower', 'Joker'];
  const kind = c => K.indexOf(c);
  const name = k => k < 27 ? (k % 9 + 1) + ' ' + SUIT[k / 9 | 0] : HON[k - 27];
  const copies = k => k >= FL ? 8 : 4;

  /* The house card. a, b, c are three different suits. x y z w v are consecutive numbers.
     D with a suit letter is that suit's dragon, 0 is Soap. "C" lines must stay concealed. */
  const CARD = [
    ['2026', [['FFFF 2026a 222b 666c', 30], ['222a 0000 222b 6666b', 25], ['FF 2026a NEWS 2026b', 60, 'C']]],
    ['Evens', [['FF 2222a 44a 66a 8888a', 25], ['222a 444a 6666b 8888b', 25], ['22a 444a 66b 888b DDDDc', 25], ['FFFF 4444a 6666b 88c', 30], ['22a 44a 666a 888a DDDDa', 30, 'C']]],
    ['Odds', [['11a 333a 5555a 777a 99a', 25], ['1111a 33b 55b 77b 9999a', 25], ['FF 555a 777a 999a DDDa', 30], ['111a 333a 5555b DDDDc', 25], ['FFFF 1111a 9999b 55c', 30], ['135a 777a 999a 13579b', 40, 'C']]],
    ['Runs', [['xxa yyya zzzza wwwa vva', 25], ['FF xxxxa yyyya zzzza', 25], ['FF xxxxa yyyyb zzzzc', 25], ['xxxa yyya zzzzb wwwwb', 25], ['xxa yya zzzzb wwwwb DDc', 25], ['xyzwa xxxb yyyb zzzzb', 35, 'C']]],
    ['Like numbers', [['FF xxxxa xxxxb xxxxc', 25], ['FFFF xxxa DDDDa xxxb', 30], ['xxa DDDDa xxb DDDDb xxc', 30]]],
    ['3 6 9', [['333a 666a 6666b 9999b', 25], ['FF 3333a 66b 9999a DDb', 25], ['FFFF 369a 333b 9999c', 30], ['33a 66a 999a 666b 9999b', 30, 'C']]],
    ['Winds and dragons', [['NNNN EEE WWW SSSS', 25], ['FF NNNN DDDDa SSSS', 25], ['FF EEEE DDDDa WWWW', 25], ['NNN SSS xxxxa xxxxb', 25], ['EEE WWW xxxxa xxxxb', 25], ['FF NEWS DDDDa DDDDb', 30], ['NN EE WW SS DDDa DDDb', 30, 'C']]],
    ['Quints', [['FFFF xxxxxa yyyyya', 40], ['FF xxxxxa DDa xxxxxb', 40], ['xxxxxa yyyya zzzzza', 45]]],
    ['Singles and pairs', [['NN SS xxa yya zza wwa vva', 50, 'C'], ['EE WW xxa yya zza wwa vva', 50, 'C'], ['FF 22a 44a 66a 88a DDb DDc', 50, 'C'], ['11a 33a 55a 77a 99a 11b 99b', 50, 'C'], ['33a 66a 99a 33b 66b 99b DDc', 50, 'C'], ['FF xxa DDa xxb DDb xxc DDc', 50, 'C']]]
  ];

  const LINES = [], HANDS = [];
  const PERM = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  CARD.forEach(([cat, rows]) => rows.forEach(([text, pts, c]) => {
    const li = LINES.length, seen = {};
    LINES.push({ cat, text, pts, closed: c === 'C', nojoker: cat === 'Singles and pairs' });
    const words = text.split(' ').map(w => {
      const m = /^(.*?)([abc]?)$/.exec(w);
      return { ch: [...m[1]], s: m[2] ? 'abc'.indexOf(m[2]) : -1 };
    });
    const top = Math.max(-1, ...words.flatMap(w => w.ch.map(ch => 'xyzwv'.indexOf(ch))));
    for (let n = 1; n <= (top < 0 ? 1 : 9 - top); n++) for (const p of PERM) {
      const tile = (ch, s) => {
        const v = 'xyzwv'.indexOf(ch);
        if (v >= 0) return p[s] * 9 + n + v - 1;
        if (ch === 'F') return FL;
        if (ch === '0') return 33;
        if (ch === 'D') return 31 + p[s];
        const w = 'NEWS'.indexOf(ch);
        return w >= 0 ? 27 + w : p[s] * 9 + +ch - 1;
      };
      const groups = [];               // [kind, size] in card order
      words.forEach(w => {
        if (w.ch.every(c => c === w.ch[0])) groups.push([tile(w.ch[0], w.s), w.ch.length]);
        else w.ch.forEach(c => groups.push([tile(c, w.s), 1]));
      });
      const key = groups.map(g => g.join('.')).sort().join();
      if (seen[key]) continue;
      seen[key] = 1;
      HANDS.push({ li, groups, need: needs(groups) });
    }
  }));
  // [kind, naturals required, tiles jokers may stand in for]
  function needs(groups) {
    const m = {};
    for (const [k, n] of groups) { const r = m[k] || (m[k] = [k, 0, 0]); r[n < 3 ? 1 : 2] += n; }
    return Object.values(m);
  }

  const counts = h => { const c = new Array(36).fill(0); for (const ch of h) c[kind(ch)]++; return c; };
  const without = (h, take) => { for (const ch of take) { const i = h.indexOf(ch); if (i < 0) return null; h = h.slice(0, i) + h.slice(i + 1); } return h; };

  // What is still needed for hand H after the exposed sets are matched off; null if they do not fit.
  function remaining(H, exps) {
    if (!exps.length) return H.need;
    if (LINES[H.li].closed) return null;
    const left = H.groups.slice();
    for (const e of exps) {
      const i = left.findIndex(g => g[0] === e.k && g[1] === e.t.length);
      if (i < 0) return null;
      left.splice(i, 1);
    }
    return needs(left);
  }
  // Tiles short of H. `seen` (optional) counts tiles visible elsewhere, to rule out dead hands.
  function short(need, c, seen) {
    let hard = 0, soft = 0;
    for (const [k, p, b] of need) {
      const h = Math.max(0, p - c[k]), s = Math.max(0, b - Math.max(0, c[k] - p));
      if (h && seen && h > copies(k) - seen[k] - c[k]) return 99;
      hard += h; soft += s;
    }
    return hard + Math.max(0, soft - c[JK]);
  }
  // All reachable hands, closest first: [{d, H, need}]
  function rank(h, exps, seen, max) {
    const c = counts(h), out = [];
    for (const H of HANDS) {
      const need = remaining(H, exps);
      if (!need) continue;
      const d = short(need, c, seen);
      if (d < 99) out.push({ d, H, need });
    }
    out.sort((a, b) => a.d - b.d || LINES[b.H.li].pts - LINES[a.H.li].pts);
    return max ? out.slice(0, max) : out;
  }
  function best(h, exps, seen) { const r = rank(h, exps, seen, 1)[0]; return r ? r.d : 99; }
  function wins(h, exps) {
    if (h.length + exps.reduce((s, e) => s + e.t.length, 0) !== 14) return null;
    const r = rank(h, exps, null, 1)[0];
    return r && r.d === 0 ? r.H : null;
  }

  /* ---------- table ---------- */
  const rnd = n => { const a = new Uint32Array(1); root.crypto.getRandomValues(a); return a[0] % n; };
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const BOTS = ['Pearl', 'Walter', 'Mabel', 'Otis', 'Dolores', 'Hank'];
  const STEPS = ['right', 'across', 'left', 'left', 'across', 'right', 'courtesy'], OFF = { right: 1, across: 2, left: 3 };

  function table(id, host, cfg) {
    const names = shuffle(BOTS.slice()).filter(n => n !== host.n);
    const S = {
      id, ep: 1, v: 1, ln: 0, ph: 'wait', gm: 0, turn: 0, dealer: rnd(4), step: 0, wall: '', disc: '', last: null, drawn: '', opts: {}, resp: {}, over: null, log: [], seq: {}, t: 0,
      cfg: Object.assign({ char: 1, pace: 1, timer: 0, skill: 1 }, cfg), seats: []
    };
    for (let i = 0; i < 4; i++) S.seats.push(Object.assign({ h: '', e: [], sc: 0, pick: null, got: '', away: 0 }, i ? botWho(names[i]) : person(host)));
    return S;
  }
  const botWho = n => ({ n, av: -1, cid: '', by: '', bot: 1 });
  const person = p => ({ n: p.n, av: p.av, cid: p.cid, by: p.by || '', bot: 0 });
  const auto = s => s.bot || s.away;
  const say = (S, x) => { S.log.push(x); S.ln++; if (S.log.length > 7) S.log.shift(); };
  const bump = (S, now) => { S.v++; S.t = now; };

  function deal(S, now) {
    if (S.gm) S.dealer = (S.dealer + 1) % 4;
    S.gm++;
    let w = '';
    for (let k = 0; k < 36; k++) w += K[k].repeat(copies(k));
    w = shuffle([...w]).join('');
    S.seats.forEach((s, i) => { const n = i === S.dealer ? 14 : 13; s.h = w.slice(0, n); w = w.slice(n); s.e = []; s.pick = null; s.got = ''; });
    Object.assign(S, { wall: w, disc: '', last: null, drawn: '', opts: {}, resp: {}, over: null, step: 0, turn: S.dealer, ph: S.cfg.char ? 'char' : 'play', log: [] });
    say(S, S.seats[S.dealer].n + ' is East and goes first');
    bump(S, now);
  }

  function applyPass(S) {
    const st = STEPS[S.step], seats = S.seats;
    seats.forEach(s => { s.h = without(s.h, s.pick); s.got = ''; });
    if (st === 'courtesy') {
      for (const i of [0, 1]) {
        const a = seats[i], b = seats[i + 2], n = Math.min(a.pick.length, b.pick.length);
        a.got = b.pick.slice(0, n); b.got = a.pick.slice(0, n);
        a.h += a.pick.slice(n); b.h += b.pick.slice(n);
      }
    } else {
      // Blind passing: a short pass is topped up from the tiles arriving, so start with a full one.
      let i0 = seats.findIndex(s => s.pick.length === 3);
      if (i0 < 0) {
        i0 = seats.reduce((m, s, i) => s.pick.length > seats[m].pick.length ? i : m, 0);
        const s = seats[i0];
        while (s.pick.length < 3) { const c = [...s.h].filter(x => x !== J)[0]; s.h = without(s.h, c); s.pick += c; }
      }
      const o = OFF[st];
      const order = [i0]; while (order.length < 4) { const n = (order[order.length - 1] + o) % 4; if (order.includes(n)) break; order.push(n); }
      const chain = o === 2 ? [[i0, (i0 + 2) % 4], [(i0 + 1) % 4, (i0 + 3) % 4]] : [order];
      for (const ring of chain) {
        // across has no blind pass, so every pick there is already 3 tiles
        let give = seats[ring[0]].pick;
        for (let j = 1; j <= ring.length; j++) {
          const s = seats[ring[j % ring.length]], inc = shuffle([...give]);
          const own = j === ring.length ? '' : s.pick;
          const fwd = j === ring.length ? [] : inc.splice(0, 3 - own.length);
          s.got = inc.join('');
          give = own + fwd.join('');
        }
      }
    }
    seats.forEach(s => { s.h += s.got; s.pick = null; });
    if (S.step === 2) S.ph = 'vote';
    else if (S.step === 6) start(S);
    else S.step++;
  }
  function start(S) { S.ph = 'play'; S.turn = S.dealer; S.drawn = ''; say(S, S.seats[S.dealer].n + ' (East) starts with a discard'); }

  function visible(S, me) {
    const c = counts(S.disc);
    S.seats.forEach(s => s.e.forEach(e => { for (const ch of e.t) if (ch !== J) c[kind(ch)]++; }));
    return c;
  }
  function calls(S, i, k) {
    const s = S.seats[i], c = counts(s.h), n = [], out = {};
    if (wins(s.h + K[k], s.e)) out.mj = 1;
    let d0 = null;
    for (let z = 3; z <= 6; z++) {
      if (z - 1 > c[k] + c[JK]) break;
      const e = s.e.concat({ k, t: K[k].repeat(z) });
      if (!HANDS.some(H => remaining(H, e))) continue;
      if (!c[k]) {                    // all jokers: only offer it when it really helps
        if (d0 === null) d0 = best(s.h, s.e, null);
        if (best(without(s.h, J.repeat(z - 1)), e, null) >= d0) continue;
      }
      n.push(z);
    }
    if (n.length) out.n = n;
    return out.mj || out.n ? out : null;
  }
  function meld(h, k, z) { const m = Math.min(z - 1, counts(h)[k]); return K[k].repeat(m) + J.repeat(z - 1 - m); }
  function swaps(S, i) {
    const out = [], c = counts(S.seats[i].h);
    S.seats.forEach((s, a) => s.e.forEach((e, b) => { if (e.t.includes(J) && c[e.k]) out.push({ a, b, k: e.k }); }));
    return out;
  }

  function discard(S, i, ch, now) {
    const s = S.seats[i], k = kind(ch);
    s.h = without(s.h, ch); s.got = '';
    S.disc += ch; S.last = { k, by: i }; S.drawn = ''; S.opts = {}; S.resp = {}; S.ph = 'call';
    say(S, s.n + ' threw ' + name(k));
    if (k !== JK) for (let d = 1; d < 4; d++) {
      const p = (i + d) % 4, o = calls(S, p, k);
      if (o) S.opts[p] = o;
    }
    for (const p in S.opts) if (auto(S.seats[p])) S.resp[p] = botCall(S, +p);
    bump(S, now);
  }
  function draw(S, now) {
    if (!S.wall) return finish(S, -1, null, now);
    S.turn = (S.last.by + 1) % 4;
    S.drawn = S.wall[0]; S.wall = S.wall.slice(1);
    S.seats[S.turn].h += S.drawn;
    S.opts = {}; S.resp = {}; S.ph = 'play';
    bump(S, now);
  }
  function settle(S, now) {
    const from = S.last.by, k = S.last.k;
    for (const want of ['mj', 'n']) for (let d = 1; d < 4; d++) {
      const p = (from + d) % 4, r = S.resp[p], s = S.seats[p];
      if (want === 'mj' && r === 'mj') { S.disc = S.disc.slice(0, -1); s.h += K[k]; return finish(S, p, from, now); }
      if (want === 'n' && r > 2) {
        const own = meld(s.h, k, r);
        S.disc = S.disc.slice(0, -1); s.h = without(s.h, own); s.e.push({ k, t: K[k] + own });
        S.turn = p; S.drawn = ''; S.opts = {}; S.resp = {}; S.ph = 'play';
        say(S, s.n + ' called ' + name(k) + ' for a set of ' + r);
        return bump(S, now);
      }
    }
    draw(S, now);
  }
  function finish(S, w, from, now) {
    S.ph = 'over'; S.opts = {}; S.resp = {}; S.drawn = '';
    const pay = [0, 0, 0, 0];
    if (w < 0) { S.over = { w, pay }; say(S, 'The wall is empty. Nobody wins this one'); }
    else {
      const s = S.seats[w], H = wins(s.h, s.e), L = LINES[H.li];
      const plain = !(s.h + s.e.map(e => e.t).join('')).includes(J) && !L.nojoker, v = L.pts * (plain ? 2 : 1);
      for (let i = 0; i < 4; i++) if (i !== w) { const p = v * (from === null || from === i ? 2 : 1); pay[i] = -p; pay[w] += p; }
      pay.forEach((p, i) => S.seats[i].sc += p);
      S.over = { w, li: H.li, hi: HANDS.indexOf(H), from, plain: plain ? 1 : 0, pay };
      say(S, s.n + ' has Mah Jongg!');
    }
    bump(S, now);
  }

  // One player's move. Returns null, or a plain sentence saying why it was refused.
  function act(S, i, a, now) {
    const s = S.seats[i];
    if (!s) return 'You are not seated at this table.';
    if (a.t === 'deal') { if (S.ph !== 'wait' && S.ph !== 'over') return 'A game is already being played.'; deal(S, now); return null; }
    if (a.t === 'pick') {
      if (S.ph !== 'char' || s.pick !== null) return 'You have already passed.';
      const x = String(a.x), min = S.step === 6 || S.step === 2 || S.step === 5 ? 0 : 3;
      if (x.includes(J)) return 'Jokers cannot be passed.';
      if (x.length > 3 || x.length < min || without(s.h, x) === null) return 'Choose three tiles to pass.';
      s.pick = x; bump(S, now); return null;
    }
    if (a.t === 'vote') { if (S.ph !== 'vote' || s.pick !== null) return 'The vote is over.'; s.pick = a.x ? 'y' : 'n'; bump(S, now); return null; }
    if (a.t === 'resp') {
      if (S.ph !== 'call' || !S.opts[i] || S.resp[i] !== undefined) return 'Too late to call that tile.';
      const o = S.opts[i], x = a.x;
      if (x !== 'pass' && !(x === 'mj' && o.mj) && !(o.n && o.n.includes(x))) return 'That call is not possible.';
      S.resp[i] = x; S.v++; return null;
    }
    if (S.ph !== 'play' || S.turn !== i) return 'It is not your turn.';
    if (a.t === 'disc') { if (typeof a.x !== 'string' || a.x.length !== 1 || !s.h.includes(a.x)) return 'You do not have that tile.'; discard(S, i, a.x, now); return null; }
    if (a.t === 'mj') { if (!wins(s.h, s.e)) return 'That hand is not Mah Jongg yet.'; finish(S, i, null, now); return null; }
    if (a.t === 'swap') {
      const o = S.seats[a.a], e = o && o.e[a.b];
      if (!e || !e.t.includes(J) || !s.h.includes(K[e.k])) return 'There is no joker to swap there.';
      e.t = e.t.replace(J, K[e.k]); s.h = without(s.h, K[e.k]) + J;
      say(S, s.n + ' swapped ' + name(e.k) + ' for a joker'); bump(S, now); return null;
    }
    return 'Unknown move.';
  }

  /* ---------- computer players ---------- */
  function worth(S, i) {           // usefulness of each tile in hand; low means throw it
    const s = S.seats[i], c = counts(s.h), seen = visible(S), r = rank(s.h, s.e, seen), score = {}, wild = S.cfg.skill ? 0 : .5;
    const top = r.length ? r[0].d : 0;
    for (const { d, need } of r) {
      if (d > top + 2) break;
      const w = Math.pow(7, top - d);
      for (const [k, p, b] of need) for (let m = 1; m <= Math.min(c[k], p + b); m++) score[k + '.' + m] = (score[k + '.' + m] || 0) + w;
    }
    const out = [];
    c.forEach((n, k) => { if (k !== JK) for (let m = 1; m <= n; m++) out.push([K[k], (score[k + '.' + m] || 0) * (1 + wild * rnd(100) / 50) + rnd(10) / 1e3]); });
    return out.sort((a, b) => a[1] - b[1]);
  }
  function botCall(S, i) {
    const o = S.opts[i], s = S.seats[i], k = S.last.k;
    if (o.mj) return 'mj';
    const seen = visible(S), d0 = best(s.h, s.e, seen);
    let pick = 'pass', low = d0;
    for (const z of o.n) {
      const d = best(without(s.h, meld(s.h, k, z)), s.e.concat({ k, t: K[k].repeat(z) }), seen);
      if (d < low) { low = d; pick = z; }
    }
    if (pick !== 'pass' && (S.cfg.skill ? low > 4 : low > 2 || rnd(3) === 0)) return 'pass';
    return pick;
  }
  function botTurn(S, i, now) {
    const s = S.seats[i];
    if (wins(s.h, s.e)) return finish(S, i, null, now);
    const w = swaps(S, i)[0];
    if (w) return act(S, i, { t: 'swap', a: w.a, b: w.b }, now);
    const list = worth(S, i);
    discard(S, i, list.length ? list[0][0] : J, now);
  }
  // Move the table along: computer players, empty call windows, timers. Returns true if it changed.
  function tick(S, now) {
    const wait = now - S.t, pace = [2400, 1300, 500][S.cfg.pace] || 1300;
    if (S.ph === 'char' || S.ph === 'vote') {
      let ch = false;
      S.seats.forEach((s, i) => {
        if (s.pick !== null || !auto(s)) return;
        s.pick = S.ph === 'vote' ? 'y' : worth(S, i).slice(0, 3).map(x => x[0]).join(''); ch = true;
      });
      if (S.seats.every(s => s.pick !== null) && wait > 500) {
        if (S.ph === 'char') applyPass(S);
        else { const no = S.seats.find(s => s.pick === 'n'); S.step = no ? 6 : 3; S.seats.forEach(s => s.pick = null); S.ph = 'char'; if (no) say(S, no.n + ' ended the Charleston'); }
        ch = true; S.t = now;
      }
      if (ch) S.v++;
      return ch;
    }
    if (S.ph === 'play' && auto(S.seats[S.turn]) && wait > pace) { botTurn(S, S.turn, now); return true; }
    if (S.ph === 'call') {
      for (const p in S.opts) if (S.resp[p] === undefined) {
        if (auto(S.seats[p])) S.resp[p] = botCall(S, +p);
        else if (S.cfg.timer && wait > S.cfg.timer * 1000) S.resp[p] = 'pass';
        else return false;
      }
      if (wait > pace * .8) { settle(S, now); return true; }
    }
    return false;
  }
  function sit(S, who) {          // returns the seat number, or -1 when four people are already playing
    let i = seatOf(S, who);
    if (i < 0) { i = S.seats.findIndex(s => s.bot); if (i < 0) return -1; Object.assign(S.seats[i], person(who), { sc: S.gm ? S.seats[i].sc : 0 }); say(S, who.n + ' sat down'); }
    Object.assign(S.seats[i], { n: who.n, av: who.av, cid: who.cid, by: who.by || '', away: 0 });
    S.v++;
    return i;
  }
  function leave(S, i) {
    const s = S.seats[i], used = S.seats.map(x => x.n), n = BOTS.find(b => !used.includes(b));
    say(S, s.n + ' left. ' + n + ' (computer) is playing their tiles');
    Object.assign(s, botWho(n), { away: 0 }); S.v++;
  }
  function seatOf(S, who) {
    let i = S.seats.findIndex(s => !s.bot && s.cid === who.cid);
    if (i < 0 && who.by) i = S.seats.findIndex(s => !s.bot && s.by === who.by);
    return i;
  }

  root.MJ = { K, J, JK, FL, CARD, LINES, HANDS, STEPS, kind, name, counts, without, rank, best, wins, remaining, short, table, deal, act, tick, sit, leave, seatOf, swaps, visible, worth };
  if (typeof module !== 'undefined') module.exports = root.MJ;
})(typeof window !== 'undefined' ? window : globalThis);
