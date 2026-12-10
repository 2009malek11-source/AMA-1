/* =====================================================================
   audio.js — صوت محرك مولَّد برمجياً (WebAudio) بلا أي ملف صوتي خارجي
   المحرك: مذبذبان + مرشح، النغمة تتبع السرعة مع «تروس» وهمية. + صوت اصطدام.
   ===================================================================== */
(function (root) {
  'use strict';
  const A = (root.AM1 = root.AM1 || {});
  let ctx = null, master = null, eng = null, enabled = true, volume = 0.6;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = root.AudioContext || root.webkitAudioContext; if (!AC) return false;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = enabled ? volume : 0; master.connect(ctx.destination); return true;
  }
  function start(spec) {
    if (!ensure()) return; stop();
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o1.type = spec.sound.t; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 700; g.gain.value = 0;
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(master); o1.start(); o2.start();
    eng = { o1, o2, f, g, base: spec.sound.f, vmax: spec.maxSpeed / 3.6 };
  }
  function stop() { if (!eng) return; try { eng.o1.stop(); eng.o2.stop(); } catch (e) { } eng = null; }
  function update(speed, throttle) {
    if (!eng || !ctx) return;
    const vn = Math.min(1, Math.abs(speed) / eng.vmax), gear = Math.min(4, Math.floor(vn * 5)), fr = vn * 5 - gear;
    const rpm = 0.2 + 0.8 * (gear === 4 ? Math.min(1, fr + 0.2) : fr), now = ctx.currentTime, hz = eng.base * (1 + rpm * 3.2);
    eng.o1.frequency.setTargetAtTime(hz, now, 0.05); eng.o2.frequency.setTargetAtTime(hz * 0.5, now, 0.05);
    eng.f.frequency.setTargetAtTime(500 + rpm * 1800 + throttle * 600, now, 0.08);
    eng.g.gain.setTargetAtTime(0.10 + throttle * 0.12 + rpm * 0.05, now, 0.08);
  }
  function thump(intensity) {
    if (!ensure() || !enabled) return;
    const len = 0.25 * ctx.sampleRate, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = buf; f.type = 'lowpass'; f.frequency.value = 400;
    g.gain.value = Math.min(1, intensity / 20); s.connect(f); f.connect(g); g.connect(master); s.start();
  }
  function setEnabled(b) { enabled = b; if (master) master.gain.value = b ? volume : 0; }
  function setVolume(v) { volume = v; if (master && enabled) master.gain.value = v; }
  A.Audio = { ensure, start, stop, update, thump, setEnabled, setVolume };
})(typeof window !== 'undefined' ? window : globalThis);
