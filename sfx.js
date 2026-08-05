// ═══════════════════════════════════════════════════════════════════
//  GOFL SOUND EFFECTS
// ═══════════════════════════════════════════════════════════════════
//
//  All sound is SYNTHESISED on the fly with the Web Audio API — there are
//  no .wav/.mp3 files to ship, load, or keep in sync. Every effect is just
//  a small data spec in the two tables below (SFX_LIBRARY for one-shots,
//  SFX_LOOPS for sustained sounds). The engine at the bottom reads those
//  specs and builds the audio graph; you should almost never need to touch
//  the engine to change how the game sounds.
//
//  ── HOW TO EDIT A SOUND ──────────────────────────────────────────────
//  Find its entry in SFX_LIBRARY and tweak the numbers. A sound is a list
//  of `voices`, each layered on top of the others. A voice is one of:
//
//    • an oscillator  — set `type` to 'sine' | 'triangle' | 'square' | 'sawtooth'
//    • a noise burst  — set `type` to 'noise'  (great for splashes, booms, wind)
//
//  Voice fields (all optional except where noted):
//    type     — wave shape, or 'noise'                          (default 'sine')
//    f0       — start frequency in Hz (oscillators only)        (default 200)
//    f1       — end frequency; the pitch glides f0→f1 over dur. Omit for steady.
//    sweep    — 'exp' (default, musical) or 'lin' (even) pitch glide
//    dur      — length in seconds                               (default 0.2)
//    attack   — fade-in time in seconds                         (default 0.005)
//    gain     — voice loudness, 0..1                            (default 1)
//    delay    — start this many seconds after the sound begins  (default 0)
//               (use delay to sequence notes into little jingles)
//    filter   — optional tone shaping: { type, freq, freqEnd, q }
//               type is 'lowpass' | 'highpass' | 'bandpass'; freqEnd (if set)
//               glides the cutoff freq→freqEnd over dur (for swells/whooshes).
//
//  Sound-level fields:
//    gain        — overall loudness of the whole effect            (default 0.5)
//    minInterval — don't retrigger within this many seconds. Stops rapid
//                  events (bounces!) from machine-gunning.         (default 0)
//
//  ── HOW TO PLAY A SOUND ──────────────────────────────────────────────
//    SFX.play('bounce')
//    SFX.play('bounce', { gain: 0.8, rate: 1.3 })   // louder + higher-pitched
//      opts.gain — scales this play's volume (multiplies the sound's gain)
//      opts.rate — multiplies every oscillator frequency (pitch shift)
//      opts.delay— delay the whole sound by N seconds
//
//  ── SUSTAINED / LOOPING SOUNDS ───────────────────────────────────────
//    const h = SFX.loop('missileEngine');   // start
//    h.stop();                              // stop (fades out cleanly)
//
//  ── ON / OFF ─────────────────────────────────────────────────────────
//    SFX.setEnabled(false)  mutes everything; the choice persists via Save.
//    Browsers block audio until the first user gesture — the engine wires
//    itself to the first click/key/tap automatically, so nothing is needed.
//
//  ── MUSICAL TUNING ───────────────────────────────────────────────────
//    Every tonal layer is retuned onto one shared scale so the game's bleeps
//    harmonise into a de-facto melody. Configure the key in the SFX_MUSICAL
//    block below. Noise/percussive layers are unaffected, and a sound can opt
//    out entirely with `noTune: true`.
// ═══════════════════════════════════════════════════════════════════

// Overall ceiling on loudness. Turn the whole game up or down here.
const SFX_MASTER_VOLUME = 0.85;

// ── MUSICAL TUNING ───────────────────────────────────────────────────
// Every TONAL layer of every sound is transposed so it lands on a note from
// one shared scale, with a little random wander each time — so the game's
// bleeps harmonise and a rally of bounces turns into a de-facto melody.
// Percussive/noise layers are left untouched, so slams still thump and
// splashes still hiss. The magnet hum (bottom of file) tunes to this too.
//
// Edit the key here. `scale` is semitone offsets from `root`; the default is a
// MAJOR PENTATONIC — every combination of its notes is consonant, which is why
// randomly-chosen notes always sound nice together. Some alternatives to try:
//   minor pentatonic  [0, 3, 5, 7, 10]   — moodier, bluesy
//   major scale       [0, 2, 4, 5, 7, 9, 11]
//   lydian (dreamy)   [0, 2, 4, 6, 7, 9, 11]
const SFX_MUSICAL = {
  root:      261.63,           // C4 — the key everything tunes to
  scale:     [0, 2, 4, 7, 9],  // major pentatonic (always-consonant)
  variation: 3,                // ± scale-steps of random melodic wander per play
  octaves:   [-3, 3],          // octave span of the scale, relative to the root
};

// Flattened, sorted list of every in-scale frequency, built from the config
// above. A tonal voice is tuned by snapping its anchor to the nearest entry.
const SFX_SCALE_FREQS = (() => {
  const out = [];
  for (let o = SFX_MUSICAL.octaves[0]; o <= SFX_MUSICAL.octaves[1]; o++)
    for (const s of SFX_MUSICAL.scale) out.push(SFX_MUSICAL.root * Math.pow(2, o + s / 12));
  return out.sort((a, b) => a - b);
})();

// ── ONE-SHOT SOUND LIBRARY ───────────────────────────────────────────
const SFX_LIBRARY = {

  // — Aiming & the swing —
  // A faint low tick as you start drawing back the slingshot.
  aimStart: { gain: 0.18, minInterval: 0.05, voices: [
    { type: 'sine', f0: 200, f1: 130, dur: 0.06, gain: 0.9 },
  ]},

  // The tee-off itself: a percussive click over a quick falling "thwack".
  // Pass opts.gain / opts.rate scaled by shot power for weightier big drives.
  shot: { gain: 0.55, voices: [
    { type: 'noise', dur: 0.045, attack: 0.001, gain: 0.5, filter: { type: 'highpass', freq: 1400 } },
    { type: 'triangle', f0: 360, f1: 90, dur: 0.16, attack: 0.002, gain: 1.0 },
    { type: 'sine', f0: 180, f1: 60, dur: 0.18, gain: 0.5 },
  ]},

  // — Bounces (volume/pitch are scaled by impact speed at the call site) —
  // Default dirt/rock floor: a dry mid thud with a tiny transient click.
  bounce: { gain: 0.4, minInterval: 0.04, voices: [
    { type: 'sine', f0: 260, f1: 120, dur: 0.09, attack: 0.001, gain: 1.0 },
    { type: 'noise', dur: 0.03, attack: 0.001, gain: 0.25, filter: { type: 'highpass', freq: 900 } },
  ]},
  // Grass: softer, duller, lower — a muffled pat.
  bounceSoft: { gain: 0.34, minInterval: 0.04, voices: [
    { type: 'sine', f0: 170, f1: 95, dur: 0.10, gain: 1.0 },
    { type: 'noise', dur: 0.05, gain: 0.18, filter: { type: 'lowpass', freq: 500 } },
  ]},
  // Ice: a bright, glassy little ting.
  bounceIce: { gain: 0.3, minInterval: 0.04, voices: [
    { type: 'triangle', f0: 1300, f1: 760, dur: 0.08, attack: 0.001, gain: 0.8 },
    { type: 'sine', f0: 2100, f1: 1500, dur: 0.05, gain: 0.3 },
  ]},
  // Solid prop / wall / ceiling rock: a woody, boxy knock.
  thunk: { gain: 0.4, minInterval: 0.04, voices: [
    { type: 'square', f0: 150, f1: 78, dur: 0.10, gain: 0.7, filter: { type: 'lowpass', freq: 700 } },
    { type: 'sine', f0: 120, f1: 60, dur: 0.11, gain: 0.6 },
  ]},
  // Bumper: a springy, upward pinball "doing".
  bumper: { gain: 0.45, minInterval: 0.03, voices: [
    { type: 'sine', f0: 300, f1: 780, dur: 0.13, attack: 0.001, gain: 1.0 },
    { type: 'triangle', f0: 600, f1: 1180, dur: 0.10, gain: 0.4 },
  ]},

  // — Abilities —
  // Flap: two quick airy puffs of filtered noise plus a faint pitched body.
  flap: { gain: 0.34, voices: [
    { type: 'noise', dur: 0.10, attack: 0.004, gain: 0.7, filter: { type: 'bandpass', freq: 700, q: 0.8 } },
    { type: 'noise', dur: 0.08, delay: 0.07, gain: 0.5, filter: { type: 'bandpass', freq: 850, q: 0.8 } },
    { type: 'sine', f0: 520, f1: 300, dur: 0.12, gain: 0.25 },
  ]},
  // Super flap: a longer rising whoosh, lift sustained.
  superFlap: { gain: 0.4, voices: [
    { type: 'noise', dur: 0.5, attack: 0.05, gain: 0.8, filter: { type: 'bandpass', freq: 500, freqEnd: 1400, q: 0.7 } },
    { type: 'sine', f0: 300, f1: 620, dur: 0.5, gain: 0.25 },
  ]},
  // Slam: a muscular, tuned kick — a tight crack over a fast pitch-down "boom"
  // with a sub underneath for chest weight. Punchy rather than noisy.
  slam: { gain: 0.6, voices: [
    { type: 'noise', dur: 0.05, attack: 0.001, gain: 0.5, filter: { type: 'lowpass', freq: 2200, freqEnd: 400 } }, // impact crack
    { type: 'sine', f0: 190, f1: 46, dur: 0.26, attack: 0.002, gain: 1.0 },                                       // tuned kick
    { type: 'sine', f0: 64, dur: 0.32, gain: 0.5 },                                                                // sub body
    { type: 'sawtooth', f0: 150, f1: 40, dur: 0.16, gain: 0.3, filter: { type: 'lowpass', freq: 600 } },          // grit/muscle
  ]},
  // Super slam: the slam scaled right up — deeper boom, a longer sub tail, and a
  // clean octave that rings out after the impact for an elegant, satisfying resolve.
  superSlam: { gain: 0.82, voices: [
    { type: 'noise', dur: 0.08, attack: 0.001, gain: 0.6, filter: { type: 'lowpass', freq: 2600, freqEnd: 300 } }, // bigger crack
    { type: 'sine', f0: 230, f1: 36, dur: 0.5, attack: 0.002, gain: 1.0 },                                         // big tuned kick
    { type: 'sine', f0: 48, dur: 0.6, gain: 0.6 },                                                                  // deep sub, long tail
    { type: 'sawtooth', f0: 180, f1: 32, dur: 0.28, gain: 0.34, filter: { type: 'lowpass', freq: 700 } },          // muscle
    { type: 'sine', f0: 392, dur: 0.45, delay: 0.05, attack: 0.01, gain: 0.16 },                                   // clean octave ring-out
  ]},
  // Super-slam charge: a rising tone as the freeze engages.
  superSlamCharge: { gain: 0.3, voices: [
    { type: 'sine', f0: 200, f1: 720, dur: 0.3, attack: 0.02, gain: 0.8 },
    { type: 'triangle', f0: 100, f1: 360, dur: 0.3, gain: 0.3 },
  ]},
  // Slam denied: pressed while the slam is still on cooldown. A dull, muted
  // low double-blip — deliberately unsatisfying so it never reads as "it fired".
  slamDenied: { gain: 0.26, minInterval: 0.05, voices: [
    { type: 'square', f0: 150, f1: 104, dur: 0.07, gain: 0.5, filter: { type: 'lowpass', freq: 520 } },
    { type: 'noise', dur: 0.025, gain: 0.1, filter: { type: 'highpass', freq: 1400 } },
  ]},

  // — The whole point of the game —
  // Sink: a satisfying cup "plonk" that resolves up into a little bell.
  sink: { gain: 0.5, voices: [
    { type: 'sine', f0: 300, f1: 150, dur: 0.12, gain: 0.9 },
    { type: 'sine', f0: 660, dur: 0.18, delay: 0.10, attack: 0.004, gain: 0.6 },
    { type: 'sine', f0: 990, dur: 0.22, delay: 0.16, attack: 0.004, gain: 0.4 },
  ]},

  // — Hazards —
  // Water splash: a bright entry spray, a wet "sploosh" body that closes as it
  // settles, then a scatter of droplet plinks raining back in.
  splash: { gain: 0.5, voices: [
    { type: 'noise', dur: 0.12, attack: 0.001, gain: 0.6, filter: { type: 'highpass', freq: 1800 } },                 // entry spray
    { type: 'noise', dur: 0.35, attack: 0.006, gain: 0.7, filter: { type: 'bandpass', freq: 900, freqEnd: 300, q: 0.6 } }, // wet sploosh
    { type: 'sine', f0: 680, f1: 170, dur: 0.22, gain: 0.5 },                                                          // main bloop
    { type: 'sine', f0: 1500, f1: 900,  dur: 0.06, delay: 0.14, gain: 0.22 },                                         // droplet
    { type: 'sine', f0: 1180, f1: 640,  dur: 0.07, delay: 0.20, gain: 0.18 },                                         // droplet
    { type: 'sine', f0: 1900, f1: 1300, dur: 0.05, delay: 0.26, gain: 0.14 },                                         // droplet
  ]},
  // Lava detonation: a punchy blast, then a long smouldering rumble that lingers
  // and fades away well after the initial crack.
  explosion: { gain: 0.62, voices: [
    { type: 'noise', dur: 0.5, attack: 0.003, gain: 0.9, filter: { type: 'lowpass', freq: 1800, freqEnd: 200 } },     // blast
    { type: 'sine', f0: 130, f1: 40, dur: 0.5, gain: 0.8 },                                                            // boom
    { type: 'sawtooth', f0: 90, f1: 30, dur: 0.32, gain: 0.3, filter: { type: 'lowpass', freq: 500 } },               // grit
    { type: 'noise', dur: 1.2, attack: 0.05, delay: 0.06, gain: 0.4, filter: { type: 'lowpass', freq: 300, freqEnd: 90 } }, // smouldering tail
    { type: 'sine', f0: 46, f1: 26, dur: 1.1, attack: 0.02, delay: 0.04, gain: 0.45 },                                // deep sub ring-out
  ]},
  // Missile detonation: the explosion, scaled right up.
  explosionBig: { gain: 0.8, voices: [
    { type: 'noise', dur: 0.7, attack: 0.002, gain: 1.0, filter: { type: 'lowpass', freq: 2400, freqEnd: 160 } },
    { type: 'sine', f0: 100, f1: 28, dur: 0.6, gain: 0.9 },
    { type: 'sawtooth', f0: 70, f1: 24, dur: 0.45, gain: 0.4, filter: { type: 'lowpass', freq: 400 } },
  ]},
  // Asteroid ground impact: a colossal hit — a sharp crack transient over a deep
  // sub boom, gritty low end, and a long tail of tumbling rubble. (play() passes
  // gain/rate per impact so bigger rocks land deeper & louder.)
  asteroidImpact: { gain: 0.9, voices: [
    { type: 'noise',    dur: 0.09, attack: 0.0008, gain: 1.0, filter: { type: 'highpass', freq: 1200 } },                       // crack transient
    { type: 'noise',    dur: 0.80, attack: 0.002,  gain: 1.0, filter: { type: 'lowpass',  freq: 2200, freqEnd: 120 } },         // main blast
    { type: 'sine',     f0: 120, f1: 24, dur: 0.70, gain: 1.0 },                                                                // deep boom
    { type: 'sawtooth', f0: 80,  f1: 22, dur: 0.50, gain: 0.45, filter: { type: 'lowpass', freq: 420 } },                       // gritty low end
    { type: 'noise',    dur: 1.60, attack: 0.05, delay: 0.07, gain: 0.5, filter: { type: 'lowpass', freq: 260, freqEnd: 70 } }, // rubble tail
    { type: 'sine',     f0: 40, f1: 22, dur: 1.30, attack: 0.02, delay: 0.03, gain: 0.55 },                                     // sub ring-out
  ]},
  // Ball vaporised by an asteroid: a screaming down-sweep + disintegration fizz
  // over a short crunch — nastier and more "annihilated" than a plain explosion.
  ballVaporize: { gain: 0.6, voices: [
    { type: 'sawtooth', f0: 900, f1: 60, dur: 0.30, attack: 0.001, gain: 0.5, filter: { type: 'lowpass', freq: 2000, freqEnd: 300 } }, // down-sweep
    { type: 'noise',    dur: 0.35, attack: 0.002, gain: 0.7, filter: { type: 'bandpass', freq: 1800, freqEnd: 400, q: 0.6 } },         // fizz
    { type: 'square',   f0: 220, f1: 40, dur: 0.18, attack: 0.001, gain: 0.4, filter: { type: 'lowpass', freq: 900 } },               // crunch
    { type: 'sine',     f0: 80, f1: 30, dur: 0.40, gain: 0.5 },                                                                       // body thud
  ]},
  // Molten rock wells up to fill a fresh asteroid crater: a steamy sizzle over a
  // thick gurgle and a low welling glug.
  lavaBurst: { gain: 0.5, voices: [
    { type: 'noise', dur: 0.50, attack: 0.010, gain: 0.55, filter: { type: 'highpass', freq: 2400, freqEnd: 1200 } },                  // steam sizzle
    { type: 'noise', dur: 0.90, attack: 0.040, delay: 0.05, gain: 0.40, filter: { type: 'bandpass', freq: 700, freqEnd: 200, q: 0.5 } }, // molten gurgle
    { type: 'sine',  f0: 70, f1: 44, dur: 0.60, gain: 0.40 },                                                                           // low welling glug
  ]},
  // A strong gust cresting on Windward: a soft airy whoosh that swells (long
  // attack) then dies away, over a low body. minInterval stops back-to-back
  // crests from machine-gunning.
  windGust: { gain: 0.5, minInterval: 0.3, voices: [
    { type: 'noise', dur: 1.10, attack: 0.26, gain: 0.55, filter: { type: 'bandpass', freq: 300, freqEnd: 900, q: 0.5 } }, // rising airy swell
    { type: 'noise', dur: 0.90, attack: 0.18, delay: 0.12, gain: 0.40, filter: { type: 'lowpass', freq: 600, freqEnd: 180 } }, // low body, fading
  ]},
  // Missile launch: a noisy ignition that pitches up as it leaves the pad.
  missileLaunch: { gain: 0.5, voices: [
    { type: 'noise', dur: 0.4, attack: 0.01, gain: 0.7, filter: { type: 'bandpass', freq: 300, freqEnd: 1200, q: 0.6 } },
    { type: 'sawtooth', f0: 110, f1: 300, dur: 0.4, gain: 0.4, filter: { type: 'lowpass', freq: 1600 } },
  ]},
  // Turret fire: a short percussive THUNK + airy whoosh as a rocket leaves the
  // barrel. minInterval guards against several turrets stacking into a clip.
  turretFire: { gain: 0.34, minInterval: 0.05, voices: [
    { type: 'square', f0: 180, f1: 60, dur: 0.09, attack: 0.001, gain: 0.6, filter: { type: 'lowpass', freq: 1100 } }, // thunk
    { type: 'noise', dur: 0.22, attack: 0.004, gain: 0.4, filter: { type: 'bandpass', freq: 600, freqEnd: 1700, q: 0.7 } }, // whoosh
  ]},

  // — Enemies —
  // Spotted-you: a startled two-note chirp that leaps upward (the "!" moment).
  enemySpot: { gain: 0.34, minInterval: 0.04, voices: [
    { type: 'triangle', f0: 440, f1: 760, dur: 0.06, attack: 0.002, gain: 0.8 },
    { type: 'triangle', f0: 700, f1: 1180, dur: 0.09, delay: 0.05, attack: 0.002, gain: 0.7 },
  ]},
  // Caught: a snappy chomp — a woody bite over a quick pitch-down "nom".
  enemyCatch: { gain: 0.5, voices: [
    { type: 'square', f0: 220, f1: 70, dur: 0.10, attack: 0.001, gain: 0.7, filter: { type: 'lowpass', freq: 900 } },
    { type: 'noise', dur: 0.06, attack: 0.001, gain: 0.35, filter: { type: 'bandpass', freq: 1200, q: 0.8 } },
    { type: 'sine', f0: 320, f1: 90, dur: 0.16, gain: 0.6 },
  ]},

  // Glass shatter: a bright crack/spray, then a scatter of descending tinkles.
  glassShatter: { gain: 0.5, voices: [
    { type: 'noise', dur: 0.16, attack: 0.001, gain: 0.6, filter: { type: 'highpass', freq: 3000 } },
    { type: 'triangle', f0: 2400, f1: 1800, dur: 0.12, gain: 0.4 },
    { type: 'sine', f0: 3200, f1: 2600, dur: 0.10, delay: 0.04, gain: 0.3 },
    { type: 'sine', f0: 2000, f1: 1500, dur: 0.14, delay: 0.09, gain: 0.24 },
    { type: 'triangle', f0: 1500, f1: 900, dur: 0.18, delay: 0.14, gain: 0.2 },
  ]},

  // — Rewards & flourishes —
  // Birdie strike: a chirpy little three-note tweet.
  birdie: { gain: 0.4, voices: [
    { type: 'triangle', f0: 760,  dur: 0.09, attack: 0.002, gain: 0.8 },
    { type: 'triangle', f0: 1010, dur: 0.09, delay: 0.08, attack: 0.002, gain: 0.8 },
    { type: 'triangle', f0: 1280, dur: 0.14, delay: 0.16, attack: 0.002, gain: 0.7 },
  ]},
  // Coin / payout jingle on the hole-complete card.
  reward: { gain: 0.42, voices: [
    { type: 'sine', f0: 660,  dur: 0.12, attack: 0.002, gain: 0.8 },
    { type: 'sine', f0: 880,  dur: 0.14, delay: 0.09, attack: 0.002, gain: 0.8 },
    { type: 'sine', f0: 1320, dur: 0.22, delay: 0.18, attack: 0.002, gain: 0.7 },
  ]},
  // Course-complete fanfare: a rising major arpeggio.
  victory: { gain: 0.5, voices: [
    { type: 'triangle', f0: 523, dur: 0.16, attack: 0.003, gain: 0.7 },           // C5
    { type: 'triangle', f0: 659, dur: 0.16, delay: 0.13, attack: 0.003, gain: 0.7 }, // E5
    { type: 'triangle', f0: 784, dur: 0.16, delay: 0.26, attack: 0.003, gain: 0.7 }, // G5
    { type: 'triangle', f0: 1047, dur: 0.4, delay: 0.39, attack: 0.004, gain: 0.8 }, // C6
    { type: 'sine',     f0: 1047, dur: 0.4, delay: 0.39, gain: 0.3 },
  ]},
  // Out-of-shots: a deflating two-note descent.
  fail: { gain: 0.36, voices: [
    { type: 'square', f0: 380, f1: 360, dur: 0.16, gain: 0.45, filter: { type: 'lowpass', freq: 1200 } },
    { type: 'square', f0: 300, f1: 220, dur: 0.34, delay: 0.15, gain: 0.45, filter: { type: 'lowpass', freq: 1000 } },
  ]},
  // Achievement unlocked: a crisp, bright bell "ding" with a sparkling triad lift
  // and a warm pad underneath that rings out — designed to feel like a reward.
  // noTune: this is a signature flourish, so it plays identically every time
  // (a fixed major chord) rather than wandering up and down the game's scale.
  achievement: { gain: 0.52, noTune: true, voices: [
    // Crisp metallic bell strike — the "ding". Stacked partials give it shimmer.
    { type: 'sine',     f0: 1318, dur: 0.5,  attack: 0.002, gain: 0.55 },                            // E6 fundamental
    { type: 'sine',     f0: 1976, dur: 0.42, attack: 0.002, gain: 0.28 },                            // B6 (fifth) partial
    { type: 'sine',     f0: 2637, dur: 0.34, attack: 0.002, gain: 0.15 },                            // E7 octave shimmer
    // Fast ascending triad sparkle — the "you earned it" lift, resolving up high.
    { type: 'triangle', f0: 1047, dur: 0.10, delay: 0.00, attack: 0.001, gain: 0.42 },              // C6
    { type: 'triangle', f0: 1319, dur: 0.10, delay: 0.06, attack: 0.001, gain: 0.42 },              // E6
    { type: 'triangle', f0: 1568, dur: 0.14, delay: 0.12, attack: 0.001, gain: 0.44 },              // G6
    { type: 'triangle', f0: 2093, dur: 0.30, delay: 0.18, attack: 0.002, gain: 0.42 },              // C7 — rings on
    // Warm low pad so the brightness has weight beneath it.
    { type: 'sine',     f0: 523,  dur: 0.6,  delay: 0.02, attack: 0.004, gain: 0.22 },              // C5
    { type: 'sine',     f0: 784,  dur: 0.55, delay: 0.02, attack: 0.004, gain: 0.16 },              // G5
    // A whisper of high noise for a touch of magic sparkle at the very top.
    { type: 'noise',    dur: 0.18, delay: 0.16, gain: 0.07, filter: { type: 'highpass', freq: 6000 } },
  ]},
  // Shop purchase: a quick two-note "cha-ching".
  purchase: { gain: 0.4, voices: [
    { type: 'sine', f0: 1318, dur: 0.08, attack: 0.001, gain: 0.7 },
    { type: 'sine', f0: 1760, dur: 0.16, delay: 0.06, attack: 0.001, gain: 0.7 },
  ]},

  // — Repulsor pads —
  repulsorOn: { gain: 0.3, voices: [
    { type: 'sine', f0: 120, f1: 280, dur: 0.26, attack: 0.02, gain: 0.8 },
    { type: 'sine', f0: 124, f1: 286, dur: 0.26, gain: 0.4 },   // slight detune for a richer hum
  ]},
  repulsorOff: { gain: 0.26, voices: [
    { type: 'sine', f0: 280, f1: 90, dur: 0.32, gain: 0.8 },
  ]},

  // Ball fell off the world.
  lost: { gain: 0.3, voices: [
    { type: 'triangle', f0: 520, f1: 120, dur: 0.4, attack: 0.004, gain: 0.7, filter: { type: 'lowpass', freq: 1400 } },
  ]},

  // Generic soft UI tick for menu buttons. noTune: stays put — menu navigation
  // shouldn't wander up and down a scale.
  uiClick: { gain: 0.16, minInterval: 0.02, noTune: true, voices: [
    { type: 'sine', f0: 760, f1: 560, dur: 0.035, attack: 0.001, gain: 0.8 },
    { type: 'noise', dur: 0.02, gain: 0.12, filter: { type: 'highpass', freq: 2000 } },
  ]},
};

// ── SUSTAINED / LOOPING SOUNDS ───────────────────────────────────────
// Same voice format, but the voices run continuously until .stop() is
// called. `lfo` adds tremolo (amplitude wobble) for a living, mechanical
// feel. fadeIn/fadeOut smooth the start and stop so there are no clicks.
const SFX_LOOPS = {
  // Rocket engine rumble while a demolition missile is in flight.
  missileEngine: { gain: 0.28, fadeIn: 0.08, fadeOut: 0.18, voices: [
    { type: 'noise', gain: 0.7, filter: { type: 'bandpass', freq: 420, q: 0.7 }, lfo: { rate: 14, depth: 0.4 } },
    { type: 'sawtooth', f0: 68, gain: 0.5, filter: { type: 'lowpass', freq: 300 }, lfo: { rate: 9, depth: 0.3 } },
    { type: 'square', f0: 96, gain: 0.18, filter: { type: 'lowpass', freq: 240 } },
  ]},
};

// ═══════════════════════════════════════════════════════════════════
//  ENGINE — interprets the specs above. You shouldn't need to edit below
//  this line to change how the game sounds.
// ═══════════════════════════════════════════════════════════════════
const SFX = (() => {
  let ctx        = null;     // AudioContext, created lazily on first use
  let master     = null;     // master gain node (also the mute switch)
  let noiseBuf   = null;     // shared white-noise buffer for 'noise' voices
  let enabled    = true;     // user on/off, mirrored to Save
  const lastAt   = {};       // sound name -> last start time (for minInterval)

  // Restore the persisted on/off choice. Sound is ON by default (undefined ⇒ enabled).
  try {
    if (typeof Save !== 'undefined' && Save.get('settings.sfx') === false) enabled = false;
  } catch (e) { /* no Save yet */ }

  // Nearest in-scale frequency to `freq`, then shifted by `degrees` scale-steps.
  // Snaps a sound's tonal anchor (and the magnet hum) onto the shared scale.
  function snapToScale(freq, degrees) {
    const F = SFX_SCALE_FREQS;
    let best = 0, bd = Infinity;
    for (let i = 0; i < F.length; i++) {
      const d = Math.abs(Math.log2(F[i] / freq));   // perceptual (octave) distance
      if (d < bd) { bd = d; best = i; }
    }
    let idx = best + (degrees | 0);
    if (idx < 0) idx = 0; else if (idx >= F.length) idx = F.length - 1;
    return F[idx];
  }

  function makeNoiseBuffer(c) {
    const buf = c.createBuffer(1, c.sampleRate, c.sampleRate); // ~1 s mono
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  // Create the AudioContext on demand and resume it if the browser
  // suspended it (autoplay policy). Safe to call as often as you like.
  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
      master = ctx.createGain();
      master.gain.value = enabled ? SFX_MASTER_VOLUME : 0;
      master.connect(ctx.destination);
      noiseBuf = makeNoiseBuffer(ctx);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  // Build one voice (oscillator or noise burst) and schedule its full
  // attack→decay envelope. `out` is the node to connect into; `rate`
  // pitch-shifts oscillators. Returns the source so the caller can stop it.
  function buildVoice(v, out, when, rate, sustain) {
    const dur = v.dur || 0.2;
    let src;
    if (v.type === 'noise') {
      src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
    } else {
      src = ctx.createOscillator();
      src.type = v.type || 'sine';
      const f0 = (v.f0 || 200) * rate;
      src.frequency.setValueAtTime(f0, when);
      if (v.f1 != null && v.f1 !== v.f0) {
        const f1 = Math.max(1, v.f1 * rate);
        if (v.sweep === 'lin') src.frequency.linearRampToValueAtTime(f1, when + dur);
        else src.frequency.exponentialRampToValueAtTime(f1, when + dur);
      }
    }

    // Optional tone-shaping filter, with an optional cutoff glide.
    let head = src;
    if (v.filter) {
      const flt = ctx.createBiquadFilter();
      flt.type = v.filter.type || 'lowpass';
      flt.frequency.setValueAtTime(v.filter.freq || 800, when);
      if (v.filter.freqEnd != null) flt.frequency.exponentialRampToValueAtTime(Math.max(1, v.filter.freqEnd), when + dur);
      if (v.filter.q != null) flt.Q.value = v.filter.q;
      src.connect(flt);
      head = flt;
    }

    const g = ctx.createGain();
    head.connect(g);
    g.connect(out);

    const peak   = Math.max(0.0001, v.gain != null ? v.gain : 1);
    const attack = v.attack != null ? v.attack : 0.005;
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(peak, when + attack);

    if (sustain) {
      // Looping voice: hold at peak; the loop's master gain handles fades.
      const lfo = v.lfo;
      if (lfo) {
        // Tremolo: a low-frequency oscillator wobbles this voice's gain.
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = lfo.rate || 8;
        const depth = ctx.createGain();
        depth.gain.value = peak * (lfo.depth || 0.3);
        osc.connect(depth);
        depth.connect(g.gain);
        osc.start(when);
        src._lfo = osc;
      }
      src.start(when);
      return src;
    }

    // One-shot: decay to silence by the end of the voice.
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.start(when);
    src.stop(when + dur + 0.03);
    return src;
  }

  // Play a one-shot sound from SFX_LIBRARY.
  //   opts.gain  — volume multiplier (default 1)
  //   opts.rate  — pitch multiplier for oscillators (default 1)
  //   opts.delay — delay the whole sound, in seconds (default 0)
  function play(name, opts) {
    if (!enabled) return;
    const def = SFX_LIBRARY[name];
    if (!def) return;
    if (!ensure()) return;

    const now = ctx.currentTime;
    // Debounce rapidly-repeated sounds (e.g. bounces) to avoid harsh stacking.
    if (def.minInterval && lastAt[name] != null && now - lastAt[name] < def.minInterval) return;
    lastAt[name] = now;

    opts = opts || {};
    const rate    = opts.rate != null ? opts.rate : 1;
    const gainMul = (opts.gain != null ? opts.gain : 1) * (def.gain != null ? def.gain : 0.5);
    const base    = now + (opts.delay || 0);

    // Musical mode: snap the sound's tonal anchor (its first pitched voice) onto
    // an in-scale note — with a little random wander for melody — then scale ALL
    // its tonal voices by the same ratio. This keeps each sound's internal
    // intervals and contour intact, just transposed into key. The snap is taken
    // AFTER opts.rate, so impact-driven pitch (harder hits) still nudges the
    // chosen note higher, only now it's quantised to the scale. Noise layers,
    // having no pitch, are untouched — percussion stays percussion.
    let voiceRate = rate;
    if (!def.noTune) {
      const anchor = def.voices.find(v => v.type && v.type !== 'noise' && v.f0 != null);
      if (anchor) {
        const wander = Math.round((Math.random() * 2 - 1) * SFX_MUSICAL.variation);
        voiceRate = snapToScale(anchor.f0 * rate, wander) / anchor.f0;
      }
    }

    // A bus gain for the whole sound lets one knob scale all its voices.
    const bus = ctx.createGain();
    bus.gain.value = gainMul;
    bus.connect(master);

    for (const v of def.voices) buildVoice(v, bus, base + (v.delay || 0), voiceRate, false);
  }

  // Start a sustained sound from SFX_LOOPS. Returns a handle with .stop().
  function loop(name) {
    const noop = { stop() {} };
    if (!enabled) return noop;
    const def = SFX_LOOPS[name];
    if (!def || !ensure()) return noop;

    const now = ctx.currentTime;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, now);
    bus.gain.exponentialRampToValueAtTime(Math.max(0.0001, def.gain != null ? def.gain : 0.3), now + (def.fadeIn || 0.1));
    bus.connect(master);

    const srcs = def.voices.map(v => buildVoice(v, bus, now, 1, true));

    return {
      stop() {
        if (!ctx) return;
        const t = ctx.currentTime;
        const fade = def.fadeOut || 0.15;
        try {
          bus.gain.cancelScheduledValues(t);
          bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), t);
          bus.gain.exponentialRampToValueAtTime(0.0001, t + fade);
        } catch (e) { /* ignore */ }
        for (const s of srcs) {
          try { s.stop(t + fade + 0.05); } catch (e) { /* already stopped */ }
          if (s._lfo) { try { s._lfo.stop(t + fade + 0.05); } catch (e) { /* ignore */ } }
        }
      },
    };
  }

  // Turn all sound on/off and remember the choice across sessions.
  function setEnabled(on) {
    enabled = !!on;
    try { if (typeof Save !== 'undefined') Save.set('settings.sfx', enabled); } catch (e) { /* ignore */ }
    if (master && ctx) {
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(master.gain.value, t);
      master.gain.linearRampToValueAtTime(enabled ? SFX_MASTER_VOLUME : 0, t + 0.05);
    }
    if (enabled) ensure();
  }
  function isEnabled() { return enabled; }

  // ── MAGNET HUM ───────────────────────────────────────────────────────
  // Two gentle, in-key drones — one for magnets (attract), one for anti-magnets
  // (repel) — whose loudness tracks how close the ball is to the nearest field.
  // Built once (lazily, after audio unlocks) and left running near-silent; the
  // game calls setMagnetHum(attract, repel) each tick with 0..1 proximities.
  const MAGNET_HUM_MAX = 0.42;  // ceiling on each drone's loudness
  let hums = null;              // { attract:{level}, repel:{level} } once built

  function buildHum(freq, tremRate, tremDepth, detune) {
    const level = ctx.createGain();          // proximity-controlled loudness
    level.gain.value = 0;
    level.connect(master);
    const trem = ctx.createGain();           // slow tremolo for a "living" hum
    trem.gain.value = 1 - tremDepth;
    trem.connect(level);
    const mix = ctx.createGain();
    mix.gain.value = 0.5;
    mix.connect(trem);
    // Two slightly-detuned sines beat together for a warm, organic tone.
    const o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = freq;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = freq; o2.detune.value = detune;
    o1.connect(mix); o2.connect(mix);
    const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = tremRate;
    const lfoDepth = ctx.createGain(); lfoDepth.gain.value = tremDepth;
    lfo.connect(lfoDepth); lfoDepth.connect(trem.gain);
    o1.start(); o2.start(); lfo.start();
    return { level };
  }

  function buildHums() {
    const base = SFX_MUSICAL.root / 2;                      // an octave below the key root
    hums = {
      attract: buildHum(snapToScale(base, 0),       0.9, 0.12, 5),    // warm, slow
      repel:   buildHum(snapToScale(base * 1.5, 0), 1.7, 0.18, 11),   // a fifth up, edgier
    };
  }

  // Set the magnet / anti-magnet drone loudness from 0..1 proximity factors.
  // Called every physics tick; smooths toward the targets so the hum swells and
  // fades rather than jumping. In-key, so it sits under the tuned sound effects.
  function setMagnetHum(attract, repel) {
    if (!enabled || !ctx || ctx.state !== 'running') return;
    if (!hums) buildHums();
    const t = ctx.currentTime;
    const set = (node, f) => {
      const target = Math.max(0, Math.min(1, f || 0)) * MAGNET_HUM_MAX;
      node.level.gain.setTargetAtTime(target, t, 0.06);
    };
    set(hums.attract, attract);
    set(hums.repel, repel);
  }

  // ── FAN HUM ──────────────────────────────────────────────────────────
  // A single mechanical drone whose loudness tracks how close the ball is to
  // the nearest fan surface (terrain type 4). Distinct from the magnet hums:
  // triangle oscillators (more mechanical than sine) and a faster LFO tremolo
  // that gives it a blade-chop flutter. Game calls setFanHum(0..1) each tick.
  const FAN_HUM_MAX = 0.30;
  let fanHumNode = null;

  function buildFanHum() {
    const level = ctx.createGain();
    level.gain.value = 0;
    level.connect(master);
    const trem = ctx.createGain();
    trem.gain.value = 0.70;                              // 30 % tremolo depth
    trem.connect(level);
    const mix = ctx.createGain();
    mix.gain.value = 0.5;
    mix.connect(trem);
    // Two slightly-detuned triangle oscillators — mechanical whirr above the
    // magnet band so the two drone types sit in clearly different registers.
    const freq = snapToScale(SFX_MUSICAL.root * 2, 2);
    const o1 = ctx.createOscillator(); o1.type = 'triangle'; o1.frequency.value = freq;
    const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = freq;
    o2.detune.value = 7;
    o1.connect(mix); o2.connect(mix);
    // Fast LFO — blade-chop flutter (~14 Hz vs magnets' ≤1.7 Hz).
    const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 14;
    const lfoDepth = ctx.createGain(); lfoDepth.gain.value = 0.30;
    lfo.connect(lfoDepth); lfoDepth.connect(trem.gain);
    o1.start(); o2.start(); lfo.start();
    fanHumNode = { level };
  }

  // Set the fan-surface drone loudness from a 0..1 proximity factor.
  // Called every physics tick; smooths toward the target so the hum swells
  // and fades rather than jumping. τ slightly slower than magnets so the fan
  // feels more persistent (it's a physical machine, not an invisible field).
  function setFanHum(proximity) {
    if (!enabled || !ctx || ctx.state !== 'running') return;
    if (!fanHumNode) buildFanHum();
    const target = Math.max(0, Math.min(1, proximity || 0)) * FAN_HUM_MAX;
    fanHumNode.level.gain.setTargetAtTime(target, ctx.currentTime, 0.10);
  }

  // ── FAN-OBJECT HUM ───────────────────────────────────────────────────
  // Proximity drone for placed fan-cube objects (def.fan === true). Distinct
  // from the terrain fan surface hum: sawtooth oscillators (more harmonic
  // richness → buzzier motor character) with a slightly faster blade-chop LFO
  // and a lowpass to take the harsh edge off. Heard from all sides of the box
  // (radial falloff), not just in the airflow column.
  const FAN_OBJ_HUM_MAX = 0.28;
  let fanObjHumNode = null;

  function buildFanObjHum() {
    const level = ctx.createGain();
    level.gain.value = 0;
    level.connect(master);
    // Lowpass to tame sawtooth harmonics — keeps it warm rather than shrill.
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass'; filt.frequency.value = 900; filt.Q.value = 0.7;
    filt.connect(level);
    const trem = ctx.createGain();
    trem.gain.value = 0.75;          // 25 % tremolo depth
    trem.connect(filt);
    const mix = ctx.createGain();
    mix.gain.value = 0.5;
    mix.connect(trem);
    // Two detuned sawtooth oscillators — electric-motor buzz.
    const freq = snapToScale(SFX_MUSICAL.root * 1.5, 0);   // between magnet & terrain-fan bands
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = freq;
    const o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = freq;
    o2.detune.value = 10;
    o1.connect(mix); o2.connect(mix);
    // Slightly faster LFO than the terrain fan — heavier blades on a rigid frame.
    const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 18;
    const lfoDepth = ctx.createGain(); lfoDepth.gain.value = 0.25;
    lfo.connect(lfoDepth); lfoDepth.connect(trem.gain);
    o1.start(); o2.start(); lfo.start();
    fanObjHumNode = { level };
  }

  function setFanObjectHum(proximity) {
    if (!enabled || !ctx || ctx.state !== 'running') return;
    if (!fanObjHumNode) buildFanObjHum();
    const target = Math.max(0, Math.min(1, proximity || 0)) * FAN_OBJ_HUM_MAX;
    fanObjHumNode.level.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
  }

  // ── WIND HUM ─────────────────────────────────────────────────────────
  // The atmospheric rush of the Windward gale — broadband noise (NOT tonal
  // oscillators like the magnet/fan hums) so it reads as air, not machinery.
  // A looping noise bed split through a lowpass (airy body) and a peaking
  // bandpass (a faint howl), both opening up as the wind blows harder. Game
  // calls setWindHum(0..1 strength) every physics tick; the gain swells slowly
  // so gusts breathe rather than chatter. A slow LFO on the cutoff gives it an
  // unsettled surge of its own even when the strength is held.
  const WIND_HUM_MAX = 0.34;
  let windHumNode = null;

  function buildWindHum() {
    const level = ctx.createGain();
    level.gain.value = 0;
    level.connect(master);
    const src = ctx.createBufferSource();
    src.buffer = makeNoiseBuffer(ctx);
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 0.4;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 480; bp.Q.value = 1.2;
    const bpGain = ctx.createGain(); bpGain.gain.value = 0.5;
    src.connect(lp); lp.connect(level);
    src.connect(bp); bp.connect(bpGain); bpGain.connect(level);
    // Slow cutoff wobble — the rush surges a touch on its own (~0.5 Hz).
    const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.5;
    const lfoDepth = ctx.createGain(); lfoDepth.gain.value = 120;
    lfo.connect(lfoDepth); lfoDepth.connect(lp.frequency);
    src.start(); lfo.start();
    windHumNode = { level, lp, bp };
  }

  function setWindHum(strength) {
    if (!enabled || !ctx || ctx.state !== 'running') return;
    if (!windHumNode) buildWindHum();
    const s = Math.max(0, Math.min(1, strength || 0));
    windHumNode.level.gain.setTargetAtTime(s * WIND_HUM_MAX, ctx.currentTime, 0.18);
    // Brighter / higher-pitched rush as the gale strengthens.
    windHumNode.lp.frequency.setTargetAtTime(380 + s * 900, ctx.currentTime, 0.20);
    windHumNode.bp.frequency.setTargetAtTime(360 + s * 700, ctx.currentTime, 0.20);
  }

  // Browsers won't start audio until the user interacts. Resume on the very
  // first gesture, then drop the listeners. Also play a soft tick for any
  // menu button press so the whole UI feels responsive — handled here so all
  // UI-click wiring lives in this one file. Buttons with their own sound
  // (shop purchases) are skipped.
  function installGestureUnlock() {
    const unlock = () => ensure();
    ['pointerdown', 'keydown', 'touchstart'].forEach(ev =>
      window.addEventListener(ev, unlock, { once: false, passive: true }));

    document.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest && e.target.closest('button');
      if (!btn) return;
      if (btn.classList.contains('shop-buy')) return; // gets the 'purchase' sound
      if (btn.disabled) return;
      play('uiClick');
    }, true);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', installGestureUnlock);
  } else {
    installGestureUnlock();
  }

  return { play, loop, setEnabled, isEnabled, setMagnetHum, setFanHum, setFanObjectHum, setWindHum };
})();
