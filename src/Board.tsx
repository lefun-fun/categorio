import { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Trans } from "@lingui/react/macro";
import classNames from "classnames";
import { ElementType, useState } from "react";

import { UserId } from "@lefun/core";
import { useIsPlayer, useMyUserId, useUsername } from "@lefun/ui";

import { Flag } from "./Flag";
import { flagProgress, isRepeatAnswer, maxPoints, Phase, points } from "./game";
import { useMakeMove, useSecondsLeft, useSelector } from "./hooks";
import TextBox from "./TextBox";
import { useFonts } from "./useFonts";

const phaseNames: Record<Phase, MessageDescriptor> = {
  write: msg`Write`,
  review: msg`Review`,
};

const phaseToComponent: Record<Phase, ElementType> = {
  write: WriteContent,
  review: ReviewContent,
};

function Header() {
  const round = useSelector((state) => state.board.round);
  const phase = useSelector((state) => state.board.phase);
  const letter = useSelector((state) => state.board.letter);
  const writeEndsAt = useSelector((state) => state.board.writeEndsAt);
  const secondsLeft = useSecondsLeft(writeEndsAt);

  const { _ } = useLingui();

  return (
    <div className="flex p-1.5 pb-2">
      <div className="flex-1">
        <div className="flex flex-col leading-5 text-neutral-700">
          <Trans>Round {round + 1}</Trans>
          <span className="text-primary font-medium">
            {_(phaseNames[phase])}
          </span>
        </div>
      </div>
      <div>
        <div
          className={`h-10 w-10 text-4xl font-medium
        bg-white border border-black text-neutral-800 rounded-sm shadow-md
        flex items-center justify-center`}
        >
          <div>{letter}</div>
        </div>
      </div>
      <div
        className={classNames(
          "flex-1 flex justify-end text-3xl tabular-nums",
          secondsLeft !== null && secondsLeft <= 10
            ? "text-red-700"
            : "text-neutral-500",
        )}
      >
        {phase === "review" ? <ReviewProgress /> : secondsLeft}
      </div>
    </div>
  );
}

function ReviewProgress() {
  const numCategories = useSelector((state) => state.board.categories.length);
  const categoryIndex = useSelector((state) => state.board.categoryIndex);
  return (
    <div
      className="grid gap-1 pt-1 h-fit"
      style={{
        gridTemplateColumns: `repeat(${Math.ceil(numCategories / 2)}, auto)`,
      }}
    >
      {Array.from({ length: numCategories }, (_, i) => (
        <div
          key={i}
          className={classNames(
            "size-1.5 rounded-full",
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

function AnswerInput({ categoryIndex }: { categoryIndex: number }) {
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
      readOnly={!isPlayer}
      onChange={(text: string) => {
        setNewAnswer(text);
        makeMove("write", { categoryIndex, answer: text });
      }}
      strikeThrough={false}
    />
  );
}

function ReviewContent() {
  const userIds = useSelector((state) => state.board.userIds);
  const categoryIndex = useSelector((state) => state.board.categoryIndex);
  const category = useSelector(
    (state) => state.board.categories[categoryIndex],
  );
  return (
    <div>
      <div className="flex justify-center">{category}</div>
      <div className="flex-1 flex flex-col justify-between p-2 vmd:p-3 space-y-3.5 overflow-y-auto">
        {userIds.map((userId: UserId) => (
          <ReviewPlayer key={userId} userId={userId} />
        ))}
      </div>
      <ReadyButton />
    </div>
  );
}

function ReadyButton() {
  const isPlayer = useIsPlayer();
  const myUserId = useMyUserId();
  const categoryIndex = useSelector((state) => state.board.categoryIndex);
  const iAmReady = useSelector((state) => state.board.isReady[myUserId]);
  const numPlayers = useSelector((state) => state.board.userIds.length);
  const numReady = useSelector(
    (state) => Object.values(state.board.isReady).filter(Boolean).length,
  );
  const makeMove = useMakeMove();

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
        onClick={() => makeMove("ready", { categoryIndex, isReady: !iAmReady })}
      >
        {iAmReady ? <Trans>Undo</Trans> : <Trans>Ready</Trans>}
        <span className="absolute right-3 bottom-2 text-xs normal-case">
          {numReady}/{numPlayers}
        </span>
      </button>
    </div>
  );
}

function WriteContent() {
  const numCategories = useSelector((state) => state.board.categories.length);
  return (
    <div className="flex-1 flex flex-col justify-between p-2 vmd:p-3 space-y-3.5 overflow-y-auto">
      {Array(numCategories)
        .fill(null)
        .map((_, categoryIndex) => (
          <AnswerInput key={categoryIndex} categoryIndex={categoryIndex} />
        ))}
    </div>
  );
}

function ReviewPlayer({ userId }: { userId: UserId }) {
  const username = useUsername(userId);
  const myUserId = useMyUserId();
  const isPlayer = useIsPlayer();
  const categoryIndex = useSelector((state) => state.board.categoryIndex);
  const answer = useSelector(
    (state) => state.board.answers[categoryIndex][userId],
  );
  const isRepeat = useSelector((state) =>
    isRepeatAnswer({ answers: state.board.answers, userId, categoryIndex }),
  );
  const max = useSelector((state) =>
    maxPoints({
      answers: state.board.answers,
      letter: state.board.letter,
      userId,
      categoryIndex,
    }),
  );
  const numPoints = useSelector((state) =>
    points({ board: state.board, userId, categoryIndex }),
  );
  const progressZero = useSelector(
    (state) => flagProgress({ board: state.board, userId, categoryIndex }).zero,
  );
  const progressOne = useSelector(
    (state) => flagProgress({ board: state.board, userId, categoryIndex }).one,
  );

  const canFlag = isPlayer && max > 0;

  return (
    <div className="flex items-center gap-2">
      <div className="flex-1">
        <TextBox
          caption={username || ""}
          text={answer}
          strikeThrough={isRepeat || (max > 0 && numPoints === 0)}
          faded={max === 0}
          readOnly={true}
          captionAlwaysOnTop={true}
          emphasis={userId === myUserId}
          end={
            max > 0 ? (
              <span
                className={classNames(
                  numPoints === 0 ? "text-red-700" : "text-neutral-700",
                )}
              >
                <Trans>
                  {numPoints}
                  <span className="text-xs">pts</span>
                </Trans>
              </span>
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

export function Board() {
  useFonts();
  const phase = useSelector((state) => state.board.phase);
  const Content = phaseToComponent[phase];
  return (
    <div className="flex flex-col items-center justify-center w-full h-full overflow-hidden">
      <div className="w-full max-w-96 h-full max-h-vmd bg-neutral-50 flex flex-col rounded-sm">
        <Header />
        <Content />
      </div>
    </div>
  );
}
