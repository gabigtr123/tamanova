# TamaNova

> **A modernized Tamagotchi-inspired virtual companion PWA for Android & Web** — built with TypeScript, 60fps HTML5 Canvas, procedural Web Audio, offline-first Service Worker caching, and a native Kotlin Android wrapper.

[![CI](https://github.com/gabigtr123/tamanova/actions/workflows/ci.yml/badge.svg)](https://github.com/gabigtr123/tamanova/actions/workflows/ci.yml)
[![Deploy GitHub Pages](https://github.com/gabigtr123/tamanova/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/gabigtr123/tamanova/actions/workflows/deploy-pages.yml)
[![Android APK](https://github.com/gabigtr123/tamanova/actions/workflows/android-apk.yml/badge.svg)](https://github.com/gabigtr123/tamanova/actions/workflows/android-apk.yml)
[![CodeQL](https://github.com/gabigtr123/tamanova/actions/workflows/codeql.yml/badge.svg)](https://github.com/gabigtr123/tamanova/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-4b946a.svg)](LICENSE)

**Live App (GitHub Pages):** **[https://gabigtr123.github.io/tamanova/](https://gabigtr123.github.io/tamanova/)**

---

## Highlights

- **Tactile Modern Hardware UI** — Warm ceramic pocket-console design that adapts seamlessly into a full-viewport (`100dvh`, safe-area aware) native Android app. Includes 4 hardware shell finishes (`Ceramic`, `Matcha`, `Slate`, `Clay`).
- **Living 60fps Canvas Habitat** — Real-time day/night sky cycles (`Dawn`, `Day`, `Dusk`, `Night`), weather modes (`Firefly Breeze`, `Cozy Rain`, `Starfall`), eye-tracking, direct touch petting, floor mess sweeping, and procedural clay-shaded companion animations.
- **Branching 4-Stage Evolution Tree** — Your care habits shape how your companion evolves:

| Stage          | Forms                                                    | How to Reach                                                                            |
| -------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| **Egg**        | `Solar Egg`                                              | Tap to warm it up (or let it hatch naturally)                                           |
| **Baby**       | `Sproutling`                                             | Hatches from your Solar Egg                                                             |
| **Teen**       | `Kitspark` · `Puffkin`                                   | Reach 45 XP (Play-focused → `Kitspark`, Cozy/Rest-focused → `Puffkin`)                  |
| **Nova Adult** | `Solis Fox` · `Volt Lynx` · `Mochi Bear` · `Moss Spirit` | Reach 140 XP (Balanced → `Solis`, Games → `Volt`, Comfort → `Mochi`, Spotless → `Moss`) |

- **Real-Time & Offline Progression** — Automatically simulates elapsed time while the app is closed (capped gently so your pet stays recoverable), summarizes what happened while you were away in the Care Journal, and supports JSON save Backup & Restore.
- **2 Built-in Tactile Mini-Games** — Earn Nova Coins & XP in **Star Catch** (touch-drag/keyboard arcade) and **Memory Pulse** (Web Audio pentatonic rhythm sequence).
- **Boutique, Achievements & Journal** — Unlock 4 habitat room themes (`Sunlit Studio`, `Sakura Loft`, `Star Observatory`, `Glass Terrarium`), 5 wearable accessories (`Cozy Scarf`, `Studio Cans`, `Amber Shades`, `Nova Crown`, `Starlight Halo`), and 10 achievements.
- **Zero-Bloat Audio & Android Haptics** — Synthesized Web Audio chimes and `navigator.vibrate` tactile feedback with zero external audio files.
- **True Offline Android PWA + Native Android APK** — Install straight from Chrome on Android via **Install App**, or download the pre-built native Android `.apk` from the **Android APK** workflow artifacts.

---

## Installing on Android

### Option 1: Install as a PWA (Recommended — Instant Updates)

1. Open **[https://gabigtr123.github.io/tamanova/](https://gabigtr123.github.io/tamanova/)** in Chrome on Android.
2. Tap the **Install** button in the top bar (or Chrome Menu → **Add to Home screen** / **Install app**).
3. Launch TamaNova from your home screen — it runs full-screen, offline, with adaptive icons and quick app shortcuts (**Feed**, **Play**).

### Option 2: Native Android APK

1. Open the **[Android APK Workflow](https://github.com/gabigtr123/tamanova/actions/workflows/android-apk.yml)** and download the latest `tamanova-android-debug-apk` artifact, **or** build locally:
   ```bash
   npm install
   npm run android:sync
   gradle -p android assembleDebug
   ```
2. Install `android/app/build/outputs/apk/debug/app-debug.apk` on your Android device.

---

## Controls

| Action                                 | Touch / Mobile                    | Desktop Keyboard            |
| -------------------------------------- | --------------------------------- | --------------------------- |
| **Warm Egg / Pet Companion**           | Tap companion in habitat          | `Space`                     |
| **Walk Companion**                     | Tap empty floor space             | —                           |
| **Clean Floor Mess**                   | Tap mess or **Clean** dock button | `3`                         |
| **Feed / Play / Clean / Sleep / Care** | Bottom tactile dock               | `1` · `2` · `3` · `4` · `5` |
| **Star Catch Mini-Game**               | Drag finger across sky            | `←` `→` or `A` `D`          |
| **Close Sheet**                        | Tap backdrop / `×`                | `Esc`                       |

---

## Local Development & Quality Checks

Requires **Node.js >= 20**.

```bash
# Install dependencies
npm install

# Start hot-reloading dev server
npm run dev

# Run the complete CI quality suite (format, lint, typecheck, tests, build, PWA check)
npm run check

# Run unit tests with coverage report
npm run test:coverage
```

---

## Project Architecture

```text
tamanova/
├── src/
│   ├── engine/        # Pure deterministic simulation, catalog, time/sky, storage, Web Audio
│   ├── renderer/      # 60fps Retina HTML5 Canvas habitat & procedural clay sprite engine
│   ├── games/         # Star Catch (Canvas arcade) & Memory Pulse (rhythm engine)
│   ├── ui/            # Main UI controller, slide-up sheets, inline SVG icon library
│   └── styles/        # Vanilla CSS tokens (4 shell themes), base layout, components
├── public/            # Web App Manifest, maskable & standard PNG icons, robots.txt
├── android/           # Native Kotlin Android wrapper (AndroidX WebViewAssetLoader, SDK 35)
├── scripts/           # Automated PWA verifier & Android asset sync scripts
├── tests/             # Vitest unit & persistence test suites
└── .github/           # CI, GitHub Pages deploy, Android APK, CodeQL, Dependabot & templates
```

---

## Contributing & Security

- Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md).
- To report a security issue, please review [SECURITY.md](SECURITY.md).
- Released under the [MIT License](LICENSE).
