import { expect, test } from "vitest";

import { MatchTester } from "@lefun/game";

import {
  G,
  game,
  GS,
  isRepeatAnswer,
  LANGUAGES,
  LETTERS,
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

test("write, review and vote", () => {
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

  expect(match.board.votes[0][p1][p0]).toBe(1);
  match.makeMove(p0, "vote", { categoryIndex: 0, writerId: p1 });
  expect(match.board.votes[0][p1][p0]).toBe(0);
  match.makeMove(p0, "vote", { categoryIndex: 0, writerId: p1 });
  expect(match.board.votes[0][p1][p0]).toBe(1);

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
