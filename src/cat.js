// 顔なしの白猫。絵の3つの姿（立つ・伸びて走る・おすわり）を姿勢として持ち、毎コマ混ぜて形を作り直す。
// 座標は、正面が +z、上が +y、床が y=0。長さの単位は猫耳の子と同じ（あの子の背が 1.5）
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
const X = V(1, 0, 0), Z = V(0, 0, 1);
const lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
const WHITE = [new THREE.Color('#9fb3b9'), new THREE.Color('#fbfdfd')], INK = [new THREE.Color('#35504f'), new THREE.Color('#50706f')];
const SUN = V(.35, .85, .4).normalize();

// ---- 姿勢。spine はおしりから首へ [z, y, 幅の半分, 高さの半分]、脚は 左前・右前・左後ろ・右後ろ
const mixA = (a, b, t) => a.map((v, i) => (Array.isArray(v) ? mixA(v, b[i], t) : lerp(v, b[i], t)));
const mix = (a, b, t) => (t <= 0 ? a : t >= 1 ? b : { spine: mixA(a.spine, b.spine, t), hip: mixA(a.hip, b.hip, t), paw: mixA(a.paw, b.paw, t), tail: mixA(a.tail, b.tail, t), head: mixA(a.head, b.head, t) });

function walkPose(p, k, t) {          // k は歩幅の大きさ（0 で立ち止まる）
  const bob = Math.abs(Math.sin(p * TAU)) * .012 * k, paw = [], hip = [];
  [[1, .1, 0], [-1, .1, .5], [1, -.17, .75], [-1, -.17, .25]].forEach(([s, z, o]) => {
    const u = (p + o) % 1, stance = u < .6;                                     // 床についている間は、進む速さと同じだけ後ろへ
    const dz = stance ? lerp(.09, -.09, u / .6) : lerp(-.09, .09, smooth((u - .6) / .4, 0, 1));
    hip.push([s * .058, .14 + bob, z]); paw.push([s * .064, .04 + (stance ? 0 : Math.sin((u - .6) / .4 * Math.PI) * .04 * k), z + dz * k]);
  });
  const w = Math.sin(t * 2.1) * .03 + Math.sin(p * TAU) * .025 * k, br = Math.sin(t * 2.4) * .003;
  return { hip, paw,
    spine: [[-.245, .165, .055, .055], [-.215, .165, .092, .092], [-.15, .162, .108 + br, .104 + br], [-.07, .16, .106 + br, .1 + br], [.01, .162, .1, .096], [.08, .17, .088, .09], [.14, .19, .06, .065]].map(([z, y, a, b]) => [z, y - .02 + bob, a, b]),
    tail: [[0, .19, -.2], [w * .2, .225, -.262], [w * .5, .27, -.3], [w * .8, .32, -.325], [w * 1.2, .37, -.345], [w * 1.6, .405, -.355]].map(([x, y, z]) => [x, y - .02 + bob, z]),
    head: [0, .265 + bob * 1.5, .17, 0] };
}

function runPose(p, t) {              // びよーんと伸びる ←→ ちぢむ
  const e = .5 + .5 * Math.cos(p * TAU), air = Math.max(0, Math.cos(p * TAU)) * .05, n = [];
  const long = [-.37, -.32, -.21, -.08, .06, .18, .27], short = [-.2, -.175, -.12, -.06, .005, .065, .12];
  const wide = [.06, .1, .122, .128, .122, .104, .068];
  for (let i = 0; i < 7; i++) n.push([lerp(short[i], long[i], e), .175 + air + (1 - e) * .05 * Math.sin(i / 6 * Math.PI), wide[i] * lerp(1.06, .95, e), wide[i] * lerp(1.08, .92, e)]);
  const f = lerp(.07, .2, e), r = lerp(-.12, -.28, e), w = Math.sin(t * 9) * .02;
  const hip = [[.06, .15 + air, f], [-.06, .15 + air, f], [.062, .15 + air, r], [-.062, .15 + air, r]];
  const paw = [[.07, lerp(.04, .1, e) + air * .6, f + lerp(-.07, .25, e)], [-.07, lerp(.04, .07, e) + air * .6, f + lerp(-.02, .2, e)], [.075, lerp(.04, .09, e) + air * .6, r + lerp(.1, -.23, e)], [-.075, lerp(.04, .06, e) + air * .6, r + lerp(.05, -.17, e)]];
  const b = n[0][0] + .035, y = n[0][1] + .025, tail = [0, 1, 2, 3, 4, 5].map((i) => [w * i * .3, y + i * lerp(.034, .017, e) + i * i * .0012, b - i * lerp(.03, .046, e)]);
  return { spine: n, hip, paw, tail, head: [0, .275 + air, lerp(.17, .33, e), lerp(.06, -.06, e)] };
}

function sitPose(t) {
  const br = Math.sin(t * 2.2) * .003, w = Math.sin(t * 1.7), a = w * .02;
  return {
    spine: [[-.05, .004, .135, .125], [-.052, .045, .166, .152], [-.05, .1, .158 + br, .145 + br], [-.035, .155, .118 + br, .112 + br], [-.012, .205, .084, .082], [.008, .25, .066, .066], [.02, .3, .062, .06]],
    hip: [[.05, .13, .04], [-.05, .13, .04], [.09, .06, -.02], [-.09, .06, -.02]], paw: [[.045, .036, .1], [-.045, .036, .1], [.095, .038, .06], [-.095, .038, .06]],
    tail: [[.08, .045, -.13], [.17, .042, -.15], [.235, .07 , -.15], [.268 + a * .4, .125, -.145], [.265 + a, .185, -.14], [.235 + a * 1.8, .235, -.135]],
    head: [0, .405 + br, .035, 0] };
}

// ---- 形。輪を並べてつなぐ筒だけで、全部の部品を作る
class Skin {
  constructor() { this.pos = []; this.tone = []; }
  tri(a, b, c, tone) { this.pos.push(a, b, c); this.tone.push(tone); }
  tube(line, size, ref, sides, tones = () => WHITE, tipA = 0, tipB = 0) {      // tip は、両はしをふくらませて閉じる長さ
    const n = line.length, rings = [], dir = line.map((p, i) => line[Math.min(n - 1, i + 1)].clone().sub(line[Math.max(0, i - 1)]).normalize());
    line.forEach((p, i) => {
      const u = ref.clone().addScaledVector(dir[i], -ref.dot(dir[i])).normalize(), v = dir[i].clone().cross(u);
      rings.push(Array.from({ length: sides }, (_, k) => { const a = (k + .5) / sides * TAU; return p.clone().addScaledVector(u, Math.cos(a) * size[i][0]).addScaledVector(v, Math.sin(a) * size[i][1]); }));
    });
    const A = line[0].clone().addScaledVector(dir[0], -tipA), B = line[n - 1].clone().addScaledVector(dir[n - 1], tipB);
    for (let k = 0; k < sides; k++) {
      const m = (k + 1) % sides;
      this.tri(A, rings[0][m], rings[0][k], tones(0));
      for (let i = 0; i < n - 1; i++) { this.tri(rings[i][k], rings[i][m], rings[i + 1][m], tones(i)); this.tri(rings[i][k], rings[i + 1][m], rings[i + 1][k], tones(i)); }
      this.tri(rings[n - 1][k], rings[n - 1][m], B, tones(n - 1));
    }
  }
}

function build(pose, twitch, tilt, joy) {      // joy は、なでられてうれしい度合い。耳が横へ寝る
  const s = new Skin();
  s.tube(pose.spine.map(([z, y]) => V(0, y, z)), pose.spine.map((q) => [q[2], q[3]]), X, 8, undefined, .012, .01);
  for (let i = 0; i < 4; i++) {
    const a = V(...pose.hip[i]), b = V(...pose.paw[i]), r = .043;
    s.tube([a, a.clone().lerp(b, .6), b], [[r * 1.15, r * 1.15], [r, r], [r * .92, r * .92]], X, 6, undefined, 0, .022);
  }
  s.tube(pose.tail.map((q) => V(...q)), [.036, .041, .044, .045, .043, .032].map((r) => [r, r]), Z, 6, undefined, 0, .02);

  // 頭と耳とひげは形を変えず、向きと位置だけ動かす
  const h = new Skin();
  h.tube([-.135, -.095, -.02, .06, .115, .142].map((z) => V(0, 0, z)), [[.1, .066], [.168, .105], [.208, .128], [.2, .122], [.145, .088], [.075, .046]], X, 10, undefined, .01, .008);
  for (const m of [1, -1]) {
    const tip = V(m * (.158 + twitch * (m > 0 ? .03 : 0) + joy * .05), .222 - joy * .035, -.012 - joy * .03 - twitch * (m > 0 ? .03 : 0)), root = V(m * .118, .06, -.01);
    h.tube([root, root.clone().lerp(tip, .55), root.clone().lerp(tip, .84), tip], [[.088, .054], [.064, .042], [.042, .029], [.021, .016]], X, 6, (i) => (i >= 2 ? INK : WHITE), 0, .008);
    for (const k of [-1, 0, 1]) h.tube([V(m * .175, -.03 + k * .018, .06), V(m * .285, -.032 + k * .042, .075)], [[.0055, .0055], [.0035, .0035]], Z, 3, () => INK);
  }
  const M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pose.head[3], 0, tilt)).setPosition(pose.head[0], pose.head[1], pose.head[2]), seen = new Set();
  for (const p of h.pos) if (!seen.has(p)) { seen.add(p); p.applyMatrix4(M); }
  s.pos.push(...h.pos); s.tone.push(...h.tone); return s;
}

export const FACE = .53;      // 向かい合うときの、2人のあいだの長さ。なでる手が届く近さ

export function makeCat() {
  const geo = new THREE.BufferGeometry(), mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  mesh.frustumCulled = false; mesh.rotation.order = 'YXZ';
  const st = { speed: 0, phase: 0, run: 0, sit: 0, t: 0, still: 0, moving: false, side: 1, seat: null, face: false, push: 0, joy: 0, head: [0, .3, 0, 0], tilt: 0,
    lone: 0, next: 9, rub: null, close: 0, gap: .5, up: 0 };      // lone ひとりで座っている秒数、next 甘えに行くまでの秒数、rub すりすりの残り、gap 近づいてよい長さ
  const n = V(), e = V(), c = new THREE.Color();

  function shape(pose, twitch = 0, tilt = 0) {
    st.head = pose.head; st.tilt = tilt;
    const s = build(pose, twitch, tilt, st.joy), N = s.pos.length;
    if (!geo.attributes.position) for (const k of ['position', 'color']) geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const P = geo.attributes.position, C = geo.attributes.color;
    for (let i = 0; i < N; i += 3) {
      const [a, b, d] = [s.pos[i], s.pos[i + 1], s.pos[i + 2]]; n.copy(b).sub(a).cross(e.copy(d).sub(a)).normalize();
      const [lo, hi] = s.tone[i / 3]; c.copy(lo).lerp(hi, clamp(.55 + .6 * n.dot(SUN), 0, 1));
      for (let k = 0; k < 3; k++) { const p = s.pos[i + k]; P.setXYZ(i + k, p.x, p.y, p.z); C.setXYZ(i + k, c.r, c.g, c.b); }
    }
    P.needsUpdate = C.needsUpdate = true;
  }

  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  // 甘えに行く。足もとを1周して、あの子の正面で終わる
  function cuddle(girl) {
    const r = mesh.position.clone().sub(girl.position), way = Math.random() < .5 ? 1 : -1;
    let left = wrap(girl.rotation.y - Math.atan2(r.x, r.z)) * way; while (left < 4.2) left += TAU;
    st.rub = { way, left, was: Math.atan2(r.x, r.z) };
  }
  // すりすりをやめて、正面へ回る
  function front(girl) { st.rub = null; st.seat = V(Math.sin(girl.rotation.y), 0, Math.cos(girl.rotation.y)).multiplyScalar(FACE); }

  // ついていく。girl は位置と向き、walking は歩いているか、field は歩ける半径、right は画面の右の向き、wish はあの子が向こうとしている向き
  function follow(dt, girl, walking, field, right, wish) {
    const p = mesh.position, g = girl.position, yaw = girl.rotation.y, sin = Math.sin(yaw), cos = Math.cos(yaw);
    const spot = (side, back) => V(g.x + cos * side - sin * back, 0, g.z - sin * side - cos * back);
    const rel = p.clone().sub(g), beside = rel.x * cos - rel.z * sin; if (Math.abs(beside) > .15) st.side = Math.sign(beside);
    // あの子がこちらを向いたら、その場で待って向かい合う。押され続けたら、通りたいのだと見て道をあける
    const near = rel.length(), miss = Math.abs(Math.atan2(Math.sin(wish - Math.atan2(rel.x, rel.z)), Math.cos(wish - Math.atan2(rel.x, rel.z))));
    st.push = !walking ? 0 : near < FACE + .03 && miss < .7 ? st.push + dt : st.push;
    if (walking) st.rub = null;
    if (st.rub) {
      const a = Math.atan2(rel.x, rel.z); st.rub.left -= wrap(a - st.rub.was) * st.rub.way; st.rub.was = a;
      if (st.rub.left < .3) front(girl);
    }
    st.gap += clamp((st.rub ? .33 : .5) - st.gap, -.5 * dt, .5 * dt);
    st.face = !st.rub && st.push < .35 && near < (st.face ? 1.6 : 1.1) && miss < (st.face ? .9 : .7);
    if (walking || !st.seat) {                                                  // 座る場所は、画面で見て左右の近いほう（陰に隠れない）。円の外は選ばない
      const d = (m) => { const q = g.clone().addScaledVector(right, m * .62); return q.distanceTo(p) + Math.max(0, q.length() - field - .1) * 10; };
      st.seat = right.clone().multiplyScalar(d(1) < d(-1) ? .62 : -.62);
    }
    const ahead = st.rub && st.rub.was + st.rub.way * .6, wide = st.rub && lerp(FACE, .385, clamp(st.rub.left / .9, 0, 1));
    const goal = st.rub ? V(g.x + Math.sin(ahead) * wide, 0, g.z + Math.cos(ahead) * wide) : st.face ? (walking ? p.clone() : g.clone().addScaledVector(rel.clone().setY(0).normalize(), FACE)) : walking ? spot(st.side * .4, .75) : g.clone().add(st.seat), to = goal.clone().sub(p).setY(0), far = to.length();
    if (far > (st.face ? .04 : walking ? .3 : .22)) st.moving = true; else if (far < (st.face ? .015 : .05)) st.moving = false;
    let want = st.moving ? clamp(far * 2.6, .25, 3.1) : 0;
    if (st.rub) want = .46;
    if (st.moving && st.sit > .35) want = 0;                                    // 立ち上がってから歩き出す
    st.speed += (want - st.speed) * (1 - Math.exp(-9 * dt));
    const aim = st.face ? Math.atan2(-rel.x, -rel.z) : st.moving ? Math.atan2(to.x, to.z) : yaw, turn = Math.atan2(Math.sin(aim - mesh.rotation.y), Math.cos(aim - mesh.rotation.y));
    if (st.sit < .35) mesh.rotation.y += turn * (1 - Math.exp(-(st.moving ? 10 : 5) * dt));
    if (st.moving && far > 1e-4) p.addScaledVector(to, Math.min(1, st.speed * dt / far));
    const off = p.clone().sub(g).setY(0), l = off.length();                     // あの子の足もとには入らず、まわりこむ
    if (l < st.gap) { if (l < 1e-3) off.set(cos, 0, -sin); off.normalize(); p.copy(g).addScaledVector(off, st.gap); if (st.moving && !st.rub) { const s = Math.sign(off.x * to.z - off.z * to.x) || 1; p.x -= off.z * s * st.speed * dt * .8; p.z += off.x * s * st.speed * dt * .8; } }
    p.y = 0;
    st.still = st.moving || Math.abs(turn) > .15 ? 0 : st.still + dt;
  }

  function update(dt, girl, walking, field, right, wish, petted = 0, calm = false) {
    st.lone = calm && !st.rub && st.sit > .9 ? st.lone + dt : calm && !walking ? st.lone : 0;
    if (st.lone > st.next) { st.lone = 0; st.next = 14 + Math.random() * 10; cuddle(girl); }
    st.t += dt; follow(dt, girl, walking, field, right, wish); st.close += ((st.rub && mesh.position.distanceTo(girl.position) < .47 ? 1 : 0) - st.close) * (1 - Math.exp(-5 * dt));
    if (st.rub) st.lean = st.rub.way; mesh.rotation.z = -(st.lean ?? 0) * (.1 + .05 * Math.sin(st.t * 3)) * st.close;      // あの子の側へもたれる
    st.joy += (Math.max(petted, st.rub ? .8 * st.close : 0) - st.joy) * (1 - Math.exp(-6 * dt));
    st.run += ((st.speed > 1.5 ? 1 : 0) - st.run) * (1 - Math.exp(-8 * dt));
    st.sit = clamp(st.sit + (st.still > .5 ? dt / .45 : -dt / .25), 0, 1);
    st.phase = (st.phase + st.speed * dt / lerp(.3, 1, st.run)) % 1;
    const step = clamp(st.speed / .5, 0, 1), up = mix(walkPose(st.phase, step, st.t), runPose(st.phase, st.t), smooth(st.run, 0, 1));
    const blip = st.t % 3.7, twitch = blip < .24 ? Math.sin(blip / .24 * Math.PI) : 0;
    st.up += ((st.face && st.sit > .5 ? 1 : 0) - st.up) * (1 - Math.exp(-4 * dt));      // 向かい合うと見上げる
    const pose = mix(up, sitPose(st.t), smooth(st.sit, 0, 1)), j = st.joy;
    shape({ ...pose, head: [pose.head[0], pose.head[1] - .012 * j - .05 * st.close, pose.head[2] + .055 * j, pose.head[3] - .12 * j - .2 * st.up * (1 - j)] }, twitch * (1 - j), lerp(Math.sin(st.t * .6) * .07 * st.sit, Math.sin(st.t * 2.2) * .1, j));
  }
  // 頭のてっぺんの場所。s は前後（+ が顔の側）
  function crown(s, out) {
    out.set(0, .126 * Math.sqrt(1 - (s / .17) ** 2), s).applyEuler(new THREE.Euler(st.head[3], 0, st.tilt));
    out.x += st.head[0]; out.y += st.head[1]; out.z += st.head[2];
    return out.applyAxisAngle(V(0, 1, 0), mesh.rotation.y).add(mesh.position);
  }
  return { mesh, update, crown, front, cuddle, state: st, show: (name, p = 0) => shape(name === 'run' ? runPose(p, 0) : name === 'sit' ? sitPose(0) : walkPose(p, name === 'walk' ? 1 : 0, 0)) };
}
