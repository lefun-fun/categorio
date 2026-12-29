import { useLingui } from "@lingui/react/macro";
import classNames from "classnames";
import { ReactNode } from "react";

import { UserId } from "@lefun/core";
import { useMyUserId } from "@lefun/ui";

import { maxPoints } from "./game";
import { useMakeMove, useSelector } from "./hooks";

export function Flag({
  categoryIndex,
  writerId,
}: {
  categoryIndex: number;
  writerId: UserId;
}): ReactNode {
  const myUserId = useMyUserId();
  const max = useSelector((state) =>
    maxPoints({
      answers: state.board.answers,
      letter: state.board.letter,
      userId: writerId,
      categoryIndex,
    }),
  );
  const pointsGiven = useSelector(
    (state) => state.board.flags[categoryIndex][writerId][myUserId],
  );
  const makeMove = useMakeMove();
  const { t } = useLingui();

  return (
    <button
      className={classNames(
        "relative",
        pointsGiven === undefined
          ? writerId === myUserId
            ? "text-neutral-300"
            : "text-neutral-700"
          : pointsGiven === 0
            ? "text-red-700"
            : "text-amber-600",
      )}
      aria-label={t`Flag`}
      aria-pressed={pointsGiven !== undefined}
      onClick={() => makeMove("flag", { categoryIndex, writerId })}
    >
      {pointsGiven === undefined ? <FlagOutline /> : <FlagFilled />}
      {max > 1 && pointsGiven !== undefined && (
        <span className="absolute -right-0.5 -bottom-1.5 text-xs font-medium">
          {pointsGiven}
        </span>
      )}
    </button>
  );
}

// Icons from https://tabler.io/icons
function FlagOutline(): ReactNode {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 14h14l-4.5 -4.5l4.5 -4.5h-14v16" />
    </svg>
  );
}

function FlagFilled(): ReactNode {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="currentColor"
    >
      <path d="M19 4c.852 0 1.297 .986 .783 1.623l-.076 .084l-3.792 3.793l3.792 3.793c.603 .602 .22 1.614 -.593 1.701l-.114 .006h-13v6a1 1 0 0 1 -.883 .993l-.117 .007a1 1 0 0 1 -.993 -.883l-.007 -.117v-16a1 1 0 0 1 .883 -.993l.117 -.007h14z" />
    </svg>
  );
}
