import { expect, test } from "vitest";

import { reviewOrder } from "./review";

test("reviewOrder", () => {
  const answers: Record<string, string[]> = {
    b: ["Carrot", "carrot"],
    a: ["", "Cat"],
    c: ["", "Cow"],
    g: ["", "Cake"],
    d: ["", "cow "],
    h: ["", "cake"],
    e: ["", "Car"],
    f: ["", ""],
  };
  const userIds = Object.keys(answers);
  const board = {
    language: "en_US" as const,
    answers: [0, 1].map((i) =>
      Object.fromEntries(userIds.map((id) => [id, answers[id][i]])),
    ),
    letter: "C",
    flags: [0, 1].map(() => Object.fromEntries(userIds.map((id) => [id, {}]))),
    userIds,
  };

  expect(reviewOrder(board, 1)).toEqual(["a", "e", "c", "g", "b"]);
});
