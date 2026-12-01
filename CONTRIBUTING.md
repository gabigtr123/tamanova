# Contributing to TamaNova

Thank you for considering contributing to **TamaNova**! Every bug report, feature idea, UI polish, and pull request helps keep the project thriving.

## Getting Started

1. Fork the repository and clone your fork locally.
2. Ensure you have **Node.js >= 20** installed.
3. Install dependencies:
   ```bash
   npm install
   ```
4. Start the local dev server:
   ```bash
   npm run dev
   ```

## Development Workflow

1. Create a descriptive feature branch from `main`:
   ```bash
   git checkout -b feat/your-feature-name
   ```
2. Write clean, strictly typed TypeScript (`strict: true`) and Vanilla CSS using the design tokens in `src/styles/tokens.css`.
3. Add or update unit tests in `tests/` for any simulation, storage, or game logic changes.
4. Run the complete quality verification suite before opening a PR:
   ```bash
   npm run check
   ```
   This verifies:
   - Prettier formatting (`npm run format:check`)
   - ESLint (`npm run lint`)
   - TypeScript type checking (`npm run typecheck`)
   - Vitest unit tests (`npm run test`)
   - Production Vite bundle (`npm run build`)
   - PWA manifest, icons, and Service Worker integrity (`npm run verify:pwa`)

## Building the Android Wrapper

If your change affects the Android wrapper under `android/`:

```bash
npm run android:sync
gradle -p android assembleDebug
```

## Commit Style

We recommend [Conventional Commits](https://www.conventionalcommits.org/):

- `feat: add new habitat weather mode`
- `fix: preserve sleep state across offline catch-up`
- `docs: clarify Android APK build steps`
- `test: cover adult evolution branching`

## Code of Conduct

Please note that this project follows the [Code of Conduct](CODE_OF_CONDUCT.md). By participating, you agree to uphold its standards.
