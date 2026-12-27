import { useEffect, useState } from 'react';

const wide = matchMedia('(min-aspect-ratio: 1/1)');
/** True where words stand beside the board instead of above and below it. The stylesheets ask the same question. */
export function useWide(): boolean {
  const [now, set] = useState(wide.matches);
  useEffect(() => {
    const turn = () => set(wide.matches);
    wide.addEventListener('change', turn);
    return () => wide.removeEventListener('change', turn);
  }, []);
  return now;
}
