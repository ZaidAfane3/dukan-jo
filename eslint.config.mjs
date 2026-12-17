/* Lint rules (cleanup 17 Dec 2026): ESLint's recommended rules + typescript-eslint's strict set (no `any`, no non-null
   tricks that hide mistakes) + Next.js's own rules (core web vitals) + React's rules of hooks. Run:  npm run lint
   Next 16 no longer runs ESLint in `next build`, so this never slows or blocks a build or a deploy. */
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import nextPlugin from "@next/eslint-plugin-next";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";

export default tseslint.config(
  {
    ignores: ["node_modules/**", ".next/**", ".next-*/**", "public/**", "next-env.d.ts", "prototype/**", "demos/**"],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  nextPlugin.configs["core-web-vitals"],
  {
    files: ["**/*.{ts,tsx,mjs,js}"],
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
    },
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
      "@typescript-eslint/no-explicit-any": "error",
      /* `_name` marks a value left out on purpose (a rest pattern or a parameter a callback must take) */
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none", ignoreRestSiblings: true }],
    },
  },
);
