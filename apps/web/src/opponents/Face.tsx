/**
 * Portraits, drawn like small colour prints: flat inks, one dark line, the colour a little off its line.
 * Everything lives in a 200 x 200 box; the medallion holds the shoulders and lets the ears out.
 */
import { useId, type CSSProperties, type ReactNode } from 'react';
import type { Mood, OpponentId } from './cast';
import './face.css';

const INK = '#2b2622';
const CREAM = '#f1e9d8';

type Pose = {
  /** How far the upper and lower lids close, 0-1. */
  lid: number;
  cheek: number;
  /** Brow angle: positive frowns, negative lifts the inner end. */
  brow: number;
  lift: number;
  /** One raised eyebrow. */
  quirk?: number;
  look: readonly [number, number];
  pupil: number;
  /** Ears (or feathers, feelers): degrees outwards. */
  ear: number;
  tilt: number;
  rise: number;
  mouth: 'rest' | 'aside' | 'oh' | 'smile' | 'grin' | 'down';
  wave?: boolean;
};

const POSES: Record<Mood, Pose> = {
  calm: { lid: 0.1, cheek: 0, brow: 2, lift: 0, look: [0, 0.1], pupil: 1, ear: 0, tilt: 0, rise: 0, mouth: 'rest' },
  thinking: { lid: 0.05, cheek: 0.12, brow: 6, lift: 1, quirk: 7, look: [0.7, -0.5], pupil: 0.95, ear: 7, tilt: -6, rise: 0, mouth: 'aside' },
  surprised: { lid: 0, cheek: 0, brow: -7, lift: 9, look: [0, 0], pupil: 0.82, ear: -9, tilt: 0, rise: -5, mouth: 'oh' },
  pleased: { lid: 0.04, cheek: 0.36, brow: -5, lift: 4, look: [0, 0], pupil: 1.05, ear: 4, tilt: 4, rise: -1, mouth: 'smile' },
  hurt: { lid: 0.14, cheek: 0.12, brow: -19, lift: 1, look: [-0.5, 0.65], pupil: 1.06, ear: 20, tilt: 5, rise: 5, mouth: 'down' },
  proud: { lid: 0.17, cheek: 0.26, brow: -4, lift: 5, look: [0, 0.3], pupil: 1, ear: -5, tilt: -4, rise: -7, mouth: 'grin' },
  farewell: { lid: 0.05, cheek: 0.34, brow: -10, lift: 3, look: [0, 0.2], pupil: 1.08, ear: 9, tilt: 7, rise: 2, mouth: 'smile', wave: true },
};

const move = (x: number, y: number): CSSProperties => ({ transform: `translate(${x}px, ${y}px)` });
const turn = (deg: number, x: number, y: number): CSSProperties => ({ transform: `rotate(${deg}deg)`, transformOrigin: `${x}px ${y}px` });
const line = { fill: 'none', stroke: INK, strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

type EyeProps = {
  id: string; pose: Pose; x: number; y: number; r: number;
  /** Colour of the lids. */
  skin: string;
  white?: string;
  /** Size of the pupil, as part of r. A bead eye is nearly all pupil. */
  pupil?: number;
  iris?: string;
  children?: ReactNode;
};

function Eye({ id, pose, x, y, r, skin, white = CREAM, pupil = 0.6, iris }: EyeProps) {
  const p = r * pupil * pose.pupil;
  const [gx, gy] = [pose.look[0] * (r - p * 0.75), pose.look[1] * (r - p * 0.75)];
  return (
    <g transform={`translate(${x} ${y})`}>
      <clipPath id={id}><circle r={r} /></clipPath>
      <g clipPath={`url(#${id})`}>
        <circle r={r} fill={white} />
        <g style={move(gx, gy)}>
          {iris && <circle r={p * 1.42} fill={iris} />}
          <circle r={p} fill={INK} />
          <circle cx={-p * 0.34} cy={-p * 0.38} r={p * 0.34} fill={CREAM} />
          <circle cx={p * 0.36} cy={p * 0.4} r={p * 0.15} fill={CREAM} />
        </g>
        <path d={`M${-r * 1.3} ${-r * 3.2}H${r * 1.3}V${-r}Q0 ${-r * 1.35} ${-r * 1.3} ${-r}Z`} fill={skin} stroke={INK} strokeWidth={3.5} style={move(0, pose.lid * r * 2 + (pose.lid ? r * 0.18 : -2))} />
        <path d={`M${-r * 1.3} ${r * 3}H${r * 1.3}V${r * 1.25}Q0 ${r * 0.72} ${-r * 1.3} ${r * 1.25}Z`} fill={skin} stroke={INK} strokeWidth={3} style={move(0, -pose.cheek * r * 1.6 + (pose.cheek ? 0 : 3))} />
        <path className="f-blink" d={`M${-r * 1.2} ${-r * 1.2}H${r * 1.2}V${r * 0.55}Q0 ${r * 0.95} ${-r * 1.2} ${r * 0.55}Z`} fill={skin} stroke={INK} strokeWidth={3.5} />
      </g>
      <circle r={r} {...line} strokeWidth={3.5} />
    </g>
  );
}

/** side: -1 for the eyebrow on the left of the picture, 1 for the right. */
function Brow({ pose, x, y, side, children }: { pose: Pose; x: number; y: number; side: 1 | -1; children: ReactNode }) {
  const up = pose.lift + (side === 1 ? (pose.quirk ?? 0) : 0);
  return (
    <g transform={`translate(${x} ${y})`}>
      <g style={{ transform: `translateY(${-up}px) rotate(${-side * pose.brow}deg)` }}>{children}</g>
    </g>
  );
}

/** Mouths of one width, centred on 0 0. */
const MOUTHS: Record<Pose['mouth'], string> = {
  rest: 'M-10 0Q0 6 10 0', aside: 'M-4 3Q6 5 12 -2', oh: 'M-5 3a5 6 0 1 0 10 0a5 6 0 1 0 -10 0Z',
  smile: 'M-15 -3Q0 15 15 -3', grin: 'M-14 0Q2 10 16 -6', down: 'M-9 6Q0 -2 9 6',
};
function Mouth({ pose, x, y, size = 1, fill = '#7d3b33' }: { pose: Pose; x: number; y: number; size?: number; fill?: string }) {
  return <path d={MOUTHS[pose.mouth]} transform={`translate(${x} ${y}) scale(${size})`} {...line} fill={pose.mouth === 'oh' ? fill : 'none'} strokeWidth={4 / size} />;
}

type Part = { pose: Pose; id: string };

function Semolina({ pose, id }: Part) {
  const fur = '#b79f86', pale = '#eadcc4', pink = '#d39a8a';
  const ear = (side: 1 | -1) => (
    <g style={turn(side * pose.ear, 100 + side * 34, 90)}>
      <g className={side === 1 ? 'f-twitch' : undefined} style={{ transformOrigin: `${100 + side * 34}px 90px` }}>
        <circle cx={100 + side * 52} cy={57} r={35} fill={fur} />
        <circle cx={100 + side * 53} cy={60} r={23} fill={pink} />
        <path d={`M${100 + side * 40} 72q${side * 6} -16 ${side * 20} -20`} {...line} strokeWidth={2.5} opacity={0.5} />
        <circle cx={100 + side * 50} cy={55} r={35} {...line} />
        {side === -1 && <path d="M22 42q10 -16 26 -17q-6 9 -12 11q0 7 -14 6Z" fill={CREAM} />}
      </g>
    </g>
  );
  return (
    <>
      <path d="M48 206q-2 -52 52 -54q54 2 52 54Z" fill="#7d8f93" />
      <path d="M50 206q-2 -54 50 -56q52 2 50 56M66 162l-3 40M136 162l3 40" {...line} />
      <g style={{ transform: `translateY(${pose.rise - 7}px) rotate(${pose.tilt}deg)`, transformOrigin: '100px 150px' }}>
        {ear(-1)}{ear(1)}
        <path d="M100 68c34 0 56 21 56 46c0 28 -30 48 -54 48c-26 0 -56 -20 -56 -48c0 -26 22 -46 54 -46Z" fill={fur} />
        <path d="M100 118c26 -4 38 6 34 18c-6 16 -20 25 -33 25c-14 0 -29 -8 -34 -25c-4 -12 8 -22 33 -18Z" fill={pale} />
        <path d="M100 66c33 0 54 21 54 46c0 28 -28 48 -54 48c-26 0 -54 -20 -54 -48c0 -26 21 -46 54 -46Z" {...line} />
        <path d="M94 67q-1 -13 -9 -16M101 66q2 -11 11 -14" {...line} />
        <Eye id={`${id}a`} pose={pose} x={75} y={107} r={15} skin={fur} white="#4a3d35" pupil={0.86} />
        <Eye id={`${id}b`} pose={pose} x={125} y={107} r={15} skin={fur} white="#4a3d35" pupil={0.86} />
        <Brow pose={pose} x={74} y={85} side={-1}><path d="M-8 1Q0 -4 8 0" {...line} /></Brow>
        <Brow pose={pose} x={126} y={85} side={1}><path d="M-8 0Q0 -4 8 1" {...line} /></Brow>
        <ellipse cx={60} cy={129} rx={8} ry={5} fill={pink} opacity={0.75} /><ellipse cx={140} cy={129} rx={8} ry={5} fill={pink} opacity={0.75} />
        <path d="M56 138L24 132M57 145L28 150M144 138L176 132M143 145L172 150" {...line} strokeWidth={2.2} opacity={0.7} />
        <path d="M96 146h8v8q-4 3 -8 0Z" fill={CREAM} stroke={INK} strokeWidth={2.2} />
        <Mouth pose={pose} x={100} y={143} size={0.95} />
        <path d="M91 126q9 -6 18 0q-2 10 -9 11q-7 -1 -9 -11Z" fill={pink} stroke={INK} strokeWidth={3.5} strokeLinejoin="round" />
      </g>
      {/* Her pawn. */}
      <g style={pose.wave ? turn(-8, 92, 196) : move(0, 0)}>
        <path d="M76 204q-1 -12 10 -16q4 -5 4 -10h20q0 5 4 10q11 4 10 16Z" fill="#efe6d1" stroke={INK} strokeWidth={4} strokeLinejoin="round" />
        <circle cx={100} cy={169} r={12} fill="#efe6d1" stroke={INK} strokeWidth={4} />
        <path d="M87 179h26" {...line} />
        <path d="M95 166q2 -5 7 -4" {...line} stroke={CREAM} strokeWidth={3} />
      </g>
      <ellipse cx={79} cy={183} rx={12} ry={8.5} fill={fur} stroke={INK} strokeWidth={4} transform="rotate(14 79 183)" />
      {pose.wave ? (
        <g>
          <path d="M140 196Q158 180 163 160" fill="none" stroke={INK} strokeWidth={22} strokeLinecap="round" />
          <path d="M140 196Q158 180 163 160" fill="none" stroke="#7d8f93" strokeWidth={14} strokeLinecap="round" />
          <path d="M153 154q-6 -14 3 -17q4 -1 5 6q1 -10 7 -9q6 0 4 10q5 -6 9 -2q4 6 -5 15q-10 9 -23 -3Z" fill={fur} stroke={INK} strokeWidth={4} strokeLinejoin="round" />
        </g>
      ) : <ellipse cx={121} cy={183} rx={12} ry={8.5} fill={fur} stroke={INK} strokeWidth={4} transform="rotate(-14 121 183)" />}
    </>
  );
}

function Hortense({ pose, id }: Part) {
  const white = '#f4eee0', shade = '#cfc8b6', orange = '#cb7440';
  const open = { rest: 0, aside: 2, oh: 17, smile: 9, grin: 5, down: 1 }[pose.mouth];
  // A frown is her resting face.
  const p: Pose = { ...pose, brow: pose.brow + 12 };
  return (
    <>
      <path d="M84 206C84 176 96 158 118 150C150 140 186 160 190 206Z" fill={white} />
      <path d="M150 166q24 8 30 40M136 176q18 8 22 28" {...line} strokeWidth={3} opacity={0.55} />
      <path d="M82 206C82 176 94 158 116 150C150 140 184 160 188 206" {...line} />
      <g style={{ transform: `translateY(${pose.rise}px) rotate(${pose.tilt * 1.3}deg)`, transformOrigin: '116px 160px' }}>
        <path d="M98 172C92 140 104 116 98 96C74 92 62 74 70 54C78 32 112 26 130 46C148 68 140 100 144 124C146 142 150 156 146 172Z" fill={white} />
        <path d="M124 60C140 84 130 112 134 134C136 148 138 160 136 172H146C150 154 146 142 144 124C140 100 148 68 130 46Z" fill={shade} />
        {/* Feathers that rise with her temper. */}
        <g style={turn(-pose.ear * 1.2, 112, 40)}>
          <g className="f-twitch" style={{ transformOrigin: '112px 40px' }}>
            <path d="M100 37q0 -18 -10 -24q18 2 20 20q6 -14 18 -14q-10 8 -10 22Z" fill={white} stroke={INK} strokeWidth={4} strokeLinejoin="round" />
          </g>
        </g>
        <path d="M96 170C90 140 102 116 97 95M68 60C76 32 110 26 128 46C146 68 138 100 142 124C144 142 148 156 144 170" {...line} />
        <path d="M128 78l9 4M130 94l9 3M130 110l9 2M106 124l9 5M108 138l9 4" {...line} strokeWidth={3} opacity={0.5} />
        <g style={turn(-open, 76, 80)}>
          <path d="M80 80C62 80 44 86 28 92C36 102 62 102 90 95Z" fill="#a8552f" stroke={INK} strokeWidth={4} strokeLinejoin="round" />
        </g>
        <path d="M72 56C52 62 34 74 22 88C42 90 66 90 92 90C98 78 90 58 72 56Z" fill={orange} stroke={INK} strokeWidth={4} strokeLinejoin="round" />
        <path d="M52 74l7 -3" {...line} />
        <path d="M83 88q10 1 14 -5" {...line} strokeWidth={3} />
        <Eye id={`${id}a`} pose={p} x={101} y={63} r={14} skin={shade} iris={orange} white={CREAM} pupil={0.52} />
        <Brow pose={{ ...p, quirk: 0 }} x={99} y={45} side={1}><path d="M-15 1Q-2 -5 14 -3" {...line} strokeWidth={6} /></Brow>
      </g>
      {/* The kitchen cloth. She has not given it back. */}
      <path d="M84 152q32 16 72 -4q8 10 4 22q-40 18 -80 4q-4 -12 4 -22Z" fill="#6d8794" />
      <path d="M100 158l-2 20M118 161l0 20M136 158l4 20M83 164q36 14 78 -4" stroke={CREAM} strokeWidth={5} fill="none" />
      <path d="M82 150q32 16 72 -4q8 10 4 22q-40 18 -80 4q-4 -12 4 -22Z" {...line} />
      <path d="M146 166l20 26l-22 6l-10 -26Z" fill="#6d8794" stroke={INK} strokeWidth={4} strokeLinejoin="round" />
      <g style={pose.wave ? turn(0, 70, 220) : { transform: 'translateY(110px) rotate(30deg)', transformOrigin: '70px 220px' }}>
        <path d="M92 214C60 204 34 176 24 128C36 132 42 140 46 148C46 138 48 130 52 122C62 132 66 142 68 152C72 146 76 142 82 140C92 160 98 184 100 214Z" fill={white} stroke={INK} strokeWidth={4} strokeLinejoin="round" />
        <path d="M46 148q6 22 20 36M68 152q2 16 10 28" {...line} strokeWidth={3} opacity={0.5} />
      </g>
    </>
  );
}

function Undercroft({ pose, id }: Part) {
  const black = '#3a3532', white = '#efe8d9', coat = '#6f675c';
  const ear = (s: 1 | -1) => (
    <g style={turn(s * pose.ear, 100 + s * 38, 66)}>
      <g className={s === -1 ? 'f-twitch' : undefined} style={{ transformOrigin: `${100 + s * 38}px 66px` }}>
        <path d={`M${100 + s * 26} 60C${100 + s * 28} 34 ${100 + s * 62} 30 ${100 + s * 62} 54C${100 + s * 62} 68 ${100 + s * 52} 78 ${100 + s * 46} 80Z`} fill={black} stroke={INK} strokeWidth={4} strokeLinejoin="round" />
        <path d={`M${100 + s * 38} 41Q${100 + s * 54} 36 ${100 + s * 57} 50`} fill="none" stroke={white} strokeWidth={6} strokeLinecap="round" />
      </g>
    </g>
  );
  const brow = <path d="M-13 5Q-13 -5 -3 -6Q9 -7 14 0Q6 1 4 4Q0 1 -4 5Q-8 2 -13 5Z" fill={white} stroke={INK} strokeWidth={3} strokeLinejoin="round" />;
  return (
    <>
      <path d="M14 206C16 168 48 148 100 148C152 148 184 168 186 206Z" fill={coat} />
      <path d="M14 206C16 168 48 148 100 148C152 148 184 168 186 206" {...line} />
      <path d="M36 176l5 -7M48 182l5 -7M34 190l5 -7M160 172l5 7M150 180l5 7M164 188l4 7" {...line} strokeWidth={2.6} opacity={0.5} />
      <g style={{ transform: `translateY(${pose.rise * 0.7 - 9}px) rotate(${pose.tilt * 0.7}deg)`, transformOrigin: '100px 160px' }}>
        {ear(-1)}{ear(1)}
        <path d="M100 42C136 42 162 72 164 106C165 126 146 138 132 146C122 160 112 166 100 166C88 166 78 160 68 146C54 138 35 126 36 106C38 72 64 42 100 42Z" fill={white} />
        <path d="M60 58C76 54 88 74 91 100C93 118 92 134 84 146C72 142 58 122 54 104C51 88 52 70 60 58Z" fill={black} />
        <path d="M140 58C124 54 112 74 109 100C107 118 108 134 116 146C128 142 142 122 146 104C149 88 148 70 140 58Z" fill={black} />
        <path d="M44 112l8 5M44 122l10 4M156 112l-8 5M156 122l-10 4" {...line} strokeWidth={2.6} opacity={0.5} />
        <path d="M100 42C136 42 162 72 164 106C165 126 146 138 132 146C122 160 112 166 100 166C88 166 78 160 68 146C54 138 35 126 36 106C38 72 64 42 100 42Z" {...line} />
        <Eye id={`${id}a`} pose={pose} x={72} y={102} r={13} skin="#57504b" pupil={0.62} />
        <Eye id={`${id}b`} pose={pose} x={128} y={102} r={13} skin="#57504b" pupil={0.62} />
        <Brow pose={pose} x={71} y={82} side={-1}><g transform="scale(-1 1)">{brow}</g></Brow>
        <Brow pose={pose} x={129} y={82} side={1}>{brow}</Brow>
        <Mouth pose={pose} x={100} y={154} size={0.9} />
        <path d="M82 131C82 121 118 121 118 131C118 142 108 148 100 148C92 148 82 142 82 131Z" fill={INK} />
        <path d="M90 129q6 -4 12 -2" stroke={white} strokeWidth={3.5} fill="none" strokeLinecap="round" />
      </g>
      {/* A muffler knitted by somebody patient. */}
      <g transform="translate(0 -11)">
        <path d="M46 162C70 184 130 184 154 162C164 170 166 180 160 188C124 208 76 208 40 188C34 180 36 170 46 162Z" fill="#a65f49" stroke={INK} strokeWidth={4} strokeLinejoin="round" />
        <path d="M56 173l-6 14M72 180l-4 15M90 183l-1 16M110 183l1 16M128 180l4 15M144 173l6 14" {...line} strokeWidth={2.6} opacity={0.6} />
      </g>
      <g style={{ transform: pose.wave ? 'translate(-4px, -22px) scale(1.15)' : 'translateY(90px)', transformOrigin: '160px 200px' }}>
        <path d="M146 206C142 186 140 168 144 156C148 146 154 150 156 156C158 146 166 144 168 154C172 146 180 150 178 160C180 176 178 192 174 206Z" fill={black} stroke={INK} strokeWidth={4} strokeLinejoin="round" />
        <path d="M151 176q9 -8 18 0q-1 11 -9 11q-8 0 -9 -11Z" fill="#8d7d70" />
      </g>
    </>
  );
}

/** A moth's feeler: a stem that arches out and droops, with a comb on both sides. x runs outwards from the middle. */
const PLUME = (() => {
  const at = (t: number, [a, b, c, d]: readonly number[]) => a! * (1 - t) ** 3 + 3 * b! * t * (1 - t) ** 2 + 3 * c! * t * t * (1 - t) + d! * t ** 3;
  const xs = [10, 20, 42, 88], ys = [78, 30, 8, 30];
  const point = (t: number, off: number): [number, number] => {
    const [dx, dy] = [at(t + 0.01, xs) - at(t - 0.01, xs), at(t + 0.01, ys) - at(t - 0.01, ys)];
    const n = Math.hypot(dx, dy);
    // Teeth lean towards the tip.
    const lean = Math.abs(off) * 0.55;
    return [at(t, xs) + (dy / n) * off + (dx / n) * lean, at(t, ys) - (dx / n) * off + (dy / n) * lean];
  };
  const teeth = Array.from({ length: 11 }, (_, i) => {
    const t = 0.36 + i * 0.057;
    const reach = 15 * Math.sin(Math.PI * Math.min(1, 0.2 + i * 0.075)) + 1;
    return [point(t, reach), point(t, 0), point(t, -reach), point(t + 0.03, reach * 0.62), point(t + 0.03, -reach * 0.62)] as const;
  });
  return { stem: Array.from({ length: 15 }, (_, i) => point(i / 14, 0)), teeth };
})();

function Tallow({ pose, id }: Part) {
  const dust = '#d9c7a6', wing = '#a88763', dark = '#6d5646', fur = '#eee3cc';
  const s2 = (s: 1 | -1) => (x: number) => 100 + s * x;
  const antenna = (s: 1 | -1) => {
    const x = s2(s);
    const path = (points: readonly (readonly [number, number])[]) => `M${points.map(([a, b]) => `${x(a).toFixed(1)} ${b.toFixed(1)}`).join('L')}`;
    const outline = `${path([PLUME.stem[4]!, ...PLUME.teeth.flatMap((t) => [t[0], t[3]]), PLUME.stem.at(-1)!, ...PLUME.teeth.flatMap((t) => [t[2], t[4]]).reverse()])}Z`;
    return (
      <g style={turn(s * pose.ear * 0.9, x(14), 76)}>
        <g className={s === 1 ? 'f-twitch' : undefined} style={{ transformOrigin: `${x(14)}px 76px` }}>
          <path d={outline} fill={dust} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
          <path d={outline} fill={dust} />
          <path d={PLUME.teeth.map((t) => path(t.slice(0, 3))).join('')} fill="none" stroke={dark} strokeWidth={2} />
          <path d={path(PLUME.stem)} {...line} strokeWidth={4} />
        </g>
      </g>
    );
  };
  const wings = (s: 1 | -1) => {
    const x = s2(s);
    return (
      <g style={turn(-s * (pose.ear * 0.25 + (pose.wave && s === 1 ? 16 : 0) - pose.rise * 0.6), x(24), 150)}>
        <path d={`M${x(20)} 128C${x(40)} 92 ${x(72)} 74 ${x(104)} 72C${x(106)} 128 ${x(96)} 176 ${x(70)} 208H${x(20)}Z`} fill={wing} />
        <path d={`M${x(94)} 74C${x(98)} 128 ${x(86)} 176 ${x(58)} 208H${x(74)}C${x(98)} 176 ${x(108)} 128 ${x(104)} 72Z`} fill={dark} />
        <path d={`M${x(62)} 104Q${x(84)} 96 ${x(84)} 118Q${x(82)} 136 ${x(66)} 128Q${x(56)} 114 ${x(62)} 104Z`} fill={dark} />
        <path d={`M${x(68)} 109Q${x(78)} 105 ${x(78)} 116Q${x(76)} 126 ${x(69)} 122Q${x(64)} 114 ${x(68)} 109Z`} fill={fur} />
        <path d={`M${x(58)} 148L${x(84)} 140M${x(56)} 160L${x(82)} 152M${x(54)} 172L${x(76)} 165`} stroke={fur} strokeWidth={4} strokeLinecap="round" />
        <path d={`M${x(20)} 126C${x(40)} 90 ${x(72)} 72 ${x(104)} 70C${x(106)} 128 ${x(96)} 176 ${x(70)} 208`} {...line} />
      </g>
    );
  };
  return (
    <>
      <clipPath id={`${id}w`}><path d={DISC} /></clipPath>
      <g clipPath={`url(#${id}w)`}>{wings(-1)}{wings(1)}</g>
      <path d="M66 206C62 180 70 160 100 158C130 160 138 180 134 206Z" fill={dust} stroke={INK} strokeWidth={4} />
      
      <g style={{ transform: `translateY(${pose.rise}px) rotate(${pose.tilt}deg)`, transformOrigin: '100px 150px' }}>
        {antenna(-1)}{antenna(1)}
        <path d="M54 150q-10 -10 -2 -20q-6 -12 6 -18h84q12 6 6 18q8 10 -2 20q0 12 -14 12q-4 12 -18 8q-8 10 -14 2q-6 8 -14 -2q-14 4 -18 -8q-14 0 -14 -12Z" fill={fur} stroke={INK} strokeWidth={4} strokeLinejoin="round" />
        <path d="M66 146l5 8M80 154l3 8M100 156v8M120 154l-3 8M134 146l-5 8" {...line} strokeWidth={2.6} opacity={0.5} />
        <path d="M100 66C126 66 144 84 144 107C144 130 124 146 100 146C76 146 56 130 56 107C56 84 74 66 100 66Z" fill={dust} />
        <path d="M100 124C112 124 122 130 122 136C116 143 108 145 100 145C92 145 84 143 78 136C78 130 88 124 100 124Z" fill={fur} />
        <path d="M100 64C126 64 144 84 144 107C144 130 124 146 100 146C76 146 56 130 56 107C56 84 74 64 100 64Z" {...line} />
        <path d="M93 65l3 9M101 64l0 9M109 65l-3 9" {...line} strokeWidth={3} />
        <Eye id={`${id}a`} pose={pose} x={78} y={105} r={18} skin={dust} white="#8a6a45" pupil={0.72} />
        <Eye id={`${id}b`} pose={pose} x={122} y={105} r={18} skin={dust} white="#8a6a45" pupil={0.72} />
        <Brow pose={pose} x={77} y={81} side={-1}><path d="M-8 1Q0 -3 8 0" {...line} /></Brow>
        <Brow pose={pose} x={123} y={81} side={1}><path d="M-8 0Q0 -3 8 1" {...line} /></Brow>
        <Mouth pose={pose} x={100} y={133} size={0.7} />
        <path d="M100 121v4" {...line} strokeWidth={3} />
      </g>
      {/* A candle end, saved for later. */}
      <path d="M88 206V166q12 -5 24 0V206Z" fill={CREAM} stroke={INK} strokeWidth={4} strokeLinejoin="round" />
      <path d="M100 164q-1 -5 2 -8M89 172q4 10 8 0" {...line} strokeWidth={3} />
      <ellipse cx={84} cy={180} rx={10} ry={6.5} fill={dark} stroke={INK} strokeWidth={3.5} transform="rotate(16 84 180)" />
      <ellipse cx={116} cy={180} rx={10} ry={6.5} fill={dark} stroke={INK} strokeWidth={3.5} transform="rotate(-16 116 180)" />
    </>
  );
}

function Inch({ pose, id }: Part) {
  const skin = '#c9b48d', pale = '#e3d5b5', shell = '#8f9a88';
  const stalk = (s: 1 | -1, x: number, y: number) => {
    const lean = s * pose.ear * 0.8 + (pose.wave && s === 1 ? 14 : 0);
    const drop = pose.ear > 15 ? 14 : pose.mouth === 'oh' ? -8 : 0;
    const foot = s === -1 ? 62 : 84;
    return (
      <g style={turn(lean, foot, 118)}>
        <g className={s === 1 ? 'f-twitch' : undefined} style={{ transformOrigin: `${foot}px 118px` }}>
          <g style={move(0, drop)}>
            <path d={`M${foot} 126Q${foot + s * 4} 92 ${x} ${y + 12}`} fill="none" stroke={INK} strokeWidth={17} strokeLinecap="round" />
            <path d={`M${foot} 126Q${foot + s * 4} 92 ${x} ${y + 12}`} fill="none" stroke={skin} strokeWidth={9.5} strokeLinecap="round" />
            <Eye id={`${id}${s}`} pose={pose} x={x} y={y} r={18} skin={skin} pupil={0.56} />
            <Brow pose={{ ...pose, lift: pose.lift * 0.3, quirk: 3 }} x={x} y={y - 24} side={s}><path d="M-9 1Q0 -4 9 1" {...line} strokeWidth={4.5} /></Brow>
          </g>
        </g>
      </g>
    );
  };
  return (
    <>
      <g style={{ transform: `translateY(${pose.rise * 0.4}px) rotate(${pose.tilt * 0.3}deg)`, transformOrigin: '130px 180px' }}>
        <path d="M132 64C168 62 190 92 188 126C186 160 164 182 130 182C98 182 78 158 80 126C82 90 104 66 132 64Z" fill={shell} />
        <path d="M150 70C176 84 184 112 178 138C172 164 152 178 128 180C164 184 186 160 188 126C189 98 176 76 150 70Z" fill="#6f7a6b" />
        {/* The spiral is one stroke of the painter's brush. */}
        <path d="M84 150C96 178 146 180 160 146C172 112 146 90 124 98C102 106 104 138 124 140C140 141 146 124 136 118C130 115 125 119 126 124C120 118 128 106 140 110C156 117 152 148 126 149C96 150 90 106 118 90C148 76 184 106 169 150C152 188 100 186 84 150Z" fill={INK} />
        <path d="M130 62C168 60 188 90 186 124" {...line} strokeWidth={5} />
        <path d="M186 124C184 158 164 180 130 180" {...line} />
        <rect x={155} y={150} width={14} height={14} rx={2} fill="#a8432f" transform="rotate(-8 162 157)" /><path d="M159 156l6 -1M160 160l6 -1" stroke={CREAM} strokeWidth={2} />
      </g>
      <path d="M30 206C28 190 34 178 44 170C38 150 40 120 72 116C104 114 112 142 104 160C120 178 160 172 190 192L186 206Z" fill={skin} />
      <path d="M44 172C52 186 70 190 84 184C74 196 60 200 40 206H30C28 190 34 178 44 172Z" fill={pale} />
      <path d="M96 176C122 184 160 178 192 194" {...line} strokeWidth={3} opacity={0.5} />
      <g style={{ transform: `translateY(${pose.rise}px) rotate(${pose.tilt}deg)`, transformOrigin: '74px 170px' }}>
        {stalk(-1, 44, 54)}{stalk(1, 104, 48)}
        <path d="M74 112C100 112 112 130 108 150C104 170 90 178 73 178C54 178 40 168 38 148C37 128 50 112 74 112Z" fill={skin} />
        <path d="M46 160C58 170 88 170 101 158C98 172 88 178 73 178C58 178 50 172 46 160Z" fill={pale} />
        <path d="M74 112C100 112 112 130 108 150C104 170 90 178 73 178C54 178 40 168 38 148C37 128 50 112 74 112Z" {...line} />
        <ellipse cx={51} cy={146} rx={7} ry={4.5} fill="#c08a72" opacity={0.7} /><ellipse cx={95} cy={146} rx={7} ry={4.5} fill="#c08a72" opacity={0.7} />
        <Mouth pose={pose} x={73} y={146} size={0.95} />
      </g>
      <path d="M36 174C28 184 28 196 30 206" {...line} />
      <path d="M106 168C124 180 160 174 190 194" {...line} />
    </>
  );
}

const PORTRAITS: Record<OpponentId, { Part(part: Part): ReactNode; back: string; mark: string; blink: string; twitch: string }> = {
  semolina: { Part: Semolina, back: '#c6cdc4', mark: '#aab7b1', blink: '4.7s', twitch: '7s' },
  hortense: { Part: Hortense, back: '#d9bd82', mark: '#c7a768', blink: '6.3s', twitch: '9s' },
  undercroft: { Part: Undercroft, back: '#a3aa8b', mark: '#8d9576', blink: '7.4s', twitch: '13s' },
  tallow: { Part: Tallow, back: '#77727e', mark: '#e6cf95', blink: '5.6s', twitch: '8s' },
  inch: { Part: Inch, back: '#e0d8c5', mark: '#c9c0aa', blink: '8.2s', twitch: '11s' },
};

const DISC = 'M100 12C152 10 190 48 190 101C191 152 152 191 101 191C49 192 10 153 10 101C9 49 48 13 100 12Z';

type Props = {
  id: OpponentId;
  mood?: Mood;
  /** Describe it when the name is not next to it; without a title it is decoration. */
  title?: string;
  className?: string;
  size?: number;
};

export function Face({ id, mood = 'calm', title, className, size }: Props) {
  const key = useId().replace(/\W/g, '');
  const { Part, back, mark, blink, twitch } = PORTRAITS[id];
  return (
    <svg
      className={`face${className ? ` ${className}` : ''}`} viewBox="0 0 200 200" data-face={id} data-mood={mood}
      {...(title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true })}
      style={{ '--blink': blink, '--twitch': twitch, '--late': `${-id.length * 0.7}s`, ...(size && { width: size, height: size }) } as CSSProperties}
    >
      {/* Shoulders end at the medallion; ears, feelers and beaks do not. */}
      <clipPath id={`${key}m`}><path d="M-30 -40H230V101H190C191 152 152 191 101 191C49 192 10 153 10 101H-30Z" /></clipPath>
      <path d={DISC} fill={back} />
      {id === 'tallow'
        ? <circle cx={100} cy={82} r={58} fill={mark} />
        : <path d="M26 128h148M22 140h156M28 152h144M34 164h132" stroke={mark} strokeWidth={3} strokeLinecap="round" />}
      <g clipPath={`url(#${key}m)`}><Part pose={POSES[mood]} id={key} /></g>
      <path d="M190 101C191 152 152 191 101 191C49 192 10 153 10 101" {...line} strokeWidth={4.5} />
    </svg>
  );
}
