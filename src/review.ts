import { UserId } from "@lefun/core";

import {
  AnswerArgs,
  answerWriters,
  canScore,
  hasAnswer,
  isDuplicateAnswer,
} from "./game";

// The answers of a category in the review: first the answers that can score, then the
// duplicates, then the answers that already scored. Each answer is its first writer,
// rather than its text, as the writers of a duplicate may spell it differently and
// the review shows one spelling.
export function reviewOrder(
  board: AnswerArgs["board"],
  categoryIndex: number,
): UserId[] {
  const args = (userId: UserId): AnswerArgs => ({
    board,
    userId,
    categoryIndex,
  });
  const rank = (userId: UserId): number =>
    canScore(args(userId)) ? 0 : isDuplicateAnswer(args(userId)) ? 1 : 2;
  return board.userIds
    .filter(
      (userId) =>
        hasAnswer(args(userId)) && answerWriters(args(userId))[0] === userId,
    )
    .map((userId) => ({ userId, rank: rank(userId) }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ userId }) => userId);
}
