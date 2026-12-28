import { useEffect, useState } from "react";

import { makeUseMakeMove, makeUseSelector } from "@lefun/ui";

import { G, GS } from "./game";

export const useSelector = makeUseSelector<GS>();
export const useMakeMove = makeUseMakeMove<G>();

// The number of seconds left until `endsAt`.
export function useSecondsLeft(endsAt: number | null): number | null {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (endsAt === null) {
      return;
    }
    const interval = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(interval);
  }, [endsAt]);

  if (endsAt === null) {
    return null;
  }
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}
