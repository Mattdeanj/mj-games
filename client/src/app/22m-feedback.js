/* ---------- Sound and vibration ----------
 * One place for the game's feedback: short sounds made on the fly with Web Audio
 * (no audio files to download) and light vibration on key moments.
 * - Sound is off until the player turns it on in Settings (premiumPrefs.sound).
 *   It follows the iPhone's silent switch and pauses while the app is hidden.
 * - Vibration is on by default (premiumPrefs.haptics) and never runs when the
 *   player has asked for reduced motion. Phones without navigator.vibrate (iPhone)
 *   get a single light tap through Safari's switch control where it exists.
 * Display and feel only: nothing here touches the rules. */

const FEEDBACK_SAMPLE_GAP_MS = 45;
const FEEDBACK_MAX_VOICES = 8;
let feedbackAudio = null;
let feedbackNoise = null;
let feedbackVoices = 0;
const feedbackLastPlayed = new Map();

function isSoundOn() {
  return Boolean(premiumPrefs.sound) && !premiumQuiet;
}

function isVibrationOn() {
  return premiumPrefs.haptics !== false && !prefersReducedMotion() && !premiumQuiet;
}

function getFeedbackAudio() {
  if (feedbackAudio) return feedbackAudio;
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  try {
    const ctx = new AudioCtor();
    const master = ctx.createGain();
    master.gain.value = 0.8;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 8;
    master.connect(limiter);
    limiter.connect(ctx.destination);
    feedbackAudio = { ctx, master };
  } catch (error) {
    feedbackAudio = null;
  }
  return feedbackAudio;
}

/* iOS only lets audio start from a tap: wake the context on the next one. */
function wakeFeedbackAudio() {
  if (!isSoundOn()) return;
  const audio = getFeedbackAudio();
  if (audio && audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
}
['pointerdown', 'keydown'].forEach((type) => window.addEventListener(type, wakeFeedbackAudio, { capture: true, passive: true }));
document.addEventListener('visibilitychange', () => {
  if (!feedbackAudio) return;
  if (document.hidden) feedbackAudio.ctx.suspend().catch(() => {});
  else if (isSoundOn()) feedbackAudio.ctx.resume().catch(() => {});
});

function getFeedbackNoise(ctx) {
  if (feedbackNoise) return feedbackNoise;
  const length = Math.floor(ctx.sampleRate * 1.2);
  feedbackNoise = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = feedbackNoise.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  return feedbackNoise;
}

/** A shaped tone: freq can glide to freqEnd; quick attack, exponential decay. */
function feedbackTone(audio, at, { freq, freqEnd = freq, dur = 0.12, type = 'sine', gain = 0.2, attack = 0.005 }) {
  const { ctx, master } = audio;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (freqEnd !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), at + dur);
  amp.gain.setValueAtTime(0.0001, at);
  amp.gain.exponentialRampToValueAtTime(gain, at + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(amp);
  amp.connect(master);
  osc.start(at);
  osc.stop(at + dur + 0.02);
  return osc;
}

/** Filtered noise: blasts, splashes, wakes and whooshes. */
function feedbackNoiseBurst(audio, at, { dur = 0.3, filter = 'lowpass', freq = 1000, freqEnd = freq, q = 0.8, gain = 0.3, attack = 0.004 }) {
  const { ctx, master } = audio;
  const source = ctx.createBufferSource();
  source.buffer = getFeedbackNoise(ctx);
  const shape = ctx.createBiquadFilter();
  shape.type = filter;
  shape.Q.value = q;
  shape.frequency.setValueAtTime(freq, at);
  if (freqEnd !== freq) shape.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), at + dur);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, at);
  amp.gain.exponentialRampToValueAtTime(gain, at + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  source.connect(shape);
  shape.connect(amp);
  amp.connect(master);
  const offset = Math.random() * 0.6;
  source.start(at, offset, dur + 0.05);
  return source;
}

/* Each cue returns the sources it started (to count voices). */
const SOUND_CUES = {
  gun: (a, t) => [
    feedbackNoiseBurst(a, t, { dur: 0.22, freq: 1400, freqEnd: 180, gain: 0.45 }),
    feedbackTone(a, t, { freq: 140, freqEnd: 48, dur: 0.18, gain: 0.35 }),
  ],
  rattle: (a, t) => [0, 0.055, 0.11, 0.165].map((d) => feedbackNoiseBurst(a, t + d, { dur: 0.045, filter: 'bandpass', freq: 2200, q: 1.2, gain: 0.5 })),
  missile: (a, t) => [
    feedbackNoiseBurst(a, t, { dur: 0.55, filter: 'bandpass', freq: 700, freqEnd: 2400, q: 1.1, gain: 0.2, attack: 0.04 }),
    feedbackTone(a, t, { freq: 90, freqEnd: 60, dur: 0.2, gain: 0.18 }),
  ],
  torpedo: (a, t) => [
    feedbackTone(a, t, { freq: 110, freqEnd: 55, dur: 0.16, gain: 0.3 }),
    feedbackNoiseBurst(a, t + 0.05, { dur: 0.5, filter: 'lowpass', freq: 500, freqEnd: 160, gain: 0.16, attack: 0.05 }),
  ],
  railgun: (a, t) => [
    feedbackTone(a, t, { freq: 1800, freqEnd: 140, dur: 0.16, type: 'sawtooth', gain: 0.09 }),
    feedbackNoiseBurst(a, t, { dur: 0.12, filter: 'highpass', freq: 3000, gain: 0.18 }),
  ],
  drop: (a, t) => [feedbackTone(a, t, { freq: 1300, freqEnd: 500, dur: 0.45, type: 'triangle', gain: 0.1, attack: 0.05 })],
  hit: (a, t) => [
    feedbackNoiseBurst(a, t, { dur: 0.4, freq: 1100, freqEnd: 140, gain: 0.5 }),
    feedbackTone(a, t, { freq: 95, freqEnd: 38, dur: 0.32, gain: 0.42 }),
  ],
  hitLight: (a, t) => [feedbackNoiseBurst(a, t, { dur: 0.08, filter: 'bandpass', freq: 2600, q: 1.4, gain: 0.45 })],
  heavyHit: (a, t) => [
    feedbackNoiseBurst(a, t, { dur: 0.75, freq: 900, freqEnd: 90, gain: 0.6 }),
    feedbackTone(a, t, { freq: 70, freqEnd: 30, dur: 0.6, gain: 0.5 }),
  ],
  sink: (a, t) => [
    feedbackNoiseBurst(a, t, { dur: 0.9, freq: 700, freqEnd: 70, gain: 0.6 }),
    feedbackTone(a, t, { freq: 62, freqEnd: 28, dur: 0.85, gain: 0.5 }),
    feedbackNoiseBurst(a, t + 0.28, { dur: 1.1, freq: 420, freqEnd: 60, gain: 0.4, attack: 0.03 }),
  ],
  splash: (a, t) => [
    feedbackNoiseBurst(a, t, { dur: 0.32, filter: 'bandpass', freq: 1800, freqEnd: 600, q: 0.7, gain: 0.45, attack: 0.01 }),
  ],
  intercept: (a, t) => [
    feedbackTone(a, t, { freq: 1500, freqEnd: 700, dur: 0.07, type: 'triangle', gain: 0.1 }),
    feedbackNoiseBurst(a, t, { dur: 0.25, freq: 2400, freqEnd: 400, gain: 0.32 }),
  ],
  move: (a, t) => [feedbackNoiseBurst(a, t, { dur: 0.32, filter: 'bandpass', freq: 380, freqEnd: 900, q: 0.9, gain: 0.4, attack: 0.06 })],
  build: (a, t) => [0, 0.09].map((d) => feedbackTone(a, t + d, { freq: 330, freqEnd: 300, dur: 0.06, type: 'square', gain: 0.05 }))
    .concat([feedbackNoiseBurst(a, t, { dur: 0.05, filter: 'highpass', freq: 3200, gain: 0.12 })]),
  phase: (a, t) => [
    feedbackTone(a, t, { freq: 660, dur: 0.08, type: 'triangle', gain: 0.1 }),
    feedbackTone(a, t + 0.08, { freq: 880, dur: 0.12, type: 'triangle', gain: 0.1 }),
  ],
  yourTurn: (a, t) => [
    feedbackTone(a, t, { freq: 523, dur: 0.35, gain: 0.13 }),
    feedbackTone(a, t + 0.12, { freq: 784, dur: 0.5, gain: 0.13 }),
  ],
  ping: (a, t) => [feedbackTone(a, t, { freq: 1320, dur: 0.16, gain: 0.12 }), feedbackTone(a, t + 0.1, { freq: 1320, dur: 0.12, gain: 0.07 })],
  victory: (a, t) => [523, 659, 784, 1046].map((f, i) => feedbackTone(a, t + i * 0.13, { freq: f, dur: i === 3 ? 0.7 : 0.22, type: 'triangle', gain: 0.13 })),
  defeat: (a, t) => [392, 330, 262].map((f, i) => feedbackTone(a, t + i * 0.2, { freq: f, dur: i === 2 ? 0.8 : 0.3, gain: 0.12 })),
  sample: (a, t) => SOUND_CUES.gun(a, t).concat(SOUND_CUES.splash(a, t + 0.45)),
};

/** Plays a named sound if sound is on. delayMs schedules it on the audio clock. */
function playSound(cue, delayMs = 0) {
  if (!isSoundOn() || !SOUND_CUES[cue] || document.hidden) return;
  const audio = getFeedbackAudio();
  if (!audio || audio.ctx.state === 'closed') return;
  if (audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
  const now = performance.now() + Math.max(0, delayMs);
  // A volley can land a dozen shells at once: thin out repeats and cap the voices.
  if (now - (feedbackLastPlayed.get(cue) || -Infinity) < FEEDBACK_SAMPLE_GAP_MS || feedbackVoices >= FEEDBACK_MAX_VOICES) return;
  feedbackLastPlayed.set(cue, now);
  try {
    const sources = SOUND_CUES[cue](audio, audio.ctx.currentTime + Math.max(0, delayMs) / 1000 + 0.01) || [];
    feedbackVoices += sources.length ? 1 : 0;
    const last = sources[sources.length - 1];
    if (last) last.onended = () => { feedbackVoices = Math.max(0, feedbackVoices - 1); };
  } catch (error) {
    /* audio is a nicety: never let it break a turn */
  }
}

/* iPhone Safari has no navigator.vibrate, but toggling a switch control gives a light tap. */
let feedbackSwitchLabel = null;
function iosSwitchTap() {
  if (!feedbackSwitchLabel) {
    const probe = document.createElement('input');
    if (!('switch' in probe)) return false;
    const label = document.createElement('label');
    label.className = 'feedback-haptic-switch';
    label.setAttribute('aria-hidden', 'true');
    probe.type = 'checkbox';
    probe.setAttribute('switch', '');
    probe.tabIndex = -1;
    label.append(probe);
    document.body.append(label);
    feedbackSwitchLabel = label;
  }
  feedbackSwitchLabel.click();
  return true;
}

function canVibrate() {
  return typeof navigator.vibrate === 'function' || 'switch' in document.createElement('input');
}

/** Vibrates (a number or a pattern) if vibration is on. */
function buzz(pattern) {
  if (!pattern || !isVibrationOn()) return;
  try {
    if (typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
    else iosSwitchTap();
  } catch (error) {
    /* not supported here */
  }
}

/** Sound and vibration together, for the call sites that do both. */
function playFeedback(cue, pattern = 0, delayMs = 0) {
  if (cue) playSound(cue, delayMs);
  if (pattern) buzz(pattern);
}

const LAUNCH_CUES = {
  torpedo: 'torpedo', heavytorpedo: 'torpedo', mk54: 'torpedo',
  tomahawk: 'missile', subharpoon: 'missile', harpoon: 'missile', jassm: 'missile', sm6: 'missile', sm2: 'missile',
  essm: 'missile', aam: 'missile', agm: 'missile', hellfire: 'missile', hydra: 'missile', rocket: 'missile',
  glidebomb: 'drop', bomb: 'drop', railgun: 'railgun', shell: 'gun',
  ciws: 'rattle', autocannon: 'rattle', bullets: 'rattle', rifles: 'rattle',
};
const LIGHT_IMPACTS = new Set(['ciws', 'autocannon', 'bullets', 'rifles']);
const HEAVY_IMPACTS = new Set(['torpedo', 'heavytorpedo', 'mk54', 'tomahawk', 'jassm', 'glidebomb', 'bomb', 'railgun']);

/** Launch and impact sounds for one shot (from triggerProjectileAnimations). */
function soundProjectile(projectile, delayMs, flightMs) {
  if (!isSoundOn() || !projectile || projectile.type === 'link') return;
  const index = projectile.sequenceIndex || 0;
  const launch = LAUNCH_CUES[projectile.type];
  if (launch && (launch !== 'rattle' || index === 0)) playSound(launch, delayMs);
  const landAt = delayMs + flightMs;
  if (projectile.intercepted) playSound('intercept', landAt);
  else if (projectile.missed) playSound(projectile.targetIsAircraft ? 'hitLight' : 'splash', landAt);
  else if (LIGHT_IMPACTS.has(projectile.type)) playSound('hitLight', landAt);
  else playSound(HEAVY_IMPACTS.has(projectile.type) ? 'heavyHit' : 'hit', landAt);
}

/* Moves, builds, phases, your turn and the result, read from state changes so
 * local, computer and online games all sound alike. */
onPremiumStateChange((before, after) => {
  if (!after || !before || !isSoundOn() || document.body.dataset.screen !== 'game') return;
  if (after.winner && !before.winner) {
    const viewers = getViewerPlayers(after);
    playSound(viewers.length && !didViewerSideWin(after) ? 'defeat' : 'victory', 400);
    return;
  }
  if (after.winner) return;
  const seat = after.activePlayer;
  if (before.activePlayer !== seat || before.turn !== after.turn) {
    if (canInteract(after)) playSound('yourTurn', 150);
    return;
  }
  if (before.phase !== after.phase) {
    playSound('phase');
    return;
  }
  const beforeUnits = new Map((before.units || []).map((unit) => [unit.id, unit]));
  let moved = false;
  let built = false;
  (after.units || []).forEach((unit) => {
    const was = beforeUnits.get(unit.id);
    if (!was) {
      if (unit.owner === seat) built = true;
    } else if (was.row !== unit.row || was.col !== unit.col) {
      moved = true;
    }
  });
  if (built) playSound('build');
  else if (moved) playSound('move');
});

/* ---------- Settings: Sound & feel ---------- */
const feelPanel = document.createElement('div');
feelPanel.className = 'pm-prefs pm-feel';
function renderFeelPanel() {
  const vibrates = canVibrate();
  const reduced = prefersReducedMotion();
  const vibrateHint = !vibrates
    ? 'This device can\'t vibrate.'
    : reduced
      ? 'Off while your device asks for reduced motion.'
      : 'A light buzz on hits, sinkings and team pings.';
  feelPanel.innerHTML = `<h3>Sound &amp; feel</h3>
    <label class="pm-pref-row"><span><strong>Sound effects</strong><small>Gunfire, splashes, moves and a chime when it's your turn. Follows your silent switch.</small></span>
      <input type="checkbox" role="switch" data-feel="sound" ${premiumPrefs.sound ? 'checked' : ''}/></label>
    <label class="pm-pref-row"><span><strong>Vibration</strong><small>${vibrateHint}</small></span>
      <input type="checkbox" role="switch" data-feel="haptics" ${premiumPrefs.haptics !== false && vibrates ? 'checked' : ''} ${vibrates ? '' : 'disabled'}/></label>
    <button type="button" class="secondary-button pm-feel-sample" data-feel-sample ${premiumPrefs.sound ? '' : 'hidden'}>▶ Play a sample</button>`;
}
renderFeelPanel();
feelPanel.addEventListener('change', (event) => {
  const input = event.target instanceof HTMLInputElement ? event.target : null;
  if (!input?.dataset.feel) return;
  setPremiumPref(input.dataset.feel, input.checked);
  if (input.dataset.feel === 'sound') {
    syncLobbySoundSwitch();
    feelPanel.querySelector('[data-feel-sample]').hidden = !input.checked;
    if (input.checked) {
      wakeFeedbackAudio();
      playSound('phase');
    }
  } else if (input.checked) {
    buzz(30);
  }
});
feelPanel.addEventListener('click', (event) => {
  if (event.target instanceof Element && event.target.closest('[data-feel-sample]')) {
    wakeFeedbackAudio();
    feedbackLastPlayed.delete('sample');
    playSound('sample');
    buzz(30);
  }
});

/* ---------- Lobby: the same Sound effects switch ----------
 * Sound starts off and its switch lived only in the in-game Settings sheet, so most players
 * never found it before a battle. The lobby's New battle card has it too, just above the
 * sign-in link; both switches read and write premiumPrefs.sound. */
const lobbySoundRow = document.createElement('label');
lobbySoundRow.className = 'pm-pref-row pm-lobby-sound';
lobbySoundRow.innerHTML = `<span><strong>Sound effects</strong><small>Gunfire, splashes and a chime on your turn. Follows your silent switch.</small></span>
  <input type="checkbox" role="switch" data-lobby-sound/>`;
const lobbySoundInput = lobbySoundRow.querySelector('input');

function syncLobbySoundSwitch() {
  lobbySoundInput.checked = Boolean(premiumPrefs.sound);
}

(function placeLobbySoundRow() {
  const signout = document.querySelector('#lobby-screen .pm-signout');
  const card = document.querySelector('#lobby-screen .lobby-settings-card');
  if (signout) signout.before(lobbySoundRow);
  else card?.after(lobbySoundRow);
  syncLobbySoundSwitch();
})();

lobbySoundInput.addEventListener('change', () => {
  setPremiumPref('sound', lobbySoundInput.checked);
  renderFeelPanel();
  if (lobbySoundInput.checked) {
    wakeFeedbackAudio();
    playSound('phase');
  }
});

/* Group the sheet: Game keys, Sound & feel, Play options, then the log. */
(function groupSettingsSheet() {
  const list = settingsModal?.querySelector('.stack-picker-list');
  if (!list) return;
  const gameGroup = document.createElement('div');
  gameGroup.className = 'settings-group settings-game-group';
  gameGroup.innerHTML = '<h3 class="settings-group-title">Game</h3>';
  ['settings-return-lobby-button', 'settings-end-game-button', 'settings-logout-button'].forEach((id) => {
    const key = document.getElementById(id);
    if (key) gameGroup.append(key);
  });
  const profileKey = list.querySelector('.pm-settings-profile');
  if (profileKey) gameGroup.append(profileKey);
  list.prepend(gameGroup);
  gameGroup.after(feelPanel);
  if (prefsPanel.parentElement) feelPanel.after(prefsPanel);
  const log = document.getElementById('log-list')?.parentElement;
  log?.classList.add('settings-group', 'settings-log-group');
})();
const feedbackBaseOpenSettingsModal = openSettingsModal;
openSettingsModal = function feedbackOpenSettingsModal(mode = 'settings') {
  renderFeelPanel();
  const result = feedbackBaseOpenSettingsModal(mode);
  if (mode !== 'log') settingsSubtitle.textContent = 'Game keys, sound, play options and the match log.';
  return result;
};
