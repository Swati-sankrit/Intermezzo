import { useCallback, useEffect, useRef, useState } from 'react';
import { createReducedMotion } from '../haunts/engine/gate/reducedMotion';
import { BURN_MS, burnFor, type BurnControl, type BurnKind } from './controlBurn';
export interface ActiveBurn {
  kind: BurnKind;
  /** Changes for every new burn, so the effect restarts once when a pick comes during a burn. */
  run: number;
}
/** Tracks one control's burn. Call `pick` only from a reader's change, never for a restored value. */
export function useControlBurn(control: BurnControl) {
  const [adapter] = useState(() => createReducedMotion());
  const [reduced, setReduced] = useState(() => adapter.get());
  useEffect(() => adapter.subscribe(setReduced), [adapter]);
  const [burn, setBurn] = useState<ActiveBurn | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const runs = useRef(0);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const pick = useCallback(
    (prev: string, next: string) => {
      const kind = burnFor(control, prev, next, reduced);
      if (!kind) return;
      if (timer.current) clearTimeout(timer.current);
      runs.current += 1;
      setBurn({ kind, run: runs.current });
      timer.current = setTimeout(() => setBurn(null), BURN_MS);
    },
    [control, reduced],
  );
  return { burn, pick };
}
