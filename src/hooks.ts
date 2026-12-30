import { useEffect, useState } from "react";

import {
  makeUseMakeMove,
  makeUseSelector,
  makeUseSelectorShallow,
} from "@lefun/ui";

import { G, GS } from "./game";

export const useSelector = makeUseSelector<GS>();
export const useSelectorShallow = makeUseSelectorShallow<GS>();
export const useMakeMove = makeUseMakeMove<G>();

// The number of seconds left until `endsAt`.
export function useSecondsLeft(endsAt: number | null): number | null {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (endsAt === null) {
      return;
    }
    // Right away, or we would count from when the previous timer stopped.
    const tick = (): void => setNow(Date.now());
    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  }, [endsAt]);

  if (endsAt === null) {
    return null;
  }
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}
