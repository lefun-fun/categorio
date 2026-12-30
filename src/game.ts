import { GameSettings, GameStats, Locale, UserId } from "@lefun/core";
import {
  BoardMove,
  Game,
  GameState,
  INIT_MOVE,
  MoveSideEffects,
  PlayerMove,
} from "@lefun/game";

import { CATEGORIES } from "./categories";

// Shorter matches, for quick testing.
// TODO Switch to the production values before going live.
const WRITE_DURATION = 15 * 1000;
// const WRITE_DURATION = 3 * 60 * 1000;
const NUM_CATEGORIES = 3;
// const NUM_CATEGORIES = 10;
const LEADERBOARD_DURATION = 10 * 1000;
const REVIEW_DURATION = 20 * 1000;
const MAX_REVIEW_DURATION = 120 * 1000;
const QUICK_REVIEW_DURATION = 5 * 1000;
const NUM_ROUNDS = 3;

export const MAX_ANSWER_LENGTH = 60;

// The letters a round can use, without the ones that start too few words.
// Languages include a region, so that we can add e.g. France French later.
export const LANGUAGES = ["en_US", "fr_CA"] as const;
export type Language = (typeof LANGUAGES)[number];

export const LETTERS: Record<Language, string[]> = {
  en_US: [..."ABCDEFGHIJKLMNOPRSTW"],
  fr_CA: [..."ABCDEFGHIJLMNOPQRSTUV"],
};

export type Phase = "write" | "review" | "leaderboard";

export type B = {
  // How the match is set up. In the board rather than read from the constants, so
  // that changing these doesn't break the matches in progress.
  language: Language;
  // The categories, common to every round.
  categories: string[];
  numRounds: number;
  // In milliseconds.
  writeDuration: number;
  leaderboardDuration: number;
  // Once a first player is ready, a category's review ends after `reviewDuration`
  // without a flag change, and at the latest after `maxReviewDuration`, so that no
  // one can stall it.
  reviewDuration: number;
  maxReviewDuration: number;
  // The review of a category where no answer can score.
  quickReviewDuration: number;

  userIds: UserId[];
  // For each category, the answer of each player for the current round.
  answers: Record<UserId, string>[];
  // For each category, the points each player gives each answer, when they flag it.
  // The first `UserId` is the writer of the answer, the second is the flagger.
  flags: Record<UserId, Record<UserId, number>>[];
  round: number;
  phase: Phase;
  // The category being reviewed in the "review" phase.
  categoryIndex: number;
  letter: string;
  // When the current phase ends, as a timestamp in milliseconds, if it has a timer.
  phaseEndsAt: number | null;
  // The latest the review of the current category can end, once a first player is
  // ready.
  reviewDeadline: number | null;
  // Who is ready to move on from the category being reviewed, or from the
  // leaderboard.
  isReady: Record<UserId, boolean>;
  // For each round so far, the points of each player.
  points: Record<UserId, number>[];
};

export type PB = {
  // The answers as the player is writing them during the "write" phase.
  answers: string[];
};

export type SB = {
  // The letter of each round, secret so that players don't know the next ones.
  letters: string[];
};

export type GS = GameState<B, PB, SB>;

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

type NextRoundPayload = {
  // The round the player is ready to move on from.
  round: number;
  isReady: boolean;
};

type StartRoundPayload = {
  // The round to start.
  round: number;
};

export type PMT = {
  write: WritePayload;
  flag: FlagPayload;
  ready: ReadyPayload;
  nextRound: NextRoundPayload;
};

type EndWritePayload = {
  round: number;
};

type ReviewTimeUpPayload = {
  // The category whose timer scheduled the move.
  round: number;
  categoryIndex: number;
};

export type BMT = {
  endWrite: EndWritePayload;
  reviewTimeUp: ReviewTimeUpPayload;
  startRound: StartRoundPayload;
};

const playerStats = [
  { key: "score", type: "integer", determinesRank: true },
] as const satisfies GameStats;

type PS = typeof playerStats;

type PM<K extends keyof PMT> = PlayerMove<GS, PMT[K], PMT, BMT, PS>;
type BM<P = null> = BoardMove<GS, P, PMT, BMT, PS>;
type SideEffects = MoveSideEffects<PMT, BMT, PS>;

const sum = (numbers: number[]): number => numbers.reduce((a, b) => a + b, 0);

// What each language also ignores in an answer, once `normalize` made it lowercase,
// without accents, and with its words separated by single spaces, but still with its
// apostrophes. A leading article goes only when a word follows it.
const NORMALIZE: Record<Language, (answer: string) => string> = {
  en_US: (answer) => answer.replace(/^(the|an?) (?=.)/, ""),
  fr_CA: (answer) => answer.replace(/^((les?|la|une?|des) |l')(?=.)/, ""),
};

// The words of an answer, separated by single spaces.
function normalize(answer: string, language: Language): string {
  const words = answer
    // Without accents: "é" becomes "e" followed by a combining accent, removed.
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    // Ligatures don't decompose.
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    // The apostrophes of every keyboard.
    .replace(/[‘’ʼ´`]/g, "'")
    // Other punctuation and symbols separate words: "Coca-Cola" is two. Letters of
    // every alphabet stay.
    .replace(/(?!')[\p{P}\p{S}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return (
    NORMALIZE[language](words)
      // Apostrophes join words: "C'est" is one.
      .replace(/'/g, "")
      // For an apostrophe that was a word of its own.
      .replace(/\s+/g, " ")
      .trim()
  );
}

// To compare answers, also without spaces: "Ice cream" is "Icecream".
const answerKey = (answer: string, language: Language): string =>
  normalize(answer, language).replace(/ /g, "");

export type AnswerArgs = {
  board: Pick<B, "language" | "answers" | "letter" | "flags" | "userIds">;
  userId: UserId;
  categoryIndex: number;
};

// The points an answer is worth before flags: 2 when at least two of its words start
// with the letter, 0 for a duplicate.
export function maxPoints(args: AnswerArgs): number {
  const { board, userId, categoryIndex } = args;
  const words = normalize(
    board.answers[categoryIndex][userId],
    board.language,
  ).split(" ");
  if (!words[0] || isDuplicateAnswer(args)) {
    return 0;
  }
  const l = board.letter.toLowerCase();
  return words.filter((w) => w.startsWith(l)).length >= 2 ? 2 : 1;
}

// The points the writer of an answer, and each other player, give it. Without a
// flag, they give the most points.
function answerPointsGiven(args: AnswerArgs): {
  byWriter: number;
  byOthers: number[];
} {
  const { board, userId, categoryIndex } = args;
  const max = maxPoints(args);
  const flags = board.flags[categoryIndex][userId];
  const givenBy = (flaggerId: UserId): number => flags[flaggerId] ?? max;
  return {
    byWriter: givenBy(userId),
    byOthers: board.userIds.filter((id) => id !== userId).map(givenBy),
  };
}

const majority = (numPlayers: number): number => Math.floor(numPlayers / 2) + 1;

// An answer gets the points its writer gives it, or that more than half of the other
// players give it, whichever is lower.
export function points(args: AnswerArgs): number {
  const { byWriter, byOthers } = answerPointsGiven(args);
  if (byOthers.length === 0) {
    return byWriter;
  }
  byOthers.sort((a, b) => a - b);
  return Math.min(byWriter, byOthers[majority(byOthers.length) - 1]);
}

// The most the same answer from the same player scored in a previous category.
function earlierPoints(args: AnswerArgs): number {
  const { board, userId, categoryIndex } = args;
  const answer = answerKey(
    board.answers[categoryIndex][userId],
    board.language,
  );
  return Math.max(
    0,
    ...board.answers
      .slice(0, categoryIndex)
      .map((answersByUser, i) =>
        answerKey(answersByUser[userId], board.language) === answer
          ? points({ board, userId, categoryIndex: i })
          : 0,
      ),
  );
}

// A player scores only once with a given answer, where it scores the most. During
// the review, we only know how much the previous categories scored.

// Whether flags can still change what an answer scores.
export const canScore = (args: AnswerArgs): boolean =>
  maxPoints(args) > earlierPoints(args);

export function isAlreadyScored(args: AnswerArgs): boolean {
  const numPoints = points(args);
  return numPoints > 0 && earlierPoints(args) >= numPoints;
}

export function roundPoints(
  board: AnswerArgs["board"],
  userId: UserId,
): number {
  const best = new Map<string, number>();
  board.answers.forEach((answersByUser, categoryIndex) => {
    const answer = answerKey(answersByUser[userId], board.language);
    const numPoints = points({ board, userId, categoryIndex });
    best.set(answer, Math.max(best.get(answer) ?? 0, numPoints));
  });
  return sum([...best.values()]);
}

// The flags giving an answer 0 points, and 1 point, as fractions of the flags needed
// to decide. The writer's own flag decides alone.
export function flagProgress(args: AnswerArgs): { zero: number; one: number } {
  const max = maxPoints(args);
  if (max === 0) {
    return { zero: 0, one: 0 };
  }
  const { byWriter, byOthers } = answerPointsGiven(args);
  const majoritySize = majority(byOthers.length);
  // Giving the most points is not flagging.
  const countFlags = (numPoints: number): number =>
    numPoints < max
      ? byOthers.filter((pointsGiven) => pointsGiven === numPoints).length +
        (byWriter === numPoints ? majoritySize : 0)
      : 0;
  const numZeros = Math.min(countFlags(0), majoritySize);
  const numOnes = Math.min(countFlags(1), majoritySize - numZeros);
  return { zero: numZeros / majoritySize, one: numOnes / majoritySize };
}

// Whether a player wrote something, not only spaces or punctuation.
export const hasAnswer = ({
  board,
  userId,
  categoryIndex,
}: AnswerArgs): boolean =>
  answerKey(board.answers[categoryIndex][userId], board.language) !== "";

// The players who gave the same answer as a player, them included, in player order.
// Only them when they gave no answer.
export function answerWriters({
  board,
  userId,
  categoryIndex,
}: AnswerArgs): UserId[] {
  const answersByUser = board.answers[categoryIndex];
  const answer = answerKey(answersByUser[userId], board.language);
  if (!answer) {
    return [userId];
  }
  return board.userIds.filter(
    (id) => answerKey(answersByUser[id], board.language) === answer,
  );
}

// Whether another player gave the same answer for the same category.
export const isDuplicateAnswer = (args: AnswerArgs): boolean =>
  answerWriters(args).length > 1;

const write: PM<"write"> = {
  canDo({ board, payload }) {
    const { categoryIndex, answer } = payload;
    return (
      board.phase === "write" &&
      Number.isInteger(categoryIndex) &&
      categoryIndex >= 0 &&
      categoryIndex < board.categories.length &&
      typeof answer === "string" &&
      answer.length <= MAX_ANSWER_LENGTH
    );
  },
  executeNow({ playerboard, payload }) {
    const { answer, categoryIndex } = payload;
    playerboard.answers[categoryIndex] = answer;
  },
};

const emptyAnswers = (numCategories: number): string[] =>
  Array<string>(numCategories).fill("");

const startWriteTimer = (board: B, ts: number, _: SideEffects): void => {
  board.phaseEndsAt = ts + board.writeDuration;
  _.delayMove("endWrite", { round: board.round }, board.writeDuration);
};

const initMove: BM = {
  execute({ board, ts, _ }) {
    startWriteTimer(board, ts, _);
  },
};

const startReviewTimer = (
  board: B,
  ts: number,
  _: SideEffects,
  duration: number,
): void => {
  board.phaseEndsAt = ts + duration;
  const { round, categoryIndex } = board;
  _.delayMove("reviewTimeUp", { round, categoryIndex }, duration);
};

const restartReviewTimer = (board: B, ts: number): void => {
  if (board.reviewDeadline !== null) {
    board.phaseEndsAt = Math.min(
      ts + board.reviewDuration,
      board.reviewDeadline,
    );
  }
};

// Skip the categories without answers, and end the review after the last one. Then
// wait for a first player to be ready, unless there is nothing to vote on.
function startCategoryReview(
  board: B,
  categoryIndex: number,
  ts: number,
  _: SideEffects,
): void {
  const { userIds, categories } = board;
  if (categoryIndex === categories.length) {
    endReview(board, ts, _);
    return;
  }
  if (!userIds.some((userId) => hasAnswer({ board, userId, categoryIndex }))) {
    startCategoryReview(board, categoryIndex + 1, ts, _);
    return;
  }
  board.categoryIndex = categoryIndex;
  board.reviewDeadline = null;
  if (userIds.some((userId) => canScore({ board, userId, categoryIndex }))) {
    board.phaseEndsAt = null;
  } else {
    startReviewTimer(board, ts, _, board.quickReviewDuration);
  }
}

const endWrite: BM<EndWritePayload> = {
  execute({ board, playerboards, payload, ts, _ }) {
    if (board.phase !== "write" || board.round !== payload.round) {
      return;
    }
    board.phase = "review";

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

    startCategoryReview(board, 0, ts, _);
  },
};

// The first click gives an answer 0 points, each next one a point more, and back to
// its most points removes the flag. 0 first because most flags mean that an answer
// doesn't count.
const flag: PM<"flag"> = {
  canDo({ board, payload }) {
    const { categoryIndex, writerId } = payload;
    return (
      board.phase === "review" &&
      categoryIndex === board.categoryIndex &&
      board.userIds.includes(writerId) &&
      canScore({ board, userId: writerId, categoryIndex })
    );
  },
  executeNow({ board, userId, payload, ts }) {
    const { categoryIndex, writerId } = payload;
    const max = maxPoints({ board, userId: writerId, categoryIndex });
    const flags = board.flags[categoryIndex][writerId];
    const newPointsGiven = flags[userId] === undefined ? 0 : flags[userId] + 1;
    if (newPointsGiven === max) {
      delete flags[userId];
    } else {
      flags[userId] = newPointsGiven;
    }
    restartReviewTimer(board, ts);
  },
};

const notReady = (userIds: UserId[]): Record<UserId, boolean> =>
  Object.fromEntries(userIds.map((userId) => [userId, false]));

const everyoneIsReady = (board: B): boolean =>
  board.userIds.every((userId) => board.isReady[userId]);

export const totalPoints = (points: B["points"], userId: UserId): number =>
  sum(points.map((pointsByUser) => pointsByUser[userId] ?? 0));

// Add up the points of the round and show the leaderboard. The match ends after the
// last round.
// On the leaderboard of the last round.
export function matchHasEnded(board: B): boolean {
  return board.phase === "leaderboard" && board.round === board.numRounds - 1;
}

function endReview(board: B, ts: number, _: SideEffects): void {
  const { userIds } = board;

  board.points.push(
    Object.fromEntries(
      userIds.map((userId) => [userId, roundPoints(board, userId)]),
    ),
  );
  board.phase = "leaderboard";

  if (matchHasEnded(board)) {
    board.phaseEndsAt = null;
    _.endMatch();
    for (const userId of userIds) {
      _.logPlayerStat(userId, "score", totalPoints(board.points, userId));
    }
    return;
  }

  board.phaseEndsAt = ts + board.leaderboardDuration;
  _.delayMove(
    "startRound",
    { round: board.round + 1 },
    board.leaderboardDuration,
  );
}

function nextCategory(board: B, ts: number, _: SideEffects): void {
  board.isReady = notReady(board.userIds);
  startCategoryReview(board, board.categoryIndex + 1, ts, _);
}

const ready: PM<"ready"> = {
  canDo({ board, payload }) {
    return (
      board.phase === "review" &&
      board.categoryIndex === payload.categoryIndex &&
      typeof payload.isReady === "boolean"
    );
  },
  executeNow({ board, userId, payload, ts, _ }) {
    board.isReady[userId] = payload.isReady;

    if (everyoneIsReady(board)) {
      nextCategory(board, ts, _);
    } else if (payload.isReady && board.phaseEndsAt === null) {
      // The first player to be ready starts the timer.
      board.reviewDeadline = ts + board.maxReviewDuration;
      startReviewTimer(board, ts, _, board.reviewDuration);
    }
  },
};

// We can't cancel a delayed move: instead of scheduling one for each flag change,
// the pending one schedules another when a flag change restarted the timer.
const reviewTimeUp: BM<ReviewTimeUpPayload> = {
  execute({ board, payload, ts, _ }) {
    if (
      board.phase !== "review" ||
      board.round !== payload.round ||
      board.categoryIndex !== payload.categoryIndex ||
      board.phaseEndsAt === null
    ) {
      return;
    }
    if (ts < board.phaseEndsAt) {
      _.delayMove("reviewTimeUp", payload, board.phaseEndsAt - ts);
    } else {
      nextCategory(board, ts, _);
    }
  },
};

function startRound({
  board,
  playerboards,
  secretboard,
  ts,
  _,
}: {
  board: B;
  playerboards: Record<UserId, PB>;
  secretboard: SB;
  ts: number;
  _: SideEffects;
}): void {
  board.round++;
  board.phase = "write";
  board.letter = secretboard.letters[board.round];
  board.answers = [];
  board.flags = [];
  board.isReady = notReady(board.userIds);
  for (const userId of board.userIds) {
    playerboards[userId].answers = emptyAnswers(board.categories.length);
  }
  startWriteTimer(board, ts, _);
}

const nextRound: PM<"nextRound"> = {
  canDo({ board, payload }) {
    return (
      board.phase === "leaderboard" &&
      !matchHasEnded(board) &&
      board.round === payload.round &&
      typeof payload.isReady === "boolean"
    );
  },
  executeNow({ board, userId, payload }) {
    board.isReady[userId] = payload.isReady;
  },
  // In `execute` because the next letter is in the secret board.
  execute(options) {
    if (everyoneIsReady(options.board)) {
      startRound(options);
    }
  },
};

// When the leaderboard's timer runs out.
const startRoundMove: BM<StartRoundPayload> = {
  execute(options) {
    const { board, payload } = options;
    // Everyone might have been ready before the end of the timer.
    if (board.phase === "leaderboard" && board.round === payload.round - 1) {
      startRound(options);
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
    const letters = random.sample(LETTERS[language], { size: NUM_ROUNDS });

    const board: B = {
      language,
      categories: random.sample(CATEGORIES[language], { size: NUM_CATEGORIES }),
      numRounds: NUM_ROUNDS,
      writeDuration: WRITE_DURATION,
      leaderboardDuration: LEADERBOARD_DURATION,
      reviewDuration: REVIEW_DURATION,
      maxReviewDuration: MAX_REVIEW_DURATION,
      quickReviewDuration: QUICK_REVIEW_DURATION,
      round: 0,
      categoryIndex: 0,
      userIds: players,
      answers: [],
      flags: [],
      letter: letters[0],
      phase: "write" as const,
      phaseEndsAt: null,
      reviewDeadline: null,
      isReady: notReady(players),
      points: [],
    };

    const playerboards: Record<UserId, PB> = {};

    for (const userId of players) {
      playerboards[userId] = { answers: emptyAnswers(board.categories.length) };
    }

    return { board, playerboards, secretboard: { letters } };
  },
  playerMoves: { write, flag, ready, nextRound },
  boardMoves: {
    [INIT_MOVE]: initMove,
    endWrite,
    reviewTimeUp,
    startRound: startRoundMove,
  },
  gameSettings,
  playerStats,
  minPlayers: 1,
  maxPlayers: 10,
} satisfies Game<GS, PMT, BMT>;

export type G = typeof game;

export { flag, game, nextRound, ready, write };
