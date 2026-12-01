import { soundEngine } from '../engine/audio';
import { ACCESSORIES, ACHIEVEMENTS, FOODS, ROOM_THEMES, SPECIES_CATALOG } from '../engine/catalog';
import { FOCUS_PRESETS_MIN, FocusSessionEngine } from '../engine/focus';
import {
  advanceSimulation,
  canClaimDailyGift,
  claimDailyGift,
  cleanCompanion,
  createInitialState,
  derivePersonalityTraits,
  feedCompanion,
  getEvolutionProgress,
  getMood,
  healCompanion,
  petCompanion,
  recordBallPlay,
  recordFocusCompletion,
  recordMiniGameResult,
  sanitizeName,
  selectOrBuyAccessory,
  selectOrBuyRoom,
  toggleSleep,
} from '../engine/simulation';
import { exportSaveJson, importSaveJson, loadState, saveState } from '../engine/storage';
import { formatAge } from '../engine/time';
import type {
  AccessoryId,
  ActionFeedback,
  AmbientSoundId,
  CompanionState,
  FoodId,
  RoomThemeId,
  ShellThemeId,
  WeatherMode,
} from '../engine/types';
import { fetchLiveWeather, requestBrowserCoordinates } from '../engine/weather';
import { MemoryPulseEngine } from '../games/memoryPulse';
import { StarCatchGame } from '../games/starCatch';
import { HabitatRenderer } from '../renderer/habitat';
import { renderStudioSnapshotBlob } from '../renderer/snapshot';
import { ICONS } from './icons';

type ActiveSheet = 'none' | 'profile' | 'care' | 'play' | 'focus' | 'studio' | 'settings';
type StudioTab = 'rooms' | 'wardrobe' | 'journal';
type PlayMode = 'menu' | 'starCatch' | 'memoryPulse';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const SHELL_THEME_COLORS: Record<ShellThemeId, { swatch: string; metaTheme: string }> = {
  ceramic: { swatch: '#F4F1EA', metaTheme: '#F4F1EA' },
  matcha: { swatch: '#DCE5DD', metaTheme: '#EAF0EA' },
  slate: { swatch: '#1E2329', metaTheme: '#1E2329' },
  clay: { swatch: '#E8C9BA', metaTheme: '#F3E5DC' },
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function vitalClass(val: number): 'good' | 'warn' | 'danger' {
  if (val >= 60) return 'good';
  if (val >= 32) return 'warn';
  return 'danger';
}

export class TamaNovaApp {
  private root: HTMLElement;
  private state: CompanionState;
  private renderer: HabitatRenderer | null = null;
  private tickTimer: number | null = null;
  private toastTimer: number | null = null;

  private activeSheet: ActiveSheet = 'none';
  private studioTab: StudioTab = 'rooms';
  private playMode: PlayMode = 'menu';
  private feedBarOpen = false;

  private focusEngine = new FocusSessionEngine();
  private starCatch: StarCatchGame | null = null;
  private memoryTimers: number[] = [];

  private deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
  private swWaitingWorker: ServiceWorker | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    const loaded = loadState(Date.now());
    const caughtUp = advanceSimulation(loaded, Date.now());
    this.state = caughtUp.state;
    saveState(this.state);

    this.applySettingsToEnvironment();
    this.mountShell();
    this.syncUI();
    this.startLoop();
    this.bindGlobalShortcuts();
    this.handleUrlActionShortcut();

    if (this.state.settings.liveWeatherEnabled) {
      void this.refreshLiveWeather(false);
    }

    if (caughtUp.awaySummary) {
      this.showToast(caughtUp.awaySummary);
    }
  }

  public setInstallPrompt(event: BeforeInstallPromptEvent): void {
    this.deferredInstallPrompt = event;
    this.syncUI();
  }

  public notifyUpdateReady(worker: ServiceWorker): void {
    this.swWaitingWorker = worker;
    this.syncUI();
  }

  private applySettingsToEnvironment(): void {
    const { soundEnabled, hapticsEnabled, shellTheme, ambientSound } = this.state.settings;
    soundEngine.soundEnabled = soundEnabled;
    soundEngine.hapticsEnabled = hapticsEnabled;
    if (!soundEnabled) {
      soundEngine.stopAmbient();
    } else if (ambientSound !== 'off') {
      soundEngine.setAmbient(ambientSound);
    }

    document.documentElement.dataset.shell = shellTheme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', SHELL_THEME_COLORS[shellTheme].metaTheme);
    }
  }

  private mountShell(): void {
    this.root.innerHTML = `
      <main class="sanctuary-stage" id="tamanova-console">
        <canvas id="habitat-canvas" aria-label="Interactive TamaNova sanctuary"></canvas>

        <header class="hud-top">
          <button type="button" class="glass-pill identity-pill" id="profile-pill-btn" aria-label="Open Companion Profile">
            <h1 class="pet-name" id="pet-name-heading"></h1>
            <span class="hud-sub" id="pet-sub-tag"></span>
          </button>

          <div class="hud-right">
            <button type="button" class="glass-pill glass-icon-btn accent-cta" id="install-pwa-btn" hidden aria-label="Install TamaNova App">
              ${ICONS.download}<span>Install</span>
            </button>
            <button type="button" class="glass-pill glass-icon-btn" id="daily-gift-btn" hidden aria-label="Claim Daily Gift">
              ${ICONS.gift}
            </button>
            <div class="glass-pill coin-pill" id="coins-display" aria-label="Nova Coins">
              <span class="coin-dot" aria-hidden="true"></span>
              <span id="coins-value">0</span>
            </div>
            <button type="button" class="glass-pill glass-icon-btn" id="settings-btn" aria-label="Open Settings">
              ${ICONS.settings}
            </button>
          </div>
        </header>

        <div id="focus-hud-slot"></div>
        <div class="update-slot" id="update-banner-slot"></div>

        <section class="hud-bottom" aria-label="Companion Controls">
          <div id="feed-drag-slot" style="width:100%; display:flex; justify-content:center"></div>

          <button type="button" class="glass-pill vital-strip" id="vitals-strip-btn" aria-label="Companion vitals overview">
          </button>

          <nav class="glass-pill capsule-dock" aria-label="Primary Actions">
            <button type="button" class="capsule-btn" id="dock-care">
              ${ICONS.care}<span>Care</span>
            </button>
            <button type="button" class="capsule-btn" id="dock-play">
              ${ICONS.play}<span>Play</span>
            </button>
            <button type="button" class="capsule-btn" id="dock-focus">
              ${ICONS.focus}<span>Focus</span>
            </button>
            <button type="button" class="capsule-btn" id="dock-studio">
              ${ICONS.studio}<span>Studio</span>
            </button>
          </nav>
        </section>

        <div class="toast-banner" id="toast-banner" role="status" aria-live="polite"></div>
        <div id="sheet-slot"></div>
      </main>
    `;

    const canvas = this.root.querySelector<HTMLCanvasElement>('#habitat-canvas');
    if (canvas) {
      this.renderer = new HabitatRenderer(canvas, this.state, {
        onPetTap: () => this.handlePetTap(),
        onMessTap: () => this.handleCleanAction(),
        onBallHit: () => this.handleBallHit(),
      });
      this.renderer.start();
    }

    this.root.querySelector('#profile-pill-btn')?.addEventListener('click', () => {
      soundEngine.playTap();
      this.openSheet('profile');
    });

    this.root.querySelector('#vitals-strip-btn')?.addEventListener('click', () => {
      soundEngine.playTap();
      this.openSheet('profile');
    });

    this.root.querySelector('#daily-gift-btn')?.addEventListener('click', () => {
      const { state, feedback } = claimDailyGift(this.state, Date.now());
      this.applyActionResult(state, feedback);
    });

    this.root.querySelector('#settings-btn')?.addEventListener('click', () => {
      soundEngine.playTap();
      this.openSheet('settings');
    });

    this.root.querySelector('#install-pwa-btn')?.addEventListener('click', () => {
      void this.triggerInstallPrompt();
    });

    this.root.querySelector('#dock-care')?.addEventListener('click', () => {
      soundEngine.playTap();
      this.openSheet('care');
    });

    this.root.querySelector('#dock-play')?.addEventListener('click', () => {
      soundEngine.playTap();
      this.playMode = 'menu';
      this.openSheet('play');
    });

    this.root.querySelector('#dock-focus')?.addEventListener('click', () => {
      soundEngine.playTap();
      this.openSheet('focus');
    });

    this.root.querySelector('#dock-studio')?.addEventListener('click', () => {
      soundEngine.playTap();
      this.openSheet('studio');
    });
  }

  private startLoop(): void {
    const tick = (): void => {
      // Advance pet simulation
      const res = advanceSimulation(this.state, Date.now());
      if (res.state !== this.state) {
        this.state = res.state;
        saveState(this.state);
        this.renderer?.setState(this.state);
        if (res.hatched) {
          soundEngine.playFanfare();
          this.renderer?.triggerEffect('hatch');
          this.showToast(`${this.state.name} hatched into a Sproutling!`);
        } else if (res.evolvedTo) {
          soundEngine.playFanfare();
          this.renderer?.triggerEffect('evolve');
          this.showToast(`${this.state.name} evolved into ${SPECIES_CATALOG[res.evolvedTo].name}!`);
        }
      }

      // Advance Cozy Focus timer if running
      const focusSnap = this.focusEngine.getSnapshot();
      if (focusSnap.phase === 'running') {
        const ticked = this.focusEngine.tick(1);
        if (ticked.justCompleted) {
          this.renderer?.setFocusMode(false);
          const mins = this.focusEngine.getDurationMinutes();
          const reward = recordFocusCompletion(this.state, mins, Date.now());
          this.applyActionResult(reward.state, reward.feedback);
          soundEngine.playFanfare();
        }
      }

      this.syncUI();
    };

    this.tickTimer = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        tick();
      }
    });
  }

  private bindGlobalShortcuts(): void {
    window.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === 'Escape') {
        if (this.activeSheet !== 'none') this.closeSheet();
        else if (this.feedBarOpen) {
          this.feedBarOpen = false;
          this.renderFeedDragBar();
        }
        return;
      }
      if (this.activeSheet !== 'none') return;

      if (e.key === ' ') {
        e.preventDefault();
        this.handlePetTap();
      } else if (e.key === '1') {
        this.openSheet('care');
      } else if (e.key === '2') {
        this.playMode = 'menu';
        this.openSheet('play');
      } else if (e.key === '3') {
        this.openSheet('focus');
      } else if (e.key === '4') {
        this.openSheet('studio');
      }
    });
  }

  private handleUrlActionShortcut(): void {
    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    if (action === 'feed') {
      this.feedBarOpen = true;
      this.renderFeedDragBar();
    }
    if (action === 'play') this.openSheet('play');
  }

  private async triggerInstallPrompt(): Promise<void> {
    if (!this.deferredInstallPrompt) return;
    await this.deferredInstallPrompt.prompt();
    const choice = await this.deferredInstallPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      this.showToast('TamaNova installed to your home screen!');
    }
    this.deferredInstallPrompt = null;
    this.syncUI();
  }

  private async refreshLiveWeather(announce = true): Promise<void> {
    const coords = await requestBrowserCoordinates();
    if (!coords) {
      if (announce) this.showToast('Location unavailable — using local sky cycle.');
      return;
    }
    const info = await fetchLiveWeather(coords.latitude, coords.longitude, Date.now());
    if (!info) {
      if (announce) this.showToast('Weather offline — using cached sky cycle.');
      return;
    }
    this.state = { ...this.state, liveWeather: info };
    saveState(this.state);
    this.renderer?.setState(this.state);
    this.syncUI();
    if (announce) {
      this.showToast(`Synced sanctuary sky: ${info.tempC}°C ${info.label}`);
    }
  }

  private applyActionResult(nextState: CompanionState, feedback: ActionFeedback): void {
    this.state = nextState;
    saveState(this.state);
    this.renderer?.setState(this.state);

    if (feedback.animation) {
      this.renderer?.triggerEffect(feedback.animation);
    }

    if (!feedback.ok) {
      soundEngine.playError();
    } else if (feedback.animation === 'hatch' || feedback.animation === 'evolve') {
      soundEngine.playFanfare();
    } else if (feedback.animation === 'eat') {
      soundEngine.playEat();
    } else if (feedback.animation === 'clean') {
      soundEngine.playClean();
    } else if (feedback.animation === 'sleep') {
      soundEngine.playSleep();
    } else if (feedback.animation === 'heal') {
      soundEngine.playHeal();
    } else {
      soundEngine.playPet();
    }

    this.showToast(feedback.message);
    this.syncUI();
  }

  private handlePetTap(): void {
    const { state, feedback } = petCompanion(this.state, Date.now());
    this.applyActionResult(state, feedback);
  }

  private handleBallHit(): void {
    const { state, feedback } = recordBallPlay(this.state, Date.now());
    if (feedback.ok) {
      this.state = state;
      saveState(this.state);
      this.renderer?.setState(this.state);
      this.showToast(feedback.message);
      this.syncUI();
    }
  }

  private handleCleanAction(): void {
    const { state, feedback } = cleanCompanion(this.state, Date.now());
    this.applyActionResult(state, feedback);
  }

  private handleSleepAction(): void {
    const { state, feedback } = toggleSleep(this.state, Date.now());
    this.applyActionResult(state, feedback);
  }

  private showToast(message: string): void {
    const el = this.root.querySelector<HTMLElement>('#toast-banner');
    if (!el) return;
    el.textContent = message;
    el.classList.add('visible');
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      el.classList.remove('visible');
    }, 2500);
  }

  private renderFeedDragBar(): void {
    const slot = this.root.querySelector<HTMLElement>('#feed-drag-slot');
    if (!slot) return;
    if (!this.feedBarOpen) {
      slot.innerHTML = '';
      return;
    }

    slot.innerHTML = `
      <div class="glass-pill feed-drag-bar">
        <div class="feed-drag-hint">
          <span>Drag food to ${escapeHtml(this.state.name)} or tap</span>
          <button type="button" id="close-feed-bar" style="font-weight:700; font-size:0.74rem">Done</button>
        </div>
        <div class="feed-drag-row">
          ${FOODS.map(
            (f) => `
            <button type="button" class="food-chip" data-drag-food="${f.id}">
              <span class="food-emoji">${f.emoji}</span>
              <span class="food-label">${escapeHtml(f.name.split(' ')[1] ?? f.name)}</span>
              <span class="food-cost">${f.cost === 0 ? 'FREE' : `${f.cost}c`}</span>
            </button>
          `
          ).join('')}
        </div>
      </div>
    `;

    slot.querySelector('#close-feed-bar')?.addEventListener('click', () => {
      this.feedBarOpen = false;
      this.renderFeedDragBar();
    });

    slot.querySelectorAll<HTMLButtonElement>('[data-drag-food]').forEach((btn) => {
      const foodId = btn.dataset.dragFood as FoodId;
      const food = FOODS.find((f) => f.id === foodId);
      if (!food) return;

      let dragging = false;
      let startX = 0;
      let startY = 0;

      btn.addEventListener('pointerdown', (ev) => {
        dragging = true;
        startX = ev.clientX;
        startY = ev.clientY;
        btn.setPointerCapture(ev.pointerId);
      });

      btn.addEventListener('pointermove', (ev) => {
        if (!dragging) return;
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 10) {
          this.renderer?.setDraggedFood(food, ev.clientX, ev.clientY);
        }
      });

      btn.addEventListener('pointerup', (ev) => {
        if (!dragging) return;
        dragging = false;
        const moved = Math.hypot(ev.clientX - startX, ev.clientY - startY);
        const overPet = this.renderer?.isOverCompanion(ev.clientX, ev.clientY) ?? false;
        this.renderer?.setDraggedFood(null);

        // Tap (< 10px) OR dropped directly onto the companion feeds it!
        if (moved < 10 || overPet) {
          const { state, feedback } = feedCompanion(this.state, food.id, Date.now());
          this.applyActionResult(state, feedback);
        }
      });

      btn.addEventListener('pointercancel', () => {
        dragging = false;
        this.renderer?.setDraggedFood(null);
      });
    });
  }

  private syncUI(): void {
    const nameEl = this.root.querySelector('#pet-name-heading');
    const subEl = this.root.querySelector('#pet-sub-tag');
    const coinsEl = this.root.querySelector('#coins-value');

    if (nameEl) nameEl.textContent = this.state.name;
    if (subEl) {
      const weatherTag =
        this.state.settings.liveWeatherEnabled && this.state.liveWeather
          ? `· ${this.state.liveWeather.tempC}°`
          : '';
      subEl.textContent = `LV ${this.state.level} ${weatherTag}`.trim();
    }
    if (coinsEl) coinsEl.textContent = String(this.state.coins);

    const giftBtn = this.root.querySelector<HTMLButtonElement>('#daily-gift-btn');
    if (giftBtn) {
      const claimable = canClaimDailyGift(this.state, Date.now());
      giftBtn.hidden = !claimable;
      giftBtn.classList.toggle('dot-badge', claimable);
    }

    const installBtn = this.root.querySelector<HTMLButtonElement>('#install-pwa-btn');
    if (installBtn) {
      installBtn.hidden = this.deferredInstallPrompt === null;
    }

    // Active Focus Timer floating HUD
    const focusSlot = this.root.querySelector<HTMLElement>('#focus-hud-slot');
    if (focusSlot) {
      const snap = this.focusEngine.getSnapshot();
      if (snap.phase === 'running' || snap.phase === 'paused') {
        focusSlot.innerHTML = `
          <div class="glass-pill focus-hud">
            <span class="focus-time">${snap.formatted}</span>
            <button type="button" class="focus-ctrl-btn" id="hud-focus-toggle">
              ${snap.phase === 'running' ? 'Pause' : 'Resume'}
            </button>
            <button type="button" class="focus-ctrl-btn ghost" id="hud-focus-stop">Stop</button>
          </div>
        `;
        focusSlot.querySelector('#hud-focus-toggle')?.addEventListener('click', () => {
          this.focusEngine.togglePause();
          soundEngine.playTap();
          this.syncUI();
        });
        focusSlot.querySelector('#hud-focus-stop')?.addEventListener('click', () => {
          this.focusEngine.cancel();
          this.renderer?.setFocusMode(false);
          soundEngine.playTap();
          this.syncUI();
        });
      } else {
        focusSlot.innerHTML = '';
      }
    }

    // Update Banner
    const updateSlot = this.root.querySelector<HTMLElement>('#update-banner-slot');
    if (updateSlot) {
      if (this.swWaitingWorker) {
        updateSlot.innerHTML = `
          <div class="glass-pill update-banner">
            <span>New TamaNova update ready</span>
            <button type="button" id="reload-sw-btn">Update</button>
          </div>
        `;
        updateSlot.querySelector('#reload-sw-btn')?.addEventListener('click', () => {
          this.swWaitingWorker?.postMessage({ type: 'SKIP_WAITING' });
        });
      } else {
        updateSlot.innerHTML = '';
      }
    }

    // Whisper-quiet 5-vital strip
    const vitalsEl = this.root.querySelector<HTMLElement>('#vitals-strip-btn');
    if (vitalsEl) {
      const items: Array<{ label: string; value: number }> = [
        { label: 'Food', value: Math.round(this.state.vitals.hunger) },
        { label: 'Joy', value: Math.round(this.state.vitals.happiness) },
        { label: 'Energy', value: Math.round(this.state.vitals.energy) },
        { label: 'Clean', value: Math.round(this.state.vitals.hygiene) },
        { label: 'Health', value: Math.round(this.state.vitals.health) },
      ];
      vitalsEl.innerHTML = items
        .map(
          (item) => `
          <div class="vital-mini" role="progressbar" aria-label="${item.label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${item.value}">
            <div class="vital-mini-label">
              <span>${item.label}</span>
              <span class="mono-num">${item.value}</span>
            </div>
            <div class="vital-mini-track">
              <div class="vital-fill ${vitalClass(item.value)}" style="width:${item.value}%"></div>
            </div>
          </div>
        `
        )
        .join('');
    }

    // Subtle attention badge on Care button only when needed
    const needsCare =
      this.state.vitals.hunger < 35 ||
      this.state.vitals.hygiene < 38 ||
      this.state.messes.length > 0 ||
      this.state.isSick;
    this.root.querySelector('#dock-care')?.classList.toggle('needs-attention', needsCare);

    const focusRunning =
      this.focusEngine.getSnapshot().phase === 'running' ||
      this.focusEngine.getSnapshot().phase === 'paused';
    this.root.querySelector('#dock-focus')?.classList.toggle('is-active', focusRunning);
  }

  private openSheet(sheet: ActiveSheet): void {
    this.cleanupMiniGames();
    this.feedBarOpen = false;
    this.renderFeedDragBar();
    this.activeSheet = sheet;
    this.renderSheet();
  }

  private closeSheet(): void {
    this.cleanupMiniGames();
    this.activeSheet = 'none';
    const slot = this.root.querySelector('#sheet-slot');
    if (slot) slot.innerHTML = '';
  }

  private cleanupMiniGames(): void {
    if (this.starCatch) {
      this.starCatch.destroy();
      this.starCatch = null;
    }
    for (const id of this.memoryTimers) {
      window.clearTimeout(id);
    }
    this.memoryTimers = [];
  }

  private renderSheet(): void {
    const slot = this.root.querySelector<HTMLElement>('#sheet-slot');
    if (!slot || this.activeSheet === 'none') return;

    const titles: Record<Exclude<ActiveSheet, 'none'>, string> = {
      profile: `${this.state.name} · Profile`,
      care: 'Companion Care',
      play: 'Play & Arcade',
      focus: 'Cozy Focus & Ambience',
      studio: 'Sanctuary Studio',
      settings: 'Settings',
    };

    slot.innerHTML = `
      <div class="sheet-backdrop" id="sheet-backdrop">
        <div class="sheet-panel" role="dialog" aria-modal="true" aria-label="${escapeHtml(titles[this.activeSheet])}">
          <div class="sheet-header">
            <h2 class="sheet-title">${escapeHtml(titles[this.activeSheet])}</h2>
            <button type="button" class="icon-btn" id="close-sheet-btn" aria-label="Close panel">
              ${ICONS.close}
            </button>
          </div>
          <div id="sheet-body"></div>
        </div>
      </div>
    `;

    slot.querySelector('#close-sheet-btn')?.addEventListener('click', () => this.closeSheet());
    slot.querySelector('#sheet-backdrop')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) this.closeSheet();
    });

    const body = slot.querySelector<HTMLElement>('#sheet-body');
    if (!body) return;

    if (this.activeSheet === 'profile') this.renderProfileSheet(body);
    else if (this.activeSheet === 'care') this.renderCareSheet(body);
    else if (this.activeSheet === 'play') this.renderPlaySheet(body);
    else if (this.activeSheet === 'focus') this.renderFocusSheet(body);
    else if (this.activeSheet === 'studio') this.renderStudioSheet(body);
    else if (this.activeSheet === 'settings') this.renderSettingsSheet(body);
  }

  private renderProfileSheet(body: HTMLElement): void {
    const species = SPECIES_CATALOG[this.state.species];
    const evo = getEvolutionProgress(this.state);
    const traits = derivePersonalityTraits(this.state);
    const mood = getMood(this.state);
    const giftReady = canClaimDailyGift(this.state, Date.now());

    body.innerHTML = `
      <div class="settings-group">
        <div class="setting-row" style="flex-direction:column; align-items:stretch; gap:8px">
          <div style="display:flex; justify-content:space-between; align-items:center">
            <div>
              <div class="item-name">${escapeHtml(species.name)} (${this.state.stage.toUpperCase()})</div>
              <div class="item-desc">${escapeHtml(species.tagline)}</div>
            </div>
            <span class="trait-pill">LV ${this.state.level}</span>
          </div>
          <div class="pill-row">
            ${traits.map((t) => `<span class="trait-pill">${t}</span>`).join('')}
            <span class="trait-pill">Mood: ${mood}</span>
            <span class="trait-pill">${this.state.streak.current}d Streak</span>
          </div>
        </div>

        <div class="setting-row" style="flex-direction:column; align-items:stretch; gap:6px">
          <div style="display:flex; justify-content:space-between; font-size:0.76rem">
            <span>${evo.nextLabel}</span>
            <span class="mono-num">${evo.percent}%</span>
          </div>
          <div class="evo-bar">
            <div class="evo-bar-fill" style="width:${evo.percent}%"></div>
          </div>
        </div>

        ${
          giftReady
            ? `<button type="button" class="primary-btn" id="profile-claim-gift">${ICONS.gift} Claim Daily Streak Gift</button>`
            : ''
        }

        <div class="setting-row">
          <span>Age / Focus Time</span>
          <span class="mono-num">${formatAge(this.state.bornAt, Date.now())} · ${this.state.focus.totalMinutes}m</span>
        </div>
        <div class="setting-row">
          <span>Pets / Feeds / Games</span>
          <span class="mono-num">${this.state.totalPets} / ${this.state.totalFeeds} / ${this.state.records.totalGamesPlayed}</span>
        </div>

        <button type="button" class="secondary-btn" id="profile-snapshot-btn">
          ${ICONS.camera} Share Studio Snapshot Card
        </button>
      </div>
    `;

    body.querySelector('#profile-claim-gift')?.addEventListener('click', () => {
      const { state, feedback } = claimDailyGift(this.state, Date.now());
      this.applyActionResult(state, feedback);
      this.renderSheet();
    });

    body.querySelector('#profile-snapshot-btn')?.addEventListener('click', () => {
      void this.handleShareSnapshot();
    });
  }

  private renderCareSheet(body: HTMLElement): void {
    body.innerHTML = `
      <div class="settings-group">
        <div class="item-grid">
          <button type="button" class="item-card" id="open-drag-feed-btn">
            <div class="item-top"><span class="item-name">Drag-to-Feed</span><span class="item-price">KITCHEN</span></div>
            <div class="item-desc">Drag treats straight into ${escapeHtml(this.state.name)}'s sanctuary.</div>
          </button>
          <button type="button" class="item-card" id="care-bath-btn">
            <div class="item-top"><span class="item-name">Bubble Bath</span><span class="item-price">+38 CLEAN</span></div>
            <div class="item-desc">Wash away messes & sparkle with soap bubbles.</div>
          </button>
          <button type="button" class="item-card" id="care-sleep-btn">
            <div class="item-top">
              <span class="item-name">${this.state.isSleeping ? 'Wake Up' : 'Cozy Nap'}</span>
              <span class="item-price">${this.state.isSleeping ? 'AWAKE' : 'REST'}</span>
            </div>
            <div class="item-desc">${this.state.isSleeping ? 'Turn on daylight and wake gently.' : 'Dim the lamp to recharge energy.'}</div>
          </button>
          <button type="button" class="item-card" id="care-tonic-btn">
            <div class="item-top"><span class="item-name">Nova Tonic</span><span class="item-price">+45 HP</span></div>
            <div class="item-desc">${this.state.isSick ? 'Cure mild chill immediately!' : 'Soothing wellness elixir when under the weather.'}</div>
          </button>
        </div>

        <div class="item-name" style="margin-top:4px">Quick Pantry</div>
        <div class="item-grid">
          ${FOODS.map(
            (f) => `
            <button type="button" class="item-card" data-quick-food="${f.id}">
              <div class="item-top">
                <span class="item-name">${f.emoji} ${escapeHtml(f.name)}</span>
                <span class="item-price">${f.cost === 0 ? 'FREE' : `${f.cost}c`}</span>
              </div>
              <div class="item-stats">+${f.hunger} Food · +${f.happiness} Joy</div>
            </button>
          `
          ).join('')}
        </div>
      </div>
    `;

    body.querySelector('#open-drag-feed-btn')?.addEventListener('click', () => {
      soundEngine.playTap();
      this.closeSheet();
      this.feedBarOpen = true;
      this.renderFeedDragBar();
    });

    body.querySelector('#care-bath-btn')?.addEventListener('click', () => {
      this.handleCleanAction();
      this.closeSheet();
    });

    body.querySelector('#care-sleep-btn')?.addEventListener('click', () => {
      this.handleSleepAction();
      this.closeSheet();
    });

    body.querySelector('#care-tonic-btn')?.addEventListener('click', () => {
      const { state, feedback } = healCompanion(this.state, Date.now());
      this.applyActionResult(state, feedback);
      if (feedback.ok) this.closeSheet();
    });

    body.querySelectorAll<HTMLButtonElement>('[data-quick-food]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const { state, feedback } = feedCompanion(
          this.state,
          btn.dataset.quickFood as FoodId,
          Date.now()
        );
        this.applyActionResult(state, feedback);
        if (feedback.ok) this.closeSheet();
      });
    });
  }

  private renderPlaySheet(body: HTMLElement): void {
    if (this.state.stage === 'egg') {
      body.innerHTML = `<p class="item-desc">Tap your Solar Egg in the sanctuary to hatch it before playing!</p>`;
      return;
    }
    if (this.state.isSleeping) {
      body.innerHTML = `<p class="item-desc">${escapeHtml(this.state.name)} is napping. Wake it up in Care first!</p>`;
      return;
    }

    if (this.playMode === 'menu') {
      body.innerHTML = `
        <div class="settings-group">
          <button type="button" class="primary-btn" id="toss-ball-btn">
            Toss Bouncy Ball into Sanctuary
          </button>

          <div class="item-grid">
            <button type="button" class="item-card" id="start-starcatch-btn">
              <div class="item-top">
                <span class="item-name">Star Catch</span>
                <span class="item-price">Best ${this.state.records.starCatchBest}</span>
              </div>
              <div class="item-desc">Slide to catch falling stars and dodge storm clouds.</div>
              <div class="item-stats">Touch Drag · 28s Arcade</div>
            </button>
            <button type="button" class="item-card" id="start-memorypulse-btn">
              <div class="item-top">
                <span class="item-name">Memory Pulse</span>
                <span class="item-price">Best R${this.state.records.memoryPulseBest}</span>
              </div>
              <div class="item-desc">Echo the glowing pentatonic chime sequence.</div>
              <div class="item-stats">Audio + Visual Rhythm</div>
            </button>
          </div>
        </div>
      `;

      body.querySelector('#toss-ball-btn')?.addEventListener('click', () => {
        this.closeSheet();
        this.renderer?.spawnToyBall();
        this.showToast(`Tossed the ball! Tap it to keep bouncing.`);
      });

      body.querySelector('#start-starcatch-btn')?.addEventListener('click', () => {
        soundEngine.playTap();
        this.playMode = 'starCatch';
        this.renderSheet();
      });

      body.querySelector('#start-memorypulse-btn')?.addEventListener('click', () => {
        soundEngine.playTap();
        this.playMode = 'memoryPulse';
        this.renderSheet();
      });
      return;
    }

    if (this.playMode === 'starCatch') {
      body.innerHTML = `
        <div class="game-hud">
          <span>Score <strong id="sc-score">0</strong></span>
          <span>Combo <strong id="sc-combo">0x</strong></span>
          <span>Time <strong id="sc-time">28s</strong></span>
        </div>
        <canvas id="starcatch-canvas" aria-label="Star Catch mini-game"></canvas>
        <p class="item-desc" style="margin:6px 0 0; text-align:center;">Drag across the sky or use ← → keys.</p>
      `;

      const canvas = body.querySelector<HTMLCanvasElement>('#starcatch-canvas');
      if (!canvas) return;
      this.starCatch = new StarCatchGame(canvas, this.state.species, {
        onHudUpdate: ({ score, combo, timeLeft }) => {
          const s = body.querySelector('#sc-score');
          const c = body.querySelector('#sc-combo');
          const t = body.querySelector('#sc-time');
          if (s) s.textContent = String(score);
          if (c) c.textContent = `${combo}x`;
          if (t) t.textContent = `${timeLeft}s`;
        },
        onFinish: (score) => {
          const res = recordMiniGameResult(this.state, 'starCatch', score, Date.now());
          this.applyActionResult(res.state, res.feedback);
          this.playMode = 'menu';
          this.closeSheet();
        },
      });
      this.starCatch.start();
      return;
    }

    // Memory Pulse mini-game
    const engine = new MemoryPulseEngine();
    body.innerHTML = `
      <div class="game-hud">
        <span id="mp-status">Watch the pulse...</span>
        <span>Round <strong id="mp-round">1</strong></span>
      </div>
      <div class="pulse-grid" style="margin-top:10px">
        <button type="button" class="pulse-pad" data-pad="0">Coral</button>
        <button type="button" class="pulse-pad" data-pad="1">Sage</button>
        <button type="button" class="pulse-pad" data-pad="2">Amber</button>
        <button type="button" class="pulse-pad" data-pad="3">Sky</button>
      </div>
    `;

    const statusEl = body.querySelector('#mp-status');
    const roundEl = body.querySelector('#mp-round');
    const pads = Array.from(body.querySelectorAll<HTMLButtonElement>('.pulse-pad'));

    const flashPad = (index: number, ms = 320): void => {
      const pad = pads[index];
      if (!pad) return;
      pad.classList.add('lit');
      soundEngine.playPadNote(index);
      const t = window.setTimeout(() => pad.classList.remove('lit'), ms);
      this.memoryTimers.push(t);
    };

    const playSequence = (): void => {
      const seq = engine.startNextRound();
      if (roundEl) roundEl.textContent = String(seq.length);
      if (statusEl) statusEl.textContent = 'Watch the pattern...';

      seq.forEach((padIdx, step) => {
        const t = window.setTimeout(() => flashPad(padIdx, 320), 420 + step * 520);
        this.memoryTimers.push(t);
      });

      const readyTimer = window.setTimeout(
        () => {
          engine.beginInput();
          if (statusEl) statusEl.textContent = 'Your turn! Echo it.';
        },
        480 + seq.length * 520
      );
      this.memoryTimers.push(readyTimer);
    };

    pads.forEach((pad, idx) => {
      pad.addEventListener('click', () => {
        const outcome = engine.submitPad(idx);
        if (outcome === 'ignored') return;

        if (outcome === 'wrong') {
          soundEngine.playError();
          const completed = engine.getCompletedRounds();
          const res = recordMiniGameResult(this.state, 'memoryPulse', completed, Date.now());
          this.applyActionResult(res.state, res.feedback);
          this.playMode = 'menu';
          this.closeSheet();
          return;
        }

        flashPad(idx, 180);
        if (outcome === 'round_complete') {
          if (statusEl) statusEl.textContent = 'Nice! Next round...';
          const nextTimer = window.setTimeout(() => playSequence(), 650);
          this.memoryTimers.push(nextTimer);
        }
      });
    });

    playSequence();
  }

  private renderFocusSheet(body: HTMLElement): void {
    const snap = this.focusEngine.getSnapshot();
    const ambient = this.state.settings.ambientSound;

    body.innerHTML = `
      <div class="settings-group">
        <p class="item-desc" style="margin:0">
          Work or study alongside ${escapeHtml(this.state.name)}. Your companion puts on studio headphones and rewards you with Nova Coins & XP when the timer completes.
        </p>

        <div class="item-name">Start Focus Session</div>
        <div class="btn-row">
          ${FOCUS_PRESETS_MIN.map(
            (mins) => `
            <button type="button" class="secondary-btn" data-focus-min="${mins}">
              ${mins} min
            </button>
          `
          ).join('')}
        </div>

        ${
          snap.phase === 'running' || snap.phase === 'paused'
            ? `<div class="setting-row">
                 <span>Active Timer: <strong class="mono-num">${snap.formatted}</strong></span>
                 <button type="button" class="danger-btn" id="sheet-stop-focus">End</button>
               </div>`
            : ''
        }

        <div class="item-name" style="margin-top:4px">Ambient Soundscape</div>
        <div class="btn-row">
          ${(
            [
              ['off', 'Silent'],
              ['rain', 'Soft Rain'],
              ['hearth', 'Warm Hearth'],
              ['crickets', 'Night Crickets'],
            ] as Array<[AmbientSoundId, string]>
          )
            .map(
              ([id, label]) => `
            <button type="button" class="secondary-btn ${ambient === id ? 'active' : ''}" data-ambient="${id}">
              ${label}
            </button>
          `
            )
            .join('')}
        </div>

        <div class="setting-row">
          <span>Completed Focus</span>
          <span class="mono-num">${this.state.focus.totalSessions} sessions · ${this.state.focus.totalMinutes}m</span>
        </div>
      </div>
    `;

    body.querySelectorAll<HTMLButtonElement>('[data-focus-min]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mins = Number(btn.dataset.focusMin);
        this.focusEngine.start(mins);
        this.renderer?.setFocusMode(true);
        soundEngine.playTap();
        this.closeSheet();
        this.syncUI();
        this.showToast(`Cozy Focus started (${mins}m) — stay in flow!`);
      });
    });

    body.querySelector('#sheet-stop-focus')?.addEventListener('click', () => {
      this.focusEngine.cancel();
      this.renderer?.setFocusMode(false);
      soundEngine.playTap();
      this.syncUI();
      this.renderSheet();
    });

    body.querySelectorAll<HTMLButtonElement>('[data-ambient]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.ambient as AmbientSoundId;
        this.state = {
          ...this.state,
          settings: { ...this.state.settings, ambientSound: mode, soundEnabled: true },
        };
        saveState(this.state);
        soundEngine.soundEnabled = true;
        soundEngine.setAmbient(mode);
        this.renderSheet();
      });
    });
  }

  private renderStudioSheet(body: HTMLElement): void {
    body.innerHTML = `
      <div class="sheet-tabs" role="tablist">
        <button type="button" class="sheet-tab ${this.studioTab === 'rooms' ? 'active' : ''}" data-stab="rooms">Sanctuaries</button>
        <button type="button" class="sheet-tab ${this.studioTab === 'wardrobe' ? 'active' : ''}" data-stab="wardrobe">Wardrobe</button>
        <button type="button" class="sheet-tab ${this.studioTab === 'journal' ? 'active' : ''}" data-stab="journal">Journal</button>
      </div>
      <div id="studio-tab-body" style="margin-top:10px"></div>
    `;

    body.querySelectorAll<HTMLButtonElement>('[data-stab]').forEach((tab) => {
      tab.addEventListener('click', () => {
        soundEngine.playTap();
        this.studioTab = tab.dataset.stab as StudioTab;
        this.renderSheet();
      });
    });

    const content = body.querySelector<HTMLElement>('#studio-tab-body');
    if (!content) return;

    if (this.studioTab === 'rooms') {
      content.innerHTML = `
        <div class="settings-group">
          <div class="item-grid">
            ${ROOM_THEMES.map((r) => {
              const owned = this.state.unlockedRooms.includes(r.id);
              const active = this.state.activeRoom === r.id;
              return `
                <button type="button" class="item-card ${active ? 'equipped' : ''}" data-room="${r.id}">
                  <div class="item-top">
                    <span class="item-name">${escapeHtml(r.name)}</span>
                    <span class="item-price">${active ? 'ACTIVE' : owned ? 'OWNED' : `${r.cost}c`}</span>
                  </div>
                  <div class="item-desc">${escapeHtml(r.description)}</div>
                </button>
              `;
            }).join('')}
          </div>

          <button type="button" class="primary-btn" id="studio-snapshot-btn">
            ${ICONS.camera} Capture Studio Snapshot Postcard
          </button>
        </div>
      `;

      content.querySelectorAll<HTMLButtonElement>('[data-room]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const { state, feedback } = selectOrBuyRoom(
            this.state,
            btn.dataset.room as RoomThemeId,
            Date.now()
          );
          this.applyActionResult(state, feedback);
          this.renderSheet();
        });
      });

      content.querySelector('#studio-snapshot-btn')?.addEventListener('click', () => {
        void this.handleShareSnapshot();
      });
      return;
    }

    if (this.studioTab === 'wardrobe') {
      content.innerHTML = `
        <div class="item-grid">
          ${ACCESSORIES.map((a) => {
            const owned = this.state.unlockedAccessories.includes(a.id);
            const active = this.state.activeAccessory === a.id;
            return `
              <button type="button" class="item-card ${active ? 'equipped' : ''}" data-acc="${a.id}">
                <div class="item-top">
                  <span class="item-name">${escapeHtml(a.name)}</span>
                  <span class="item-price">${active ? 'WORN' : owned ? 'OWNED' : `${a.cost}c`}</span>
                </div>
                <div class="item-desc">${escapeHtml(a.description)}</div>
              </button>
            `;
          }).join('')}
        </div>
      `;

      content.querySelectorAll<HTMLButtonElement>('[data-acc]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const { state, feedback } = selectOrBuyAccessory(
            this.state,
            btn.dataset.acc as AccessoryId,
            Date.now()
          );
          this.applyActionResult(state, feedback);
          this.renderSheet();
        });
      });
      return;
    }

    content.innerHTML = `
      <div class="settings-group">
        <div class="item-name">Achievements (${this.state.achievements.length}/${ACHIEVEMENTS.length})</div>
        ${ACHIEVEMENTS.map((a) => {
          const unlocked = this.state.achievements.includes(a.id);
          return `
            <div class="ach-row ${unlocked ? 'unlocked' : ''}">
              <div>
                <div class="item-name">${escapeHtml(a.title)}</div>
                <div class="item-desc">${escapeHtml(a.description)}</div>
              </div>
              <span class="ach-badge">${unlocked ? 'DONE' : `+${a.rewardCoins}c`}</span>
            </div>
          `;
        }).join('')}

        <div class="item-name" style="margin-top:6px">Sanctuary Log</div>
        <div class="journal-list">
          ${this.state.journal
            .slice(0, 12)
            .map((entry) => {
              const time = new Date(entry.timestamp).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              });
              return `
                <div class="journal-row">
                  <span>${escapeHtml(entry.message)}</span>
                  <span class="journal-time">${time}</span>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `;
  }

  private async handleShareSnapshot(): Promise<void> {
    soundEngine.playTap();
    const blob = await renderStudioSnapshotBlob(this.state);
    if (!blob) {
      this.showToast('Could not generate Studio Snapshot.');
      return;
    }

    const fileName = `tamanova-${this.state.name.toLowerCase()}.png`;
    const file = new File([blob], fileName, { type: 'image/png' });

    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      try {
        await navigator.share({
          title: `${this.state.name} · TamaNova`,
          text: `Meet ${this.state.name} (${SPECIES_CATALOG[this.state.species].name}) in TamaNova!`,
          files: [file],
        });
        this.showToast('Shared Studio Snapshot!');
        return;
      } catch {
        // user cancelled share sheet
      }
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    this.showToast('Studio Snapshot saved as PNG!');
  }

  private renderSettingsSheet(body: HTMLElement): void {
    const { settings } = this.state;
    body.innerHTML = `
      <div class="settings-group">
        <div class="setting-row">
          <label for="pet-name-input">Companion Name</label>
          <input id="pet-name-input" class="text-input" type="text" maxlength="14" value="${escapeHtml(this.state.name)}" />
        </div>

        <div class="setting-row">
          <span>Theme Finish</span>
          <div class="swatch-row">
            ${(Object.keys(SHELL_THEME_COLORS) as ShellThemeId[])
              .map(
                (shell) => `
              <button type="button" class="swatch-btn ${settings.shellTheme === shell ? 'active' : ''}" data-shell-pick="${shell}" style="background:${SHELL_THEME_COLORS[shell].swatch}" aria-label="${shell} theme"></button>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="setting-row">
          <div>
            <div>Live Real Weather Sync</div>
            <div class="item-desc">${this.state.liveWeather ? `${this.state.liveWeather.tempC}°C ${this.state.liveWeather.label}` : 'Sync window sky via Open-Meteo'}</div>
          </div>
          <button type="button" class="secondary-btn ${settings.liveWeatherEnabled ? 'active' : ''}" id="toggle-live-weather-btn">
            ${settings.liveWeatherEnabled ? 'Synced' : 'Enable'}
          </button>
        </div>

        <div class="setting-row">
          <label for="weather-select">Manual Weather</label>
          <select id="weather-select" class="select-input">
            <option value="auto" ${settings.weatherMode === 'auto' ? 'selected' : ''}>Auto</option>
            <option value="clear" ${settings.weatherMode === 'clear' ? 'selected' : ''}>Clear</option>
            <option value="breeze" ${settings.weatherMode === 'breeze' ? 'selected' : ''}>Sunlit Motes</option>
            <option value="rain" ${settings.weatherMode === 'rain' ? 'selected' : ''}>Cozy Rain</option>
            <option value="starfall" ${settings.weatherMode === 'starfall' ? 'selected' : ''}>Starfall</option>
          </select>
        </div>

        <div class="setting-row">
          <span>Sound & Haptics</span>
          <div class="btn-row">
            <button type="button" class="secondary-btn ${settings.soundEnabled ? 'active' : ''}" id="toggle-sound-btn">
              ${settings.soundEnabled ? 'Sound On' : 'Muted'}
            </button>
            <button type="button" class="secondary-btn ${settings.hapticsEnabled ? 'active' : ''}" id="toggle-haptics-btn">
              ${settings.hapticsEnabled ? 'Haptics' : 'No Haptics'}
            </button>
          </div>
        </div>

        <div class="btn-row">
          <button type="button" class="secondary-btn" id="export-save-btn">Export Backup</button>
          <button type="button" class="secondary-btn" id="import-save-btn">Import Backup</button>
          <input type="file" id="import-file-input" accept="application/json" hidden />
          <button type="button" class="danger-btn" id="reset-egg-btn">New Egg</button>
        </div>
      </div>
    `;

    const nameInput = body.querySelector<HTMLInputElement>('#pet-name-input');
    nameInput?.addEventListener('change', () => {
      this.state = { ...this.state, name: sanitizeName(nameInput.value) };
      saveState(this.state);
      this.syncUI();
      this.showToast(`Renamed to ${this.state.name}!`);
    });

    body.querySelectorAll<HTMLButtonElement>('[data-shell-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const shell = btn.dataset.shellPick as ShellThemeId;
        this.state = {
          ...this.state,
          settings: { ...this.state.settings, shellTheme: shell },
        };
        this.applySettingsToEnvironment();
        saveState(this.state);
        soundEngine.playTap();
        this.renderSheet();
      });
    });

    body.querySelector('#toggle-live-weather-btn')?.addEventListener('click', () => {
      const next = !this.state.settings.liveWeatherEnabled;
      this.state = {
        ...this.state,
        settings: { ...this.state.settings, liveWeatherEnabled: next },
      };
      saveState(this.state);
      soundEngine.playTap();
      this.renderSheet();
      if (next) {
        void this.refreshLiveWeather(true);
      } else {
        this.syncUI();
        this.showToast('Live weather sync off.');
      }
    });

    const weatherSelect = body.querySelector<HTMLSelectElement>('#weather-select');
    weatherSelect?.addEventListener('change', () => {
      this.state = {
        ...this.state,
        settings: { ...this.state.settings, weatherMode: weatherSelect.value as WeatherMode },
      };
      saveState(this.state);
      this.renderer?.setState(this.state);
      soundEngine.playTap();
    });

    body.querySelector('#toggle-sound-btn')?.addEventListener('click', () => {
      this.state = {
        ...this.state,
        settings: { ...this.state.settings, soundEnabled: !this.state.settings.soundEnabled },
      };
      this.applySettingsToEnvironment();
      saveState(this.state);
      this.renderSheet();
    });

    body.querySelector('#toggle-haptics-btn')?.addEventListener('click', () => {
      this.state = {
        ...this.state,
        settings: { ...this.state.settings, hapticsEnabled: !this.state.settings.hapticsEnabled },
      };
      this.applySettingsToEnvironment();
      saveState(this.state);
      soundEngine.playTap();
      this.renderSheet();
    });

    body.querySelector('#export-save-btn')?.addEventListener('click', () => {
      const json = exportSaveJson(this.state);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tamanova-${this.state.name.toLowerCase()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      this.showToast('Backup downloaded!');
    });

    const fileInput = body.querySelector<HTMLInputElement>('#import-file-input');
    body.querySelector('#import-save-btn')?.addEventListener('click', () => fileInput?.click());
    fileInput?.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      const text = await file.text();
      const restored = importSaveJson(text);
      if (!restored) {
        soundEngine.playError();
        this.showToast('Invalid TamaNova backup file.');
        return;
      }
      this.state = restored;
      this.applySettingsToEnvironment();
      saveState(this.state);
      this.renderer?.setState(this.state);
      this.syncUI();
      this.closeSheet();
      soundEngine.playFanfare();
      this.showToast(`Restored ${this.state.name}!`);
    });

    body.querySelector('#reset-egg-btn')?.addEventListener('click', () => {
      const confirmed = window.confirm(
        `Start fresh with a brand new Solar Egg? Your current companion (${this.state.name}) will be replaced.`
      );
      if (!confirmed) return;
      this.focusEngine.cancel();
      this.renderer?.setFocusMode(false);
      this.state = createInitialState('Nova', Date.now());
      this.applySettingsToEnvironment();
      saveState(this.state);
      this.renderer?.setState(this.state);
      this.syncUI();
      this.closeSheet();
      soundEngine.playFanfare();
      this.showToast('A brand new Solar Egg has arrived!');
    });
  }

  public destroy(): void {
    if (this.tickTimer !== null) window.clearInterval(this.tickTimer);
    this.cleanupMiniGames();
    soundEngine.stopAmbient();
    this.renderer?.stop();
  }
}
