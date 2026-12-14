import js from "@eslint/js";
import tseslint from "typescript-eslint";

const providerPattern = {
  group: ["pg", "pg/**", "@supabase/**", "express", "express/**", "helmet", "express-rate-limit"],
  message: "Only the infrastructure and interface layers may use Postgres, Supabase or Express.",
};
const interfaceOnlyPattern = {
  group: ["express", "express/**", "helmet", "express-rate-limit"],
  message: "Only the interface layer may use Express.",
};
const infraOnlyPattern = {
  group: ["pg", "pg/**", "@supabase/**"],
  message: "Only the infrastructure layer may use Postgres or Supabase.",
};
const zodPattern = {
  group: ["zod", "zod/**"],
  message: "Input validation belongs to the interface layer.",
};

const restrict = (...patterns) => ({
  "no-restricted-imports": ["error", { patterns }],
});

export default tseslint.config(
  { ignores: ["lib/**", "node_modules/**", "coverage/**", "jest.config.js", "scripts/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
    },
  },
  // Clean Architecture dependency rule: dependencies only point inwards.
  {
    files: ["src/domain/**/*.ts"],
    rules: restrict(
      providerPattern,
      zodPattern,
      {
        group: ["**/application/**", "**/infrastructure/**", "**/interface/**"],
        message: "The domain layer depends on nothing else.",
      },
    ),
  },
  {
    files: ["src/application/**/*.ts"],
    rules: restrict(
      providerPattern,
      zodPattern,
      {
        group: ["**/infrastructure/**", "**/interface/**"],
        message: "The application layer only depends on the domain.",
      },
    ),
  },
  {
    files: ["src/infrastructure/**/*.ts"],
    rules: restrict(interfaceOnlyPattern, zodPattern, {
      group: ["**/interface/**"],
      message: "Infrastructure must not depend on the interface layer.",
    }),
  },
  {
    files: ["src/interface/**/*.ts"],
    rules: restrict(infraOnlyPattern),
  },
);
