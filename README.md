# TamaNova

> **A modernized minimalist virtual companion PWA for Android & Web** — featuring studio-grade 3D clay/vinyl art, full-bleed architectural sanctuaries, direct gesture-first physics care, Cozy Focus (Pomodoro) mode, live weather sync, offline-first caching, and a native Kotlin Android wrapper.

[![CI](https://github.com/gabigtr123/tamanova/actions/workflows/ci.yml/badge.svg)](https://github.com/gabigtr123/tamanova/actions/workflows/ci.yml)
[![Deploy GitHub Pages](https://github.com/gabigtr123/tamanova/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/gabigtr123/tamanova/actions/workflows/deploy-pages.yml)
[![Android APK](https://github.com/gabigtr123/tamanova/actions/workflows/android-apk.yml/badge.svg)](https://github.com/gabigtr123/tamanova/actions/workflows/android-apk.yml)
[![CodeQL](https://github.com/gabigtr123/tamanova/actions/workflows/codeql.yml/badge.svg)](https://github.com/gabigtr123/tamanova/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-4b946a.svg)](LICENSE)

**Live App (GitHub Pages):** **[https://gabigtr123.github.io/tamanova/](https://gabigtr123.github.io/tamanova/)**

---

## Highlights (v2.0)

- **Studio-Grade 3D Clay Companion Art** — Bespoke 512×512 vinyl/clay designer-toy figures for all 8 evolution forms, precached offline as lightweight WebP sprites (~175 KB total) and animated at 60fps with spring physics, breathing, tilt, and soft studio shadows.
- **Full-Bleed Minimalist Sanctuary UI** — Edge-to-edge architectural sanctuaries (`Sunlit Loft`, `Sakura Terrace`, `Nordic Observatory`, `Botanical Glasshouse`) with panoramic arched windows, volumetric light shafts, floating frosted-glass HUD, whisper-quiet vital strip, and a 4-action floating capsule dock.
- **Gesture-First Physics Care** — **Drag-to-Feed** treats straight into your companion's sanctuary, **stroke-to-pet** with haptic heart trails, or **toss a bouncy physics ball** that your companion chases and bats back.
- **Cozy Focus Mode (Pomodoro) & Ambient Soundscapes** — Work or study alongside your companion (who equips studio headphones!) with procedural Web Audio **Soft Rain**, **Warm Hearth**, and **Night Crickets** soundscapes.
- **Live Real-World Weather Sync** — Optional one-tap **Open-Meteo** sync reflects your real local temperature and sky (`Clear`, `Rain`, `Snow`, `Clouds`) right outside the sanctuary window, with offline fallback.
- **Daily Streaks, Personality Traits & Studio Snapshot** — Claim daily streak gifts, unlock organic personality traits (`Playful`, `Zen`, `Foodie`, `Spotless`, `Focused`, `Night Owl`), and share 1080×1350 **Studio Snapshot** postcards via Android's native Share Sheet.
- **Branching 4-Stage Evolution Tree** — Your care habits shape how your companion evolves:

| Stage          | Forms                                                    | How to Reach                                                                            |
| -------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| **Egg**        | `Solar Egg`                                              | Tap to warm it up (or let it hatch naturally)                                           |
| **Baby**       | `Sproutling`                                             | Hatches from your Solar Egg                                                             |
| **Teen**       | `Kitspark` · `Puffkin`                                   | Reach 45 XP (Play-focused → `Kitspark`, Cozy/Rest-focused → `Puffkin`)                  |
| **Nova Adult** | `Solis Fox` · `Volt Lynx` · `Mochi Bear` · `Moss Spirit` | Reach 140 XP (Balanced → `Solis`, Games → `Volt`, Comfort → `Mochi`, Spotless → `Moss`) |

- **2 Built-in Tactile Mini-Games** — Earn Nova Coins & XP in **Star Catch** (touch-drag/keyboard arcade featuring your 3D companion) and **Memory Pulse** (Web Audio pentatonic rhythm sequence).
- **True Offline Android PWA + Native Android APK** — Install straight from Chrome on Android via **Install**, or download the pre-built native Android `.apk` from the **Android APK** workflow artifacts.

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

| Action                            | Touch / Mobile                                    | Desktop Keyboard   |
| --------------------------------- | ------------------------------------------------- | ------------------ |
| **Warm Egg / Pet / Stroke**       | Tap or rub companion in sanctuary                 | `Space`            |
| **Drag-to-Feed**                  | Open **Care → Drag-to-Feed** and drag food to pet | `1`                |
| **Toss Bouncy Ball / Mini-Games** | Tap **Play** (and tap ball in-room to bat it!)    | `2`                |
| **Cozy Focus & Ambient Audio**    | Tap **Focus**                                     | `3`                |
| **Rooms, Wardrobe & Snapshot**    | Tap **Studio**                                    | `4`                |
| **Profile, Traits & Daily Gift**  | Tap companion name pill or vital strip            | —                  |
| **Star Catch Mini-Game**          | Drag finger across sky                            | `←` `→` or `A` `D` |
| **Close Sheet**                   | Tap backdrop / `×`                                | `Esc`              |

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
│   ├── engine/        # Pure deterministic simulation, focus timer, live weather, catalog, storage, Web Audio
│   ├── renderer/      # Full-bleed architectural sanctuary, 3D WebP sprite engine & Studio Snapshot exporter
│   ├── games/         # Star Catch (Canvas arcade) & Memory Pulse (rhythm engine)
│   ├── ui/            # Minimalist floating HUD controller, slide-up sheets, inline SVG icon library
│   └── styles/        # Vanilla CSS tokens (4 finishes), full-bleed base layout, frosted glass components
├── public/            # Web App Manifest, maskable PNG icons, 8 studio 3D clay WebP sprites, robots.txt
├── android/           # Native Kotlin Android wrapper (AndroidX WebViewAssetLoader, SDK 35)
├── scripts/           # Automated PWA & sprite budget verifier + Android asset sync
├── tests/             # Vitest unit, persistence, focus, and weather test suites
└── .github/           # CI, GitHub Pages deploy, Android APK, CodeQL, Dependabot & templates
```

---

## Contributing & Security

- Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md).
- To report a security issue, please review [SECURITY.md](SECURITY.md).
- Released under the [MIT License](LICENSE).
