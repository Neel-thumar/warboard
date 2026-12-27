import type { BattlefieldId } from '@chess/core';
import type { ReactNode } from 'react';
import type { BackdropProps } from '../contract';

// Skylines on a 1600x600 grid, anchored to the bottom of the screen and cropped at the sides.

const land = (points: string, fill: string, opacity = 1) => <path d={`M0 600V${points}V600Z`} fill={fill} opacity={opacity} />;

/** A row of pines; sizes vary by a fixed pattern so every render matches. */
function pines(from: number, to: number, base: number, size: number, step: number): string {
  let d = '';
  for (let x = from, i = 0; x < to; x += step, i++) {
    const h = size * (0.65 + ((i * 7) % 5) * 0.12);
    const w = h * 0.24;
    const y = base + ((i * 3) % 4) * 6;
    d += `M${x} ${y - h}l${w * 0.6} ${h * 0.34}h${-w * 0.25}l${w * 0.65} ${h * 0.34}h${-w * 0.3}l${w * 0.7} ${h * 0.32}h${-w * 2.8}l${w * 0.7} ${-h * 0.32}h${-w * 0.3}l${w * 0.65} ${-h * 0.34}h${-w * 0.25}Z`;
  }
  return d;
}

/** A crenellated tower standing on y. */
const tower = (x: number, y: number, w: number, h: number) => {
  const u = w / 5;
  return `M${x} ${y}v${-h}h${u}v${u}h${u}v${-u}h${u}v${u}h${u}v${-u}h${u}v${h}Z`;
};

const SCENES: Record<BattlefieldId, ReactNode> = {
  dawn: (
    <>
      <circle cx="330" cy="330" r="190" fill="url(#bd-sun)" />
      <circle cx="330" cy="330" r="46" fill="#ffe2ae" opacity=".8" />
      {land('380L130 320L250 372L420 290L560 385L760 345L900 392L1080 300L1210 360L1380 270L1600 370', '#8d5a70', 0.55)}
      {land('440L180 390L330 448L520 420L700 470L960 430L1150 465L1340 380L1470 420L1600 400', '#5a3a58', 0.85)}
      <path d={tower(1322, 395, 30, 62) + tower(1356, 388, 46, 90) + tower(1406, 392, 30, 54) + 'M1377 300V262h4l28 9-28 9v20Z'} fill="#46294a" />
      {land('520L220 488L480 530L800 505L1100 540L1380 495L1600 515', '#2c1b33')}
    </>
  ),
  storm: (
    <>
      <path d="M1230 0L1186 128L1228 122L1170 262L1204 258L1168 350" fill="none" stroke="#cfe0f5" strokeWidth="2.500" opacity=".28" />
      {land('430L90 330L170 385L300 230L390 345L470 300L600 420L800 380L980 430L1120 290L1200 340L1310 210L1420 350L1500 300L1600 380', '#46566a', 0.7)}
      {land('480L200 420L320 470L470 390L640 500L900 470L1060 505L1240 420L1400 480L1600 430', '#2a3644', 0.92)}
      <path d={tower(204, 428, 34, 100) + tower(238, 428, 60, 58) + tower(298, 440, 30, 84) + 'M219 372V284h4l32 10-32 11v67Z'} fill="#1c2530" />
      {land('540L260 500L520 545L860 520L1180 550L1420 505L1600 530', '#121922')}
    </>
  ),
  ember: (
    <>
      <ellipse cx="1250" cy="330" rx="330" ry="220" fill="url(#bd-lava)" />
      {land('440L260 400L520 450L820 410L1000 440L1190 270L1225 290L1262 276L1300 282L1480 440L1600 420', '#4a1c18', 0.85)}
      <path d="M1225 290L1262 276L1300 282L1286 300L1272 292L1262 342L1252 296L1238 306Z" fill="#ff7a2f" opacity=".65" />
      <path d={'M150 478V352l16 12 12-34 15 24 17-8v132Z' + tower(236, 478, 44, 78) + 'M330 478V420l18-20 10 24 20-6v60Z'} fill="#24100f" />
      {land('500L130 470L300 482L460 455L640 510L880 488L1090 515L1350 475L1600 500', '#24100f')}
      {land('550L300 525L620 560L940 535L1260 565L1600 530', '#100707')}
      <path d="M40 596L150 556L210 566L300 540M1010 590L1110 556L1180 562L1240 544" fill="none" stroke="#ff6a26" strokeWidth="3" opacity=".3" />
    </>
  ),
  frost: (
    <>
      <circle cx="1270" cy="150" r="120" fill="url(#bd-moon)" />
      <circle cx="1270" cy="150" r="36" fill="#e6f4f4" opacity=".8" />
      <path d="M90 60h.01M240 140h.01M390 50h.01M520 190h.01M700 80h.01M880 160h.01M1010 40h.01M1140 230h.01M1430 90h.01M1520 210h.01M160 230h.01M620 20h.01" stroke="#dff2f6" strokeWidth="3.500" strokeLinecap="round" opacity=".7" />
      {land('410L200 250L330 360L480 220L650 390L820 330L960 420L1150 260L1320 380L1460 300L1600 370', '#2c5663', 0.8)}
      <path d="M200 250L246 289L216 284L198 300L182 278L163 281ZM480 220L534 275L500 266L482 288L466 264L437 263ZM1150 260L1200 296L1172 292L1154 309L1136 285L1114 288Z" fill="#cfe6ea" opacity=".45" />
      <path d={pines(10, 1600, 470, 92, 46)} fill="#163641" />
      {land('476L400 460L800 490L1200 462L1600 480', '#163641')}
      <path d={pines(0, 330, 556, 170, 62) + pines(1250, 1640, 550, 180, 66)} fill="#081c23" />
      {land('545L320 520L700 566L1100 540L1600 535', '#081c23')}
    </>
  ),
};

export function Backdrop({ theme, stage }: BackdropProps) {
  return (
    <div className={`backdrop backdrop-${theme}`} data-stage={stage} aria-hidden="true">
      <div className="backdrop-clouds" />
      <svg className="backdrop-skyline" viewBox="0 0 1600 600" preserveAspectRatio="xMidYMax slice" focusable="false">
        <defs>
          {[['bd-sun', '#ffd08a'], ['bd-lava', '#ff5a1f'], ['bd-moon', '#a8e4e4']].map(([id, color]) => (
            <radialGradient key={id} id={id}>
              <stop offset="0" stopColor={color} stopOpacity=".55" />
              <stop offset="1" stopColor={color} stopOpacity="0" />
            </radialGradient>
          ))}
        </defs>
        {SCENES[theme]}
      </svg>
      <div className="backdrop-shade" />
      <div className="backdrop-heat" />
    </div>
  );
}
