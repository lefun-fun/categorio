import { expect, test } from "vitest";

import { MatchTester } from "@lefun/game";

import {
  AnswerArgs,
  answerWriters,
  canScore,
  flagProgress,
  G,
  game,
  GS,
  isAlreadyScored,
  isDuplicateAnswer,
  Language,
  LANGUAGES,
  LETTERS,
  MAX_ANSWER_LENGTH,
  maxPoints,
  points,
  roundPoints,
} from "./game";

const fillAnswers = (
  match: MatchTester<GS, G>,
  userId: string,
  answers: string[],
): void => {
  answers.forEach((answer, categoryIndex) => {
    match.makeMove(userId, "write", { categoryIndex, answer });
  });
};

test("write, review and flag", () => {
  const match = new MatchTester<GS, G>({ game, numPlayers: 2 });
  const [p0, p1] = match.board.userIds;
  const numCategories = match.board.categories.length;

  match.makeMove(p1, "write", { categoryIndex: 0, answer: "Apple juice" });

  // Filling all the answers does not end the phase: only the timer does.
  fillAnswers(match, p0, Array<string>(numCategories).fill("Ant"));
  expect(match.board.phase).toBe("write");

  match.fastForward(match.board.writeDuration - 1);
  expect(match.board.phase).toBe("write");
  match.fastForward(1);
  expect(match.board.phase).toBe("review");
  expect(match.board.answers[0]).toEqual({ [p0]: "Ant", [p1]: "Apple juice" });
  expect(match.board.answers[1]).toEqual({ [p0]: "Ant", [p1]: "" });

  expect(() =>
    match.makeMove(p0, "write", { categoryIndex: 0, answer: "Avocado" }),
  ).toThrow();

  const flag = (
    userId: string,
    categoryIndex: number,
    writerId: string,
  ): void => match.makeMove(userId, "flag", { categoryIndex, writerId });

  flag(p0, 0, p1);
  expect(match.board.flags[0][p1]).toEqual({ [p0]: 0 });
  flag(p0, 0, p1);
  expect(match.board.flags[0][p1]).toEqual({});

  // Not for another category.
  expect(() => flag(p1, 1, p0)).toThrow();

  // We go to the next category when everyone is ready.
  match.makeMove(p0, "ready", { categoryIndex: 0, isReady: true });
  match.makeMove(p0, "ready", { categoryIndex: 0, isReady: true });
  expect(match.board.categoryIndex).toBe(0);
  match.makeMove(p0, "ready", { categoryIndex: 0, isReady: false });
  match.makeMove(p1, "ready", { categoryIndex: 0, isReady: true });
  expect(match.board.categoryIndex).toBe(0);
  match.makeMove(p0, "ready", { categoryIndex: 0, isReady: true });
  expect(match.board.categoryIndex).toBe(1);
  expect(match.board.isReady).toEqual({ [p0]: false, [p1]: false });

  // Nor an empty or a repeated answer.
  expect(() => flag(p0, 1, p1)).toThrow();
  expect(() => flag(p1, 1, p0)).toThrow();

  // A late click for the previous category does not count for this one.
  expect(() =>
    match.makeMove(p0, "ready", { categoryIndex: 0, isReady: true }),
  ).toThrow();

  for (let i = 1; i < numCategories - 1; i++) {
    match.makeMove(p0, "ready", { categoryIndex: i, isReady: true });
    match.makeMove(p1, "ready", { categoryIndex: i, isReady: true });
    expect(match.board.categoryIndex).toBe(i + 1);
  }

  // Then the leaderboard. p0's "Ant" only counts once, for the first category.
  const last = numCategories - 1;
  match.makeMove(p0, "ready", { categoryIndex: last, isReady: true });
  match.makeMove(p1, "ready", { categoryIndex: last, isReady: true });
  expect(match.board.phase).toBe("leaderboard");
  expect(match.board.points).toEqual([{ [p0]: 1, [p1]: 1 }]);
});

const reviewEverything = (match: MatchTester<GS, G>): void => {
  while (match.board.phase === "review") {
    const { userIds, categoryIndex } = match.board;
    for (const userId of userIds) {
      match.makeMove(userId, "ready", { categoryIndex, isReady: true });
    }
  }
};

test("flagging a 2-point answer gives it 0, then 1, then removes the flag", () => {
  const match = new MatchTester<GS, G>({ game, numPlayers: 2 });
  const [p0, p1] = match.board.userIds;
  const { letter } = match.board;
  match.makeMove(p0, "write", {
    categoryIndex: 0,
    answer: `${letter}a ${letter}b`,
  });
  match.fastForward(match.board.writeDuration);

  const flags = [];
  for (let i = 0; i < 3; i++) {
    match.makeMove(p1, "flag", { categoryIndex: 0, writerId: p0 });
    flags.push(match.board.flags[0][p0][p1]);
  }
  expect(flags).toEqual([0, 1, undefined]);
});

test("review timer", () => {
  const match = new MatchTester<GS, G>({ game, numPlayers: 2 });
  const [p0, p1] = match.board.userIds;
  const duration = match.board.reviewDuration;

  match.makeMove(p0, "write", { categoryIndex: 0, answer: "Anything" });
  match.makeMove(p0, "write", { categoryIndex: 1, answer: "Duplicate" });
  match.makeMove(p1, "write", { categoryIndex: 1, answer: "Duplicate" });
  match.fastForward(match.board.writeDuration);

  // The timer starts when a first player is ready, not with a flag change.
  match.makeMove(p1, "flag", { categoryIndex: 0, writerId: p0 });
  match.makeMove(p1, "flag", { categoryIndex: 0, writerId: p0 });
  match.fastForward(10 * duration);
  expect(match.board.categoryIndex).toBe(0);
  expect(match.board.phaseEndsAt).toBe(null);
  match.makeMove(p1, "ready", { categoryIndex: 0, isReady: true });

  // Then a category ends when no one changes a flag for a while.
  match.fastForward(duration - 1);
  match.makeMove(p1, "flag", { categoryIndex: 0, writerId: p0 });
  match.makeMove(p1, "flag", { categoryIndex: 0, writerId: p0 });
  match.makeMove(p1, "flag", { categoryIndex: 0, writerId: p0 });
  // Without scheduling a move for each flag change.
  expect(
    match.delayedMoves.filter(({ name }) => name === "reviewTimeUp"),
  ).toHaveLength(1);
  match.fastForward(duration - 1);
  expect(match.board.categoryIndex).toBe(0);
  match.fastForward(1);
  expect(match.board.categoryIndex).toBe(1);
  expect(match.board.isReady).toEqual({ [p0]: false, [p1]: false });

  // Without an answer that can score, a category ends quickly, without anyone
  // being ready.
  match.fastForward(match.board.quickReviewDuration - 1);
  expect(match.board.categoryIndex).toBe(1);
  match.fastForward(1);
  expect(match.board.phase).toBe("leaderboard");
  expect(match.board.points).toEqual([{ [p0]: 0, [p1]: 0 }]);
});

test("no one can stall a review", () => {
  const match = new MatchTester<GS, G>({ game, numPlayers: 2 });
  const [p0, p1] = match.board.userIds;
  const { reviewDuration, maxReviewDuration } = match.board;

  match.makeMove(p0, "write", { categoryIndex: 0, answer: "Anything" });
  match.fastForward(match.board.writeDuration);
  match.makeMove(p0, "ready", { categoryIndex: 0, isReady: true });

  // p1 keeps changing a flag, without being ready.
  let elapsed = 0;
  while (elapsed + reviewDuration - 1 < maxReviewDuration) {
    match.fastForward(reviewDuration - 1);
    elapsed += reviewDuration - 1;
    match.makeMove(p1, "flag", { categoryIndex: 0, writerId: p0 });
  }
  match.fastForward(maxReviewDuration - elapsed - 1);
  expect(match.board.phase).toBe("review");
  match.fastForward(1);
  expect(match.board.phase).toBe("leaderboard");
});

test("the review skips the categories without answers", () => {
  const match = new MatchTester<GS, G>({ game, numPlayers: 2 });
  const [p0, p1] = match.board.userIds;

  match.makeMove(p0, "write", { categoryIndex: 1, answer: "Anything" });
  match.makeMove(p1, "write", { categoryIndex: 2, answer: " ... " });
  match.fastForward(match.board.writeDuration);
  expect(match.board.categoryIndex).toBe(1);

  match.makeMove(p0, "ready", { categoryIndex: 1, isReady: true });
  match.makeMove(p1, "ready", { categoryIndex: 1, isReady: true });
  expect(match.board.phase).toBe("leaderboard");
});

test("a round without answers goes straight to the leaderboard", () => {
  const match = new MatchTester<GS, G>({ game, numPlayers: 2 });
  match.fastForward(match.board.writeDuration);
  expect(match.board.phase).toBe("leaderboard");
});

test("malformed moves", () => {
  const match = new MatchTester<GS, G>({ game, numPlayers: 2 });
  const [p0] = match.board.userIds;
  const numCategories = match.board.categories.length;

  const writes = [
    { categoryIndex: -1, answer: "" },
    { categoryIndex: numCategories, answer: "" },
    { categoryIndex: 0.5, answer: "" },
    { categoryIndex: "length", answer: "" },
    { categoryIndex: 0, answer: null },
    { categoryIndex: 0, answer: "a".repeat(MAX_ANSWER_LENGTH + 1) },
  ];
  for (const payload of writes) {
    expect(() =>
      match.makeMove(
        p0,
        "write",
        payload as { categoryIndex: number; answer: string },
      ),
    ).toThrow();
  }
  match.makeMove(p0, "write", {
    categoryIndex: 0,
    answer: "a".repeat(MAX_ANSWER_LENGTH),
  });

  match.fastForward(match.board.writeDuration);
  expect(match.board.phase).toBe("review");
  expect(() =>
    match.makeMove(p0, "ready", {
      categoryIndex: 0,
      isReady: "yes" as unknown as boolean,
    }),
  ).toThrow();
});

test("a stale endWrite does nothing", () => {
  const match = new MatchTester<GS, G>({ game, numPlayers: 1 });
  const [p0] = match.board.userIds;
  fillAnswers(match, p0, ["Anything", "Anything else"]);
  match.fastForward(match.board.writeDuration);
  match.makeMove(p0, "ready", { categoryIndex: 0, isReady: true });
  expect(match.board.categoryIndex).toBe(1);

  match._makeBoardMove("endWrite", { round: 0 });
  expect(match.board.phase).toBe("review");
  expect(match.board.categoryIndex).toBe(1);
});

test("rounds", () => {
  const match = new MatchTester<GS, G>({ game, numPlayers: 2 });
  const [p0, p1] = match.board.userIds;
  const { letters } = match.secretboard;

  expect(new Set(letters).size).toBe(match.board.numRounds);
  expect(match.board.letter).toBe(letters[0]);

  // Round 1: p0 scores 1 point.
  match.makeMove(p0, "write", { categoryIndex: 0, answer: "Anything" });
  match.fastForward(match.board.writeDuration);
  reviewEverything(match);
  expect(match.board.phase).toBe("leaderboard");
  expect(match.board.points).toEqual([{ [p0]: 1, [p1]: 0 }]);

  // The next round starts when the timer runs out.
  match.fastForward(match.board.leaderboardDuration - 1);
  expect(match.board.phase).toBe("leaderboard");
  match.fastForward(1);
  expect(match.board.phase).toBe("write");
  expect(match.board.round).toBe(1);
  expect(match.board.letter).toBe(letters[1]);
  expect(match.playerboards[p0].answers[0]).toBe("");

  // Round 2: p1 scores 1 point.
  match.makeMove(p1, "write", { categoryIndex: 0, answer: "Anything" });
  match.fastForward(match.board.writeDuration);
  reviewEverything(match);

  // Or when everyone is ready.
  match.makeMove(p0, "nextRound", { round: 1, isReady: true });
  expect(match.board.phase).toBe("leaderboard");
  match.makeMove(p1, "nextRound", { round: 1, isReady: true });
  expect(match.board.phase).toBe("write");
  expect(match.board.round).toBe(2);
  expect(match.board.letter).toBe(letters[2]);

  // The timer of the previous leaderboard does not start another round.
  match.fastForward(match.board.leaderboardDuration);
  expect(match.board.phase).toBe("write");
  expect(match.board.round).toBe(2);

  // The last round ends the match.
  match.makeMove(p1, "write", { categoryIndex: 0, answer: "Anything" });
  match.fastForward(match.board.writeDuration);
  expect(match.matchHasEnded).toBe(false);
  reviewEverything(match);
  expect(match.board.phase).toBe("leaderboard");
  expect(match.matchHasEnded).toBe(true);
  expect(match.board.phaseEndsAt).toBe(null);
  expect(match.board.points).toEqual([
    { [p0]: 1, [p1]: 0 },
    { [p0]: 0, [p1]: 1 },
    { [p0]: 0, [p1]: 1 },
  ]);
  expect(match.playerStats).toEqual({
    [p0]: [{ key: "score", value: 1 }],
    [p1]: [{ key: "score", value: 2 }],
  });
  expect(() =>
    match.makeMove(p0, "nextRound", { round: 2, isReady: true }),
  ).toThrow();
});

test("an answer only scores once per player", () => {
  const board: AnswerArgs["board"] = {
    language: "en_US",
    answers: ["Carnival", " carnival ", "Coca Cola", "coca cola", "", ""].map(
      (answer) => ({ a: answer }),
    ),
    letter: C,
    flags: Array.from({ length: 6 }, () => ({ a: {} })),
    userIds: ["a"],
  };
  const check = (categoryIndex: number): boolean[] => {
    const args = { board, userId: "a", categoryIndex };
    return [canScore(args), isAlreadyScored(args)];
  };

  expect(check(0)).toEqual([true, false]);
  expect(check(1)).toEqual([false, true]);
  expect(check(2)).toEqual([true, false]);
  expect(check(3)).toEqual([false, true]);
  expect(check(5)).toEqual([false, false]);
  expect(roundPoints(board, "a")).toBe(3);

  // When an earlier answer scores less, the later one can still score more, and
  // only the best one counts.
  board.flags[2].a.a = 1;
  expect(check(3)).toEqual([true, false]);
  expect(roundPoints(board, "a")).toBe(3);
  board.flags[3].a.a = 1;
  expect(check(3)).toEqual([true, true]);
  expect(roundPoints(board, "a")).toBe(2);
});

test.each(LANGUAGES)("letters for %s", (language) => {
  for (let i = 0; i < 50; i++) {
    const match = new MatchTester<GS, G>({
      game,
      numPlayers: 1,
      matchSettings: { language },
    });
    for (const letter of match.secretboard.letters) {
      expect(LETTERS[language]).toContain(letter);
    }
  }
});

// A board with one category.
const answerBoard = (
  answers: Record<string, string>,
  {
    letter = "C",
    language = "en_US",
  }: { letter?: string; language?: Language } = {},
): AnswerArgs["board"] => ({
  language,
  answers: [answers],
  letter,
  flags: [{}],
  userIds: Object.keys(answers),
});

test("isDuplicateAnswer and answerWriters", () => {
  const board = answerBoard({
    a: "Apple",
    b: " apple ",
    c: "Ant",
    d: "",
    e: "",
  });
  const check = (userId: string): boolean =>
    isDuplicateAnswer({ board, userId, categoryIndex: 0 });

  expect(check("a")).toBe(true);
  expect(check("b")).toBe(true);
  expect(check("c")).toBe(false);
  // Empty answers are never duplicates.
  expect(check("d")).toBe(false);

  const writers = (userId: string): string[] =>
    answerWriters({ board, userId, categoryIndex: 0 });
  expect(writers("a")).toEqual(["a", "b"]);
  expect(writers("b")).toEqual(["a", "b"]);
  expect(writers("c")).toEqual(["c"]);
  expect(writers("d")).toEqual(["d"]);

  const isDuplicate = (
    a: string,
    b: string,
    language: Language = "en_US",
  ): boolean =>
    isDuplicateAnswer({
      board: answerBoard({ a, b }, { language }),
      userId: "a",
      categoryIndex: 0,
    });
  expect(isDuplicate("Coca  Cola", "coca cola")).toBe(true);
  expect(isDuplicate("Coca-Cola", "Coca Cola")).toBe(true);
  expect(isDuplicate("CocaCola", "Coca Cola")).toBe(true);
  expect(isDuplicate("Ice cream", "Icecream")).toBe(true);
  expect(isDuplicate("Jus d’orange", "jus d'orange")).toBe(true);
  expect(isDuplicate("Jus d´orange", "jus d'orange")).toBe(true);
  expect(isDuplicate("Œuf", "oeuf")).toBe(true);
  expect(isDuplicate("Москва", "москва")).toBe(true);
  expect(isDuplicate("Москва", "Минск")).toBe(false);
  expect(isDuplicate("?!", "...")).toBe(false);

  // Leading articles don't count.
  expect(isDuplicate("The Beatles", "Beatles", "en_US")).toBe(true);
  expect(isDuplicate("An apple", "apple", "en_US")).toBe(true);
  // An article alone stays, rather than leaving an empty answer.
  expect(isDuplicate("The", "the", "en_US")).toBe(true);
  expect(isDuplicate("Le lion", "Lion", "fr_CA")).toBe(true);
  expect(isDuplicate("L’ours", "ours", "fr_CA")).toBe(true);
  expect(isDuplicate("Les", "les", "fr_CA")).toBe(true);
  expect(isDuplicate("Le lion", "Lion", "en_US")).toBe(false);
});

const C = "C";

test("maxPoints", () => {
  const check = (answer: string, letter = C): number =>
    maxPoints({
      board: answerBoard({ a: answer }, { letter }),
      userId: "a",
      categoryIndex: 0,
    });

  expect(check("Carnival")).toBe(1);
  expect(check("Coca Cola")).toBe(2);
  expect(check(" coca  cola ")).toBe(2);
  expect(check("Crazy Cool Cat")).toBe(2);
  expect(check("Coca-Cola")).toBe(2);
  expect(check("C'est cool")).toBe(2);
  expect(check("Coca Cola Light")).toBe(2);
  expect(check("Car in the street")).toBe(1);
  expect(check("Écureuil énervé", "E")).toBe(2);
  // Players flag answers that do not start with the letter.
  expect(check("Store")).toBe(1);
  expect(check("")).toBe(0);
  expect(check("  ")).toBe(0);
  expect(check("...")).toBe(0);
  // Leading articles don't count.
  expect(check("The Big Bang", "B")).toBe(2);
  // An article alone stays, rather than leaving an empty answer worth nothing.
  expect(check("The", "T")).toBe(1);
  const checkFr = (answer: string, letter: string): number =>
    maxPoints({
      board: answerBoard({ a: answer }, { letter, language: "fr_CA" }),
      userId: "a",
      categoryIndex: 0,
    });
  expect(checkFr("Le Lion", "L")).toBe(1);
  expect(checkFr("La Lune", "L")).toBe(1);
  expect(checkFr("L'Ours Orange", "O")).toBe(2);
  expect(checkFr("C'est cool", "C")).toBe(2);

  // Duplicates are worth nothing.
  const board = answerBoard({ a: "Carnival", b: "Carnaval", c: "carnaval" });
  expect(
    ["a", "b", "c"].map((userId) =>
      maxPoints({ board, userId, categoryIndex: 0 }),
    ),
  ).toEqual([1, 0, 0]);
});

test.each([
  // [answer, flag of the writer, then of each other player, points, flag progress
  // towards 0 points and 1 point]
  ["Carnival", null, [], 1, 0, 0],
  ["Carnival", null, [0], 0, 1, 0],
  ["Carnival", null, [0, null], 1, 0.5, 0],
  ["Carnival", null, [0, 0], 0, 1, 0],
  ["Carnival", null, [0, null, null], 1, 0.5, 0],
  ["Carnival", null, [0, 0, null], 0, 1, 0],
  ["Carnival", null, [0, 0, null, null], 1, 2 / 3, 0],
  ["Coca Cola", null, [1, null, null], 2, 0, 0.5],
  ["Coca Cola", null, [1, 1, null], 1, 0, 1],
  ["Coca Cola", null, [1, 0, null], 1, 0.5, 0.5],
  ["Coca Cola", null, [0, 0, null], 0, 1, 0],
  ["Coca Cola", null, [0, 0, 1, null], 1, 2 / 3, 1 / 3],
  // The writer's flags count on their own.
  ["Carnival", 0, [], 0, 1, 0],
  ["Carnival", 0, [null, null], 0, 1, 0],
  ["Coca Cola", 1, [null, null], 1, 0, 1],
  ["Coca Cola", 1, [0, null], 1, 0.5, 0.5],
  ["Coca Cola", 1, [0, 0], 0, 1, 0],
  ["", null, [], 0, 0, 0],
] as const)(
  "%s flagged %s by its writer and %j by the others: %i points",
  (answer, writerFlag, otherFlags, numPoints, zero, one) => {
    const userIds = ["writer", ...otherFlags.map((_, i) => `flagger${i}`)];
    const flags: Record<string, number> = {};
    [writerFlag, ...otherFlags].forEach((given, i) => {
      if (given !== null) {
        flags[userIds[i]] = given;
      }
    });
    const board = {
      language: "en_US" as const,
      answers: [
        Object.fromEntries(
          userIds.map((id) => [id, id === "writer" ? answer : ""]),
        ),
      ],
      letter: C,
      flags: [{ writer: flags }],
      userIds,
    };
    const args = {
      board,
      userId: "writer",
      categoryIndex: 0,
    };
    expect(points(args)).toBe(numPoints);
    const progress = flagProgress(args);
    expect(progress.zero).toBeCloseTo(zero);
    expect(progress.one).toBeCloseTo(one);
  },
);
