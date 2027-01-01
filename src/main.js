import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import glb from './nekomimi_rig.glb';
import { makeCat, FACE } from './cat.js';
import { makeSound, stepWave, purrWave } from './sound.js';

const WALK = 0.9, RUN = 2.6;          // 1秒に進む長さ。足の動きとそろえてあり、変えると足がすべって見える
const FIELD = 9;                      // 歩ける広さ（半径）
const ONCE = ['wave', 'crouch', 'bow'];
const BG = 0xdce5e4, INK = '#445e5e';

const lerp = THREE.MathUtils.lerp;
const sound = makeSound();
const $ = (s) => document.querySelector(s);
const canvas = $('#stage'), message = $('#message');

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
} catch (e) {
  message.textContent = 'このブラウザでは3Dを表示できません。ChromeやEdgeの新しい版で開いてください。';
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color(BG);
scene.fog = new THREE.Fog(BG, 9, 20);
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);

// ---- 床。服の縫い目に合わせた、破線のます目
function texture(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const cloth = texture(256, (g, s) => {
  g.fillStyle = '#cbd8d7'; g.fillRect(0, 0, s, s);
  g.strokeStyle = '#a3b8b7'; g.lineWidth = 5; g.setLineDash([20, 12]); g.lineDashOffset = -6;
  g.beginPath(); g.moveTo(0, s / 2); g.lineTo(s, s / 2); g.moveTo(s / 2, 0); g.lineTo(s / 2, s); g.stroke();
});
cloth.wrapS = cloth.wrapT = THREE.RepeatWrapping; cloth.repeat.set(40, 40);
cloth.anisotropy = renderer.capabilities.getMaxAnisotropy();
const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ map: cloth }));
floor.rotation.x = -Math.PI / 2; scene.add(floor);
const edge = new THREE.Mesh(new THREE.RingGeometry(FIELD + .3, FIELD + .36, 96), new THREE.MeshBasicMaterial({ color: INK }));
edge.rotation.x = -Math.PI / 2; edge.position.y = .004; scene.add(edge);
const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), new THREE.MeshBasicMaterial({
  transparent: true, depthWrite: false, map: texture(128, (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    r.addColorStop(0, 'rgba(47,70,70,.5)'); r.addColorStop(.5, 'rgba(47,70,70,.28)'); r.addColorStop(1, 'rgba(47,70,70,0)');
    g.fillStyle = r; g.fillRect(0, 0, s, s);
  }) }));
shadow.rotation.x = -Math.PI / 2; shadow.position.y = .008; scene.add(shadow);
const cat = makeCat(), catShadow = shadow.clone(); catShadow.scale.setScalar(.62); catShadow.position.y = .006;
cat.mesh.position.set(.75, 0, -.5); scene.add(cat.mesh, catShadow); cat.show('stand');

// ---- 入力
const keys = new Set(), stick = { x: 0, y: 0 };
const MOVE = { ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
const ACT = { Digit1: 'wave', Digit2: 'crouch', Digit3: 'bow', Numpad1: 'wave', Numpad2: 'crouch', Numpad3: 'bow' };
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (MOVE[e.code]) { keys.add(e.code); e.preventDefault(); }
  if (e.key === 'Shift') keys.add('Shift');
  if (ACT[e.code] && !e.repeat) act(ACT[e.code]);
});
addEventListener('keyup', (e) => keys.delete(e.key === 'Shift' ? 'Shift' : e.code));
function release() { keys.clear(); stick.x = stick.y = 0; knob.style.transform = ''; }
addEventListener('blur', release);
document.addEventListener('visibilitychange', () => document.hidden && release());
for (const b of document.querySelectorAll('[data-act]')) b.addEventListener('click', () => act(b.dataset.act));

const mute = $('#sound');
function showSound() { mute.textContent = sound.on ? '音 オン' : '音 オフ'; mute.setAttribute('aria-pressed', sound.on); }
mute.addEventListener('click', () => { sound.toggle(); showSound(); }); showSound();
const crouchName = $('[data-act=crouch] span');
const pad = $('#pad'), knob = $('#knob');
let padId = null;
function tilt(e) {
  const r = pad.getBoundingClientRect(), R = r.width / 2;
  let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
  stick.x = x; stick.y = -y; knob.style.transform = `translate(${x * R * .6}px, ${y * R * .6}px)`;
}
pad.addEventListener('pointerdown', (e) => { padId = e.pointerId; pad.setPointerCapture(padId); tilt(e); });
pad.addEventListener('pointermove', (e) => e.pointerId === padId && tilt(e));
for (const n of ['pointerup', 'pointercancel']) pad.addEventListener(n, (e) => { if (e.pointerId === padId) { padId = null; stick.x = stick.y = 0; knob.style.transform = ''; } });

// ---- カメラ。ドラッグで回り、ホイールか2本指で近づく
const view = { yaw: -.5, pitch: .2, dist: 4.6 }, drag = new Map();
const zoom = (k) => { view.dist = THREE.MathUtils.clamp(view.dist * k, 2.6, 9); };
canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); drag.set(e.pointerId, [e.clientX, e.clientY]); });
canvas.addEventListener('pointermove', (e) => {
  const p = drag.get(e.pointerId); if (!p) return;
  const spread = () => { const [a, b] = [...drag.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  if (drag.size === 2) { const was = spread(); drag.set(e.pointerId, [e.clientX, e.clientY]); zoom(was / Math.max(1, spread())); return; }
  view.yaw -= (e.clientX - p[0]) * .007; view.pitch = THREE.MathUtils.clamp(view.pitch + (e.clientY - p[1]) * .005, .03, 1.2);
  drag.set(e.pointerId, [e.clientX, e.clientY]);
});
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, (e) => drag.delete(e.pointerId));
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * .001)); }, { passive: false });

// ---- キャラ
let neko, mixer, clips = {}, now = null, wish = 0;
function play(name, fade = .2) {
  if (now === name) return;
  const a = clips[name], from = clips[now];
  a.reset().setEffectiveWeight(1).fadeIn(from ? fade : 0).play();
  if (from) from.fadeOut(fade);
  now = name;
  for (const b of document.querySelectorAll('[data-act]')) b.classList.toggle('on', b.dataset.act === name);
}
function act(name) {
  if (!mixer) return;
  if (name === 'crouch' && cat.state.rub) { cat.front(neko); petLeft = PET; petWait = 0; }      // すりすりの途中なら、正面に来てもらってなでる
  if (name === 'crouch' && cat.state.face) petLeft = PET;           // なでている間にもう一度押すと、続けてなでる
  if (now !== name) play(name);
}

// ---- なでる。しゃがんだところで動きを止め、右手を猫の頭の上へ伸ばす
const PET = 3.4, HOLD = 1.75;                                        // なでる長さ（秒）と、しゃがみきっている時刻
const TIP = new THREE.Vector3(-.055, -.07, .01);                      // 手首から見た、手のひらの場所
let petLeft = 0, petWait = 0, gaze = 0, gazeAt = 0, pet = 0, petTime = 0, arm = null;
const kept = new Map(), A = new THREE.Vector3(), B = new THREE.Vector3(), T = new THREE.Vector3(), Q = new THREE.Quaternion(), R = new THREE.Quaternion();
function untouched() { for (const [b, q] of kept) b.quaternion.copy(q); }      // 手で曲げた分を、次のコマの前に元へ戻す
function petting(dt) {
  const c = clips.crouch, s = cat.state, down = now === 'crouch' && petLeft > 0;
  if (now !== 'crouch') petLeft = 0;
  const close = s.face && s.sit > .7 && cat.mesh.position.distanceTo(neko.position) < FACE + .1;
  pet += ((down && petLeft > .35 && c.time > .8 && close ? 1 : 0) - pet) * (1 - Math.exp(-6 * dt));
  if (down && c.time >= HOLD) { petWait = close ? 0 : petWait + dt; if (close || petWait > 3) petLeft -= dt; c.paused = petLeft > 0; }
  for (const b of Object.values(arm)) kept.set(b, (kept.get(b) ?? new THREE.Quaternion()).copy(b.quaternion));
  // すりすりされている間は、猫を目で追う
  gaze += ((s.rub && s.close > .2 && now === 'idle' ? 1 : 0) - gaze) * (1 - Math.exp(-3 * dt));
  if (gaze > .002) {
    const q = cat.mesh.position, to = Math.atan2(q.x - neko.position.x, q.z - neko.position.z) - neko.rotation.y, side = Math.atan2(Math.sin(to), Math.cos(to));
    gazeAt += ((Math.abs(side) < 2.3 ? THREE.MathUtils.clamp(side, -.65, .65) : 0) - gazeAt) * (1 - Math.exp(-4 * dt));
    arm.head.rotateY(gazeAt * gaze); arm.head.rotateX(.2 * gaze);
  }
  if (pet < .002) return;
  petTime += dt;
  arm.spine.rotateX(.23 * pet); arm.chest.rotateX(.16 * pet); arm.head.rotateX(-.1 * pet);      // 身を乗り出す
  arm.head.rotateZ(Math.sin(petTime * 2.2) * .05 * pet);
  neko.updateMatrixWorld(true);
  const tip = () => arm.hand.localToWorld(B.copy(TIP));
  cat.crown(Math.sin(petTime * 4.4) * .04 + .05, T); T.y += .018 + .02 * (1 - pet); T.lerp(tip(), 1 - pet);
  for (let i = 0; i < 12; i++) for (const b of [arm.fore, arm.upper]) {       // ひじと肩を少しずつ曲げて、手を近づける
    b.getWorldPosition(A); Q.setFromUnitVectors(tip().sub(A).normalize(), T.clone().sub(A).normalize());
    b.parent.getWorldQuaternion(R); b.quaternion.premultiply(R.clone().invert().multiply(Q).multiply(R)); b.updateMatrixWorld(true);
  }
  petGap = tip().distanceTo(T);
}
let petGap = 0;

// ---- 足音。足が床につく時刻をまたいだら鳴らす
let girlWas = 0, catWas = 0;
const passed = (a, b, m) => ((m - a + 1) % 1) < ((b - a + 1) % 1);
function steps() {
  const walking = now === 'walk' || now === 'run', c = clips[now], u = walking ? (c.time / c.getClip().duration) % 1 : 0, run = now === 'run';
  if (walking && u !== girlWas) for (const m of [.04, .54]) if (passed(girlWas, u, m)) { sound.boot(run); count.boot++; }
  girlWas = walking ? u : .6;
  const s = cat.state, v = s.phase;
  if (s.speed > .12 && v !== catWas) for (const m of s.run > .5 ? [.28, .8] : [0, .5]) if (passed(catWas, v, m + 1e-6)) { sound.paw(s.run > .5); count.paw++; }
  catWas = v;
}
const count = { boot: 0, paw: 0 };

new GLTFLoader().parse(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '', (g) => {
  neko = g.scene; neko.traverse((o) => { if (o.isMesh) o.frustumCulled = false; }); scene.add(neko);
  mixer = new THREE.AnimationMixer(neko);
  const bone = (n) => neko.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(n));
  arm = { upper: bone('UpperArm.R'), fore: bone('Forearm.R'), hand: bone('Hand.R'), head: bone('Head'), spine: bone('Spine'), chest: bone('Chest') };
  for (const c of g.animations) {
    const a = clips[c.name] = mixer.clipAction(c);
    if (ONCE.includes(c.name)) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; }
  }
  mixer.addEventListener('finished', (e) => { if (e.action === clips[now]) play('idle'); });
  play('idle'); message.hidden = true;
}, () => { message.textContent = '3Dモデルを読みこめませんでした。ページを開き直してください。'; });

const aim = new THREE.Vector3(0, .85, 0);
function step(dt) {
  if (!mixer) return;
  let x = stick.x, y = stick.y, run = Math.hypot(x, y) > .8 || keys.has('Shift');
  for (const k of keys) if (MOVE[k]) { x += MOVE[k][0]; y += MOVE[k][1]; }
  if (Math.hypot(x, y) > .2) {                                   // 動くと、とちゅうの手ふりなどは止める
    const turn = wish = Math.atan2(x, -y) + view.yaw;                   // 画面の奥・手前・左右を、床の上の向きに直す
    const d = Math.atan2(Math.sin(turn - neko.rotation.y), Math.cos(turn - neko.rotation.y));
    neko.rotation.y += d * (1 - Math.exp(-12 * dt));
    const v = (run ? RUN : WALK) * Math.max(0, Math.cos(d)) * dt, p = neko.position;
    p.x += Math.sin(neko.rotation.y) * v; p.z += Math.cos(neko.rotation.y) * v;
    const q = cat.mesh.position, near = Math.hypot(p.x - q.x, p.z - q.z);      // 向かい合った猫を踏まない
    if (cat.state.face && near < FACE && near > .01) { p.x = q.x + (p.x - q.x) * FACE / near; p.z = q.z + (p.z - q.z) * FACE / near; }
    const l = Math.hypot(p.x, p.z); if (l > FIELD) { p.x *= FIELD / l; p.z *= FIELD / l; }
    play(run ? 'run' : 'walk', .15);
  } else {
    if (now === 'walk' || now === 'run') play('idle', .2);
    wish = neko.rotation.y;
    if (cat.state.face) {                                        // 猫の方へ、きちんと向き直る
      const q = cat.mesh.position, to = Math.atan2(q.x - neko.position.x, q.z - neko.position.z), d = Math.atan2(Math.sin(to - wish), Math.cos(to - wish));
      wish = neko.rotation.y += d * (1 - Math.exp(-8 * dt));
    }
  }
  untouched(); mixer.update(dt);
  shadow.position.x = neko.position.x; shadow.position.z = neko.position.z;
  cat.update(dt, neko, now === 'walk' || now === 'run', FIELD, new THREE.Vector3(Math.cos(view.yaw), 0, -Math.sin(view.yaw)), wish, pet, now === 'idle' && pet < .01);
  petting(dt); steps();
  sound.purr(Math.max(pet, cat.state.rub ? .5 * cat.state.close : 0));
  const label = cat.state.face ? 'なでる' : 'しゃがむ'; if (crouchName.textContent !== label) crouchName.textContent = label;
  catShadow.position.x = cat.mesh.position.x; catShadow.position.z = cat.mesh.position.z;
}
function look(dt) {
  if (neko) { const k = 1 - Math.exp(-8 * dt); const g = neko.position, q = cat.mesh.position, m = Math.min(.4, .3 / Math.max(.01, g.distanceTo(q)));      // 猫の側へ少し寄せて、2人とも画面に入れる
    aim.x += (lerp(g.x, q.x, m) - aim.x) * k; aim.z += (lerp(g.z, q.z, m) - aim.z) * k; }
  const h = Math.cos(view.pitch) * view.dist;
  camera.position.set(aim.x + Math.sin(view.yaw) * h, aim.y + Math.sin(view.pitch) * view.dist, aim.z + Math.cos(view.yaw) * h);
  camera.lookAt(aim);
}
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.fov = w < h ? 50 : 32; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
const clock = new THREE.Clock();
function frame(dt) { step(dt); look(dt); renderer.render(scene, camera); }
renderer.setAnimationLoop(() => frame(Math.min(clock.getDelta(), .05)));
window.neko = { frame, view, cat, sound, count, stepWave, purrWave, pet: () => ({ pet, petLeft, gap: petGap, hand: arm.hand.getWorldPosition(new THREE.Vector3()).toArray() }), look, draw: () => renderer.render(scene, camera), stop: () => renderer.setAnimationLoop(null), camera, girl: () => neko, state: () => ({ now, x: neko?.position.x, z: neko?.position.z, turn: neko?.rotation.y }) };      // 動作確認用
