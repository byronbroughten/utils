import { defineConfig } from "vitest/config";

// A workspace root running these tests in a Check slot sets the slot's test workers; with none, at most 2, never the
// machine's core count. A workspace root's run must get the same count it set, or vitest refuses the mismatched project.
function testWorkersOf(env: NodeJS.ProcessEnv): number {
  const count = Number(env.CHECK_SLOT_TEST_WORKERS);
  return Number.isInteger(count) && count > 0 ? count : 2;
}

export default defineConfig({
  test: {
    environment: "node",
    restoreMocks: true,
    unstubGlobals: true,
    maxWorkers: testWorkersOf(process.env),
    include: ["src/**/*.test.ts", "vitest.config.test.ts"],
  },
});
