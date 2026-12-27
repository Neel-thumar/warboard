/** Bronze boss that caps each corner of the board frame. Fills its parent. */
export function FrameCorner() {
  return (
    <svg className="frame-corner" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="boss-metal" cx=".35" cy=".3" r=".8">
          <stop offset="0" stopColor="#ffe6a8" />
          <stop offset=".45" stopColor="#b8823a" />
          <stop offset="1" stopColor="#4a2c10" />
        </radialGradient>
      </defs>
      <path d="M20 1L27 8L32 8L32 13L39 20L32 27L32 32L27 32L20 39L13 32L8 32L8 27L1 20L8 13L8 8L13 8Z" fill="url(#boss-metal)" stroke="#1d1108" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="20" cy="20" r="11" fill="#3a220c" />
      <circle cx="20" cy="20" r="8.500" fill="url(#boss-metal)" />
      <path d="M20 14L23 20L20 26L17 20Z" fill="#5a3814" />
      <path d="M13.500 17A7 7 0 0 1 18 13.500" fill="none" stroke="#fff3cf" strokeWidth="1.500" strokeLinecap="round" />
    </svg>
  );
}
