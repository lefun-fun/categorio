import { expect, test } from "vitest";

import { MatchTester } from "@lefun/game";

import {
  flagProgress,
  G,
  game,
  GS,
  isDuplicateAnswer,
  isRepeatAnswer,
  LANGUAGES,
  LETTERS,
  maxPoints,
  points,
  WRITE_DURATION,
} from "./game";

const fillAnswers = (
  match: MatchTester<GS, G>,
  userId: string,
  answers: string[],
) => {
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

  match.fastForward(WRITE_DURATION - 1);
  expect(match.board.phase).toBe("write");
  match.fastForward(1);
  expect(match.board.phase).toBe("review");
  expect(match.board.writeEndsAt).toBe(null);
  expect(match.board.answers[0]).toEqual({ [p0]: "Ant", [p1]: "Apple juice" });
  expect(match.board.answers[1]).toEqual({ [p0]: "Ant", [p1]: "" });

  expect(() =>
    match.makeMove(p0, "write", { categoryIndex: 0, answer: "Avocado" }),
  ).toThrow();

  const flag = (userId: string, categoryIndex: number, writerId: string) =>
    match.makeMove(userId, "flag", { categoryIndex, writerId });

  flag(p0, 0, p1);
  expect(match.board.flags[0][p1][p0]).toBe(1);
  flag(p0, 0, p1);
  expect(match.board.flags[0][p1][p0]).toBe(0);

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

  // We stay on the last category for now.
  const last = numCategories - 1;
  match.makeMove(p0, "ready", { categoryIndex: last, isReady: true });
  match.makeMove(p1, "ready", { categoryIndex: last, isReady: true });
  expect(match.board.categoryIndex).toBe(last);
});

test("isRepeatAnswer", () => {
  const answers = [
    { a: "Apple", b: "" },
    { a: " apple ", b: "" },
    { a: "Ant", b: "" },
  ];
  const check = (userId: string, categoryIndex: number) =>
    isRepeatAnswer({ answers, userId, categoryIndex });

  expect(check("a", 0)).toBe(false);
  expect(check("a", 1)).toBe(true);
  expect(check("a", 2)).toBe(false);
  // Empty answers are never repeats.
  expect(check("b", 1)).toBe(false);
});

test.each(LANGUAGES)("letters for %s", (language) => {
  for (let i = 0; i < 50; i++) {
    const match = new MatchTester<GS, G>({
      game,
      numPlayers: 1,
      matchSettings: { language },
    });
    expect(LETTERS[language]).toContain(match.board.letter);
  }
});

test("isDuplicateAnswer", () => {
  const answers = [{ a: "Apple", b: " apple ", c: "Ant", d: "", e: "" }];
  const check = (userId: string) =>
    isDuplicateAnswer({ answers, userId, categoryIndex: 0 });

  expect(check("a")).toBe(true);
  expect(check("b")).toBe(true);
  expect(check("c")).toBe(false);
  // Empty answers are never duplicates.
  expect(check("d")).toBe(false);
});

const C = "C";

test("maxPoints", () => {
  const check = (answer: string, letter = C) =>
    maxPoints({
      answers: [{ a: answer }],
      letter,
      userId: "a",
      categoryIndex: 0,
    });

  expect(check("Carnival")).toBe(1);
  expect(check("Coca Cola")).toBe(2);
  expect(check(" coca  cola ")).toBe(2);
  expect(check("Crazy Cool Cat")).toBe(2);
  expect(check("Coca-Cola")).toBe(1);
  expect(check("Cycling Comething lots of letters")).toBe(1);
  expect(check("Écureuil énervé", "E")).toBe(2);
  // Players flag answers that do not start with the letter.
  expect(check("Store")).toBe(1);
  expect(check("")).toBe(0);
  expect(check("  ")).toBe(0);

  // Repeats and duplicates are worth nothing.
  const repeats = [{ a: "Carnival" }, { a: "carnival" }];
  expect(
    maxPoints({ answers: repeats, letter: C, userId: "a", categoryIndex: 1 }),
  ).toBe(0);
  const duplicates = [{ a: "Carnival", b: "Carnaval", c: "carnaval" }];
  expect(
    ["a", "b", "c"].map((userId) =>
      maxPoints({ answers: duplicates, letter: C, userId, categoryIndex: 0 }),
    ),
  ).toEqual([1, 0, 0]);
});

test.each([
  // [answer, points taken away by the writer, then by each other player, points,
  // flag progress towards 0 points and 1 point]
  ["Carnival", 0, [], 1, 0, 0],
  ["Carnival", 0, [1], 0, 1, 0],
  ["Carnival", 0, [1, 0], 1, 0.5, 0],
  ["Carnival", 0, [1, 1], 0, 1, 0],
  ["Carnival", 0, [1, 0, 0], 1, 0.5, 0],
  ["Carnival", 0, [1, 1, 0], 0, 1, 0],
  ["Carnival", 0, [1, 1, 0, 0], 1, 2 / 3, 0],
  ["Coca Cola", 0, [1, 0, 0], 2, 0, 0.5],
  ["Coca Cola", 0, [1, 1, 0], 1, 0, 1],
  ["Coca Cola", 0, [1, 2, 0], 1, 0.5, 0.5],
  ["Coca Cola", 0, [2, 2, 0], 0, 1, 0],
  ["Coca Cola", 0, [2, 2, 1, 0], 1, 2 / 3, 1 / 3],
  // The writer's flags count on their own.
  ["Carnival", 1, [], 0, 1, 0],
  ["Carnival", 1, [0, 0], 0, 1, 0],
  ["Coca Cola", 1, [0, 0], 1, 0, 1],
  ["Coca Cola", 1, [2, 0], 1, 0.5, 0.5],
  ["Coca Cola", 1, [2, 2], 0, 1, 0],
  ["", 0, [], 0, 0, 0],
] as const)(
  "%s flagged %i by its writer and %j by the others: %i points",
  (answer, takenByWriter, takenByOthers, numPoints, zero, one) => {
    const flaggerIds = takenByOthers.map((_, i) => `flagger${i}`);
    const board = {
      answers: [{ writer: answer }],
      letter: C,
      flags: [
        {
          writer: {
            writer: takenByWriter,
            ...Object.fromEntries(
              flaggerIds.map((id, i) => [id, takenByOthers[i]]),
            ),
          },
        },
      ],
      userIds: ["writer", ...flaggerIds],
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
