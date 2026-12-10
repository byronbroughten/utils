import {
  eslintPreset,
  variableNaming,
} from "@byronbroughten/code-style/eslint";
import { defineConfig } from "eslint/config";

export default defineConfig(
  ...eslintPreset,
  // These are the structural utilities the style doc keeps `for…in` for.
  { rules: { "style/no-for-in": "off" } },
  // Domain-free utilities keep bare T, K and V.
  {
    files: ["src/**/*.ts"],
    rules: {
      "@typescript-eslint/naming-convention": ["error", variableNaming],
    },
  },
);
