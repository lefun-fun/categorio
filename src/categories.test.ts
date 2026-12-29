import { expect, test } from "vitest";

import { CATEGORIES } from "./categories";

test.each(Object.entries(CATEGORIES))("%s categories", (_, categories) => {
  const normalized = categories.map((category) => category.toLowerCase());
  expect(new Set(normalized).size).toBe(categories.length);

  // The longest that fits in an input on a 320px-wide phone.
  const tooLong = categories.filter((category) => category.length > 32);
  expect(tooLong).toEqual([]);
});
