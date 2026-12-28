import { lingui } from "@lingui/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), lingui({ macroTransform: true }), tailwindcss()],
  build: {
    sourcemap: true,
    lib: {
      entry: {
        game: "src/game.ts",
        ui: "src/ui.ts",
      },
      formats: ["es"],
      cssFileName: "index",
    },
    rollupOptions: {
      external: [
        "@lingui/react",
        "react",
        "react/jsx-runtime",
        "react-dom",
        "@lefun/core",
        "@lefun/game",
        "@lefun/ui",
      ],
    },
  },
});
