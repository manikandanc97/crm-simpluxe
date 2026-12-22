---
name: forms-data-stack
description: Implement Simpluxe CRM form validation, query and mutation lifecycle, or client state using React Hook Form, Zod, TanStack Query, and Zustand.
---

# forms-data-stack

- Check installed APIs against `web/package-lock.json`. Verified at setup were React Hook Form 7.75.0, Zod 4.6.7, TanStack Query 5.100.9, Zustand 5.0.13, and @hookform/resolvers 5.2.2.
- Start with [shared validation](../../../web/shared/validations/index.ts), adjacent feature schemas and hooks, and shared form components. Use the existing Zod schema with the resolver where client and server contracts match. Account for optional and empty values, schema transforms, and edit defaults. Validate trusted mutations again on the server.
- Keep pending and field errors with the form or mutation. Use the shared submit and field components, prevent repeated submits, retain user input on failure, and report actionable errors.
- Use [the shared QueryClient](../../../web/app/providers.tsx) and feature query keys. Include tenant and relevant filters or params in keys for scoped data. Invalidate the affected lists and details after writes and preserve session and workspace cache resets. Keep query data in Query, form inputs in React Hook Form, and navigable filters in existing URL state.
- Reserve `web/shared/store/` for shared client UI state. Subscribe to needed slices and avoid copying remote or derived data into the store. Consult [React Hook Form](https://react-hook-form.com/docs), [Zod](https://zod.dev/), [TanStack Query v5](https://tanstack.com/query/v5/docs/framework/react/overview), and [Zustand](https://zustand.docs.pmnd.rs/) for library specifics.
