import { GameSettings, Locale, UserId } from "@lefun/core";
import { BoardMove, Game, GameState, INIT_MOVE, PlayerMove } from "@lefun/game";

// Shorter in the dev server, where we can't skip timers yet. `import.meta.env` is
// undefined outside of Vite, e.g. when lingui imports the game.
// TODO Remove once @lefun/dev-server has a "Run now" button for delayed moves.
export const WRITE_DURATION = (import.meta.env?.DEV ? 15 : 3 * 60) * 1000;

// The letters a round can use, without the ones that start too few words.
// Languages include a region, so that we can add e.g. France French later.
export const LANGUAGES = ["en_US", "fr_CA"] as const;
export type Language = (typeof LANGUAGES)[number];

export const LETTERS: Record<Language, string[]> = {
  en_US: [..."ABCDEFGHIJKLMNOPRSTW"],
  fr_CA: [..."ABCDEFGHIJLMNOPQRSTUV"],
};

// Hard-code some categories for now.
const CATEGORIES = [
  "Something You Can Drink",
  "Place With Lots of People",
  "Horror Movies",
  "Animal",
  "Small Fruit",
  "Thing That Is Frozen",
  "Flower",
  "Color",
  "Something you write with",
  "In a House",
  // Should we use 10 or 12?
  // "Something Blue",
  // "Pop Artist",
];

const NUM_CATEGORIES = CATEGORIES.length;

export type Phase = "write" | "review";

export type B = {
  // The categories, common to every round.
  categories: string[];
  userIds: UserId[];
  // For each category, the answer of each player for the current round.
  answers: Record<UserId, string>[];
  // For each category, how many points each player takes away from each answer.
  // The first `UserId` is the writer of the answer, the second is the flagger.
  flags: Record<UserId, Record<UserId, number>>[];
  round: number;
  phase: Phase;
  // The category being reviewed in the "review" phase.
  categoryIndex: number;
  letter: string;
  // When the "write" phase ends, as a timestamp in milliseconds.
  writeEndsAt: number | null;
  // Who is ready to move on from the category being reviewed.
  isReady: Record<UserId, boolean>;
};

export type PB = {
  // The answers as the player is writing them during the "write" phase.
  answers: string[];
};

export type GS = GameState<B, PB>;

type WritePayload = {
  categoryIndex: number;
  answer: string;
};

type FlagPayload = {
  categoryIndex: number;
  writerId: UserId;
};

type ReadyPayload = {
  // The category the player is ready to move on from.
  categoryIndex: number;
  isReady: boolean;
};

export type PMT = {
  write: WritePayload;
  flag: FlagPayload;
  ready: ReadyPayload;
};

export type BMT = {
  endWrite: null;
};

type PM<K extends keyof PMT> = PlayerMove<GS, PMT[K], PMT, BMT>;
type BM<P = null> = BoardMove<GS, P, PMT, BMT>;

const normalize = (answer: string) =>
  answer.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();

// Whether `userId` already gave the same answer for a previous category.
export function isRepeatAnswer({
  answers,
  userId,
  categoryIndex,
}: {
  answers: B["answers"];
  userId: UserId;
  categoryIndex: number;
}): boolean {
  const answer = normalize(answers[categoryIndex][userId]);
  if (!answer) {
    return false;
  }
  return answers
    .slice(0, categoryIndex)
    .some((a) => normalize(a[userId]) === answer);
}

// The points an answer is worth before flags: 2 for two words or more that all start
// with the letter, 0 for a repeat or a duplicate.
export function maxPoints({
  answers,
  letter,
  userId,
  categoryIndex,
}: {
  answers: B["answers"];
  letter: string;
  userId: UserId;
  categoryIndex: number;
}): number {
  const words = normalize(answers[categoryIndex][userId]).split(/\s+/);
  if (
    !words[0] ||
    isRepeatAnswer({ answers, userId, categoryIndex }) ||
    isDuplicateAnswer({ answers, userId, categoryIndex })
  ) {
    return 0;
  }
  const l = normalize(letter);
  return words.length >= 2 && words.every((w) => w.startsWith(l)) ? 2 : 1;
}

type AnswerArgs = {
  board: Pick<B, "answers" | "letter" | "flags" | "userIds">;
  userId: UserId;
  categoryIndex: number;
};

const answerMaxPoints = ({ board, userId, categoryIndex }: AnswerArgs) =>
  maxPoints({
    answers: board.answers,
    letter: board.letter,
    userId,
    categoryIndex,
  });

// How many points `flaggerId` takes away from an answer.
const pointsTakenBy = (
  { board, userId, categoryIndex }: AnswerArgs,
  flaggerId: UserId,
) => board.flags[categoryIndex][userId][flaggerId] ?? 0;

// How many points each other player takes away from an answer.
const pointsTakenByOthers = (args: AnswerArgs) =>
  args.board.userIds
    .filter((flaggerId) => flaggerId !== args.userId)
    .map((flaggerId) => pointsTakenBy(args, flaggerId));

const numFlagsToLosePoint = (numFlaggers: number) =>
  Math.floor(numFlaggers / 2) + 1;

// An answer loses a point when its writer takes it away, or when more than half of
// the other players do.
export function points(args: AnswerArgs): number {
  const takenByWriter = pointsTakenBy(args, args.userId);
  const takenByOthers = pointsTakenByOthers(args).sort((a, b) => b - a);
  const takenByMajority =
    takenByOthers.length === 0
      ? 0
      : takenByOthers[numFlagsToLosePoint(takenByOthers.length) - 1];
  return answerMaxPoints(args) - Math.max(takenByWriter, takenByMajority);
}

// The flags giving an answer 0 points, and 1 point, as fractions of the flags needed
// to decide. The writer's own flag decides alone.
export function flagProgress(args: AnswerArgs): { zero: number; one: number } {
  const max = answerMaxPoints(args);
  if (max === 0) {
    return { zero: 0, one: 0 };
  }
  const takenByOthers = pointsTakenByOthers(args);
  const takenByWriter = pointsTakenBy(args, args.userId);
  const needed = numFlagsToLosePoint(takenByOthers.length);
  const gives = (taken: number, numPoints: number) =>
    taken > 0 && max - taken === numPoints;
  const count = (numPoints: number) =>
    takenByOthers.filter((taken) => gives(taken, numPoints)).length +
    (gives(takenByWriter, numPoints) ? needed : 0);
  const zero = Math.min(count(0), needed);
  const one = Math.min(count(1), needed - zero);
  return { zero: zero / needed, one: one / needed };
}

// Whether another player gave the same answer for the same category.
export function isDuplicateAnswer({
  answers,
  userId,
  categoryIndex,
}: {
  answers: B["answers"];
  userId: UserId;
  categoryIndex: number;
}): boolean {
  const answersByUser = answers[categoryIndex];
  const answer = normalize(answersByUser[userId]);
  if (!answer) {
    return false;
  }
  return Object.entries(answersByUser).some(
    ([otherId, other]) => otherId !== userId && normalize(other) === answer,
  );
}

const write: PM<"write"> = {
  canDo({ board }) {
    return board.phase === "write";
  },
  executeNow({ playerboard, payload }) {
    const { answer, categoryIndex } = payload;
    playerboard.answers[categoryIndex] = answer;
  },
};

const initMove: BM = {
  execute({ board, ts, _ }) {
    board.writeEndsAt = ts + WRITE_DURATION;
    _.delayMove("endWrite", WRITE_DURATION);
  },
};

const endWrite: BM = {
  execute({ board, playerboards }) {
    board.phase = "review";
    board.categoryIndex = 0;
    board.writeEndsAt = null;

    const { userIds, categories } = board;

    board.answers = categories.map((_, categoryIndex) =>
      Object.fromEntries(
        userIds.map((userId) => [
          userId,
          playerboards[userId].answers[categoryIndex],
        ]),
      ),
    );

    board.flags = categories.map(() =>
      Object.fromEntries(userIds.map((userId) => [userId, {}])),
    );
  },
};

// Take away one more point from an answer, or give them all back.
const flag: PM<"flag"> = {
  canDo({ board, payload }) {
    const { categoryIndex, writerId } = payload;
    return (
      board.phase === "review" &&
      categoryIndex === board.categoryIndex &&
      board.userIds.includes(writerId) &&
      answerMaxPoints({ board, userId: writerId, categoryIndex }) > 0
    );
  },
  executeNow({ board, userId, payload }) {
    const { categoryIndex, writerId } = payload;
    const max = answerMaxPoints({ board, userId: writerId, categoryIndex });
    const flags = board.flags[categoryIndex][writerId];
    flags[userId] = ((flags[userId] ?? 0) + 1) % (max + 1);
  },
};

const notReady = (userIds: UserId[]) =>
  Object.fromEntries(userIds.map((userId) => [userId, false]));

const ready: PM<"ready"> = {
  canDo({ board, payload }) {
    return (
      board.phase === "review" && board.categoryIndex === payload.categoryIndex
    );
  },
  executeNow({ board, userId, payload }) {
    board.isReady[userId] = payload.isReady;

    const everyoneIsReady = board.userIds.every(
      (userId) => board.isReady[userId],
    );

    // TODO Go to the leaderboard after the last category.
    if (everyoneIsReady && board.categoryIndex < board.categories.length - 1) {
      board.categoryIndex++;
      board.isReady = notReady(board.userIds);
    }
  },
};

// The default language for a match created by a player using `locale`.
const DEFAULT_LANGUAGES: Record<Locale, Language> = {
  en: "en_US",
  fr: "fr_CA",
};

const gameSettings = [
  {
    key: "language",
    alwaysShow: true,
    options: [
      { value: "en_US", isDefault: true },
      { value: "fr_CA" },
    ] satisfies {
      value: Language;
      isDefault?: boolean;
    }[],
    defaultFunc: ({ locale, previousMatchValue }) =>
      previousMatchValue || DEFAULT_LANGUAGES[locale],
  },
] satisfies GameSettings;

const game = {
  initialBoards: ({ players, random, matchSettings }) => {
    const language = matchSettings.language as Language;

    const board: B = {
      categories: CATEGORIES,
      round: 0,
      categoryIndex: 0,
      userIds: players,
      answers: [],
      flags: [],
      letter: random.sample(LETTERS[language]),
      phase: "write" as const,
      writeEndsAt: null,
      isReady: notReady(players),
    };

    const playerboards: Record<UserId, PB> = {};

    for (const userId of players) {
      playerboards[userId] = {
        answers: Array<string>(NUM_CATEGORIES).fill(""),
      };
    }

    return { board, playerboards };
  },
  playerMoves: { write, flag, ready },
  boardMoves: { [INIT_MOVE]: initMove, endWrite },
  gameSettings,
  minPlayers: 1,
  maxPlayers: 10,
} satisfies Game<GS, PMT, BMT>;

export type G = typeof game;

export { flag, game, ready, write };
