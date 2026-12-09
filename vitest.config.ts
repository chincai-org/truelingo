import { defineConfig } from "vitest/config";

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify("0.0.0-test"),
    __BUILD_TIMESTAMP__: JSON.stringify("1970-01-01T00:00:00.000Z"),
    __BUILD_MODE__: JSON.stringify("production"),
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    coverage: {
      reporter: ["text", "html"],
    },
  },
});
