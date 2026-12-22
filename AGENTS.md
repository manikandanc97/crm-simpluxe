# Simpluxe CRM agent instructions

- For CRM interface work, follow [the repository design system](web/docs/design-system/README.md) and reuse the tokens and shared components it describes. This takes precedence over global design skills that propose their own tokens, components, or design-system files.
- Follow [the web agent instructions](web/AGENTS.md) and use bundled Next.js docs and version-matched vendor references for framework behavior. Apply upstream examples within the installed stack and the CRM's auth, tenant, and data-access rules. Changes to dependencies, cache modes, database configuration, or live services require their own task authorization.
- Use TanStack Query for client queries. Preserve workspace and session cache resets, keep private data out of shared caches, and preserve the app's CSP and OAuth behavior when applying rendering advice.
