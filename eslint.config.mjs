import {
  eslintPreset,
  variableNaming,
} from "@byronbroughten/code-style/eslint";
import { defineConfig } from "eslint/config";

export default defineConfig(
  ...eslintPreset,
  // These are the structural utilities the style doc keeps `for…in` for.
  { rules: { "style/no-for-in": "off" } },
  // No class here extends anything but an `Error` family.
  { rules: { "style/extends-only-error": "error" } },
  // Domain-free utilities keep bare T, K and V, with no constraint.
  {
    files: ["src/**/*.ts"],
    rules: {
      "@typescript-eslint/naming-convention": ["error", variableNaming],
      "style/generic-constraint": "off",
    },
  },
  // The structural bundles' generic gymnastics are the one place a cast needs no disable comment; their tests follow the rule.
  {
    files: ["src/Obj.ts", "src/Obj/**/*.ts", "src/Arr.ts"],
    ignores: ["**/*.test.ts"],
    rules: { "@typescript-eslint/consistent-type-assertions": "off" },
  },
  // Its tests run without per-file isolation.
  {
    files: ["**/*.test.ts"],
    rules: { "style/test-module-isolation": "error" },
  },
);
