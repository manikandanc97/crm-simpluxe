# Simpluxe CRM agent instructions

- For CRM interface work, follow [the repository design system](web/docs/design-system/README.md) and reuse the tokens and shared components it describes. This takes precedence over global design skills that propose their own tokens, components, or design-system files.
- Follow [the web agent instructions](web/AGENTS.md) and use bundled Next.js docs and version-matched vendor references for framework behavior. Apply upstream examples within the installed stack and the CRM's auth, tenant, and data-access rules. Changes to dependencies, cache modes, database configuration, or live services require their own task authorization.
- Use TanStack Query for client queries. Preserve workspace and session cache resets, keep private data out of shared caches, and preserve the app's CSP and OAuth behavior when applying rendering advice.

## Mandatory Frontend Engineering Standards

These rules are mandatory for all AI agents and human contributors. They apply to all frontend changes, including new features, bug fixes, refactoring, and UI improvements.

**Repository paths:** shadcn/ui primitives live in `web/shared/ui/` (configured in `web/components.json`), shared CRM components in `web/shared/components/`, the `cn()` utility in `web/shared/lib/utils.ts`, semantic theme tokens in `web/app/globals.css`, design system docs in `web/docs/design-system/README.md`, ESLint config in `web/eslint.config.mjs`, and Prettier config in `web/.prettierrc`.

### 1. Component Architecture

- Always inspect existing components before creating new components.
- Use the project's existing shadcn/ui components as the primary UI primitives.
- If unavailable locally, check the official shadcn/ui registry before creating custom UI.
- Create custom components only when no suitable existing or shadcn component is available.
- Compose custom components using existing primitives and design tokens.
- Never duplicate existing components.
- Do not introduce alternative UI libraries without explicit approval.
- Do not replace the existing shadcn primitive implementation or dependencies arbitrarily.

### 2. Tailwind CSS

- Follow Tailwind CSS v4 conventions.
- Always prefer standard Tailwind utilities.
- Do not introduce arbitrary values, properties, or selectors without an approved exception.
- Never use arbitrary pixel values or hardcoded colors for static application styling.
- Use existing semantic theme tokens.
- Follow the existing spacing, typography, radius, sizing, and breakpoint scales.
- Do not use inline styles for static styling.
- Do not create one-off CSS to bypass these rules.
- New design tokens require explicit approval.
- Preserve approved functional styles in shared shadcn components.
- Use the existing `cn()` utility and component variant conventions.

### 3. Design System

- Maintain visual consistency across all screens.
- Reuse shared buttons, inputs, dialogs, tables, cards, badges, and form components.
- Follow existing layout and responsive patterns.
- Use the existing icon registry.
- Include a matching Lucide icon (`aria-hidden="true"`) on every action button — including dialog/modal/alert-dialog footer buttons (e.g., `X` for Cancel, `Save` or `Check` for Save/Confirm, `Trash2` for Delete, `Plus` for Create/Add, `RefreshCw` for Retry). Swap the icon for `<Loader2 className="animate-spin" aria-hidden="true" />` during pending states. Do not ship text-only action buttons.
- Maintain consistent skeleton and empty states.
- Do not introduce unnecessary gradients, shadows, borders, or animations.
- Preserve accessibility and keyboard navigation.

### 4. Code Consistency

- Follow the existing project architecture.
- Follow existing naming, imports, and TypeScript conventions.
- Follow ESLint and Prettier configuration.
- Do not duplicate business logic.
- Do not introduce unnecessary dependencies.
- Do not use unsafe type assertions to hide errors.
- Avoid unrelated changes and refactoring.

### 5. Mandatory Quality Checks

Before completing any task:

- Review all changed files against these rules.
- Run ESLint and formatting checks (`npm run lint` and Prettier check in `web/`).
- Run TypeScript validation (`npx tsc --noEmit` in `web/`).
- Run design system compliance checks.
- Run relevant tests.
- Run the production build (`npm run build` in `web/`) when applicable.
- Fix all violations introduced by the changes.

Never disable, weaken, bypass, or suppress quality checks to complete a task.

If a requirement conflicts with these rules, stop and request explicit approval.

Do not claim completion while required validation remains unsuccessful or unverified.
