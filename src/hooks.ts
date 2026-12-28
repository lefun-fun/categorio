import { makeUseMakeMove, makeUseSelector } from "@lefun/ui";

import { G, GS } from "./game";

export const useSelector = makeUseSelector<GS>();
export const useMakeMove = makeUseMakeMove<G>();
