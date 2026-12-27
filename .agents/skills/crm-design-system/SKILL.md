---
name: crm-design-system
description: Build or review Simpluxe CRM interface layouts, shared components, visual states, and responsive behavior using the repository design system.
---

# crm-design-system

- Start with [the design system](../../../web/docs/design-system/README.md). Open its linked guidance for spacing, typography, colors, tokens, layout, components, responsiveness, and states as needed. Check actual component exports before using names from the docs.
- Reuse the semantic CSS variables in [globals.css](../../../web/app/globals.css) and the primitives under `web/shared/ui/` and `web/shared/components/`. Preserve the CRM theme and workspace accent behavior.
- Follow nearby feature conventions for page shells, toolbars, tables, pagination, and filters. Check that columns and actions remain usable at mobile, tablet, and desktop widths.
- Use the shared form controls, dialog and sheet primitives, feedback components, and skeletons. Preserve labels, focus return, keyboard interaction, and reduced-motion behavior. Distinguish an empty module from filtered results, a fetch error, or a loading state.
- Follow the Mandatory Frontend Engineering Standards in [AGENTS.md](../../../AGENTS.md): no arbitrary Tailwind values/px/hardcoded colors or static inline styles without approval, reuse existing shadcn/ui primitives and `cn()`, and run the required quality checks (ESLint, formatting, `tsc --noEmit`, design system compliance, relevant tests, and build when applicable) before finishing.
