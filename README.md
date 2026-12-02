# TamaNova

> **A modernized minimalist virtual companion PWA for Android & Web** — featuring studio-grade 3D clay/vinyl art, full-bleed architectural sanctuaries, direct gesture-first physics care, Cozy Focus (Pomodoro) mode, live weather sync, offline-first caching, and a native Kotlin Android wrapper.

[![CI](https://github.com/gabigtr123/tamanova/actions/workflows/ci.yml/badge.svg)](https://github.com/gabigtr123/tamanova/actions/workflows/ci.yml)
[![Deploy GitHub Pages](https://github.com/gabigtr123/tamanova/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/gabigtr123/tamanova/actions/workflows/deploy-pages.yml)
[![Android APK](https://github.com/gabigtr123/tamanova/actions/workflows/android-apk.yml/badge.svg)](https://github.com/gabigtr123/tamanova/actions/workflows/android-apk.yml)
[![CodeQL](https://github.com/gabigtr123/tamanova/actions/workflows/codeql.yml/badge.svg)](https://github.com/gabigtr123/tamanova/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-4b946a.svg)](LICENSE)

**Live App (GitHub Pages):** **[https://gabigtr123.github.io/tamanova/](https://gabigtr123.github.io/tamanova/)**

---

## Highlights (v4.0)

- **Real-Time 3D Sculpted Companions (Three.js WebGL)** — All 8 evolution forms (`Solar Egg`, `Sproutling`, `Kitspark`, `Puffkin`, `Solis Fox`, `Volt Lynx`, `Mochi Bear`, `Moss Spirit`) are sculpted in real-time 3D with velvety plush/clay PBR sheen, glossy eyes with dual specular catchlights, natural blinking, smooth 3D head/eye pointer tracking, wagging fluffy tails, waving arms, interactive drag-to-orbit peek, 3D accessories, and an automatic **3D Red Rain Umbrella** when it rains!
- **Bright 3D Studio Loft + Pure OLED Black Studio** — Switch in 1 tap from the top HUD between a warm sunlit 3D studio with braided rug and a pitch-black **Pure OLED Studio** with dramatic 3-point Pixar lighting & crisp editorial callout typography (plus unlockable `Sakura Terrace`, `Nordic Observatory`, and `Botanical Glasshouse` 3D stages).
- **Nova Expeditions & 2-Choice Story Discoveries** — Send your companion to `Cedar Woods`, `Sakura Market`, `Cloud Peak`, or `Starlight Pier` (`30s / 3m / 10m`, completes offline!) to experience interactive 2-choice stories, collect 12 souvenirs, and forage rare cooking ingredients.
- **Daily Micro-Habits, 7-Day Mood Mosaic & Guided 4-4-4 Breathing** — Check off personal daily micro-habits, log your daily mood into a 7-day mosaic, or start a 60-second guided breathing session with a pulsing translucent halo synced to your companion.
- **Interactive Placeable Sanctuary Props** — Place up to 2 animated props (`Vinyl Turntable`, `Matcha Tea Tray`, `Star Floor Cushion`, `Warm Paper Lamp`) directly on your sanctuary floorboards and tap them for cozy particles and chimes.
- **Nova Codex, Hall of Memories & DIY Craft Kitchen** — Track all 8 species (with unlock hints), 12 expedition souvenirs, retired companions preserved across New Egg resets, craft 4 gourmet recipes from foraged ingredients, and redeem secret gift codes (`NOVA2026`, `MOCHILOVE`, `STARLIGHT`, `ZENFLOW`).
- **Serverless Friend Playdates ("Nova Pass") & Duo Snapshots** — Exchange copyable `NOVA:...` codes with friends or 1-tap invite neighbors (`Yuki`, `Hana`, `Boba`) to hang out live on your sanctuary rug and capture 1080×1350 **Duo Studio Snapshot** postcards!
- **Gesture-First Physics Care, Cozy Focus & Live Weather** — **Drag-to-Feed**, **stroke-to-pet**, bouncy physics **Toy Ball**, Pomodoro **Cozy Focus** with procedural Web Audio soundscapes (`Soft Rain`, `Warm Hearth`, `Night Crickets`), and optional **Open-Meteo** live local weather sync.
- **Branching 4-Stage Evolution Tree** — Your care habits shape how your companion evolves:

| Stage          | Forms                                                    | How to Reach                                                                            |
| -------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| **Egg**        | `Solar Egg`                                              | Tap to warm it up (or let it hatch naturally)                                           |
| **Baby**       | `Sproutling`                                             | Hatches from your Solar Egg                                                             |
| **Teen**       | `Kitspark` · `Puffkin`                                   | Reach 45 XP (Play-focused → `Kitspark`, Cozy/Rest-focused → `Puffkin`)                  |
| **Nova Adult** | `Solis Fox` · `Volt Lynx` · `Mochi Bear` · `Moss Spirit` | Reach 140 XP (Balanced → `Solis`, Games → `Volt`, Comfort → `Mochi`, Spotless → `Moss`) |

- **2 Built-in Tactile Mini-Games** — Earn Nova Coins & XP in **Star Catch** (touch-drag/keyboard arcade) and **Memory Pulse** (Web Audio pentatonic rhythm sequence).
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
