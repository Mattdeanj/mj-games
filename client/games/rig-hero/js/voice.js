// Voice chat with the friends in an online room (the owner, 2026-12-27: "use the microphone from any device that connects
// ... so that you can talk to each other while playing. It should be selectable on and off").
//
// Off until the driver turns it on, and only ever in an online room: the microphone is opened then, which is when the
// browser asks for it, and closed again when voice is turned off or the room is left. Whoever has it off neither talks nor
// hears. Muted, a driver hears and is not heard. With no microphone, or not allowed one, a driver can still listen.
//
// The sound goes straight from device to device (WebRTC, one link for each pair, four drivers at most). The room server
// introduces the two. Some networks let no two devices reach each other (many mobile ones): the usual cure is a relay that
// has to be paid for. Here the room server carries the sound for just those pairs, as small packets on the connection the
// game already has. That is a little rougher and later, and it works wherever the room itself does.
const STUN = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];
const DIRECT_WAIT = 4000;      // ms a new link gets before the server starts carrying the sound
const AGAIN = 8000, AGAIN_MOST = 60000;      // ms before a failed link is tried again: doubling from, to
const GATE = 0.012, HANG = 12, LEAD = 0.12, LATE = 0.5;      // carried sound: loudness that counts as talking, packets sent on after it, seconds held back so it plays smoothly, and the most it may lag
export const LOUDEST = 2;
const TALK = 0.015, HOLD = 450;      // loudness that shows as talking, ms it stays shown
const MIC = { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } };

// ---------------------------------------------------------------- sound as small packets: IMA ADPCM, four bits a sample
// Each packet stands alone: its first sample, the step it starts from, then the rest. 640 samples make 324 bytes.
const STEPS = [7]; { const S = "8 9 10 11 12 13 14 16 17 19 21 23 25 28 31 34 37 41 45 50 55 60 66 73 80 88 97 107 118 130 143 157 173 190 209 230 253 279 307 337 371 408 449 494 544 598 658 724 796 876 963 1060 1166 1282 1411 1552 1707 1878 2066 2272 2499 2749 3024 3327 3660 4026 4428 4871 5358 5894 6484 7132 7845 8630 9493 10442 11487 12635 13899 15289 16818 18500 20350 22385 24623 27086 29794 32767"; for (const s of S.split(" ")) STEPS.push(+s); }
const TURN = [-1, -1, -1, -1, 2, 4, 6, 8], clip = (x, a, b) => x < a ? a : x > b ? b : x;
function next(st, code) {
  const s = STEPS[st.i]; let d = s >> 3; if (code & 4) d += s; if (code & 2) d += s >> 1; if (code & 1) d += s >> 2;
  st.p = clip(st.p + (code & 8 ? -d : d), -32768, 32767); st.i = clip(st.i + TURN[code & 7], 0, 88); return st.p;
}
export function encode(a, st) {      // st: { p, i }, carried from one packet to the next
  const out = new Uint8Array(4 + (a.length >> 1)); st.p = Math.round(clip(a[0], -1, 1) * 32767);
  out[0] = st.p & 255; out[1] = st.p >> 8 & 255; out[2] = st.i;
  for (let k = 0; k < a.length; k++) {
    let d = Math.round(clip(a[k], -1, 1) * 32767) - st.p, s = STEPS[st.i], c = 0; if (d < 0) { c = 8; d = -d; }
    if (d >= s) { c |= 4; d -= s; } if (d >= s >> 1) { c |= 2; d -= s >> 1; } if (d >= s >> 2) c |= 1;
    next(st, c); out[4 + (k >> 1)] |= k & 1 ? c << 4 : c;
  }
  return out;
}
export function decode(b) {
  if (b.length < 5) return null; const st = { p: (b[0] | b[1] << 8) << 16 >> 16, i: Math.min(88, b[2]) }, out = new Float32Array((b.length - 4) * 2);
  for (let k = 0; k < out.length; k++) out[k] = next(st, k & 1 ? b[4 + (k >> 1)] >> 4 : b[4 + (k >> 1)] & 15) / 32768;
  return out;
}
const loud = a => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * a[i]; return Math.sqrt(s / a.length); };

// ----------------------------------------------------------------
export class Voice {
  // change(): something to show changed · say(text): a line for the driver · mic(on): the microphone opens or has closed · duck(on): a friend talks
  // loud(name): how loud that friend was set, 1 as they come · keep(name, v): remember it
  constructor(h) {
    this.h = h; this.net = null; this.on = this.muted = this.starting = this.deaf = false; this.why = "";      // deaf: no microphone, listening only, and why
    this.peers = new Map(); this.stream = null; this.ctx = null; this.turn = 0; this.meAt = 0; this._tail = 0; this._pre = null; this._st = { p: 0, i: 0 };
    if (typeof document !== "undefined") {
      for (const ev of ["pointerdown", "touchend", "keydown"]) window.addEventListener(ev, () => this.poke(), { capture: true, passive: true });
    }
  }
  get can() { return !!(this.net && this.net.code); }
  // What a key or a line in a menu says: "off", "wait" (the browser is asking), "on", "muted" or "listen".
  get state() { return this.starting ? "wait" : !this.on ? "off" : this.deaf ? "listen" : this.muted ? "muted" : "on"; }
  // The room to talk in. The Net tells this about its seat, its friends' voices and its end.
  attach(net) {
    if (this.net === net) return; this.detach(); this.net = net;
    net.onVoice = v => this._voice(v); net.onSignal = (id, d) => this._signal(id, d); net.onTalk = (id, a) => this._heard(id, a); net.onTalkFull = () => this._full();
    net.onGone = id => { if (this._drop(id)) this.h.change(); }; net.onSeated = () => this._seated(); net.onClosed = () => this.detach();
    this.h.change();
  }
  detach() { const n = this.net; if (!n) return; this.stop(); this.net = null; n.onVoice = n.onSignal = n.onTalk = n.onTalkFull = n.onGone = n.onSeated = n.onClosed = null; this.h.change(); }

  // ---- on, off, muted
  async start() {
    if (this.on || this.starting || !this.can) return; const turn = ++this.turn; this.starting = true; this.muted = false; this.h.change();
    const st = await this._mic(); if (turn !== this.turn) { if (st) for (const t of st.getTracks()) t.stop(); return; }
    this.starting = false; this.on = true; this._use(st); if (this.away) this._rest(); this.timer = setInterval(() => this._tick(), 120);
    this.h.change(); if (this.deaf) this.h.say(this.why); await this._announce();
  }
  stop() {
    if (!this.on && !this.starting) return; const was = this.on; this.turn++; this.on = this.starting = this.muted = this.deaf = false; this.why = "";
    clearInterval(this.timer); for (const id of [...this.peers.keys()]) this._drop(id); this._close(); this.h.duck(false);
    if (was && this.net && this.net.up) this.net.voice(false); this.h.change();
  }
  set(on) { return on ? this.start() : this.stop(); }
  mute(on) { if (!this.on || this.deaf || this.muted === on) return; this.muted = on; if (this.stream) for (const t of this.stream.getAudioTracks()) t.enabled = !on; this.net.voice(true, on); this.h.change(); }
  // The one key on the driving screen: turns voice on, then mutes and unmutes.
  press() { if (this.starting) return; if (!this.on) return this.start(); if (this.deaf) return this.h.say(this.why); this.mute(!this.muted); }

  // ---- the microphone
  // Asks for it. null when there is none to be had, with the reason in `why`.
  async _mic() {
    const M = navigator.mediaDevices; this.why = ""; if (!M || !M.getUserMedia) { this.why = "This browser gives the game no microphone. You can hear your friends."; return null; }
    this.h.mic(true);
    try { return await M.getUserMedia(MIC); }
    catch (e) {
      this.h.mic(false); this.why = e.name === "NotAllowedError" || e.name === "SecurityError" ? "The microphone is not allowed, so you can only listen. Allow it for this site in your browser's settings, then turn voice off and on." : e.name === "NotFoundError" ? "No microphone found, so you can only listen." : "The microphone would not start, so you can only listen. Another app may be using it."; return null;
    }
  }
  _use(st) {
    this.stream = st; this.deaf = !st; const AC = window.AudioContext || window.webkitAudioContext; if (!this.ctx && AC) { try { const c = this.ctx = new AC(); c.onstatechange = () => { if (this.ctx === c) for (const p of this.peers.values()) this._level(p); }; } catch (e) { this.ctx = null; } }
    if (!st) return; const t = st.getAudioTracks()[0]; t.enabled = !this.muted; t.onended = () => this._lost(st);
    this._tap(st);
  }
  // Packets of the microphone (voice-worklet.js): how loud it is, and what the server is to carry.
  async _tap(st) {
    const c = this.ctx; if (!c || !c.audioWorklet) return;
    try { this._mod = this._mod || c.audioWorklet.addModule(new URL("./voice-worklet.js", import.meta.url)); await this._mod; } catch (e) { return; }
    if (this.stream !== st || this.ctx !== c) return;
    const src = this._src = c.createMediaStreamSource(st), w = new AudioWorkletNode(c, "rh-mic"), off = c.createGain(); off.gain.value = 0; src.connect(w); w.connect(off); off.connect(c.destination);
    w.port.onmessage = e => { if (this.stream === st) this._packet(e.data); }; if (c.state !== "running") c.resume().catch(() => {});
  }
  _packet(a) {
    if (this.muted) { this._tail = 0; this._pre = null; return; } const l = loud(a), t = performance.now(); if (l > TALK) this.meAt = t;
    if (l > GATE) this._tail = HANG; else if (this._tail > 0) this._tail--;
    const to = []; if (this._tail) for (const p of this.peers.values()) if (!p.direct && t - p.since > DIRECT_WAIT) to.push(p.id);
    if (to.length) { if (this._pre) this.net.talk(to, encode(this._pre, this._st)); this._pre = null; this.net.talk(to, encode(a, this._st)); } else this._pre = a;      // the packet before the first one goes along: the start of a word is quiet
  }
  // The device took the microphone away (a phone call, a headset pulled out): ask for it again when the page is in view.
  _lost(st) { if (this.stream !== st || !this.on) return; if (this.away) { this._gone = true; return; } this._again(); }
  async _again() {
    this._gone = false; const turn = this.turn, st = await this._mic(); if (turn !== this.turn || !this.on) { if (st) for (const t of st.getTracks()) t.stop(); return; }
    this._unhook(); this._use(st); if (this.away) this._rest(); const t = st ? st.getAudioTracks()[0] : null; for (const p of this.peers.values()) if (p.pc) for (const s of p.pc.getSenders()) s.replaceTrack(this.stream ? t : null).catch(() => {});
    if (!st) this.h.say(this.why); this.h.change();
  }
  // The driver left the game (leave.js): the microphone is closed, not just muted, nobody is heard, and the friends see them
  // muted. The seat in the talk stays, and back() takes it up again.
  leave() { if (this.away) return; this.away = true; if (!this.on) return; this._rest(); if (this.net && this.net.up) this.net.voice(true, true); this.h.duck(false); this.h.change(); }
  _rest() { if (this.stream) this._gone = true; this._unhook(); this.h.mic(false); if (this.ctx) this.ctx.suspend().catch(() => {}); for (const p of this.peers.values()) if (p.el) p.el.pause(); }
  async back() {
    if (!this.away) return; this.away = false; if (!this.on) return; const turn = this.turn; await this._wake();
    if (this.on && !this.away && turn === this.turn && this.net && this.net.up) this.net.voice(true, this.muted || this.deaf);
  }
  async _wake() { if (!this.on) return; this.poke(); const t = this.stream && this.stream.getAudioTracks()[0]; if (this._gone || t && t.readyState === "ended") await this._again(); }
  _unhook() { if (this._src) { try { this._src.disconnect(); } catch (e) { /* gone */ } this._src = null; } const s = this.stream; this.stream = null; if (s) for (const t of s.getTracks()) { t.onended = null; t.stop(); } }
  _close() { this._unhook(); if (this.ctx) this.ctx.close().catch(() => {}); this.ctx = this._mod = null; this._gone = false; this._pre = null; this._tail = 0; this.h.mic(false); }
  // A browser may hold sound back until the page is touched: tried again on every touch and key.
  poke() { if (!this.on || this.away) return; if (this.ctx && this.ctx.state !== "running") this.ctx.resume().catch(() => {}); for (const p of this.peers.values()) if (p.el && p.el.paused) p.el.play().catch(() => {}); }

  // ---- the friends
  // Whoever turns voice on later calls those who had it on already, so two never call each other at once.
  async _announce() {
    const turn = this.turn, seat = this.net.you, r = await this.net.voice(true, this.muted || this.deaf || !!this.away); if (turn !== this.turn || !this.net || seat !== this.net.you) return;
    if (r.error) { if (!this.net.up) return;      // the seat is being taken again: _seated comes back here
      this.stop(); this.h.say("Voice chat could not start: the game server did not take it. Try again in a minute."); return; }
    for (const v of r.others) { this._meet(v); this._call(v.id); } this.h.change();
  }
  // A new seat (a dropped connection, another rig): the server and the friends know nothing of the old one.
  _seated() { for (const id of [...this.peers.keys()]) this._drop(id); if (this.on) this._announce(); }
  _voice(v) {
    if (!v.on) { if (this._drop(v.id)) this.h.change(); return; }
    if (!this.on) { if (!this.starting && !v.muted && this._told !== v.id) { this._told = v.id; this.h.say(v.name + " turned voice chat on. Turn yours on to talk."); } return; }
    const p = this.peers.get(v.id); if (p) p.muted = v.muted; else { this._meet(v); this.h.say(v.name + " joined the voice chat" + (this.deaf || this.muted ? "." : " and can hear you.")); } this.h.change();
  }
  _meet(v) { this._drop(v.id); this.peers.set(v.id, { id: v.id, name: v.name, muted: v.muted, pc: null, sid: 0, calls: false, ice: [], set: false, direct: false, since: performance.now(), wait: AGAIN, vol: this.h.loud ? this.h.loud(v.name) : 1, out: null, src: null, el: null, at: 0, next: 0, talking: false }); }
  _hang(p) { p.direct = p.set = false; p.ice = []; clearTimeout(p.redo); if (p.pc) { p.pc.onconnectionstatechange = p.pc.onicecandidate = p.pc.ontrack = null; p.pc.close(); p.pc = null; } if (p.src) { p.src.disconnect(); p.src = null; } if (p.el) { p.el.pause(); p.el.srcObject = null; p.el = null; } }
  _drop(id) { const p = this.peers.get(id); if (!p) return false; this._hang(p); if (p.out) { p.out.disconnect(); p.out = null; } this.peers.delete(id); return true; }

  // ---- the direct link
  _link(p, sid) {
    this._hang(p); if (typeof RTCPeerConnection !== "function") return null; p.sid = sid; let pc; try { pc = p.pc = new RTCPeerConnection({ iceServers: STUN }); } catch (e) { return null; }
    pc.onicecandidate = e => { if (e.candidate) this.net.signal(p.id, { t: "ice", sid, c: e.candidate.toJSON() }); };
    pc.ontrack = e => { const a = p.el || (p.el = new Audio()); a.autoplay = true; a.setAttribute("playsinline", ""); a.srcObject = new MediaStream([e.track]); this._level(p); if (!this.away) a.play().catch(() => {}); };
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState; p.direct = s === "connected"; if (p.direct) { p.wait = AGAIN; p.since = 0; }      // (since 0: if it breaks later the server steps in at once)
      if (s === "failed" && p.calls) { p.redo = setTimeout(() => this._call(p.id), p.wait); p.wait = Math.min(AGAIN_MOST, p.wait * 2); }
      this.h.change();
    };
    return pc;
  }
  async _call(id) {
    const p = this.peers.get(id); if (!p || !this.on) return; p.calls = true; const sid = p.sid + 1, pc = this._link(p, sid); if (!pc) return;
    try {
      const t = this.stream && this.stream.getAudioTracks()[0]; pc.addTransceiver(t || "audio", { direction: "sendrecv" });
      await pc.setLocalDescription(await pc.createOffer()); if (p.pc === pc) this.net.signal(id, { t: "offer", sid, sdp: pc.localDescription.sdp });
    } catch (e) { console.warn("voice", e); }
  }
  async _signal(id, d) {
    const p = this.peers.get(id); if (!p || !this.on || !d) return;
    try {
      if (d.t === "offer") {
        p.calls = false; const pc = this._link(p, d.sid); if (!pc) return; await pc.setRemoteDescription({ type: "offer", sdp: d.sdp }); if (p.pc !== pc) return;
        const x = pc.getTransceivers()[0]; if (x) { x.direction = "sendrecv"; await x.sender.replaceTrack(this.stream ? this.stream.getAudioTracks()[0] : null); }
        await pc.setLocalDescription(await pc.createAnswer()); if (p.pc !== pc) return; this.net.signal(id, { t: "answer", sid: d.sid, sdp: pc.localDescription.sdp }); await this._ice(p);
      } else if (d.sid !== p.sid || !p.pc) return;
      else if (d.t === "answer") { const pc = p.pc; await pc.setRemoteDescription({ type: "answer", sdp: d.sdp }); if (p.pc === pc) await this._ice(p); }
      else if (d.t === "ice") { if (p.set) await p.pc.addIceCandidate(d.c); else p.ice.push(d.c); }
    } catch (e) { console.warn("voice", e); }
  }
  async _ice(p) { p.set = true; const l = p.ice; p.ice = []; for (const c of l) if (p.pc) await p.pc.addIceCandidate(c).catch(() => {}); }

  // ---- sound the server carried
  _heard(id, a) {
    const p = this.peers.get(id), c = this.ctx; if (!p || p.direct || !this.on || !c || c.state !== "running") return; const x = decode(new Uint8Array(a.buffer || a, a.byteOffset || 0, a.byteLength)); if (!x) return;
    if (loud(x) > TALK) p.at = performance.now(); const t = c.currentTime; if (p.next < t) p.next = t + LEAD; if (p.next > t + LATE) return;
    const b = c.createBuffer(1, x.length, 16000), s = c.createBufferSource(); b.copyToChannel(x, 0); s.buffer = b; s.connect(this._out(p)); s.start(p.next); p.next += b.duration;
  }
  _full() { if (this._toldFull) return; this._toldFull = true; this.h.say("The server has carried all the voice it can today. Friends your device cannot reach directly will not hear you."); }

  // ---- how loud each friend is: 0 silent, 1 as they come, 2 (LOUDEST) twice that
  volume(id) { const p = this.peers.get(id); return p ? p.vol : null; }
  setVolume(id, v) { const p = this.peers.get(id); if (!p) return; p.vol = clip(v, 0, LOUDEST); if (this.h.keep) this.h.keep(p.name, p.vol); this._level(p); this.h.change(); }
  _out(p) { if (!p.out) { p.out = this.ctx.createGain(); p.out.gain.value = p.vol; p.out.connect(this.ctx.destination); } return p.out; }
  // A direct link plays through an audio element, whose own volume does for turning a friend down. It cannot go above 1, and
  // on an iPhone it cannot be set at all: then the sound goes round through a gain instead, and the element is only muted
  // (it has to stay: without one Chrome sends nothing round). While that way is shut the element plays, at its own loudness.
  _level(p) {
    const e = p.el, c = this.ctx; if (p.out) p.out.gain.value = p.vol; if (!e) return; e.volume = Math.min(1, p.vol); const round = p.vol > 0 && Math.abs(e.volume - p.vol) > 0.01;
    if (round && c && c.state === "running") { if (!p.src) { p.src = c.createMediaStreamSource(e.srcObject); p.src.connect(this._out(p)); } e.muted = true; }
    else { if (p.src) { p.src.disconnect(); p.src = null; } e.muted = p.vol === 0; }
  }

  // ---- who is talking
  _tick() {
    const t = performance.now(); let any = false, change = false;
    for (const p of this.peers.values()) {
      if (p.direct) { const r = p.pc.getReceivers()[0], s = r && r.getSynchronizationSources ? r.getSynchronizationSources()[0] : null; if (s && s.audioLevel > TALK) p.at = t; }
      const on = !p.muted && t - p.at < HOLD && p.at > 0; if (on !== p.talking) { p.talking = on; change = true; } any = any || on && p.vol > 0;
    }
    const me = !this.muted && this.meAt > 0 && t - this.meAt < HOLD; if (me !== this.me) { this.me = me; change = true; }
    this.h.duck(any); if (change) this.h.change();
  }
  talking(id) { const p = this.peers.get(id); return !!p && p.talking; }
  // One line on who can hear whom, for the menus.
  get line() {
    const s = this.state; if (s === "off") return "Off. Your microphone is closed."; if (s === "wait") return "Your browser is asking for the microphone. Tap Allow.";
    const n = [...this.peers.values()].map(p => p.name + (p.muted ? " (muted)" : "")), who = n.length ? "Talking with " + n.join(", ") + "." : "Nobody else has voice chat on yet.";
    return (s === "listen" ? this.why + " " : s === "muted" ? "You are muted. " : "") + who;
  }
}
