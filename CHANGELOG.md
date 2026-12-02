# Changelog

All notable changes to **TamaNova** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [4.0.0] - 2026-12-01

### Added

- **Real-Time 3D Sculpted Companions (Three.js WebGL)**: Replaced static 2D sprite cutouts with real-time 3D sculpted PBR characters for all 8 evolution forms (`Solar Egg`, `Sproutling`, `Kitspark`, `Puffkin`, `Solis Fox`, `Volt Lynx`, `Mochi Bear`, `Moss Spirit`), featuring velvety plush/clay sheen materials, glossy eyes with dual specular catchlights, natural blinking, smooth 3D head/eye pointer tracking, animated ears, wagging fluffy tails, waving arms, and zero cutout artifacts.
- **Pure OLED Black Studio + Bright 3D Studio Toggle**: New free `Pure OLED Studio` dark stage with dramatic 3-point Pixar lighting & crisp editorial typography callout, switchable in 1 tap directly from the top HUD alongside `Sunlit 3D Loft`, `Sakura Terrace`, `Nordic Observatory`, and `Botanical Glasshouse`.
- **Real 3D Accessories, Contextual 3D Rain Umbrella & Interactive 3D Orbit Peek**: Sculpted 3D knit scarf, studio headphones, amber shades, brushed-gold crown, and floating halo that turn with the 3D head, an automatic 3D red rain umbrella whenever it rains, 3D interactive floor props (including a real warm `PointLight` on the paper lamp!), 3D dual-companion playdates, and gentle horizontal drag-to-orbit 3D inspection.

## [3.0.0] - 2026-12-01

### Added

- **Nova Expeditions & 2-Choice Story Discoveries**: Send your companion to 4 destinations (`Cedar Woods`, `Sakura Market`, `Cloud Peak`, `Starlight Pier`) on timed trips (`30s`, `3m`, `10m`) that finish even while offline, unlocking interactive 2-choice stories, 12 collectible souvenirs, and rare recipe ingredients.
- **Daily Micro-Habits, 7-Day Mood Mosaic & Guided 4-4-4 Breathing**: Gentle daily checklist with custom habit creation, daily mood check-in with 7-day emoji mosaic, and a 60-second serene pulsing breathing halo synchronized with your companion.
- **Interactive Placeable Sanctuary Props**: Unlock and place up to 2 tactile props live on the 3D sanctuary floor (`Vinyl Turntable`, `Matcha Tea Tray`, `Star Floor Cushion`, `Warm Paper Lamp`) with idle animation and tap-triggered particles & audio chimes.
- **Nova Codex, Hall of Memories, DIY Craft Kitchen & Secret Gift Codes**: Full 8-species visual Codex with silhouette unlock hints, 12-souvenir shelf, persistent Hall of Memories preserved across New Egg resets, 4 craftable gourmet recipes (`Berry Matcha Parfait`, `Golden Truffle Ramen`, `Starlight Mochi`, `Honey Cedar Elixir`), and secret gift codes (`NOVA2026`, `MOCHILOVE`, `STARLIGHT`, `ZENFLOW`).
- **Serverless Friend Playdates ("Nova Pass") & Duo Snapshots**: Share Base64URL `NOVA:...` passes or invite built-in neighbors (`Yuki`, `Hana`, `Boba`) so a visiting 3D clay companion hangs out live on your sanctuary rug alongside your pet — complete with **Duo Studio Snapshot** postcard export.

## [2.0.0] - 2026-12-01

### Added

- **Studio-Grade 3D Clay / Designer-Toy Companion Art**: Bespoke 512×512 alpha-isolated WebP figures for all 8 evolution forms (`Solar Egg`, `Sproutling`, `Kitspark`, `Puffkin`, `Solis Fox`, `Volt Lynx`, `Mochi Bear`, `Moss Spirit`), animated at 60fps with spring squash-and-stretch, breathing, tilt, and soft studio shadows.
- **Full-Bleed Minimalist Sanctuary UI**: Edge-to-edge architectural sanctuaries with panoramic arched windows, volumetric sunbeams, floating frosted-glass HUD, whisper-quiet vital strip, and a 4-action floating capsule dock.
- **Direct Gesture-First Physics Care**: Drag-to-Feed treats straight onto your companion, stroke-to-pet heart trails, and a bouncy physics Toy Ball your companion chases and bats around the sanctuary.
- **Cozy Focus Companion Mode (Pomodoro) & Ambient Soundscapes**: 1/15/25/45 min focus sessions (companion automatically wears studio headphones) paired with procedural Web Audio soundscapes (`Soft Rain`, `Warm Hearth`, `Night Crickets`).
- **Live Real-World Weather Sync**: Optional Open-Meteo integration syncing real local temperature & weather (`Clear`, `Cloudy`, `Rain`, `Snow`, `Storm`) onto the sanctuary window.
- **Daily Care Streak, Organic Personality Traits & Studio Snapshot**: Daily streak gift bonuses, dynamic traits (`Playful`, `Zen`, `Foodie`, `Spotless`, `Focused`, `Night Owl`), and 1080×1350 shareable Studio Snapshot postcards via Android native Share Sheet.

## [1.0.0] - 2026-12-01

### Added

- Modern Tamagotchi-inspired virtual companion PWA with tactile ceramic hardware UI and 4 selectable shell finishes (`Ceramic`, `Matcha`, `Slate`, `Clay`).
- Living 60fps HTML5 Canvas habitat with real-time day/night sky cycles, customizable weather, interactive petting, and floor mess cleanup.
- Full 4-stage evolution tree (`Solar Egg` -> `Sproutling` -> `Kitspark` / `Puffkin` -> `Solis Fox` / `Volt Lynx` / `Mochi Bear` / `Moss Spirit`) shaped by care style.
- Offline elapsed-time simulation and automatic `localStorage` persistence with JSON backup export/import.
- Two built-in tactile mini-games: **Star Catch** (Canvas touch/keyboard arcade) and **Memory Pulse** (musical Web Audio sequence).
- Boutique shop with 4 unlockable habitat room themes and 5 live-rendered companion accessories, plus 10 achievements and a Care Journal.
- Zero-dependency procedural Web Audio synthesizer and Android haptic vibration feedback.
- Offline-first Service Worker, Android Web App Manifest with maskable icons and shortcuts, and A2HS install flow.
- Native Kotlin Android wrapper (`android/`) powered by AndroidX `WebViewAssetLoader` with automated APK builds in GitHub Actions.
- Automated GitHub Pages deployment, CI quality gates, CodeQL scanning, and Dependabot configuration.
