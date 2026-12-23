// node --test synths/nearfield-ring/test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const NR = require('../ring-core.js');
const cfgDir = new URL('../config/', import.meta.url);
const load = f => JSON.parse(readFileSync(new URL(f, cfgDir), 'utf8'));
const cfg = { scale: load('scale.json'), params: load('params.json'), score: load('score.json'), drift: load('scale_drift.json') };

const T0 = 1_800_000_000_000;
// baseline for the handoff/score tests: every layer together, no tides, no air
// (and the original stretched tuning, fingerprint and handoff bend)
const PLAIN = { drift: 0, density: 1, L: { anchor: [1, 1, 1], voice: [1, 1, 1], shimmer: [1, 1, 1] }, air: [0, 1], pure: 0, fp: 12, bend: 10, bed: 0, space: 0, stack: 0, choir: 0, glint: 0, voice: 0, bronze: 0, vowelTravel: 0, beatMove: 0 };
function ring(over = {}) {
  const r = new NR.Ring(cfg);
  r.setState({ ...NR.defaultState(T0), ...PLAIN, ...over });
  return r;
}
function cycles(over = {}) {
  const r = new NR.Ring(cfg);
  r.setState({ ...NR.defaultState(T0), ...over });
  return r;
}

// Put the first middle voice exactly x steps into a steady crossing.
function crossing(x, dir = 1, over = {}) {
  const S = over.S ?? 8;
  const r = cycles({ articulation: 'encounter', S, dir, space: 0, fp: 0, beatMove: 0,
    seg: { ...NR.defaultState(T0).seg, rate0: dir / 60, lt0: [0, dir * x / S, 0, 0] }, ...over });
  const fr = r.frame(T0), v = fr.voices[2];
  const at = i => r.playersAt(fr, NR.wrap(2 + dir * i, S)).find(p => p.v === 2);
  return { r, fr, v, at };
}

test('encounter: old links keep the continuous sound, new ones carry articulation', () => {
  const old = NR.defaultState(T0);
  delete old.articulation;
  assert.equal(NR.normalizeState(NR.decodeState(NR.encodeState(old))).articulation, 'continuous');
  const fresh = NR.defaultState(T0, 'encounter');
  assert.deepEqual(NR.normalizeState(NR.decodeState(NR.encodeState(fresh))), fresh);
});

test('encounter: the pitch rests, an overtone leads and a resonance stays behind', () => {
  for (const d of [-1, 1]) {
    const rest = crossing(0, d);
    assert.equal(rest.at(0).g, 1);
    assert.equal(rest.at(0).detune, 0);
    assert.ok(!rest.at(1));
    const early = crossing(0.10, d).at(1);
    assert.equal(early.levels[0], 0);
    assert.ok(early.levels[1] > 0 && early.grain > 0);
    const late = crossing(1.09, d).at(0);
    assert.equal(late.levels[0], 0);
    assert.ok(late.levels[1] > 0);
    assert.ok(!crossing(1.26, d).at(0));
    const quiet = crossing(0.10, d, { bronze: 0, choir: 0 });
    assert.ok(!quiet.at(1));
    assert.equal(quiet.at(0).grain, 0);
  }
});

test('encounter: every direction, width and ring seam keeps one unit of core power', () => {
  for (const S of [2, 3, 7, 8, 24]) for (const d of [-1, 1]) for (const w of [1, 1.5, 4]) {
    for (let i = -140; i <= 140; i++) {
      const { shares } = NR.encounterShares(i / 100, S, d, w);
      assert.equal(new Set(shares.map(s => s.slot)).size, shares.length);
      assert.ok(shares.every(s => s.slot >= 0 && s.slot < S && s.lead >= 0 && s.trail >= 0));
      assert.ok(shares.filter(s => s.g > 0).length <= 2);
      assert.ok(Math.abs(shares.reduce((a, s) => a + s.g ** 2, 0) - 1) < 1e-10);
    }
  }
});

test('encounter: an odd-ring wrap beats in hertz across all modes, never in unison clones', () => {
  const { at, v, fr } = crossing(0.5, 1, { S: 3 });
  const a = at(0), b = at(1);
  assert.ok(a.detune < 0 && b.detune > 0 && !a.singers && !b.singers);
  assert.ok(Math.abs(a.g - b.g) < 1e-10);
  fr.ratios.forEach((r, j) => {
    const hz = p => v.f0 * r * 2 ** (p.detunes[j] / 1200);
    assert.ok(Math.abs(hz(b) - hz(a) - v.hand.hz) < 1e-9);
  });
});

test('encounter: two waves per ordinary step, bounded at speed, still at the final gong', () => {
  const { r } = crossing(0);
  let waves = 0;
  for (let ms = 0; ms < 7500; ms += 10) waves += r.frame(T0 + ms).voices[2].hand.hz * 0.01;
  assert.ok(Math.abs(waves - 2) < 0.001, String(waves));
  assert.ok(crossing(0.5, 1, { S: 24, rate: 1.5 }).v.hand.hz <= 0.85);
  const st = { articulation: 'encounter', score: { start: T0, comp: 1 } };
  const a = cycles(st), b = cycles(st);
  for (let t = 0; t < 421000; t += 101) a.advance(T0 + t);
  const fa = a.frame(T0 + 633485), fb = b.frame(T0 + 633485);
  for (let i = 0; i < 8; i++) assert.deepEqual(a.playersAt(fa, i), b.playersAt(fb, i));
  const end = a.frame(T0 + 925000);
  assert.ok(end.voices.every(v => v.hand.hz === 0 && v.hand.color === 0 && v.fp === 0));
  assert.ok(end.bed.parts.every(p => p.depth === 0 && p.beat === 0));
  assert.ok(end.bed.lvl > 0);
});

test('two devices sampling at different moments agree exactly', () => {
  const a = ring(), b = ring();
  const end = T0 + 10 * 60 * 1000 + 37;
  for (let t = T0; t < end; t += 16.7) a.advance(t);   // a 60 fps phone
  for (let t = T0; t < end; t += 1000) b.advance(t);   // a throttled background tab
  const fa = a.frame(end), fb = b.frame(end);
  assert.equal(fa.turns, fb.turns);
  assert.equal(fa.phase, fb.phase);
  assert.deepEqual(fa.voices.map(v => v.fp), fb.voices.map(v => v.fp));
});

test('a late joiner lands exactly where everyone else is', () => {
  const early = ring(), late = ring();
  const end = T0 + 25 * 60 * 1000;
  for (let t = T0; t < end; t += 100) early.advance(t);
  assert.equal(late.frame(end).turns, early.frame(end).turns);
});

test('republishing a segment continues the rotation without a jump', () => {
  const r = ring();
  const t1 = T0 + 90_000;
  const seg = r.segmentAt(t1);
  const next = ring({ seg, rev: 2 });
  const later = t1 + 30_000;
  assert.ok(Math.abs(next.frame(later).turns - r.frame(later).turns) < 1e-5);
});

test('one turn per breath: a minute is a full turn once up to speed', () => {
  const r = ring({ seg: { t0: T0, turns0: 0, rate0: 1 / 60, phase0: 0 } });
  const fr = r.frame(T0 + 60_000);
  assert.ok(Math.abs(fr.turns - 1) < 1e-6, `turns ${fr.turns}`);
  assert.ok(Math.abs(fr.factor - 1) < 1e-9);
});

test('every voice keeps unit power through a handoff, at width 1 and 2', () => {
  for (const w of [1, 1.5, 2]) {
    for (const pos of [3, 3.25, 3.5, 3.9]) {
      const p = NR.windowShares(pos, w).reduce((s, [, g]) => s + g * g, 0);
      assert.ok(Math.abs(p - 1) < 1e-9, `w ${w} pos ${pos} power ${p}`);
    }
  }
});

test('positions split each voice; mid-handoff the two phones bend apart', () => {
  const r = ring({ seg: { t0: T0, turns0: 0.5 / 8, rate0: 1 / 60, phase0: 0 } });
  const fr = r.frame(T0);
  const v1 = fr.voices[1];
  const at1 = r.playersAt(fr, 1).find(p => p.v === 1);
  const at2 = r.playersAt(fr, 2).find(p => p.v === 1);
  assert.ok(at1 && at2, 'voice 1 sounds on positions 1 and 2');
  assert.ok(Math.abs(at1.g - at2.g) < 1e-3, 'equal halves mid-handoff');
  assert.notEqual(at1.detune, at2.detune, 'each position bends differently');
  assert.ok(Math.abs((at1.detune + at2.detune) / 2 - v1.fp) < 12, 'bends ride on the fingerprint');
});

test('fingerprints are bounded and fade to nothing at the end of the score', () => {
  const r = ring();
  for (let t = T0; t < T0 + 3600_000; t += 61_000) {
    for (const v of r.frame(t).voices) {
      const max = 12 * cfg.params.drift.role_multipliers[v.role] * NR.ombakScale(v.f0, cfg.params, 1);
      assert.ok(Math.abs(v.fp) <= max + 1e-9);
    }
  }
  const s = ring({ score: { start: T0, comp: 1 } });
  const end = s.frame(T0 + 960_000);
  assert.ok(end.voices.every(v => Math.abs(v.fp) < 1e-9));
  assert.ok(end.voices.every(v => v.level === 0), 'master fades out at the end');
});

test('the score: buka entries, breath turning, aging scale, rest at the end', () => {
  const r = ring({ score: { start: T0, comp: 1 } });
  const at = s => r.frame(T0 + s * 1000);
  // pre-roll is silent
  assert.ok(at(-2).voices.every(v => v.level === 0));
  assert.equal(at(-2).label, 'pre-roll');
  // buka: anchors from the start, voices stagger in around the ring
  const b30 = at(30).voices;
  assert.ok(b30.filter(v => v.role === 'anchor').every(v => v.level > 0));
  const entered = s => at(s).voices.filter(v => v.role !== 'anchor' && v.level > 0.01).length;
  assert.ok(entered(20) < entered(80) && entered(80) <= entered(125));
  // turning: breath 60 -> 40, rotation follows (one turn per breath)
  const r2 = ring({ score: { start: T0, comp: 1 } });
  for (let t = T0; t < T0 + 700_000; t += 1000) r2.advance(t);
  const f700 = r2.frame(T0 + 700_000);
  assert.ok(Math.abs(1 / f700.rate - 40) < 0.5, `turn period ${1 / f700.rate}`);
  assert.equal(f700.label, 'cycle-ii');
  assert.ok(Math.abs(f700.stretch - (2.04 + 0.06 * 700 / 840)) < 1e-9);
  // final gong: rotation comes to rest
  for (let t = T0 + 700_000; t < T0 + 960_000; t += 1000) r2.advance(t);
  assert.ok(Math.abs(r2.frame(T0 + 960_000).rate) < 0.004);
});

test('time compression runs the same arc faster', () => {
  const r = ring({ score: { start: T0, comp: 16 } });
  assert.equal(r.frame(T0 + 55_000).label, 'final-gong');   // 55 s × 16 = 14:40
  assert.equal(r.frame(T0 + 61_000).label, 'end');
});

test('pedestal mode moves the anchors off the phones', () => {
  const r = ring({ anchors: 'pedestal' });
  const fr = r.frame(T0 + 5000);
  for (let k = 0; k < 8; k++) assert.ok(r.playersAt(fr, k).every(p => p.vc.role !== 'anchor'));
  assert.ok(r.playersAt(fr, 'pedestal').length > 0);
  assert.ok(r.playersAt(fr, 'pedestal').every(p => p.vc.role === 'anchor'));
});

test('state survives the link round trip', () => {
  const st = { ...NR.defaultState(T0), score: { start: T0 + 4000, comp: 8 }, S: 12, rev: 7 };
  assert.deepEqual(NR.normalizeState(NR.decodeState(NR.encodeState(st))), NR.normalizeState(st));
  const tweaked = { ...st, density: 0.4, L: { ...st.L, voice: [0.8, 3, -1] }, air: [0.6, 1], seed: 'abc' };
  assert.deepEqual(NR.normalizeState(NR.decodeState(NR.encodeState(tweaked))), NR.normalizeState(tweaked));
  assert.ok(NR.encodeState(st).length < 420, `state link ${NR.encodeState(st).length} chars`);
  assert.equal(NR.decodeState('garbage'), null);
});

test('reverb follows the link and both articulations, older performances keep their room', () => {
  const old = NR.defaultState(T0);
  delete old.reverb;
  assert.equal(NR.normalizeState(old).reverb, cfg.params.timbre.reverb_wet);
  assert.ok(NR.newPerformance(T0).reverb > cfg.params.timbre.reverb_wet);
  for (const articulation of ['continuous', 'encounter']) {
    for (const reverb of [0, 0.3, 0.52, 1]) {
      const link = NR.encodeState({ ...NR.newPerformance(T0), articulation, reverb });
      const r = new NR.Ring(cfg);
      r.setState(NR.decodeState(link));
      assert.equal(r.frame(T0 + 4000).reverb, reverb);
    }
  }
  assert.equal(cycles({ reverb: -1 }).state.reverb, 0);
  assert.equal(cycles({ reverb: 2 }).state.reverb, 1);
});

// --- cycles: layers, tides, air ---------------------------------------------------

test('layers turn at their own speeds and directions, and devices still agree', () => {
  const a = cycles({ drift: 1 }), b = cycles({ drift: 1 });
  const end = T0 + 7 * 60 * 1000 + 13;
  for (let t = T0; t < end; t += 16.7) a.advance(t);
  for (let t = T0; t < end; t += 900) b.advance(t);
  const fa = a.frame(end), fb = b.frame(end);
  assert.deepEqual(fa.lt, fb.lt);
  assert.equal(fa.ct, fb.ct);
  // nested 1:2:4 at full drift: anchor half speed, shimmer double and against
  assert.ok(Math.abs(fa.lt[0] / fa.lt[1] - 0.5) < 1e-9);
  assert.ok(Math.abs(fa.lt[2] / fa.lt[1] + 2) < 1e-9);
  assert.ok(fa.lt[3] < 0, 'air circles against the rotation');
});

test('drift 0 moves every layer together', () => {
  const r = cycles({ drift: 0, L: { anchor: [1, 1, 1], voice: [1, 1, 1], shimmer: [1, 1, 1] }, air: [0.3, 1] });
  const fr = r.frame(T0 + 300_000);
  for (const x of fr.lt) assert.ok(Math.abs(x - fr.turns) < 1e-9);
});

test('a settings change continues every layer and the tides without a jump', () => {
  const r = cycles();
  const t1 = T0 + 200_000;
  const before = r.frame(t1);
  const next = cycles({ seg: r.segmentAt(t1), drift: 0.9, rev: 2 });
  const after = next.frame(t1);
  for (let i = 0; i < 4; i++) assert.ok(Math.abs(after.lt[i] - before.lt[i]) < 1e-5);
  assert.ok(Math.abs(after.ct - before.ct) < 0.06);
});

test('the weave never touches the anchors, and moves slowly', () => {
  const r = cycles();
  let maxStep = 0, prev = null;
  for (let t = T0; t < T0 + 600_000; t += 50) {
    const fr = r.frame(t);
    assert.ok(fr.voices.filter(v => v.role === 'anchor').every(v => v.tide === 1));
    const tides = fr.voices.map(v => v.tide);
    if (prev) for (let i = 0; i < tides.length; i++) maxStep = Math.max(maxStep, Math.abs(tides[i] - prev[i]));
    prev = tides;
  }
  assert.ok(maxStep < 0.02, `largest tide change in 50 ms: ${maxStep}`);
});

test('wide layers spread a voice over several phones at unit power', () => {
  const r = cycles({ L: { anchor: [1, 1, 1], voice: [1, 3, 1], shimmer: [1, 1, -1] } });
  const fr = r.frame(T0 + 90_000);
  const v = fr.voices.find(x => x.role === 'voice');
  assert.ok(v.shares.length >= 5);
  assert.ok(Math.abs(v.shares.reduce((s, x) => s + x.g * x.g, 0) - 1) < 1e-9);
});

test('air: bounded, silent in the pre-roll, strongest where it is passing', () => {
  const r = cycles({ air: [0.5, -1] });
  for (let t = T0; t < T0 + 1200_000; t += 9000) {
    const fr = r.frame(t);
    assert.ok(fr.air.lvl >= 0 && fr.air.lvl <= 0.5 + 1e-9);
    assert.ok(fr.air.freq > 200 && fr.air.freq < 1000, `air tone ${fr.air.freq}`);
    const here = r.airAt(fr, Math.round(fr.air.pos) % 8).g, far = r.airAt(fr, (Math.round(fr.air.pos) + 4) % 8).g;
    assert.ok(here >= far);
  }
  const s = cycles({ score: { start: T0 + 4000, comp: 1 } });
  assert.equal(s.frame(T0 + 1000).air.lvl, 0);
});

test('beat depth scales fingerprint and bend together; 0 is perfectly in tune', () => {
  const r = cycles({ beat: 0, rate: 0, choir: 0 });
  const fr = r.frame(T0 + 123_456);
  for (let k = 0; k < 8; k++) for (const p of r.playersAt(fr, k)) assert.ok(p.detune === 0);
});

test('a pre-cycles link still plays: layers start from the shared rotation', () => {
  const old = { v: 1, rev: 3, epoch: T0, seed: '1', S: 6, seg: { t0: T0, turns0: 2.5, rate0: 1 / 60, phase0: 1 },
    score: null, mode: 'chord', dir: 1, lock: 1, period: 60, breath: 60, w: 1, bend: 10, bloom: 0.5, fp: 12, ombak: 1, anchors: 'lift', vol: 1 };
  const r = new NR.Ring(cfg);
  const st = r.setState(old);
  assert.deepEqual(st.seg.lt0, [2.5, 2.5, 2.5, 2.5]);
  assert.ok(r.frame(T0 + 5000).voices.length === 6);
});

// --- warmth: tuning, breathing, foundation -------------------------------------------

test('pure tuning: octaves of 2, harmonic partials, just intervals', () => {
  const fr = cycles({ pure: 1 }).frame(T0 + 60_000);
  assert.deepEqual(fr.ratios, [1, 2, 3, 4]);
  const by = d => fr.voices.find(v => v.role === 'voice' && v.v % 4 === d).f0;
  assert.ok(Math.abs(by(2) / 220 - 3 / 2) < 1e-4);
  assert.ok(Math.abs(by(3) / 220 - 5 / 3) < 1e-4);
  const sh = fr.voices.find(v => v.role === 'shimmer');
  assert.ok(Math.abs(sh.f0 / (220 * Math.pow(2, [0, 498.045, 701.955, 884.359][sh.v % 4] / 1200)) - 2) < 1e-6);
  // 0 leaves the stretched scale exactly as derived
  const st = cycles({ pure: 0 }).frame(T0 + 60_000);
  assert.deepEqual(st.ratios.slice(0, 3), cfg.scale.spectrum.ratios.slice(0, 3));
});

test('breathing: neighbors play each partial a fraction of a hertz apart', () => {
  const r = cycles({ rate: 0.27, fp: 0, bend: 0, choir: 0, beatMove: 0 });
  const fr = r.frame(T0 + 77_000);
  let pairs = 0;
  for (let k = 0; k < 8; k++) {
    const here = r.playersAt(fr, k), next = r.playersAt(fr, (k + 1) % 8);
    for (const a of here) {
      const b = next.find(x => x.v === a.v);
      if (!b) continue;
      for (let j = 0; j < 4; j++) {
        const f = a.vc.f0 * fr.ratios[j];
        const beat = Math.abs(f * Math.pow(2, a.detunes[j] / 1200) - f * Math.pow(2, b.detunes[j] / 1200));
        const want = r.beatHz(f);
        assert.ok(beat > want * 0.7 && beat < want * 1.3, `partial ${j} at ${f.toFixed(0)} Hz beats ${beat.toFixed(3)} (law ${want.toFixed(3)})`);
        pairs++;
      }
    }
  }
  assert.ok(pairs > 20);
  // 210 Hz breathes about every 3.7 s; higher partials a little faster
  assert.ok(Math.abs(r.beatHz(210) - 0.27) < 1e-9 && r.beatHz(475) > r.beatHz(210) && r.beatHz(475) < 0.5);
});

test('foundation: root and octaves always, one color at a time, silent before the score', () => {
  const r = cycles({ pure: 1 });
  const fr = r.frame(T0 + 30_000);
  assert.equal(r.bedAt(fr, 3), null);
  const bed = r.bedAt(fr, 'pedestal');
  assert.ok(Math.abs(bed.parts[0].f - 55) < 1e-6 && Math.abs(bed.parts[1].f - 110) < 1e-6 && Math.abs(bed.parts[2].f - 220) < 1e-6);
  assert.ok(bed.parts.every(p => p.beat > 0.05 && p.beat < 0.6));
  assert.ok(bed.parts[0].depth < bed.parts[1].depth, 'the bottom is steadier than what sits above it');
  assert.ok(bed.lvl > 0.5);
  // colors: one at a time, an octave under the tones, clear of the root's octaves
  for (let t = T0; t < T0 + 1800_000; t += 5000) {
    const p = r.frame(t).bed.parts, colors = p.slice(3);
    assert.ok(colors.filter(x => x.g / 0.3 > 0.3).length <= 1, 'two colors up at once');
    assert.ok(p[0].g >= 1 && p[1].g > 0 && p[2].g > 0, 'the root and its octaves never leave');
    for (const x of colors) assert.ok(Math.min(Math.abs(x.f - 110), Math.abs(x.f - 220)) >= 36, `color at ${x.f.toFixed(1)} Hz crowds the root`);
  }
  assert.equal(cycles({ score: { start: T0 + 4000, comp: 1 } }).frame(T0 + 1000).bed.lvl, 0);
  assert.equal(cycles({ bed: 0 }).frame(T0 + 30_000).bed.lvl, 0);
});

// --- the weave: turns instead of rests -------------------------------------------------

test('the weave: the sound never stops, and every turn keeps tones in common', () => {
  const r = cycles();
  const plan = r._plan(), G = r.groups.length;
  assert.ok(G >= 5, `groups ${G}`);
  for (let n = 0; n < plan.length; n++) {
    const a = plan[n].in, b = plan[(n + 1) % plan.length].in;
    const kept = a.filter((v, i) => v && b[i]).length, changed = a.filter((v, i) => v !== b[i]).length;
    assert.ok(kept >= 1, `turn ${n} keeps nothing`);
    assert.ok(changed <= 4, `turn ${n} changes ${changed} groups`);
    assert.ok(b.filter(Boolean).length >= 2);
  }
  // and in sound: tones are always present, the anchor and the foundation always
  let minTones = Infinity, minIn = Infinity;
  for (let t = T0; t < T0 + 2400_000; t += 1000) {
    const fr = r.frame(t);
    minTones = Math.min(minTones, fr.voices.filter(v => v.role !== 'anchor').reduce((s, v) => s + v.level, 0));
    minIn = Math.min(minIn, fr.turn.groupsIn);
    assert.ok(fr.bed.lvl > 0.5);
  }
  assert.ok(minTones > 0.3, `quietest moment: tone levels sum to ${minTones}`);
  assert.ok(minIn >= 2);
});

test('the weave: incoming tones overlap outgoing ones at a turn', () => {
  const r = cycles({ phrase: 80 });
  // find turns where one group enters and another leaves; mid-turn both sound
  const plan = r._plan();
  let checked = 0;
  for (let m = 1; m < 12; m++) {
    const a = plan[m - 1].in, b = plan[m].in;
    const entering = a.findIndex((v, i) => !v && b[i]), leaving = a.findIndex((v, i) => v && !b[i]);
    if (entering < 0 || leaving < 0) continue;
    const gIn = r._gate(p => p.in[entering], m, 0), gOut = r._gate(p => p.in[leaving], m, 0);
    assert.ok(gIn > 0.6 && gOut > 0.6, `turn ${m}: entering ${gIn.toFixed(2)}, leaving ${gOut.toFixed(2)}`);
    checked++;
  }
  assert.ok(checked >= 3);
});

test('the weave: space sets how many tones rest; 0 keeps everything in; devices agree', () => {
  const share = space => {
    const r = cycles({ space });
    let s = 0, n = 0;
    for (let t = T0; t < T0 + 3600_000; t += 4000) { const fr = r.frame(t); s += fr.turn.groupsIn / fr.turn.groups; n++; }
    return s / n;
  };
  assert.equal(share(0), 1);
  // more space, fewer tones in — and never more than the pairing rule allows
  const lo = share(0.3), hi = share(0.9);
  assert.ok(lo > hi && lo <= 0.75 && hi >= 0.25, `${lo} ${hi}`);
  const a = cycles(), b = cycles();
  for (let t = T0; t < T0 + 600_000; t += 7000) assert.deepEqual(a.frame(t).voices.map(v => v.tide), b.frame(t).voices.map(v => v.tide));
});

test('octave stacking gives the ring more pitches to trade', () => {
  const pitches = stack => new Set(cycles({ stack }).frame(T0 + 1000).voices.map(v => Math.round(v.f0))).size;
  assert.ok(pitches(1) > pitches(0), `${pitches(1)} vs ${pitches(0)}`);
});

// --- long arc ------------------------------------------------------------------------

const longRing = (over = {}) => cycles({ ...NR.newPerformance(T0), seed: '472', ...over });

test('long arc follows new links and leaves earlier links and Encounter alone', () => {
  const fresh = NR.newPerformance(T0);
  const old = { ...fresh };
  delete old.evolution;
  const linked = st => NR.normalizeState(NR.decodeState(NR.encodeState(st)));
  assert.equal(linked(old).evolution, 0);
  assert.equal(linked(fresh).evolution, 1);
  assert.equal(longRing({ evolution: 0 }).frame(T0 + 525000).arc, null);
  assert.equal(longRing({ articulation: 'encounter' }).frame(T0 + 525000).arc, null);
});

test('the same chord keeps breathing and turning while the upper register crosses the ring', () => {
  const r = longRing({ score: { start: T0, comp: 1 } });
  const at = t => r.frame(T0 + t * 1000);
  const dark = at(410), a = at(450), b = at(525), c = at(549);
  assert.equal(dark.arc.gather, 1);
  assert.equal(a.arc.reach, 0);
  assert.equal(b.arc.reach, 1);
  for (const fr of [b, c]) {
    assert.equal(a.turn.u, fr.turn.u);
    assert.deepEqual(a.voices.map(v => v.tide), fr.voices.map(v => v.tide));
    assert.ok(fr.voices.filter(v => v.tide > 0.9).length > 1);
    assert.ok(fr.voices.every(v => v.flare.every(x => x === 0)));
    assert.notEqual(a.turns, fr.turns);
    assert.notEqual(a.phase, fr.phase);
    assert.ok(fr.bed.lvl > 0);
  }
  assert.ok(at(670).turn.u > a.turn.u);
  const echo = at(750);
  assert.ok(echo.arc.reach > 0 && echo.arc.reach < b.arc.reach);
  const end = at(960);
  assert.equal(end.bed.lvl, 0);
  assert.ok(end.voices.every(v => v.level === 0));
});

test('short phrases cannot stretch a bronze attack across the held chord', () => {
  const r = longRing({ phrase: 30 });
  const fr = r.frame(T0 + 500000);
  assert.equal(fr.arc.hold, 1);
  assert.ok(fr.voices.every(v => v.flare[1] === 0));
  assert.ok(fr.voices.some(v => v.level > 0 && v.shares.some(s => s.upper > 0)));
});

test('the far side carries only the stretched double octave of a sounding voice', () => {
  const r = longRing({ score: { start: T0, comp: 1 } });
  const fr = r.frame(T0 + 525000);
  const vc = fr.voices.find(v => v.role === 'voice' && v.tide > 0.9 && v.f0 < 390);
  const far = vc.shares.filter(s => s.upper > 0 && !s.g).sort((a, b) => b.upper - a.upper)[0];
  assert.ok(Math.abs(far.slot - vc.pos) >= r.state.S / 2 - 0.5);
  const p = r.playersAt(fr, far.slot).find(p => p.v === vc.v);
  assert.ok(p.g > 0 && p.glints[2] > 0);
  assert.ok([...p.body, ...p.open, ...p.glints.slice(0, 2)].every(x => x === 0));
  assert.equal(p.resonance, undefined);
  const muted = longRing({ glint: 0 }).frame(T0 + 525000);
  assert.ok(muted.voices.every(v => v.shares.every(s => !s.upper)));
});

test('the power of each projected octave stays independent of ring size and tuning', () => {
  for (const scale of ['own', 'slendro']) for (let S = 2; S <= 24; S++) {
    const fr = longRing({ S, scale }).frame(T0 + 525000);
    for (const vc of fr.voices) {
      const shares = vc.shares;
      assert.equal(new Set(shares.map(s => s.slot)).size, shares.length);
      const power = key => shares.reduce((acc, s) => acc + (s[key] ?? 0) ** 2, 0);
      assert.ok(Math.abs(power('g') - 1) < 1e-9);
      if (vc.f0 <= 390) assert.ok(Math.abs(power('upper') - 0.22 ** 2) < 1e-9);
      if (vc.f0 >= 545) assert.equal(power('upper'), 0);
    }
  }
});

test('the free ring repeats the form without resetting the weave or the rotation', () => {
  const r = longRing();
  const a = r.frame(T0 + 525000), b = r.frame(T0 + (525 + 960) * 1000);
  assert.ok(Math.abs(a.arc.time - b.arc.time) < 1e-6);
  assert.equal(a.arc.reach, b.arc.reach);
  assert.ok(b.turn.u > a.turn.u && b.turns > a.turns);
});

test('a late phone reconstructs the opening, including after a live edit at 8×', () => {
  const r = longRing({ score: { start: T0, comp: 8 } });
  const t = T0 + 525000 / 8;
  const seg = r.segmentAt(T0 + 480000 / 8);
  r.setState({ ...r.state, seg, reverb: 0.7 });
  r.frame(t - 375);
  const late = new NR.Ring(cfg);
  late.setState(NR.decodeState(NR.encodeState(r.state)));
  const a = r.frame(t), b = late.frame(t);
  assert.equal(a.arc.reach, 1);
  assert.deepEqual(a.turn, b.turn);
  assert.deepEqual(a.voices, b.voices);
  assert.deepEqual(r.playersAt(a, 5), late.playersAt(b, 5));
});

// --- bowed glass --------------------------------------------------------------------

test('glass holds its pressure while the bow thins out and the resonances narrow', () => {
  const r = longRing({ score: { start: T0, comp: 1 } });
  const a = r.frame(T0 + 450000), b = r.frame(T0 + 525000);
  assert.equal(a.turn.u, b.turn.u);
  assert.equal(a.arc.glass.pressure, b.arc.glass.pressure);
  assert.ok(a.arc.glass.contacts > 150 && a.arc.glass.contacts <= 160);
  assert.ok(Math.abs(b.arc.glass.contacts - 6) < 1e-8);
  for (const i of [0, 1]) assert.ok(b.arc.glass.widths[i] < a.arc.glass.widths[i] / 5);
  const focused = fr => fr.voices.flatMap((_, slot) =>
    r.playersAt(fr, slot).filter(p => p.glass && p.resonance).map(p => p.resonance.focus));
  assert.ok(focused(a).some(x => x < 0));
  assert.ok(focused(b).some(x => x > 0));
  assert.equal(r.frame(T0 + 960000).arc.glass, null);
});

test('glass changes the instrument without changing the notes, foundation or seats', () => {
  const dry = longRing({ glass: 0 }), wet = longRing({ glass: 1 });
  for (const t of [145, 450, 525, 750]) {
    const a = dry.frame(T0 + t * 1000), b = wet.frame(T0 + t * 1000);
    assert.deepEqual(b.voices, a.voices);
    assert.deepEqual(b.bed, a.bed);
    const offsets = new Set();
    for (let slot = 0; slot < 8; slot++) {
      const ps = wet.playersAt(b, slot), original = dry.playersAt(a, slot);
      assert.ok(original.every(p => !p.glass && !p.resonance?.focus));
      assert.deepEqual(ps.map(p => p.g), original.map(p => p.g));
      for (const p of ps.filter(p => p.glass)) {
        offsets.add(p.glass.offset);
        assert.ok(p.glass.drive.every(v => Number.isFinite(v) && v >= 0));
        if (p.vc.shares.find(s => s.slot === slot).g === 0) {
          assert.equal(p.glass.drive[0], 0);
          assert.ok(p.glass.drive[1] > 0);
        }
      }
    }
    assert.ok(offsets.size > 1);
  }
});

test('glass is opt-in for old links, bypassed outside the long arc and absent from the center', () => {
  const old = NR.newPerformance(T0);
  delete old.glass;
  assert.equal(NR.normalizeState(NR.decodeState(NR.encodeState(old))).glass, 0);
  assert.equal(longRing({ glass: 3 }).state.glass, 1);
  assert.equal(longRing({ glass: -1 }).state.glass, 0);
  for (const patch of [{ evolution: 0 }, { glass: 0 }, { articulation: 'encounter' }]) {
    const r = longRing(patch), fr = r.frame(T0 + 525000);
    assert.ok(!fr.arc?.glass);
    assert.ok(r.playersAt(fr, 0).every(p => !p.glass));
  }
  const r = longRing({ anchors: 'pedestal' });
  assert.ok(r.playersAt(r.frame(T0 + 525000), 'pedestal').every(p => !p.glass));
});

// --- choir ---------------------------------------------------------------------------

test('fresh performances use resonant Continuous, unmarked links retain the original choir', () => {
  const fresh = NR.newPerformance(T0);
  const roundTrip = st => NR.normalizeState(NR.decodeState(NR.encodeState(st)));
  assert.equal(fresh.articulation, 'continuous');
  assert.ok(fresh.resonance > 0);
  assert.deepEqual(roundTrip(fresh), fresh);
  const old = NR.defaultState(T0);
  delete old.resonance;
  assert.equal(roundTrip(old).resonance, 0);
  for (const patch of [{ resonance: 0 }, { articulation: 'encounter' }, { anchors: 'pedestal' }]) {
    const r = cycles({ ...fresh, ...patch }), fr = r.frame(T0 + 9_000);
    const ps = r.playersAt(fr, patch.anchors ? 'pedestal' : 2);
    assert.ok(ps.length && ps.every(p => !p.resonance && !p.singers?.some(s => s.color)));
  }
});

test('resonance keeps the rotation, tuning, singer drift and foundation intact', () => {
  const original = cycles(), resonant = cycles({ resonance: 1 }), late = cycles({ resonance: 1 });
  let differentiated = 0;
  for (let t = T0; t < T0 + 95_000; t += 1400) {
    const fr = resonant.frame(t);
    assert.deepEqual(fr, original.frame(t));
    for (let k = 0; k < 8; k++) {
      const before = original.playersAt(fr, k), after = resonant.playersAt(fr, k);
      assert.equal(before.length, after.length);
      after.forEach((p, j) => {
        assert.equal(p.g, before[j].g);
        assert.deepEqual(p.singers.map(s => s.detunes), before[j].singers.map(s => s.detunes));
        for (let i = 0; i < 4; i++) {
          const power = p.singers.reduce((sum, s) => sum + (s.g * s.color[i]) ** 2, 0);
          assert.ok(Math.abs(power - 1) < 1e-10);
        }
        if (Math.abs(p.singers[0].color[1] - p.singers[1].color[1]) > 0.4) differentiated++;
        assert.ok(p.resonance.modes.every(x => x >= 0 && Number.isFinite(x)));
      });
    }
  }
  assert.ok(differentiated > 10);
  const t = T0 + 105_125;
  assert.deepEqual(resonant.playersAt(resonant.frame(t), 3), late.playersAt(late.frame(t), 3));
});

test('only local voices open the resonance, with a brighter rim as the air passes', () => {
  const r = cycles({ resonance: 1, space: 0, choir: 0, voice: 0, bronze: 0 });
  const fr = r.frame(T0), slot = 3;
  const response = (voices, pos) => r.playersAt({ ...fr, voices, air: { ...fr.air, pos } }, slot)
    .find(p => p.v === slot).resonance.modes;
  const here = fr.voices[slot], adjacent = fr.voices[slot + 1], away = fr.voices[slot + 3];
  const alone = response([here], slot);
  assert.deepEqual(response([here, away], slot), alone);
  assert.deepEqual(response([here, { ...adjacent, level: 0 }], slot), alone);
  const together = response([here, adjacent], slot);
  assert.ok(together[1] > alone[1]);
  const otherSide = response([here, adjacent], slot + 4);
  assert.ok(together[1] > 2 * otherSide[1] && together[0] < otherSide[0]);
  assert.deepEqual(together, response([here, adjacent], slot + 8));
});

test('choir: two singers per phone, drifting a few cents; the bottom stays exact', () => {
  const r = cycles({ fp: 0, bend: 0, rate: 0, beatMove: 0 });
  const seen = new Map();
  for (let t = T0; t < T0 + 600_000; t += 500) {
    const fr = r.frame(t);
    for (let k = 0; k < 8; k++) for (const p of r.playersAt(fr, k)) {
      assert.equal(p.singers.length, 2);
      assert.ok(Math.abs(p.singers[0].g ** 2 + p.singers[1].g ** 2 - 1) < 1e-9, 'two singers, same power as one');
      for (let s = 0; s < 2; s++) {
        const key = `${k}|${p.v}|${s}`;
        if (!seen.has(key)) seen.set(key, { f0: p.vc.f0, c: [] });
        seen.get(key).c.push(p.singers[s].detunes[0]);
        // a singer's partials move together (it stays one harmonic voice)
        assert.ok(Math.abs(p.singers[s].detunes[3] - p.singers[s].detunes[0]) < 1e-9);
      }
    }
  }
  const all = [...seen.values()].filter(x => x.c.length > 200 && x.f0 > 290);
  assert.ok(all.length > 10);
  const std = a => { const m = a.reduce((s, v) => s + v, 0) / a.length; return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length); };
  // each singer wanders about 5 cents around its own seat; seats differ
  const wander = all.map(x => std(x.c)), seats = all.map(x => x.c.reduce((s, v) => s + v, 0) / x.c.length);
  const mean = wander.reduce((s, v) => s + v, 0) / wander.length;
  assert.ok(mean > 3.5 && mean < 7, `mean wander ${mean}`);
  assert.ok(std(seats) > 1.5 && Math.max(...all.flatMap(x => x.c.map(Math.abs))) < 22, `seat spread ${std(seats)}`);
  // slow: never more than a fraction of a cent between control ticks
  const fa = r.frame(T0 + 1000), fb = r.frame(T0 + 1050);
  const a = r.playersAt(fa, 2)[0], b = r.playersAt(fb, 2).find(p => p.v === a.v);
  assert.ok(Math.abs(a.singers[0].detunes[0] - b.singers[0].detunes[0]) < 0.6);
  // the bottom is exact
  assert.equal(r.singerCents(0, 0, 0, 55, T0 + 5000), 0);
  assert.equal(r.singerCents(0, 0, 0, 90, T0 + 5000), 0);
});

test('choir 0 is one exact voice per phone', () => {
  const r = cycles({ choir: 0, fp: 0, bend: 0, rate: 0 });
  const fr = r.frame(T0 + 9000);
  for (let k = 0; k < 8; k++) for (const p of r.playersAt(fr, k)) { assert.equal(p.singers.length, 1); assert.ok(p.detune === 0); }
});

// --- glints: the shimmer on top ----------------------------------------------------------

test('glints: faint harmonics between 1 and 2.5 kHz, twinkling, different on every phone', () => {
  const r = cycles({ voice: 0, bronze: 0 });
  const seen = new Map();
  let maxLevel = 0;
  for (let t = T0; t < T0 + 240_000; t += 100) {
    const fr = r.frame(t);
    for (let k = 0; k < 8; k++) for (const p of r.playersAt(fr, k)) p.glints.forEach((g, i) => {
      const f = p.vc.f0 * fr.ratios[i + 1];
      if (f < 800 || f > 3200) assert.equal(g, 0, `a glint at ${f.toFixed(0)} Hz`);
      if (g > 0) { const key = `${k}|${p.v}|${i}`; if (!seen.has(key)) seen.set(key, []); seen.get(key).push(g / fr.glintArc); maxLevel = Math.max(maxLevel, g); }
    });
  }
  assert.ok(seen.size > 12, `glinting partials: ${seen.size}`);
  assert.ok(maxLevel < 0.46, 'always below the tone itself');
  // each twinkles about 10 dB, and no two phones twinkle alike
  const long = [...seen.values()].filter(a => a.length > 400);
  for (const a of long) { const swing = 20 * Math.log10(Math.max(...a) / Math.min(...a)); assert.ok(swing > 8 && swing < 12, `swing ${swing}`); }
  const corr = (a, b) => { const n = Math.min(a.length, b.length); let ma = 0, mb = 0; for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; } ma /= n; mb /= n; let x = 0, da = 0, db = 0; for (let i = 0; i < n; i++) { x += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; } return x / Math.sqrt(da * db); };
  assert.ok(Math.abs(corr(long[0], long[1])) < 0.6 && Math.abs(corr(long[2], long[3])) < 0.6);
});

test('glints follow the piece: none in the buka or at the end, off at 0', () => {
  const s = cycles({ score: { start: T0, comp: 1 } });
  assert.ok(s.frame(T0 + 1000).glintArc < 0.02);
  assert.ok(s.frame(T0 + 400_000).glintArc > 0.3);
  assert.equal(s.frame(T0 + 960_000).glintArc, 0);
  const off = cycles({ glint: 0, voice: 0, bronze: 0 }), fr = off.frame(T0 + 50_000);
  for (let k = 0; k < 8; k++) for (const p of off.playersAt(fr, k)) assert.deepEqual(p.glints, [0, 0, 0]);
});

// --- ethos: gamelan tuning by default, slendro available -----------------------------------

test('the default tuning is the gamelan-derived one: stretched octave, bell partials, its own scale', () => {
  const fr = cycles().frame(T0 + 20_000);
  const O = cfg.scale.pseudo_octave_ratio;
  // fundamental, stretched octave, the bell partial, and the double octave
  assert.deepEqual(fr.ratios.slice(0, 3), cfg.scale.spectrum.ratios.slice(0, 3));
  assert.ok(Math.abs(fr.ratios[3] - O * O) < 1e-9);
  const v = fr.voices.find(x => x.role === 'voice' && x.v === 2);
  assert.ok(Math.abs(1200 * Math.log2(v.f0 / 220) - cfg.scale.scale_cents[2]) < 1e-6);
  const sh = fr.voices.find(x => x.role === 'shimmer');
  assert.ok(Math.abs(sh.f0 / (220 * Math.pow(2, cfg.scale.scale_cents[sh.v % 4] / 1200)) - cfg.scale.pseudo_octave_ratio) < 1e-9, 'octaves are stretched');
});

test('slendro: five equal steps of the stretched octave', () => {
  const r = cycles({ scale: 'slendro', stack: 0 });
  const fr = r.frame(T0 + 20_000);
  const step = 1200 * Math.log2(cfg.scale.pseudo_octave_ratio) / 5;
  assert.ok(Math.abs(step - 251.9) < 0.2);
  const degs = new Set(r.voices.map(v => v.degreeIndex));
  assert.equal(degs.size, 5);
  for (const v of fr.voices.filter(x => x.role === 'voice')) {
    const cents = 1200 * Math.log2(v.f0 / 220), k = Math.round(cents / step);
    assert.ok(Math.abs(cents - k * step) < 1e-6, `voice at ${cents.toFixed(1)} cents`);
  }
  // with pure tuning it becomes five equal steps of a true octave
  const p = cycles({ scale: 'slendro', pure: 1, stack: 0 }).frame(T0 + 20_000);
  for (const v of p.voices.filter(x => x.role === 'voice')) assert.ok(Math.abs((1200 * Math.log2(v.f0 / 220)) % 240) < 1e-6 || Math.abs((1200 * Math.log2(v.f0 / 220)) % 240 - 240) < 1e-6);
});

test('beating is still built on pairs: neighbors sit above and below, as pengumbang and pengisep', () => {
  const r = cycles({ fp: 0, bend: 0, choir: 0 });
  const fr = r.frame(T0 + 33_000);
  let pairs = 0;
  for (let k = 0; k < 8; k++) for (const a of r.playersAt(fr, k)) {
    const b = r.playersAt(fr, (k + 1) % 8).find(x => x.v === a.v);
    if (!b) continue;
    assert.ok(Math.sign(a.detunes[0]) === -Math.sign(b.detunes[0]), 'one of the pair is tuned up, the other down');
    pairs++;
  }
  assert.ok(pairs > 5);
});

// --- vowels -------------------------------------------------------------------------------

test('vowels: partials near a formant are lifted, others held back; 0 leaves the tone alone', () => {
  const fm = NR.vowelFormants(0.5);
  assert.equal(fm.name, 'ah');
  assert.ok(Math.abs(fm.f1 - 730) < 1 && Math.abs(fm.f2 - 1090) < 1);
  assert.ok(NR.vowelShape(730, fm) > 0.99 && NR.vowelShape(1090, fm) > 0.79 && NR.vowelShape(3000, fm) < 0.05 && NR.vowelShape(200, fm) < 0.05);
  assert.equal(NR.vowelFormants(0).name, 'oo');
  assert.equal(NR.vowelFormants(1).name, 'ee');
  const r = cycles({ voice: 1, vowel: 0.5, vowelMove: 0, vowelTravel: 0, pure: 1, space: 0, bronze: 0 });
  const fr = r.frame(T0 + 20_000);
  const p = [0, 1, 2, 3, 4, 5, 6, 7].flatMap(k => r.playersAt(fr, k)).find(x => Math.abs(x.vc.f0 - 330) < 1);
  // 330 Hz tone: partial 2 (660) sits near "ah"'s 730 formant, partial 4 (1320) further from 1090
  assert.ok(p.body[1] > 1.3, `partial near the formant ${p.body[1]}`);
  assert.ok(p.body[0] > 0.55 && p.body[0] < 1, 'the fundamental is never lost');
  assert.ok(p.open[1] > p.open[3] && p.open[0] === 0);
  const off = cycles({ voice: 0, space: 0, bronze: 0 }), q = off.playersAt(off.frame(T0 + 20_000), 2)[0];
  assert.deepEqual(q.body, [1, 1, 1, 1]);
  assert.deepEqual(q.open, [0, 0, 0, 0]);
});

test('vowels: each phone wanders around the set vowel, slowly, and vowelMove 0 pins it', () => {
  const r = cycles({ vowel: 0.5, vowelMove: 1, vowelTravel: 0 });
  const frames = []; for (let t = T0; t < T0 + 600_000; t += 2000) frames.push(r.frame(t));
  const f1 = k => frames.map(fr => r.vowelAt(k, fr).f1);
  const a = f1(0), b = f1(3);
  assert.ok(Math.max(...a) - Math.min(...a) > 60, 'it moves');
  assert.ok(a.some((v, i) => Math.abs(v - b[i]) > 30), 'phones differ');
  const pinned = cycles({ vowel: 0.5, vowelMove: 0, vowelTravel: 0 });
  assert.equal(pinned.vowelAt(0, pinned.frame(T0 + 1000)).f1, pinned.vowelAt(5, pinned.frame(T0 + 400_000)).f1);
});

// --- slendro without the grating: neighbors take turns ---------------------------------------

test('slendro: neighboring steps never sound together, in the plan or during a turn', () => {
  for (const S of [8, 6, 12]) {
    const r = cycles({ scale: 'slendro', S });
    const plan = r._plan(), G = r.groups.length;
    for (let n = 0; n < plan.length; n++) {
      const a = plan[n].in, b = plan[(n + 1) % plan.length].in;
      for (let i = 0; i < G; i++) for (let j = i + 1; j < G; j++) if (a[i] && a[j]) assert.ok(Math.abs(r.groups[i].step - r.groups[j].step) !== 1, `S=${S} phrase ${n}: steps ${r.groups[i].step} and ${r.groups[j].step} together`);
      for (let i = 0; i < G; i++) if (a[i]) assert.ok(!r.anchorSteps.some(s => Math.abs(s - r.groups[i].step) === 1), 'a tone a step from an anchor');
      if (a.some(Boolean)) assert.ok(a.some((v, i) => v && b[i]), `S=${S} turn ${n} keeps nothing`);
      assert.ok(a.filter(Boolean).length >= 1);
    }
  }
  // in sound, through every handover: two tones a step apart are never both up
  const r = cycles({ scale: 'slendro' });
  let worst = 0;
  for (let t = T0; t < T0 + 2400_000; t += 500) {
    const fr = r.frame(t), tones = fr.voices.filter(v => v.role !== 'anchor');
    for (const a of tones) for (const b of tones) {
      const sa = r.groups[r.voices[a.v].group].step, sb = r.groups[r.voices[b.v].group].step;
      if (Math.abs(sa - sb) === 1) worst = Math.max(worst, Math.min(a.tide, b.tide));
    }
  }
  assert.ok(worst < 0.3, `neighbors overlapped at ${worst.toFixed(2)}`);
});

test('slendro: the foundation only takes a color that sits clear of the root, the kempyung', () => {
  const r = cycles({ scale: 'slendro' });
  assert.deepEqual(r.colorDegs, [3]);
  for (const p of r._plan()) assert.ok([0, 3].includes(p.color));
  const fr = r.frame(T0 + 100_000);
  assert.equal(fr.bed.parts.length, 4);
  const cents = 1200 * Math.log2(fr.bed.parts[3].f / fr.bed.parts[1].f), step = 1200 * Math.log2(cfg.scale.pseudo_octave_ratio) / 5;
  assert.ok(Math.abs(cents - 3 * step) < 2, `foundation color ${cents.toFixed(0)} cents above the root's octave`);
});

// --- bronze: a strike stretched out -----------------------------------------------------------

test('bronze: as a tone arrives its bell partials flare, then fade — the higher, the sooner', () => {
  const r = cycles({ phrase: 80 });
  // find an entry in the plan and follow that voice through it
  const plan = r._plan();
  let m = -1, gi = -1;
  // (one that then stays for the next phrase too, so its hum can be checked)
  for (let k = 1; k < 12 && m < 0; k++) { const g = plan[k - 1].in.findIndex((v, i) => !v && plan[k].in[i] && plan[k + 1].in[i]); if (g >= 0) { m = k; gi = g; } }
  assert.ok(m > 0);
  const vc = r.voices.find(v => v.group === gi);
  // the model only runs forward, so walk through time once and note the
  // voice at each moment of interest (seconds after the turn)
  const P = 80, wanted = [-45, 0, 20, 70], got = [];
  for (let t = T0; got.length < wanted.length && t < T0 + 3600_000; t += 250) {
    const fr = r.frame(t);
    if (fr.turn.u >= m + wanted[got.length] / P) got.push(fr.voices[vc.v]);
  }
  const [early, peak, later, late] = got;
  assert.ok(early.flare[0] < 0.05, `before it arrives ${early.flare[0]}`);
  assert.ok(peak.flare[0] > 0.6 && peak.flare[2] > 0.3, `at arrival ${peak.flare}`);
  assert.ok(later.flare[0] > later.flare[1] && later.flare[1] > later.flare[2], 'high partials die first');
  assert.ok(late.flare[0] < 0.05 && late.tide > 0.9, 'the hum stays after the bloom has gone');
});

test('bronze 0 adds nothing; with everything always in there is nothing to strike', () => {
  const a = cycles({ bronze: 0, voice: 0 }), fa = a.frame(T0 + 100_000);
  for (let k = 0; k < 8; k++) for (const p of a.playersAt(fa, k)) assert.deepEqual(p.open, [0, 0, 0, 0]);
  const b = cycles({ space: 0 }), fb = b.frame(T0 + 100_000);
  assert.ok(fb.voices.filter(v => v.role !== 'anchor').every(v => v.flare.every(x => x === 0)));
});

test('in every scale, tones closer than a minor third take turns', () => {
  for (const scale of ['own', 'slendro']) for (const pure of [0, 1]) {
    const r = cycles({ scale, pure });
    let worst = 0;
    for (let t = T0; t < T0 + 1800_000; t += 500) {
      const tones = r.frame(t).voices.filter(v => v.role !== 'anchor' && v.tide > 0);
      for (const a of tones) for (const b of tones) {
        const cents = Math.abs(1200 * Math.log2(a.f0 / b.f0));
        if (a.v < b.v && cents > 1 && cents < 280) worst = Math.max(worst, Math.min(a.tide, b.tide));
      }
    }
    assert.ok(worst < 0.3, `${scale} pure ${pure}: close tones overlapped at ${worst.toFixed(2)}`);
  }
  // "all in" (space 0) is the one way to ask for everything at once
  const wall = cycles({ space: 0 }).frame(T0 + 50_000);
  assert.ok(wall.voices.every(v => v.tide === 1));
});

test('nothing that sustains up high can beat harshly: glints and vowel highs are octaves of scale tones', () => {
  for (const o of [{}, { scale: 'slendro' }, { vowel: 0.73 }, { score: { start: T0 - 600_000, comp: 1 } }]) {
    const r = cycles({ bronze: 0, choir: 0, rate: 0, fp: 0, ...o });
    let worst = Infinity;
    for (let t = T0; t < T0 + 900_000; t += 3000) {
      const fr = r.frame(t), highs = [];
      for (let k = 0; k < 8; k++) for (const p of r.playersAt(fr, k)) {
        assert.equal(p.glints[1], 0, 'the bell partial is not held in the bright path');
        assert.equal(p.open[2], 0);
        p.glints.forEach((g, i) => { if (g * p.vc.level * p.g > 1e-3) highs.push(p.vc.f0 * fr.ratios[i + 1]); });
      }
      highs.sort((a, b) => a - b);
      for (let i = 1; i < highs.length; i++) { const d = highs[i] - highs[i - 1]; if (d > 1) worst = Math.min(worst, d); }
    }
    assert.ok(worst > 60, `${JSON.stringify(o)}: two held high partials only ${worst.toFixed(0)} Hz apart`);
  }
});

test('vowels evolve: a slow wander on its own, an opening-and-closing arc with the score', () => {
  // free ring: wanders around the set vowel, slowly, and travel 0 holds it
  const r = cycles({ vowel: 0.5, vowelTravel: 1 });
  const vs = []; let step = 0, prev = null;
  for (let t = T0; t < T0 + 1800_000; t += 1000) { const v = r.frame(t).vowel; vs.push(v); if (prev !== null) step = Math.max(step, Math.abs(v - prev)); prev = v; }
  assert.ok(Math.max(...vs) - Math.min(...vs) > 0.5, 'it covers real ground');
  assert.ok(Math.abs(vs.reduce((a, b) => a + b, 0) / vs.length - 0.5) < 0.1, 'around the set vowel');
  assert.ok(step < 0.02, `largest change in a second: ${step}`);
  assert.equal(cycles({ vowel: 0.3, vowelTravel: 0 }).frame(T0 + 777_000).vowel, 0.3);
  // with the score: closed at the start, brightest late in cycle II, closed at the end
  const s = cycles({ score: { start: T0, comp: 1 }, vowelTravel: 1, vowel: 0.5 });
  const at = sec => s.frame(T0 + sec * 1000).vowel, name = v => NR.vowelFormants(v).name;
  const a = at(5), b = at(420), c = at(780), d = at(958);
  assert.ok(a < 0.15 && name(a) === 'oo', `opening ${a}`);
  assert.ok(Math.abs(b - 0.5) < 0.15, `the turning ${b}`);
  assert.ok(c > 0.75, `late cycle II ${c}`);
  assert.ok(d < 0.15, `the end ${d}`);
  // everyone agrees on the shared vowel
  const p = cycles({ score: { start: T0, comp: 1 } }), q = cycles({ score: { start: T0, comp: 1 } });
  assert.equal(p.frame(T0 + 300_000).vowel, q.frame(T0 + 300_000).vowel);
});

test('beating evolves: waves drift in speed, the choir draws together and spreads, with calm stretches', () => {
  const r = cycles({ fp: 0, bend: 0 });
  const rates = [], spread = [], all = [];
  for (let t = T0; t < T0 + 2400_000; t += 2000) {
    const fr = r.frame(t);
    const v = fr.voices.find(x => x.role === 'voice');
    rates.push(v.beatMul); spread.push(v.choirMul);
    all.push(fr.voices.reduce((a, x) => a + x.choirMul, 0) / fr.voices.length);
    for (const x of fr.voices) assert.ok(x.choirMul >= 0 && x.choirMul <= 1.4 && x.beatMul > 0.55 && x.beatMul < 1.8);
  }
  assert.ok(Math.max(...rates) / Math.min(...rates) > 1.8, 'a wave speeds up and slows down');
  assert.ok(Math.min(...spread) < 0.2 && Math.max(...spread) > 0.9, `one tone's choir goes from near-unison to full: ${Math.min(...spread).toFixed(2)}..${Math.max(...spread).toFixed(2)}`);
  // calm stretches for the whole ring, not just one tone
  assert.ok(Math.min(...all) < 0.25 && Math.max(...all) > 0.7, `ring-wide: ${Math.min(...all).toFixed(2)}..${Math.max(...all).toFixed(2)}`);
  // slowly
  let step = 0; for (let i = 1; i < spread.length; i++) step = Math.max(step, Math.abs(spread[i] - spread[i - 1]));
  assert.ok(step < 0.2, `largest change in 2 s: ${step}`);
  // the foundation's waves drift too, and 0 keeps everything constant
  const f = [0, 400_000, 900_000].map(d => r.frame(T0 + 2400_000 + d).bed.parts[1].beat);
  assert.ok(new Set(f.map(x => x.toFixed(3))).size > 1);
  const still = cycles({ beatMove: 0 }).frame(T0 + 99_000);
  assert.ok(still.voices.every(x => x.beatMul === 1 && x.choirMul === 1));
});
