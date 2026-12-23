/* Joins the browsers at one table through free public MQTT relays, so the game can live on a static host.
   Every relay carries every message and duplicates are ignored, so one relay can be down.
   Messages are encrypted with a key made from the table's name: the relays see only noise. */
(function () {
  const RELAYS = window.MJ_RELAYS || ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
  const enc = new TextEncoder(), dec = new TextDecoder();
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  const GONE = 20000;                                    // a player not heard from for this long has left

  function join(name) {
    const me = hex(crypto.getRandomValues(new Uint8Array(8))), others = new Map(), onP = new Set(), onC = new Set();
    let mine = {}, seq = 0, echo = 0, was = false, key, topic, dead = false, timer = 0, chain = Promise.resolve();
    const nets = [];
    const connected = () => Date.now() - echo < 13000;    // true only while our own messages come back to us
    const list = () => [{ peer: me, by: null, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: mine }, ...[...others].map(([peer, o]) => ({ peer, by: null, isMe: false, sameTab: false, kind: 'viewer', guest: false, presence: o.x }))];
    const changed = () => { const l = list(); onP.forEach(f => f({ peers: l })); };
    const check = () => { const c = connected(); if (c !== was) { was = c; onC.forEach(f => f(c)); } };

    async function push(ask, bye) {
      if (!key || (dead && !bye)) return;
      const body = enc.encode(JSON.stringify({ p: me, s: ++seq, q: ask ? 1 : 0, b: bye ? 1 : 0, x: bye ? {} : mine })), iv = crypto.getRandomValues(new Uint8Array(12));
      const box = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, body)), out = new Uint8Array(12 + box.length);
      out.set(iv); out.set(box, 12);
      for (const n of nets) if (n.connected) n.publish(topic, out, { qos: 0 });
    }
    const queue = (ask, bye) => (chain = chain.then(() => push(ask, bye)).catch(() => {}));
    const soon = () => { if (!timer) timer = setTimeout(() => { timer = 0; queue(); }, 60); };

    async function hear(data) {
      let m;
      try { m = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, key, data.slice(12)))); } catch { return; }
      if (dead || !m || typeof m.p !== 'string') return;
      if (m.p === me) { echo = Date.now(); check(); return; }
      const o = others.get(m.p);
      if (o && !(m.s > o.s)) return;
      if (m.b) { if (o) { others.delete(m.p); changed(); } return; }
      const x = m.x && typeof m.x === 'object' ? m.x : {};
      if (o && o.x.tb && x.tb && JSON.stringify(o.x.tb) === JSON.stringify(x.tb)) x.tb = o.x.tb;   // same table state, same object
      others.set(m.p, { s: m.s, x, at: Date.now() });
      if (!o || m.q) soon();                              // let newcomers know we are here
      changed();
    }

    (async () => {
      const seed = await crypto.subtle.digest('SHA-256', enc.encode('mah-jongg-parlor/1/' + name));
      topic = 'mjparlor/' + hex(await crypto.subtle.digest('SHA-256', seed)).slice(0, 32);
      key = await crypto.subtle.importKey('raw', seed, 'AES-GCM', false, ['encrypt', 'decrypt']);
      if (dead) return;
      for (const url of RELAYS) {
        const n = window.mqtt.connect(url, { clientId: 'mj' + hex(crypto.getRandomValues(new Uint8Array(8))), clean: true, keepalive: 25, reconnectPeriod: 2500, connectTimeout: 8000, queueQoSZero: false });
        n.on('connect', () => n.subscribe(topic, { qos: 0 }, () => queue(true)));
        n.on('message', (t, d) => hear(new Uint8Array(d)));
        n.on('error', () => {});
        nets.push(n);
      }
    })().catch(() => {});

    const beat = setInterval(() => {
      let ch = false; const now = Date.now();
      if (connected()) for (const [k, o] of others) if (now - o.at > GONE) { others.delete(k); ch = true; }
      check(); if (ch) changed();
    }, 1000);
    const alive = setInterval(() => queue(), 4000);
    const wake = () => { if (document.hidden) return; if (!connected()) nets.forEach(n => n.reconnect()); else queue(true); };
    const bye = () => queue(false, true);
    const back = e => { if (e.persisted) wake(); };
    document.addEventListener('visibilitychange', wake); addEventListener('online', wake); addEventListener('pagehide', bye); addEventListener('pageshow', back);

    return {
      name, connected, peers: list,
      presence(patch) {
        const next = { ...mine };
        for (const k in patch) if (patch[k] === null) delete next[k]; else next[k] = patch[k];
        mine = JSON.parse(JSON.stringify(next)); soon();
        return Promise.resolve();
      },
      onPeers(f) { onP.add(f); setTimeout(() => f({ peers: list() }), 0); return () => onP.delete(f); },
      onConnection(f) { onC.add(f); setTimeout(() => f(connected()), 0); return () => onC.delete(f); },
      leave() {
        onP.clear(); onC.clear(); clearInterval(beat); clearInterval(alive); clearTimeout(timer);
        document.removeEventListener('visibilitychange', wake); removeEventListener('online', wake); removeEventListener('pagehide', bye); removeEventListener('pageshow', back);
        bye().then(() => { dead = true; setTimeout(() => nets.forEach(n => n.end(true)), 500); });
      }
    };
  }
  window.MJ_LINK = { join };
})();
