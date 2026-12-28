import { UserId } from "@lefun/core";
import { Game, PlayerMove, GameState } from "@lefun/game";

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
  // For each category, how many points each voter gives to each answer.
  // The first `UserId` is the writer of the answer, the second is the voter.
  votes: Record<UserId, Record<UserId, number>>[];
  round: number;
  phase: Phase;
  // The category being reviewed in the "review" phase.
  categoryIndex: number;
  letter: string;
};

export type PB = {
  // The answers as the player is writing them during the "write" phase.
  answers: string[];
};

export type GS = GameState<B, PB>;

type WritePayload = {
  index: number;
  answer: string;
};

type VotePayload = {
  categoryIndex: number;
  // The writer of the answer being voted on.
  userId: UserId;
};

const normalize = (answer: string) => answer.trim().toLowerCase();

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

const write: PlayerMove<GS, WritePayload> = {
  canDo({ board }) {
    return board.phase === "write";
  },
  executeNow({ playerboard, payload }) {
    const { answer, index } = payload;
    playerboard.answers[index] = answer;
  },
  execute({ board, playerboards, userId }) {
    // We are done with this phase when any player has entered all their answers.
    const weAreDone = playerboards[userId].answers.every((a) => a.length > 0);

    if (!weAreDone) {
      return;
    }

    board.phase = "review";
    board.categoryIndex = 0;

    const { userIds, categories } = board;

    board.answers = categories.map((_, categoryIndex) =>
      Object.fromEntries(
        userIds.map((userId) => [
          userId,
          playerboards[userId].answers[categoryIndex],
        ]),
      ),
    );

    // Every answer starts with 1 point from each voter.
    // TODO Deal with 2-pointers.
    const votesForOneAnswer = Object.fromEntries(
      userIds.map((userId) => [userId, 1]),
    );
    board.votes = categories.map(() =>
      Object.fromEntries(
        userIds.map((userId) => [userId, { ...votesForOneAnswer }]),
      ),
    );
  },
};

const vote: PlayerMove<GS, VotePayload> = {
  canDo({ board, userId }) {
    return board.phase === "review" && board.userIds.includes(userId);
  },
  executeNow({ board, userId, payload }) {
    const { categoryIndex, userId: writerId } = payload;
    const votes = board.votes[categoryIndex][writerId];
    // TODO `maxPoints` should be calculated from the answer.
    const maxPoints = 1;
    votes[userId] = (votes[userId] + 1) % (maxPoints + 1);
  },
};

const nextCategory: PlayerMove<GS> = {
  canDo({ board }) {
    // TODO Go to the next round after the last category.
    return (
      board.phase === "review" &&
      board.categoryIndex < board.categories.length - 1
    );
  },
  executeNow({ board }) {
    board.categoryIndex++;
  },
};

const game = {
  initialBoards: ({ players }) => {
    const board: B = {
      categories: CATEGORIES,
      round: 0,
      categoryIndex: 0,
      userIds: players,
      answers: [],
      votes: [],
      // TODO No letter to start with, then a count them and then only we pick the letter.
      letter: "A",
      phase: "write" as const,
    };

    const playerboards: Record<UserId, PB> = {};

    for (const userId of players) {
      playerboards[userId] = {
        answers: Array(NUM_CATEGORIES).fill(""),
      };
    }

    return { board, playerboards };
  },
  playerMoves: { write, vote, nextCategory },
  minPlayers: 1,
  maxPlayers: 10,
} satisfies Game<GS>;

export type G = typeof game;

export { game, nextCategory, vote, write };
