import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "node",
    globalSetup: ["tests/global-setup.ts"],
    env: { DATABASE_URL: "file:./test.db", YOUTUBE_API_KEY: "", ANTHROPIC_API_KEY: "", GEMINI_API_KEY: "" },
    // DB integration tests share one SQLite file
    fileParallelism: false,
  },
});
