/** Shared three.js plumbing: renderer, a camera that frames the board inside the interface, and picking. */
import type { Square } from '@chess/core';
import {
  ACESFilmicToneMapping, PCFShadowMap, PerspectiveCamera, Plane, Raycaster, Scene as Scene3, SRGBColorSpace,
  Vector2, Vector3, WebGLRenderer,
} from 'three';
import type { Host } from '../types';

/** One square is one unit; the board is centred on the origin, a1 at (-3.5, 0, 3.5), +y up. */
export const at = (square: Square, y = 0) =>
  new Vector3('abcdefgh'.indexOf(square[0]!) - 3.5, y, 4.5 - Number(square[1]));
export const squareFrom = (x: number, z: number): Square | null => {
  const file = Math.floor(x + 4);
  const rank = Math.floor(4 - z);
  return file >= 0 && file < 8 && rank >= 0 && rank < 8 ? (`${'abcdefgh'[file]}${rank + 1}` as Square) : null;
};

export type View = { target: Vector3; yaw: number; pitch: number; distance: number; fov: number; roll: number };
export type Framing = {
  /** Camera height angle in degrees (90 = straight down) for wide and for tall screens. */
  pitch: { wide: number; tall: number };
  fov: number;
  /** Half size of what must be visible: 4 = exactly the squares. */
  half: number;
  /** Height of the tallest piece, so the far row is not cut off. */
  height: number;
  /** Half width that must be visible when there is room to the sides; `half` if left out. */
  broad?: number;
  /** Shift the lens, not the camera, to the middle of the free area: the board does not lean beside a panel and turns around its own middle. */
  shift?: boolean;
  /** Scenery behind the far edge that must also stay in view: its height, for wide and for tall screens. */
  scenery?: { wide: number; tall: number };
};

export class Stage3D {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene3();
  readonly camera = new PerspectiveCamera(30, 1, 0.5, 200);
  /** What the camera shows now. Tween these for shots, then return to home(). */
  view: View;
  /** Added after `view`, for impacts; keep it small and always let it decay to 0. */
  readonly kick = new Vector3();
  width = 1;
  private broad = false;
  height = 1;
  private readonly ray = new Raycaster();

  constructor(private readonly host: Host, readonly framing: Framing) {
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
    host.root.append(this.renderer.domElement);
    this.view = { target: new Vector3(), yaw: 0, pitch: framing.pitch.wide, distance: 20, fov: framing.fov, roll: 0 };
  }

  resize(width: number, height: number, dpr: number) {
    this.width = width;
    this.height = height;
    const limit = [1, 1.75, 2.5][this.host.quality()]!;
    this.renderer.setPixelRatio(Math.min(dpr, limit));
    this.renderer.setSize(width, height, false);
    this.view = this.home();
  }

  /** The steady playing view: the closest one in which the whole board is inside the free area. */
  home(): View {
    const { framing } = this;
    const inset = this.host.insets();
    const w = Math.max(80, this.width - inset.left - inset.right);
    const h = Math.max(80, this.height - inset.top - inset.bottom);
    this.broad = w > h * 1.15;
    const tall = Math.min(1, Math.max(0, (1.25 - w / h) / 0.6));
    const view: View = {
      target: new Vector3(), yaw: this.host.flipped() ? 180 : 0, roll: 0, distance: 20, fov: framing.fov,
      pitch: framing.pitch.wide + (framing.pitch.tall - framing.pitch.wide) * tall,
    };
    let lo = 6;
    let hi = 90;
    for (let i = 0; i < 18; i++) {
      view.distance = (lo + hi) / 2;
      const b = this.bounds(view);
      // Room for the horizontal and vertical extent; the centre is corrected below.
      if ((b.right - b.left) * this.width <= w * 2 && (b.top - b.bottom) * this.height <= h * 2) hi = view.distance;
      else lo = view.distance;
    }
    view.distance = hi;
    // Slide the target over the table until the board sits in the middle of the free area.
    const wantX = ((inset.left + w / 2) / this.width) * 2 - 1;
    const wantY = 1 - ((inset.top + h / 2) / this.height) * 2;
    for (let i = 0; i < 6; i++) {
      const b = this.bounds(view);
      const half = Math.tan((view.fov * Math.PI) / 360) * view.distance;
      const flip = view.yaw ? -1 : 1;
      view.target.x += ((b.left + b.right) / 2 - wantX) * half * (this.width / this.height) * flip;
      view.target.z -= (((b.top + b.bottom) / 2 - wantY) * half * flip) / Math.sin((view.pitch * Math.PI) / 180);
    }
    return view;
  }

  private bounds(view: View) {
    this.aim(view);
    const { half, height } = this.framing, wide = this.framing.broad && this.broad ? this.framing.broad : half;
    const v = new Vector3();
    const out = { left: 9, right: -9, top: -9, bottom: 9 };
    const { scenery } = this.framing;
    if (scenery) {
      const far = view.yaw ? half : -half;
      const tall = this.width < this.height;
      out.top = v.set(0, tall ? scenery.tall : scenery.wide, far).project(this.camera).y;
    }
    for (const x of [-wide, wide]) for (const z of [-half, half]) for (const y of [0, height]) {
      // Pieces stand inside their squares, half a square from the edge.
      v.set(y ? Math.sign(x) * half * 0.93 : x, y, y ? z * 0.93 : z).project(this.camera);
      out.left = Math.min(out.left, v.x);
      out.right = Math.max(out.right, v.x);
      out.top = Math.max(out.top, v.y);
      out.bottom = Math.min(out.bottom, v.y);
    }
    return out;
  }

  /** Points the camera. Called by render(); call it yourself only before projecting. */
  aim(view: View = this.view) {
    const yaw = (view.yaw * Math.PI) / 180;
    const pitch = (view.pitch * Math.PI) / 180;
    const c = this.camera;
    c.fov = view.fov;
    c.aspect = this.width / this.height;
    if (this.framing.shift) {
      const i = this.host.insets();
      c.setViewOffset(this.width, this.height, (i.right - i.left) / 2, (i.bottom - i.top) / 2, this.width, this.height);
    }
    c.near = Math.max(0.1, view.distance * 0.08);
    c.far = view.distance + 120;
    c.updateProjectionMatrix();
    c.up.set(0, 1, 0);
    if (view.pitch > 89) c.up.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    c.position.set(
      view.target.x + Math.sin(yaw) * Math.cos(pitch) * view.distance,
      view.target.y + Math.sin(pitch) * view.distance,
      view.target.z + Math.cos(yaw) * Math.cos(pitch) * view.distance,
    );
    c.lookAt(view.target);
    c.position.add(this.kick);
    if (view.roll) c.rotateZ((view.roll * Math.PI) / 180);
    c.updateMatrixWorld(true);
  }

  render() {
    this.aim();
    this.renderer.render(this.scene, this.camera);
  }

  /** The point on a horizontal plane under a CSS pixel. */
  ground(x: number, y: number, height = 0): Vector3 | null {
    this.cast(x, y);
    return this.ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -height), new Vector3());
  }
  cast(x: number, y: number): Raycaster {
    this.aim();
    this.ray.setFromCamera(new Vector2((x / this.width) * 2 - 1, 1 - (y / this.height) * 2), this.camera);
    return this.ray;
  }
  screen(point: Vector3): { x: number; y: number } {
    this.aim();
    const p = point.clone().project(this.camera);
    return { x: ((p.x + 1) / 2) * this.width, y: ((1 - p.y) / 2) * this.height };
  }
  project(square: Square) {
    const c = this.screen(at(square));
    const l = this.screen(at(square).add(new Vector3(-0.5, 0, 0)));
    const r = this.screen(at(square).add(new Vector3(0.5, 0, 0)));
    return { ...c, size: Math.hypot(r.x - l.x, r.y - l.y) };
  }

  dispose() {
    this.scene.traverse((o: any) => {
      o.geometry?.dispose();
      for (const m of [o.material].flat()) {
        if (!m) continue;
        for (const v of Object.values(m)) (v as any)?.isTexture && (v as any).dispose();
        m.dispose();
      }
    });
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}

export const mixView = (a: View, b: View, u: number): View => ({
  target: a.target.clone().lerp(b.target, u),
  yaw: a.yaw + (((b.yaw - a.yaw + 540) % 360) - 180) * u,
  pitch: a.pitch + (b.pitch - a.pitch) * u,
  distance: a.distance + (b.distance - a.distance) * u,
  fov: a.fov + (b.fov - a.fov) * u,
  roll: a.roll + (b.roll - a.roll) * u,
});
