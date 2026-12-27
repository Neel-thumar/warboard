import type { WorldId } from '@chess/core';
import { useEffect, useState } from 'react';
import { loadWorld } from './registry';
import type { WorldModule } from './types';

export function useWorld(id: WorldId | null) {
  const [module, setModule] = useState<WorldModule | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!id) return;
    let gone = false;
    setFailed(false);
    loadWorld(id).then((m) => !gone && setModule(m), () => !gone && setFailed(true));
    return () => { gone = true; };
  }, [id, attempt]);
  return { module: module?.id === id ? module : null, failed, retry: () => setAttempt((n) => n + 1) };
}
