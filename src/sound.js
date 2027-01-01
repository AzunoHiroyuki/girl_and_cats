// 音。録音は使わず、全部ここで計算して作る。ブラウザの決まりで、最初の操作があるまで鳴らせない
const TAU = Math.PI * 2;

// 足音: こもった「とん」。heavy は重さ（ブーツ 1、猫 0）
export function stepWave(rate, heavy) {
  const n = Math.round(rate * (heavy ? .16 : .07)), w = new Float32Array(n), cut = heavy ? .09 : .2; let low = 0, lower = 0, ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate, on = Math.min(1, t / .003), off = Math.min(1, (n - i) / (rate * .01));
    low += ((Math.random() * 2 - 1) - low) * cut; lower += (low - lower) * cut;
    ph += TAU * (heavy ? 95 + 70 * Math.exp(-t * 40) : 260) / rate;
    w[i] = on * off * (heavy ? 1.9 * lower * Math.exp(-t * 32) + .42 * Math.sin(ph) * Math.exp(-t * 34) : 1.1 * lower * Math.exp(-t * 75) + .16 * Math.sin(ph) * Math.exp(-t * 90));
  }
  return w;
}

// ゴロゴロ: 1秒に25回ほどの細かい震えを、息を吐く・吸うの波にのせる。終わりと始めは無音でつながる
export function purrWave(rate) {
  const out = 1.25, all = 2.4, n = Math.round(rate * all), w = new Float32Array(n); let low = 0, lower = 0, since = 1, beat = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate, ex = t < out, u = ex ? t / out : (t - out) / (all - out), breath = Math.sin(Math.PI * u) ** .6 * (ex ? 1 : .65);
    beat += (ex ? 24 : 27) / rate; if (beat >= 1) { beat -= 1; since = 0; } since += 1 / rate;
    low += ((Math.random() * 2 - 1) - low) * .07; lower += (low - lower) * .07;
    const hit = Math.min(1, since / .002) * Math.exp(-since * 70);
    w[i] = breath * hit * (2.4 * lower + .3 * Math.sin(TAU * 110 * since) + .22 * Math.sin(TAU * 230 * since) + .1 * Math.sin(TAU * 390 * since));
  }
  return w;
}

export function makeSound() {
  let ctx = null, master, purrGain, boots, paws, on = true;
  try { on = localStorage.getItem('neko-sound') !== 'off'; } catch { /* 保存できない所では、毎回オンで始める */ }
  const buffer = (wave) => { const b = ctx.createBuffer(1, wave.length, ctx.sampleRate); b.copyToChannel(wave, 0); return b; };
  function start() {
    const Audio = window.AudioContext || window.webkitAudioContext; if (!Audio) return;
    if (!ctx) {
      ctx = new Audio(); master = ctx.createGain(); master.gain.value = on ? 1 : 0; master.connect(ctx.destination);
      boots = [0, 1, 2, 3].map(() => buffer(stepWave(ctx.sampleRate, 1))); paws = [0, 1, 2, 3].map(() => buffer(stepWave(ctx.sampleRate, 0)));
      purrGain = ctx.createGain(); purrGain.gain.value = 0; purrGain.connect(master);
      const p = ctx.createBufferSource(); p.buffer = buffer(purrWave(ctx.sampleRate)); p.loop = true; p.connect(purrGain); p.start();
    }
    if (ctx.state === 'suspended' && !document.hidden) ctx.resume();
  }
  function hit(list, volume) {
    if (!ctx || ctx.state !== 'running' || !on) return;
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = list[Math.floor(Math.random() * list.length)];
    s.playbackRate.value = .92 + Math.random() * .16; g.gain.value = volume * (.85 + Math.random() * .3); s.connect(g).connect(master); s.start();
  }
  for (const n of ['pointerdown', 'pointerup', 'keydown']) addEventListener(n, start, true);
  document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });
  return {
    boot: (run) => hit(boots, run ? .6 : .4), paw: (run) => hit(paws, run ? .4 : .24),
    purr: (v) => { if (ctx) purrGain.gain.setTargetAtTime(v * .7, ctx.currentTime, .15); },
    get on() { return on; }, get state() { return ctx?.state ?? 'none'; },
    toggle() { on = !on; start(); if (ctx) master.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, .02); try { localStorage.setItem('neko-sound', on ? 'on' : 'off'); } catch { /* 同上 */ } return on; },
  };
}
