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
  // The parameter sweep converted every function here.
  { rules: { "style/parameter-shape": "error" } },
  // Domain-free utilities keep bare T, K and V, with no constraint.
  {
    files: ["src/**/*.ts"],
    rules: {
      "@typescript-eslint/naming-convention": ["error", variableNaming],
      "style/generic-constraint": "off",
    },
  },
  // Its tests run without per-file isolation.
  {
    files: ["**/*.test.ts"],
    rules: { "style/test-module-isolation": "error" },
  },
);
