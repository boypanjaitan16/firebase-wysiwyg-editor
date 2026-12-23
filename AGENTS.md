# Repository instructions

- `@boyboni/firebase-wysiwyg-editor` is a TipTap editor for React that keeps its images in Firebase Storage and its documents in Firestore. Read `README.md` before changing behavior, and update it in the same change.
- Write code, comments, tests, and documentation in English.
- Keep the package ESM only, with `firebase`, `react`, `react-dom`, `@tanstack/react-query`, and `@boyboni/firestore-query` as peer dependencies and `lowlight` as an optional peer. Keep the peer ranges in `package.json` and the compatibility table in `README.md` in line with the CI matrix in `.github/workflows/ci.yml`.
- Keep the core entry (`src/index.ts`) free of React, and keep the UI free of component libraries and CSS frameworks: plain elements, `.fbe-*` classes in `src/styles.css`, and `--fbe-*` variables for theming. New user-facing strings go in `src/react/labels.ts`.
- A failed save must leave the stored document and its images as they were: delete what the save uploaded, and delete unused images only after the write succeeds. Cover changes to that flow with tests in `src/save.test.ts` or `src/media.test.ts`.
- Run `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, and `pnpm check:package` for every change. Report the checks you ran and anything left unverified.
- Write commit messages and pull request titles as Conventional Commits. Pull requests are merged with Squash and merge, so the title decides the version bump.
- Never edit `version`, `CHANGELOG.md`, or `.release-please-manifest.json` by hand; release-please owns them.
