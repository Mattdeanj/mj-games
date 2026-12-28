// The microphone as short packets for voice.js: 16,000 samples a second, 40 ms at a time. Each new sample is the mean of the
// ones it stands for, which also keeps what is too high for the lower rate from folding back in as noise.
const RATE = 16000, SIZE = 640;
registerProcessor("rh-mic", class extends AudioWorkletProcessor {
  constructor() { super(); this.step = sampleRate / RATE; this.left = this.step; this.sum = 0; this.out = new Float32Array(SIZE); this.n = 0; }
  process(inputs) {
    const a = inputs[0] && inputs[0][0]; if (!a) return true;
    for (let i = 0; i < a.length; i++) {
      let part = 1;      // how much of this sample is still to be shared out
      while (part >= this.left) { this.sum += a[i] * this.left; part -= this.left; this._put(this.sum / this.step); this.sum = 0; this.left = this.step; }
      this.sum += a[i] * part; this.left -= part;
    }
    return true;
  }
  _put(x) { this.out[this.n++] = x; if (this.n === SIZE) { this.port.postMessage(this.out); this.out = new Float32Array(SIZE); this.n = 0; } }
});
