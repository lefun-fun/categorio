import { render } from "@lefun/dev-server";

import { game } from "./game";
import { messages as en } from "./locales/en/messages.po";
import { messages as fr } from "./locales/fr/messages.po";

await render({
  gameId: "categorio",
  board: async () => {
    const { Board } = await import("./ui");
    return <Board />;
  },
  game,
  messages: { en, fr },
});
