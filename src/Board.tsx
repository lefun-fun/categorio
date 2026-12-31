import { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Trans } from "@lingui/react/macro";
import classNames from "classnames";
import { ElementType, Fragment, ReactNode, useState } from "react";

import { UserId } from "@lefun/core";
import {
  useIsPlayer,
  useMyUserId,
  useToClientTime,
  useUsername,
  useUsernames,
} from "@lefun/ui";

import { Flag } from "./Flag";
import {
  answerWriters,
  canScore,
  flagProgress,
  isAlreadyScored,
  matchHasEnded,
  MAX_ANSWER_LENGTH,
  maxPoints,
  Phase,
  points,
  totalPoints,
} from "./game";
import {
  useMakeMove,
  useSecondsLeft,
  useSelector,
  useSelectorShallow,
} from "./hooks";
import { reviewOrder } from "./review";
import { ScrollList } from "./ScrollList";
import TextBox from "./TextBox";
import { useFonts } from "./useFonts";

const phaseNames: Record<Phase, MessageDescriptor> = {
  write: msg`Write`,
  review: msg`Review`,
  leaderboard: msg`Leaderboard`,
};

const phaseToComponent: Record<Phase, ElementType> = {
  write: WritePhase,
  review: ReviewPhase,
  leaderboard: LeaderboardPhase,
};

function Header({
  center,
  right,
}: {
  center?: ReactNode;
  right?: ReactNode;
}): ReactNode {
  const round = useSelector((state) => state.board.round);
  const numRounds = useSelector((state) => state.board.numRounds);
  const phase = useSelector((state) => state.board.phase);
  const ended = useSelector((state) => matchHasEnded(state.board));

  const { _ } = useLingui();

  return (
    <div className="flex p-1.5 pb-2">
      {/* `min-w-0` so that both sides keep the same width whatever they show. */}
      <div className="flex-1 min-w-0">
        <div className="flex flex-col leading-5 text-neutral-700">
          <Trans>
            Round {round + 1}/{numRounds}
          </Trans>
          <span className="text-primary font-medium">
            {ended ? <Trans>Final scores</Trans> : _(phaseNames[phase])}
          </span>
        </div>
      </div>
      {center}
      <div className="flex-1 min-w-0 flex justify-end">{right}</div>
    </div>
  );
}

function Letter(): ReactNode {
  const letter = useSelector((state) => state.board.letter);
  return (
    <div
      className={`h-10 w-10 text-3xl font-medium
        bg-white border border-black text-neutral-800 rounded-sm shadow-md
        flex items-center justify-center`}
    >
      <div>{letter}</div>
    </div>
  );
}

// Red for the last `redFrom` seconds.
function Countdown({ redFrom }: { redFrom?: number }): ReactNode {
  const phaseEndsAt = useSelector((state) => state.board.phaseEndsAt);
  const toClientTime = useToClientTime();
  const secondsLeft = useSecondsLeft(
    phaseEndsAt === null ? null : toClientTime(phaseEndsAt),
  );
  return (
    <div
      className={classNames(
        "text-3xl leading-none tabular-nums",
        redFrom !== undefined && secondsLeft !== null && secondsLeft <= redFrom
          ? "text-red-700"
          : "text-neutral-500",
      )}
    >
      {secondsLeft}
    </div>
  );
}

function ReviewProgress(): ReactNode {
  const numCategories = useSelector((state) => state.board.categories.length);
  const categoryIndex = useSelector((state) => state.board.categoryIndex);
  return (
    <div className="flex gap-[3px]">
      {Array.from({ length: numCategories }, (_, i) => (
        <div
          key={i}
          // In pixels, as rems round to different shapes.
          className={classNames(
            "size-[6px] rounded-full",
            i === categoryIndex
              ? "bg-primary"
              : i < categoryIndex
                ? "bg-neutral-500"
                : "bg-neutral-300",
          )}
        />
      ))}
    </div>
  );
}

function AnswerInput({ categoryIndex }: { categoryIndex: number }): ReactNode {
  const category = useSelector(
    (state) => state.board.categories[categoryIndex],
  );
  const answer = useSelector(
    (state) => state.playerboard?.answers[categoryIndex] ?? "",
  );

  const [newAnswer, setNewAnswer] = useState(answer);

  const makeMove = useMakeMove();

  const isPlayer = useIsPlayer();

  return (
    <TextBox
      caption={category}
      text={newAnswer}
      maxLength={MAX_ANSWER_LENGTH}
      onChange={
        isPlayer
          ? (text: string) => {
              setNewAnswer(text);
              makeMove("write", { categoryIndex, answer: text });
            }
          : undefined
      }
    />
  );
}

function ReviewPhase(): ReactNode {
  const categoryIndex = useSelector((state) => state.board.categoryIndex);
  const category = useSelector(
    (state) => state.board.categories[categoryIndex],
  );
  const firstWriterIds = useSelectorShallow((state) =>
    reviewOrder(state.board, categoryIndex),
  );
  const makeMove = useMakeMove();
  return (
    <>
      <Header
        center={<Letter />}
        right={
          // Stacked, as side by side they don't fit next to the letter on small phones.
          <div className="flex flex-col items-end gap-1">
            <ReviewProgress />
            <Countdown redFrom={10} />
          </div>
        }
      />
      <div className="px-2 py-2 text-center text-xl font-medium">
        {category}
      </div>
      <ScrollList className="flex-1 flex flex-col p-2 vmd:p-3 space-y-3.5">
        {firstWriterIds.map((userId) => (
          <ReviewAnswer key={userId} firstWriterId={userId} />
        ))}
      </ScrollList>
      <ReadyButton
        label={<Trans>Ready</Trans>}
        onToggle={(isReady) => makeMove("ready", { categoryIndex, isReady })}
      />
    </>
  );
}

function LeaderboardPhase(): ReactNode {
  const userIds = useSelector((state) => state.board.userIds);
  const round = useSelector((state) => state.board.round);
  const points = useSelector((state) => state.board.points);
  const ended = useSelector((state) => matchHasEnded(state.board));
  const makeMove = useMakeMove();

  const totals = Object.fromEntries(
    userIds.map((userId) => [userId, totalPoints(points, userId)]),
  );
  const topTotal = Math.max(...Object.values(totals));
  const sortedUserIds = userIds.toSorted((a, b) => totals[b] - totals[a]);

  return (
    <>
      <Header right={<Countdown />} />
      {ended && (
        <Winners
          winnerIds={userIds.filter((userId) => totals[userId] === topTotal)}
        />
      )}
      <ScrollList className="flex-1 flex flex-col p-2 vmd:p-3 space-y-2">
        {sortedUserIds.map((userId) => (
          <LeaderboardPlayer
            key={userId}
            userId={userId}
            total={totals[userId]}
            // No "+N" after the first round: it would equal the total.
            gained={round > 0 ? points[round][userId] : 0}
            topTotal={topTotal}
          />
        ))}
      </ScrollList>
      {!ended && (
        <ReadyButton
          label={<Trans>Next round</Trans>}
          onToggle={(isReady) => makeMove("nextRound", { round, isReady })}
        />
      )}
    </>
  );
}

function Winners({ winnerIds }: { winnerIds: UserId[] }): ReactNode {
  const usernames = useUsernames();
  const { i18n } = useLingui();
  // "A, B, and C" in English, "A, B et C" in French.
  const names = new Intl.ListFormat(i18n.locale)
    .formatToParts(winnerIds.map((userId) => usernames[userId]))
    .map((part, i) =>
      part.type === "element" ? (
        <span key={i} className="font-medium">
          {part.value}
        </span>
      ) : (
        part.value
      ),
    );
  return (
    <div className="px-2 py-6 text-center text-xl wrap-anywhere">
      🏆{" "}
      {winnerIds.length === 1 ? (
        <Trans>{names} wins!</Trans>
      ) : (
        <Trans>{names} win!</Trans>
      )}
    </div>
  );
}

function LeaderboardPlayer({
  userId,
  total,
  gained,
  topTotal,
}: {
  userId: UserId;
  total: number;
  gained: number;
  topTotal: number;
}): ReactNode {
  const username = useUsername(userId);
  const myUserId = useMyUserId();
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
      <div
        className={classNames(
          "text-right text-sm leading-4 text-neutral-800 line-clamp-2",
          userId === myUserId && "font-medium",
        )}
      >
        {username}
      </div>
      <div
        className={classNames(
          "w-12 text-center text-3xl tabular-nums bg-white border-b border-neutral-500",
          total === 0 && "text-neutral-400",
        )}
        style={
          total === 0
            ? undefined
            : {
                // From the primary color for the top total to dark gray.
                color: `color-mix(in oklab, var(--color-primary) ${(100 * total) / topTotal}%, var(--color-neutral-800))`,
              }
        }
      >
        {total}
      </div>
      <div className="self-start text-sm text-primary">
        {gained > 0 && `+${gained}`}
      </div>
    </div>
  );
}

function ReadyButton({
  label,
  onToggle,
}: {
  label: ReactNode;
  onToggle: (isReady: boolean) => void;
}): ReactNode {
  const isPlayer = useIsPlayer();
  const myUserId = useMyUserId();
  const iAmReady = useSelector((state) => state.board.isReady[myUserId]);
  const numPlayers = useSelector((state) => state.board.userIds.length);
  const numReady = useSelector(
    (state) => Object.values(state.board.isReady).filter(Boolean).length,
  );

  if (!isPlayer) {
    return null;
  }

  return (
    <div className="p-2 vmd:p-3">
      <button
        className={classNames(
          "relative w-full py-2 border bg-white uppercase font-medium",
          iAmReady
            ? "border-neutral-500 text-neutral-700"
            : "border-primary text-primary",
        )}
        onClick={() => onToggle(!iAmReady)}
      >
        {iAmReady ? <Trans>Undo</Trans> : label}
        <span className="absolute right-3 bottom-2 text-xs normal-case">
          {numReady}/{numPlayers}
        </span>
      </button>
    </div>
  );
}

function WritePhase(): ReactNode {
  const numCategories = useSelector((state) => state.board.categories.length);
  const round = useSelector((state) => state.board.round);
  return (
    <>
      <Header center={<Letter />} right={<Countdown redFrom={10} />} />
      <ScrollList className="flex-1 flex flex-col justify-between p-2 vmd:p-3 space-y-3.5">
        {Array(numCategories)
          .fill(null)
          .map((_, categoryIndex) => (
            // With the round, so that the inputs don't keep the previous round's
            // answers, if we go from one write phase to the next without a render
            // in between.
            <AnswerInput
              key={`${round}-${categoryIndex}`}
              categoryIndex={categoryIndex}
            />
          ))}
      </ScrollList>
    </>
  );
}

function ReviewAnswer({ firstWriterId }: { firstWriterId: UserId }): ReactNode {
  const categoryIndex = useSelector((state) => state.board.categoryIndex);
  const writerIds = useSelectorShallow((state) =>
    answerWriters({ board: state.board, userId: firstWriterId, categoryIndex }),
  );
  return writerIds.length === 1 ? (
    <ReviewPlayer userId={firstWriterId} />
  ) : (
    <ReviewDuplicate writerIds={writerIds} />
  );
}

// Yours bolder.
function Usernames({ userIds }: { userIds: UserId[] }): ReactNode {
  const usernames = useUsernames();
  const myUserId = useMyUserId();
  return userIds.map((userId, i) => (
    <Fragment key={userId}>
      {i > 0 && ", "}
      <span className={classNames(userId === myUserId && "font-medium")}>
        {usernames[userId]}
      </span>
    </Fragment>
  ));
}

function ReviewPlayer({ userId }: { userId: UserId }): ReactNode {
  const isPlayer = useIsPlayer();
  const categoryIndex = useSelector((state) => state.board.categoryIndex);
  const answer = useSelector(
    (state) => state.board.answers[categoryIndex][userId],
  );
  const answerCanScore = useSelector((state) =>
    canScore({ board: state.board, userId, categoryIndex }),
  );
  const alreadyScored = useSelector((state) =>
    isAlreadyScored({ board: state.board, userId, categoryIndex }),
  );
  const max = useSelector((state) =>
    maxPoints({ board: state.board, userId, categoryIndex }),
  );
  const numPoints = useSelector((state) =>
    alreadyScored ? 0 : points({ board: state.board, userId, categoryIndex }),
  );
  const progressZero = useSelector(
    (state) => flagProgress({ board: state.board, userId, categoryIndex }).zero,
  );
  const progressOne = useSelector(
    (state) => flagProgress({ board: state.board, userId, categoryIndex }).one,
  );

  const canFlag = isPlayer && answerCanScore;

  return (
    <div className="flex items-center gap-2">
      <div className="flex-1">
        <TextBox
          caption={<Usernames userIds={[userId]} />}
          text={answer}
          readOnly={true}
          // Crossed out when the votes give it 0 points, as on paper.
          strikeThrough={answerCanScore && numPoints === 0}
          faded={!answerCanScore}
          end={
            answerCanScore ? (
              <span
                className={
                  numPoints === 0
                    ? "text-red-700"
                    : numPoints < max
                      ? "text-amber-700"
                      : "text-neutral-700"
                }
              >
                <Trans>
                  {numPoints}
                  <span className="text-xs">pts</span>
                </Trans>
              </span>
            ) : alreadyScored ? (
              <ReviewNote>
                <Trans>already scored</Trans>
              </ReviewNote>
            ) : undefined
          }
        >
          <div className="absolute left-0 bottom-0 h-0.5 w-full flex">
            <div
              className="bg-red-700"
              style={{ width: `${progressZero * 100}%` }}
            />
            <div
              className="bg-amber-600"
              style={{ width: `${progressOne * 100}%` }}
            />
          </div>
        </TextBox>
      </div>
      <div className="w-6">
        {canFlag && <Flag categoryIndex={categoryIndex} writerId={userId} />}
      </div>
    </div>
  );
}

// Why an answer doesn't score.
function ReviewNote({ children }: { children: ReactNode }): ReactNode {
  return <span className="text-xs text-neutral-500">{children}</span>;
}

function ReviewDuplicate({ writerIds }: { writerIds: UserId[] }): ReactNode {
  // The first writer's, as the others only differ in ways that don't count.
  const answer = useSelector(
    (state) => state.board.answers[state.board.categoryIndex][writerIds[0]],
  );
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1">
        <TextBox
          caption={<Usernames userIds={writerIds} />}
          text={answer}
          readOnly={true}
          faded={true}
          end={
            <ReviewNote>
              <Trans>duplicate</Trans>
            </ReviewNote>
          }
        />
      </div>
      <div className="w-6" />
    </div>
  );
}

export function Board(): ReactNode {
  useFonts();
  const phase = useSelector((state) => state.board.phase);
  const Content = phaseToComponent[phase];
  return (
    <div className="flex flex-col items-center justify-center w-full h-full overflow-hidden">
      {/* Phones get the whole screen. */}
      <div className="w-full max-w-96 h-full sm:max-h-vmd bg-board flex flex-col rounded-sm">
        <Content />
      </div>
    </div>
  );
}
