# Simpluxe CRM Copilot Instructions

Follow all instructions and **Mandatory Frontend Engineering Standards** in [AGENTS.md](../AGENTS.md) and [web/AGENTS.md](../web/AGENTS.md) for every task.

- Reuse existing shadcn/ui primitives (`web/shared/ui/`), shared components (`web/shared/components/`), the `cn()` utility (`web/shared/lib/utils.ts`), and semantic theme tokens (`web/app/globals.css`) per [web/docs/design-system/README.md](../web/docs/design-system/README.md).
- Follow Tailwind CSS v4 conventions. Do not introduce arbitrary values/px/hardcoded colors, static inline styles, new tokens, or alternative UI libraries without explicit approval.
- Follow `web/eslint.config.mjs` and `web/.prettierrc`. Avoid unsafe type assertions, duplicate logic, and unrelated changes.
- Before finishing, review changed files against `AGENTS.md` and run ESLint, formatting, TypeScript (`npx tsc --noEmit`), design system compliance checks, relevant tests, and `npm run build` when applicable. Never disable or bypass quality checks.
- If a requirement conflicts with these rules, stop and request explicit approval.
