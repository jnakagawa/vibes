# Nearfield — The Ring (web)

A circle of phones plays the ring version of Nearfield: a chord that rotates
around the circle, handed from phone to phone. No app and no server — every
phone computes the whole piece from the shared performance state and its own
clock, and plays only the voices passing through its position.

- `host.html` — controls, score transport, join QR, printable QR per position, live ring monitor
- `play.html` — what each phone opens (`#t=<topic>&pos=<n>&s=<state>`)
- `ring-core.js` — the piece (deterministic; tested in `test/`)
- `ring-live.js` — live control via a public ntfy.sh topic + clock check
- `ring-audio.js` — per-phone synthesis, the air layer, and the host's headphone monitor
- `qr.js` — tiny QR encoder (no CDN)
- `config/` — tuning, voicing and score, copied from `nearfield-ios/config`

## Composing on headphones

**Listen on headphones** on the host renders every
position around your head (with the time sound takes to reach you), so the
piece can be shaped without setting out phones. It plays on the host only.

The participants stay seated as voices move between the phones. **Listen
from** previews the whole ring from one participant's seat, facing inward.
Seat numbers match phone positions. The green outline marks the selected
seat. The center is available as a reference. Switching seats affects only
the headphone monitor and leaves the performance running.

The preview assumes ears at 1.2 m and phones at 0.9 m, with each listener
25 cm behind their phone. Adjust **seat behind phone** and **ring diameter**
under **more settings → Listening** to match the layout.

### Reverb

Both articulations share the **Reverb** slider. New performances start
at 52%. At zero the sound is dry. At 30% you hear the original 5.5-second
room, the setting kept by older links. Above 30%, a softer, darker
reflection arrives from the opposite side. The extra reflection rolls
off below 190 Hz to keep the foundation clear.

### Continuous

New performances start in **Continuous** with **resonance** at 80%.
Move **resonance** under **Articulation** to zero to bypass the choir's
resonators without interrupting the rotation. Bowed glass has its own
switch. Saved performances and older links keep their settings.

The paired singers exchange color as they drift. When one carries more of
the fundamental, the other carries more of the stretched octave. On each
phone the voices together excite a bank of narrow resonances tuned to the
notes sounding there and their first two stretched octaves. A little pink
noise feeds the same resonances. Only the filtered sound comes through.

The more voices overlap on a phone, the stronger its response. The upper
resonances open in turn as the air passes, even with the air fader down.
By default this swell travels against the middle voices. The foundation
and center speaker stay independent.

### Long arc

**Long arc** is on for new Continuous performances. Switch it off to hear
the ordinary weave with the same resonance, reverb and tuning. Older links
start with it off. In the free ring the form repeats every 16 minutes while
the underlying sequence of chords and the rotation keep moving. In the score
it follows score time, including when you scrub or change speed.

**From turning** starts the section at 7:00. **Cue glass at 7:45** starts
Continuous at normal speed on the host monitor and all joined phones.
It enables Long arc and Bowed glass and reconstructs the preceding motion.
The headphone study calls this button **Hear glass**.

The first hint comes about four minutes in. The high voices then dim and
each tone draws into a smaller part of the circle. From 7:22 to 9:10 the
choir stays on one chord. The bell attacks die away, but the voices keep
breathing, beating and changing places. As the lower part of a voice recedes,
its first stretched octave stays audible. Its double octave travels farther
until it sounds across the circle from the voice, around 8:45. The deep
foundation stays in place. The chord changes resume and a fainter crossing
returns around 12:30.

### Bowed glass

Listen from one seat from 7:45 to 9:15. A soft friction sound gradually
resolves into a clear ringing pitch. Uncheck **Bowed glass** to hear the
previous mix. Check it again to restore the last amount at the current
moment in the score. New performances start at 75%. Older links keep it
off. It plays only in Continuous with Long arc enabled.

Each phone uses a different stretch of a generated stream of tiny random
impulses. They excite two pairs of bandpass filters tuned to the first
and second stretched octaves. Only the filtered sound reaches the output.
The nearby phone carries the lower mode. As the upper octave crosses the
circle, the phone receiving it takes over the higher mode.

The bow pressure holds steady from 7:30 to 9:24. During that time the
excitation thins from about 160 contacts per second to six. The bandwidths
of the individual filters narrow from 22 and 32 Hz to 3.4 and 1.1 Hz.
Narrower resonances ring longer, even as the note passes to another seat.
The choir's own resonators change width too. The foundation, tuning,
chord sequence and rotation stay the same when the layer is switched off.

### Encounter

Switch to **Encounter** under **Articulation** to hear more distinct handoffs.
As a voice passes between phones, its overtones reach the next phone first.
For a moment both phones sing together, then the pitch settles and a little
resonance stays behind.

The eight positions and 60-second rotation give a 7.5-second step. Width
sets how much of each step the phones share. Pitch separation follows a
half sine and returns to zero on arrival. The default setting targets two
waves per crossing in cycle I, with a 0.85 Hz peak limit for fast rotations.
At the turning, overtones arrive earlier and the waves loosen. During the
final gong, paired pitches converge before the master fades out.

**Friction** excites narrow resonances at the pitch and its stretched octave
with a little filtered noise. **Bronze** shapes the lead and the tail.
Each phone computes its part from the shared rotation. No microphone or
additional relay messages are needed.

### What stays gamelan

The piece borrows gamelan's structure, and these parts are the core:

- **Tuning** — by default the stretched octave (2.07) with bell-like partials
  and a scale grown from that sound, the way a gamelan's tuning follows its
  metal. **Slendro** (five equal steps of the stretched octave) is one switch
  away. *Pure* (true octaves, harmonics) is the other end of the tuning dial.
- **Beating (ombak)** — neighboring phones are tuned as a pair, one slightly
  high and one slightly low, like pengumbang and pengisep, so each tone swells
  and fades in the air between them.
- **Nested cycles** — layers turn at 1 : 2 : 4, and the foundation's root
  swells at each turn like a gong marking the cycle.
- **The score** — buka, cycles, the turning, final gong.

### The dials

Eleven dials, each with a live picture of what it does:

| Group | Dial | What it changes |
|---|---|---|
| Tuning and beating | **tuning** | gamelan (stretched) ↔ pure; switch for 4 tones / slendro |
| | **beating** | waves per crossing in Encounter, seconds per wave in Continuous |
| Voice | **friction / choir** | resonant grain in Encounter, pitch spread in Continuous |
| | **bronze** | bell overtones blooming as a tone arrives, then fading |
| | **vowel** | which vowel the tones sing (oo → ee), and how strongly |
| | **dark** | how much of the top is rolled off |
| | **glints** | faint high harmonics twinkling above |
| Motion | **turning** | seconds for the sound to go once round the ring |
| | **width** | crossing duration in Encounter, spread across phones in Continuous |
| | **weave** | how many tones rest at a time, and how often they hand over |
| | **drift** | layers turning together ↔ each at its own speed |

Mix has four levels (foundation, tones, high tones, phone volume). Everything
else is under **more settings**.

### The weave

The sound never stops; relief comes from *which* tones are sounding. Time runs
in phrases, and at each **turn** a few tones hand over to others — the new ones
arrive before the old ones have left — while the anchors and the foundation's
deep root never leave. The foundation's color (one degree, two octaves down)
changes at the turns too, and its root swells slightly to mark them. **Space**
sets how many tones are resting at any time; **turn every** sets the phrase
length. This follows a full track of *Incandescence*, which keeps a 6 dB
loudness range for ten minutes while trading tones roughly every 80 seconds.

### Keeping close tones from grating

Sustained tones a step apart grate. Gamelan avoids it by damping (a player
stops the last key when striking the next), by sounding together only tones
on the scale's consonances, and by keeping the low register nearly empty. The
weave does the same in every scale:

- tones closer than about a minor third take turns: when one comes in, its
  neighbor leaves first;
- partners are sought on the consonant intervals (in slendro, three steps or
  an octave; in our own scale, its derived intervals);
- every tone comes round: the longer one has waited, the sooner it is due;
- the foundation carries its root, its octaves and at most one color, an
  octave under the tones and clear of the root's octaves.

**Bronze** gives the color of a struck bar without the strike: as a tone
arrives its bell partials bloom, then die away over seconds, the highest
first, leaving the hum. Anchors flare the same way at each turn.

### Vowels

Each phone has a vowel: the one set on the dial, wandering a little so the
choir never quite agrees. Every partial is weighted by how close it falls to
that vowel's two formants (oo 300/870 Hz, oh 570/840, ah 730/1090, eh 530/1840,
ee 270/2290); partials above 700 Hz that the vowel calls for go round the
darkening filter with the glints.

The shared vowel **travels**. On its own it wanders slowly around the vowel you
set, changing about as often as the weave turns. With the score it follows an
arc, a mouth opening over the piece: oo in the buka, through oh and ah, toward
ee late in cycle II, closing again across the final gong.

### Beating that evolves in Continuous

Left alone, every wave runs at one speed and the choir shimmers at one
strength, which never lets up. Instead each tone's wave drifts slower and
faster (about x0.7 to x1.5) over a couple of phrases, and the singers draw
together into near-unison, leaving only the slow wave between paired phones,
then spread into shimmer again. Part of that runs on a cycle the whole ring
shares, so there are calm stretches for everyone. The foundation's waves drift
the same way. `evolves` on the beating dial sets how much (0 = constant).

### What may sustain up high in Continuous

Only octaves of scale tones. The top partial is tuned to the double octave
(not the derived spectrum's 4.4), glints and vowel highs use only the octave
partials, and the bell partial (3.2) appears only in the brief bronze bloom.
Otherwise different tones' upper partials land a few hertz apart around
1–1.5 kHz and beat 15–25 times a second.

### Warmth (measured against Aleksi Perälä's *Incandescence*)

- **Foundation** — a deep tone with its octaves and fifth (55 Hz up). Phones
  cannot play it: put a real speaker in the middle and open the **center
  speaker** link (position `P`) on whatever drives it. The headphone monitor
  always includes it.
- **Breathing** — neighboring phones play each partial a fraction of a hertz
  apart, so wherever a tone sounds on two phones every partial swells and
  fades between them over a few seconds, each at its own rate.
- **Tuning** — *stretched* is the gamelan-derived scale with bell-like
  partials; *pure* has true octaves, harmonics and just intervals, which fuse
  into one warm sound.
- **Choir** — each phone sings every tone as two voices that drift a few
  cents around the note, each on its own, so a tone is a small group rather
  than one exact pitch. The deep tones stay exact. In the album the bass is a
  razor line while every tone above ~130 Hz is a band about 1% of its pitch
  wide; this reproduces that.
- **Glints** — the shimmer on top. Each tone's own harmonics (x2, x3, x4)
  that land between about 1 and 2.5 kHz sound very faintly, outside the
  darkening filter and mostly as reverb, each twinkling on its own cycle of one
  to three seconds, differently on every phone. They follow the score's
  fullness. This is the register phone speakers are best at.
- **Softness** now rolls off much more steeply (24 dB per octave, down to
  500 Hz). Air is off by default.

## Testing with a bunch of phones

1. On a laptop, open **host.html** (from the vibes page: *nearfield_ring → HOST A RING*).
   It creates a performance and shows a QR code.
2. Set **positions** to the number of phones you have (start with 4–8).
3. Arrange the seats in a circle facing inward, with a phone at each seat.
   Number the positions 1…N clockwise.
4. Each phone: scan the QR with the camera → pick its number → **BEGIN**.
   Set a comfortable level from each seat. Leave the page open, screen up.
   (Or use **print position QR codes**: each code joins straight to its spot.)
5. Stay seated. Listen for the middle voices to approach from a neighboring
   phone, come into focus near you and move on. They make one turn per
   breath by default, about 60 seconds.
6. **▶ start score** plays the 16-minute arc (set *time compression* 8× or 16× to
   audition it in 1–2 minutes). *from turning* etc. jump into a section.
7. Performance controls reach the phones in a second or two. The listening
   position, layout and monitor volume stay local to the host.

### If something's off

- **No sound on an iPhone** — check the volume buttons; the page asks iOS for a
  playback session (silent switch shouldn't matter, but flip it if needed).
  Tap the screen once if Safari suspended audio.
- **A phone is out of step** — its clock is off. The bottom-right of its screen
  shows `clock ok` or a correction; reloading it re-checks.
- **Low end missing** — anchors are lifted by default so phone speakers can play
  them. *anchors: on a pedestal device* sends them to a laptop in the middle
  instead (open the `P` link on it).
- **Host offline** — phones keep playing from their link; changes just won't reach
  them until the relay is back.

### Local network (no internet)

`python3 -m http.server 8000` in the vibes root, open
`http://<mac-ip>:8000/synths/nearfield-ring/host.html`. Live control still needs
ntfy.sh (internet); without it, generate the QR after setting things up.
Screen wake-lock only works over https.

## Tests

```bash
node --test synths/nearfield-ring/test/ring-core.test.mjs
```
