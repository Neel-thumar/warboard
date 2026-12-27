/**
 * The cat. It lives behind the table, belongs to nobody's side, and is interested in anything that wobbles.
 * Poses are plain numbers, so that scenes can tween them and a skipped scene ends in the same place.
 */
import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, Group, Mesh, MeshStandardMaterial, SphereGeometry, TubeGeometry, Vector2, Vector3, type Material, type Object3D } from 'three';
import { clamp, inOut, mix, type Scene } from '../kit/timeline';
import type { Form } from './shapes';

/** How much of it can be seen: nothing, ears, eyes, the whole face. */
export const RISE = { away: -2.35, ears: -1.06, eyes: -0.3, face: 0.72 };

export type CatPose = {
  /** Sideways, seen by the player, and height of the head. */
  x: number; y: number;
  /** Turning and nodding, radians; and the tilt of a head that has heard something. */
  yaw: number; nod: number; tilt: number;
  /** 0 shut .. 1 open. */
  open: number;
  /** 0 slit .. 1 black. */
  pupil: number;
  lookX: number; lookY: number;
  tail: number;
};

export class Cat {
  readonly group = new Group();
  readonly pose: CatPose = { x: 0, y: RISE.away, yaw: 0, nod: 0, tilt: 0, open: 1, pupil: 0.35, lookX: 0, lookY: 0, tail: 0 };
  /** The paw: world position of its sole, whether it is there, and where the leg comes from. */
  readonly paw = { at: new Vector3(), out: 0, yaw: 0, roll: 0 };
  private readonly head = new Group();
  private readonly arm: Mesh;
  private readonly tail: Mesh;
  /** The rest of the leg, from the wrist over the edge of the table to the shoulder. */
  private readonly leg: Mesh;
  private readonly u = { uLook: { value: new Vector2() }, uOpen: { value: 1 }, uPupil: { value: 0.35 }, uGlow: { value: 0 } };

  constructor(parent: Object3D, forms: Record<string, Form>, fur: Material) {
    const add = (name: string, to: Object3D) => { const m = new Mesh(forms[`x:${name}`]!.near, fur); m.receiveShadow = true; to.add(m); return m; };
    this.group.add(this.head);
    this.group.scale.setScalar(1.15);
    add('head', this.head);
    add('bib', this.group).position.y = -0.35;
    const eye = new SphereGeometry(0.205, 22, 16);
    const glass = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.12 });
    glass.onBeforeCompile = (p) => {
      Object.assign(p.uniforms, this.u);
      p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vE;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvE = position / .205;');
      p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vE; uniform vec2 uLook; uniform float uOpen, uPupil, uGlow;')
        .replace('#include <color_fragment>', `
          vec2 q = vE.xy - uLook * .42;
          float iris = length(q);
          vec3 amber = mix(vec3(.62, .33, .02), vec3(.80, .66, .10), smoothstep(.1, .62, iris));
          float slit = length(q * vec2(mix(7.5, 1.7, uPupil), mix(1.75, 1.6, uPupil)));
          diffuseColor.rgb = mix(vec3(.006), amber, smoothstep(.92, 1.04, slit));
          // Fibres, a dark ring, and the depth of a wet ball: it darkens towards the edge and under the lid.
          diffuseColor.rgb *= .86 + .22 * sin(atan(q.y, q.x) * 34. + iris * 9.) * smoothstep(.12, .5, iris) * smoothstep(1.04, 1.3, slit);
          diffuseColor.rgb *= 1. - smoothstep(.52, .74, iris) * .55;
          diffuseColor.rgb *= 1. - smoothstep(.70, .80, iris) * .93;
          diffuseColor.rgb *= mix(1., .32, smoothstep(.5, .95, length(vE.xy)));
          // Lids: the upper one does nearly all the work.
          float lid = mix(-.35, .86, uOpen), low = mix(-.36, -.82, uOpen);
          float curve = vE.x * vE.x * .22;
          diffuseColor.rgb *= 1. - .6 * smoothstep(lid - .42, lid, vE.y + curve);
          diffuseColor.rgb += vec3(.95) * (1. - smoothstep(.07, .13, length(vE.xy - vec2(-.2, .3))));
          float shut = max(smoothstep(lid - .03, lid, vE.y + curve), 1. - smoothstep(low, low + .03, vE.y - curve));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.20, .165, .13), vec3(.03, .022, .018), 1. - smoothstep(.0, .09, abs(vE.y + curve - lid))), shut);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(.1, .95, shut);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * mix(.35, 1., uGlow) * (1. - shut) + uGlow * vec3(.62, .80, .16) * smoothstep(.92, 1.04, slit) * (1. - smoothstep(.5, .78, iris)) * (1. - shut);');
    };
    for (const s of [-1, 1]) {
      const e = new Mesh(eye, glass);
      e.position.set(s * 0.365, 0.085, 0.665);
      e.rotation.y = s * 0.2;
      this.head.add(e);
    }
    this.arm = add('paw', parent);
    this.arm.castShadow = true;
    this.arm.visible = false;
    // The tail: somewhere behind, and with a mind of its own.
    const pts = [[0, -4.2, 0], [0.1, -2.2, 0], [0.25, -0.6, 0], [0.05, 0.6, 0.05], [-0.3, 1.5, 0.1], [-0.2, 2.15, 0.1], [0.12, 2.35, 0.1]].map(([x, y, z]) => new Vector3(x, y, z));
    const curve = new CatmullRomCurve3(pts), tube = new TubeGeometry(curve, 130, 0.2, 22);
    const n = tube.getAttribute('position').count, col = new Float32Array(n * 3), a = new Color('#8f8376'), b = new Color('#3a322b'), c = new Color();
    const uv = tube.getAttribute('uv');
    const p = tube.getAttribute('position'), v = new Vector3();
    for (let i = 0; i < n; i++) {
      const u = uv.getX(i), k = u < 0.955 ? 1 : Math.sqrt(Math.max(0, 1 - ((u - 0.955) / 0.045) ** 2));
      // The end is round.
      if (k < 1) { const m = curve.getPointAt(u); v.fromBufferAttribute(p, i).sub(m).multiplyScalar(k).add(m); p.setXYZ(i, v.x, v.y, v.z); const N = tube.getAttribute('normal'), q = (u - 0.955) / 0.045, t = curve.getTangentAt(u); N.setXYZ(i, N.getX(i) * k + t.x * q, N.getY(i) * k + t.y * q, N.getZ(i) * k + t.z * q); }
      c.copy(u > 0.93 || Math.sin(u * 62) > 0.35 ? b : a);
      col.set([Math.sqrt(c.r), Math.sqrt(c.g), Math.sqrt(c.b)], i * 3);
    }
    tube.setAttribute('color', new BufferAttribute(col, 3));
    this.tail = new Mesh(tube, fur);
    const RINGS = 26, SIDES = 10, legGeo = new BufferGeometry(), idx: number[] = [], tone: number[] = [];
    for (let i = 0; i < RINGS; i++) for (let j = 0; j < SIDES; j++) {
      const stripe = i < 2 ? new Color('#f1e9dc') : Math.sin(i * 1.25) > 0.35 ? b : a, k = (j + 1) % SIDES;
      tone.push(Math.sqrt(stripe.r), Math.sqrt(stripe.g), Math.sqrt(stripe.b));
      if (i) idx.push((i - 1) * SIDES + j, (i - 1) * SIDES + k, i * SIDES + j, i * SIDES + j, (i - 1) * SIDES + k, i * SIDES + k);
    }
    legGeo.setAttribute('position', new BufferAttribute(new Float32Array(RINGS * SIDES * 3), 3));
    legGeo.setAttribute('normal', new BufferAttribute(new Float32Array(RINGS * SIDES * 3), 3));
    legGeo.setAttribute('color', new BufferAttribute(new Float32Array(tone), 3));
    legGeo.setIndex(idx);
    this.leg = new Mesh(legGeo, fur);
    this.leg.frustumCulled = false;
    this.leg.castShadow = true;
    parent.add(this.group, this.tail, this.leg);
    this.update();
  }

  /** Puts the numbers into the scene. All positions are as the player sees them; the parent turns with the board. */
  update() {
    const { pose: p, head, group, paw, arm, tail, u } = this;
    group.visible = p.y > RISE.away + 0.05;
    group.position.set(p.x, p.y, -6.15);
    head.rotation.set(p.nod, p.yaw, p.tilt, 'YXZ');
    group.rotation.y = p.yaw * 0.25;
    u.uLook.value.set(p.lookX, p.lookY);
    u.uOpen.value = p.open;
    u.uPupil.value = p.pupil;
    arm.visible = paw.out > 0.01;
    arm.position.copy(paw.at);
    arm.rotation.set(paw.roll, paw.yaw, 0, 'YXZ');
    this.leg.visible = arm.visible;
    if (arm.visible) this.bend();
    tail.visible = p.tail > 0.01;
    tail.position.set(p.x - 1.9 * Math.max(-1, Math.min(1, p.x / 0.7)), mix(-3.2, -0.6, p.tail), -7.1);
  }
  private bend() {
    const { arm, leg, pose } = this, pos = leg.geometry.getAttribute('position'), nor = leg.geometry.getAttribute('normal');
    arm.updateMatrix();
    const wrist = new Vector3(0, 1.12, -0.92).applyMatrix4(arm.matrix), before = new Vector3(0, 0.6, -0.42).applyMatrix4(arm.matrix);
    const side = wrist.x >= pose.x ? 1 : -1, back = new Vector3(pose.x + side * 0.85, pose.y - 1.3, -6.0);
    const far = clamp((wrist.z + 5.2) / 6);
    const curve = new CatmullRomCurve3([before, wrist, new Vector3(mix(back.x, wrist.x, 0.45), Math.max(wrist.y + 0.25, 1.35) + far * 0.55, mix(-5.3, wrist.z, 0.42)), new Vector3(back.x, Math.max(0.75, back.y + 0.9), -5.55), back, new Vector3(back.x, back.y - 1.5, -6.1)], false, 'centripetal');
    const T = new Vector3(), P = new Vector3(), A = new Vector3(), B = new Vector3(), N = new Vector3(), n = pos.count / 10;
    for (let i = 0; i < n; i++) {
      const u = 0.02 + (i / (n - 1)) * 0.98;
      curve.getPoint(u, P); curve.getTangent(u, T);
      A.set(1, 0, 0).addScaledVector(T, -T.x).normalize(); B.crossVectors(T, A);
      const r = 0.355 + 0.13 * u;
      for (let j = 0; j < 10; j++) {
        const an = (j / 10) * Math.PI * 2;
        N.copy(A).multiplyScalar(Math.cos(an)).addScaledVector(B, Math.sin(an));
        pos.setXYZ(i * 10 + j, P.x + N.x * r, P.y + N.y * r, P.z + N.z * r);
        nor.setXYZ(i * 10 + j, N.x, N.y, N.z);
      }
    }
    pos.needsUpdate = nor.needsUpdate = true;
  }
  /** Cats' eyes in a dark kitchen: 1 = they shine by themselves. */
  set glow(v: number) { this.u.uGlow.value = v; }
  /** Sways by itself: called with a time that only ever runs while something else is being drawn. */
  sway(ms: number) { this.tail.rotation.set(Math.sin(ms * 0.0009) * 0.05, 0, Math.sin(ms * 0.0017) * 0.13); }

  /** How far it has come out of hiding with this many pieces left. It has all night. */
  static at(left: number): Pick<CatPose, 'x' | 'y' | 'tail'> {
    const x = Math.round(Math.sin(left * 2.4) * 24) / 10;
    return { x, y: left > 22 ? RISE.away : left > 13 ? RISE.ears : left > 6 ? RISE.eyes : RISE.eyes + 0.35, tail: left > 26 || left <= 22 ? (left > 26 ? 0 : 1) : 0.75 };
  }
  rest(left: number) {
    Object.assign(this.pose, { yaw: 0, nod: -0.2, tilt: 0, open: 1, pupil: 0.35, lookX: 0, lookY: -0.3 }, Cat.at(left));
    this.paw.out = 0;
    this.glow = 0;
    this.update();
  }
  /** Moves some of the numbers over time, from wherever they are when their turn comes. */
  go(s: Scene, t: number, dur: number, to: Partial<CatPose>, ease = inOut) {
    const from: Partial<CatPose> = {};
    let begun = false;
    s.tween(t, dur, (v) => {
      if (!begun) { begun = true; for (const k of Object.keys(to) as (keyof CatPose)[]) from[k] = this.pose[k]; }
      for (const k of Object.keys(to) as (keyof CatPose)[]) this.pose[k] = mix(from[k]!, to[k]!, v);
      this.update();
    }, ease);
  }
  /** Looks at a point on the table (player's view: x right, z towards the player). */
  watch(s: Scene, t: number, dur: number, x: number, z: number) {
    const dx = x - this.pose.x, dz = z + 6.15;
    this.go(s, t, dur, { yaw: clamp(Math.atan2(dx, dz) * 0.7, -0.7, 0.7), nod: clamp(0.12 - dz * 0.03, -0.25, 0.1), lookX: clamp(dx / 6, -0.6, 0.6), lookY: -0.45 });
  }
  /** Looks at us. */
  stare(s: Scene, t: number, dur: number) { this.go(s, t, dur, { yaw: -this.pose.x * 0.03, nod: -0.55, lookX: 0, lookY: 0.12, tilt: 0 }); }
  blink(s: Scene, t: number, slow = false) {
    const d = slow ? 420 : 90;
    this.go(s, t, d, { open: 0 });
    this.go(s, t + d + (slow ? 380 : 40), d * 1.3, { open: 1 });
  }
}
