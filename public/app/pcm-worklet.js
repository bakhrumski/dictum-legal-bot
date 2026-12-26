/* Mikrofon ovozini jonli tanish uchun tayyorlaydi (command.js): 16 kHz, mono, 16 bit, 100 ms bo'laklar.
   The browser's own rate (44.1 or 48 kHz) is brought down by averaging the samples between two 16 kHz points. */
class PcmOut extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = sampleRate / 16000; this.at = 0; this.sum = 0; this.n = 0;
    this.out = new Int16Array(1600); this.k = 0;
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    for (let i = 0; i < ch.length; i++) {
      this.sum += ch[i]; this.n++; this.at++;
      if (this.at >= this.step) {
        this.at -= this.step;
        const v = Math.max(-1, Math.min(1, this.sum / this.n));
        this.sum = 0; this.n = 0;
        this.out[this.k++] = v < 0 ? v * 32768 : v * 32767;
        if (this.k === this.out.length) { this.port.postMessage(this.out.buffer, [this.out.buffer]); this.out = new Int16Array(1600); this.k = 0; }
      }
    }
    return true;
  }
}
registerProcessor('pcm-out', PcmOut);
