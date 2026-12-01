import { soundEngine } from '../engine/audio';
import { ACCESSORIES, ACHIEVEMENTS, FOODS, ROOM_THEMES, SPECIES_CATALOG } from '../engine/catalog';
import {
  advanceSimulation,
  cleanCompanion,
  createInitialState,
  feedCompanion,
  getEvolutionProgress,
  getMood,
  healCompanion,
  petCompanion,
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
  CompanionState,
  FoodId,
  RoomThemeId,
  ShellThemeId,
  WeatherMode,
} from '../engine/types';
import { MemoryPulseEngine } from '../games/memoryPulse';
import { StarCatchGame } from '../games/starCatch';
import { HabitatRenderer } from '../renderer/habitat';
import { ICONS } from './icons';

type ActiveSheet = 'none' | 'feed' | 'play' | 'care' | 'settings';
type CareTab = 'clinic' | 'shop' | 'journal';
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
  private careTab: CareTab = 'shop';
  private playMode: PlayMode = 'menu';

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
    const { soundEnabled, hapticsEnabled, shellTheme } = this.state.settings;
    soundEngine.soundEnabled = soundEnabled;
    soundEngine.hapticsEnabled = hapticsEnabled;
    document.documentElement.dataset.shell = shellTheme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', SHELL_THEME_COLORS[shellTheme].metaTheme);
    }
  }

  private mountShell(): void {
    this.root.innerHTML = `
      <main class="console-shell" id="tamanova-console">
        <div id="update-banner-slot"></div>

        <header class="status-strip">
          <div class="pet-identity">
            <div class="pet-title-row">
              <h1 class="pet-name" id="pet-name-heading"></h1>
              <span class="stage-tag" id="pet-stage-tag"></span>
            </div>
            <div class="pet-submeta">
              <span id="pet-species-label"></span>
              <span>•</span>
              <span class="mono-num" id="pet-age-label"></span>
            </div>
          </div>

          <div class="status-actions">
            <button type="button" class="icon-btn accent-pill" id="install-pwa-btn" hidden aria-label="Install TamaNova App">
              ${ICONS.download}<span>Install</span>
            </button>
            <div class="coin-chip" id="coins-display" aria-label="Nova Coins">
              <span class="coin-dot" aria-hidden="true"></span>
              <span id="coins-value">0</span>
            </div>
            <button type="button" class="icon-btn" id="sound-toggle-btn" aria-label="Toggle Sound"></button>
            <button type="button" class="icon-btn" id="settings-btn" aria-label="Open Settings">
              ${ICONS.settings}
            </button>
          </div>
        </header>

        <section class="habitat-frame" aria-label="Companion Habitat">
          <div class="habitat-canvas-wrap">
            <canvas id="habitat-canvas" aria-label="Interactive virtual companion habitat"></canvas>
            <div class="habitat-overlay-top">
              <span class="habitat-pill" id="mood-pill"></span>
              <span class="habitat-pill mono-num" id="level-pill"></span>
            </div>
          </div>
          <div class="evo-strip">
            <span id="evo-label"></span>
            <div class="evo-bar" role="progressbar" aria-label="Evolution progress" aria-valuemin="0" aria-valuemax="100" id="evo-bar">
              <div class="evo-bar-fill" id="evo-bar-fill"></div>
            </div>
            <span id="evo-pct"></span>
          </div>
        </section>

        <section class="vitals-grid" aria-label="Companion Vitals" id="vitals-grid"></section>

        <nav class="action-dock" aria-label="Companion Actions">
          <button type="button" class="dock-btn" id="dock-feed" data-action="feed">
            ${ICONS.feed}<span>Feed</span>
          </button>
          <button type="button" class="dock-btn" id="dock-play" data-action="play">
            ${ICONS.play}<span>Play</span>
          </button>
          <button type="button" class="dock-btn" id="dock-clean" data-action="clean">
            ${ICONS.clean}<span>Clean</span>
          </button>
          <button type="button" class="dock-btn" id="dock-sleep" data-action="sleep">
            <span id="dock-sleep-icon">${ICONS.sleep}</span><span id="dock-sleep-label">Sleep</span>
          </button>
          <button type="button" class="dock-btn" id="dock-care" data-action="care">
            ${ICONS.care}<span>Care</span>
          </button>
        </nav>

        <div class="toast-banner" id="toast-banner" role="status" aria-live="polite"></div>
        <div id="sheet-slot"></div>
      </main>
    `;

    const canvas = this.root.querySelector<HTMLCanvasElement>('#habitat-canvas');
    if (canvas) {
      this.renderer = new HabitatRenderer(canvas, this.state, {
        onPetTap: () => this.handlePetTap(),
        onMessTap: () => this.handleCleanAction(),
      });
      this.renderer.start();
    }

    this.root.querySelector('#sound-toggle-btn')?.addEventListener('click', () => {
      this.state = {
        ...this.state,
        settings: {
          ...this.state.settings,
          soundEnabled: !this.state.settings.soundEnabled,
        },
      };
      this.applySettingsToEnvironment();
      saveState(this.state);
      soundEngine.playTap();
      this.syncUI();
      this.showToast(this.state.settings.soundEnabled ? 'Sound on' : 'Sound muted');
    });

    this.root.querySelector('#settings-btn')?.addEventListener('click', () => {
      soundEngine.playTap();
      this.openSheet('settings');
    });

    this.root.querySelector('#install-pwa-btn')?.addEventListener('click', () => {
      void this.triggerInstallPrompt();
    });

    this.root.querySelector('#dock-feed')?.addEventListener('click', () => {
      soundEngine.playTap();
      this.openSheet('feed');
    });
    this.root.querySelector('#dock-play')?.addEventListener('click', () => {
      soundEngine.playTap();
      this.playMode = 'menu';
      this.openSheet('play');
    });
    this.root.querySelector('#dock-clean')?.addEventListener('click', () => {
      this.handleCleanAction();
    });
    this.root.querySelector('#dock-sleep')?.addEventListener('click', () => {
      this.handleSleepAction();
    });
    this.root.querySelector('#dock-care')?.addEventListener('click', () => {
      soundEngine.playTap();
      this.careTab = this.state.isSick ? 'clinic' : 'shop';
      this.openSheet('care');
    });
  }

  private startLoop(): void {
    const tick = (): void => {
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
        this.syncUI();
      }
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
      if (e.key === 'Escape' && this.activeSheet !== 'none') {
        this.closeSheet();
        return;
      }
      if (this.activeSheet !== 'none') return;

      if (e.key === ' ') {
        e.preventDefault();
        this.handlePetTap();
      } else if (e.key === '1') {
        this.openSheet('feed');
      } else if (e.key === '2') {
        this.playMode = 'menu';
        this.openSheet('play');
      } else if (e.key === '3') {
        this.handleCleanAction();
      } else if (e.key === '4') {
        this.handleSleepAction();
      } else if (e.key === '5') {
        this.openSheet('care');
      }
    });
  }

  private handleUrlActionShortcut(): void {
    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    if (action === 'feed') this.openSheet('feed');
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
    }, 2600);
  }

  private syncUI(): void {
    const speciesMeta = SPECIES_CATALOG[this.state.species];
    const mood = getMood(this.state);
    const evo = getEvolutionProgress(this.state);

    const setText = (sel: string, val: string): void => {
      const el = this.root.querySelector(sel);
      if (el) el.textContent = val;
    };

    setText('#pet-name-heading', this.state.name);
    setText('#pet-stage-tag', this.state.stage);
    setText('#pet-species-label', speciesMeta.name);
    setText('#pet-age-label', formatAge(this.state.bornAt, Date.now()));
    setText('#coins-value', String(this.state.coins));

    const moodLabel = mood.charAt(0).toUpperCase() + mood.slice(1);
    setText('#mood-pill', `Mood: ${moodLabel}`);
    setText('#level-pill', `LV ${this.state.level}`);

    setText('#evo-label', evo.nextLabel);
    setText('#evo-pct', `${evo.percent}%`);
    const evoFill = this.root.querySelector<HTMLElement>('#evo-bar-fill');
    const evoBar = this.root.querySelector<HTMLElement>('#evo-bar');
    if (evoFill) evoFill.style.width = `${evo.percent}%`;
    if (evoBar) evoBar.setAttribute('aria-valuenow', String(evo.percent));

    const soundBtn = this.root.querySelector('#sound-toggle-btn');
    if (soundBtn) {
      soundBtn.innerHTML = this.state.settings.soundEnabled ? ICONS.soundOn : ICONS.soundOff;
      soundBtn.setAttribute(
        'aria-label',
        this.state.settings.soundEnabled ? 'Mute sound' : 'Unmute sound'
      );
    }

    const installBtn = this.root.querySelector<HTMLButtonElement>('#install-pwa-btn');
    if (installBtn) {
      installBtn.hidden = this.deferredInstallPrompt === null;
    }

    const updateSlot = this.root.querySelector<HTMLElement>('#update-banner-slot');
    if (updateSlot) {
      if (this.swWaitingWorker) {
        updateSlot.innerHTML = `
          <div class="update-banner">
            <span>New TamaNova update ready!</span>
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

    // Vitals grid
    const vitalsEl = this.root.querySelector<HTMLElement>('#vitals-grid');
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
          <div class="vital-card" role="progressbar" aria-label="${item.label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${item.value}">
            <div class="vital-head">
              <span>${item.label}</span>
              <span class="vital-val">${item.value}</span>
            </div>
            <div class="vital-track">
              <div class="vital-fill ${vitalClass(item.value)}" style="width:${item.value}%"></div>
            </div>
          </div>
        `
        )
        .join('');
    }

    // Dock states & subtle attention indicators
    const sleepBtn = this.root.querySelector('#dock-sleep');
    const sleepIcon = this.root.querySelector('#dock-sleep-icon');
    const sleepLabel = this.root.querySelector('#dock-sleep-label');
    if (sleepBtn && sleepIcon && sleepLabel) {
      sleepBtn.classList.toggle('is-active', this.state.isSleeping);
      sleepIcon.innerHTML = this.state.isSleeping ? ICONS.sun : ICONS.sleep;
      sleepLabel.textContent = this.state.isSleeping ? 'Wake' : 'Sleep';
    }

    this.root
      .querySelector('#dock-feed')
      ?.classList.toggle('needs-attention', this.state.vitals.hunger < 35);
    this.root
      .querySelector('#dock-clean')
      ?.classList.toggle(
        'needs-attention',
        this.state.messes.length > 0 || this.state.vitals.hygiene < 38
      );
    this.root
      .querySelector('#dock-care')
      ?.classList.toggle('needs-attention', this.state.isSick || this.state.vitals.health < 55);
  }

  private openSheet(sheet: ActiveSheet): void {
    this.cleanupMiniGames();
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
      feed: 'Kitchen Pantry',
      play: 'Pocket Arcade',
      care: 'Care & Boutique',
      settings: 'Device Settings',
    };

    slot.innerHTML = `
      <div class="sheet-backdrop" id="sheet-backdrop">
        <div class="sheet-panel" role="dialog" aria-modal="true" aria-label="${titles[this.activeSheet]}">
          <div class="sheet-header">
            <h2 class="sheet-title">${titles[this.activeSheet]}</h2>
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

    if (this.activeSheet === 'feed') this.renderFeedSheet(body);
    else if (this.activeSheet === 'play') this.renderPlaySheet(body);
    else if (this.activeSheet === 'care') this.renderCareSheet(body);
    else if (this.activeSheet === 'settings') this.renderSettingsSheet(body);
  }

  private renderFeedSheet(body: HTMLElement): void {
    body.innerHTML = `
      <div class="item-grid">
        ${FOODS.map(
          (f) => `
          <button type="button" class="item-card" data-food="${f.id}">
            <div class="item-top">
              <span class="item-name">${escapeHtml(f.name)}</span>
              <span class="item-price">${f.cost === 0 ? 'FREE' : `${f.cost}c`}</span>
            </div>
            <div class="item-desc">${escapeHtml(f.description)}</div>
            <div class="item-stats">+${f.hunger} Food • +${f.happiness} Joy${f.energy > 10 ? ` • +${f.energy} Energy` : ''}</div>
          </button>
        `
        ).join('')}
      </div>
    `;

    body.querySelectorAll<HTMLButtonElement>('[data-food]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const foodId = btn.dataset.food as FoodId;
        const { state, feedback } = feedCompanion(this.state, foodId, Date.now());
        this.applyActionResult(state, feedback);
        if (feedback.ok) this.closeSheet();
      });
    });
  }

  private renderPlaySheet(body: HTMLElement): void {
    if (this.state.stage === 'egg') {
      body.innerHTML = `<p class="item-desc">Tap your Solar Egg in the habitat to hatch it before playing mini-games!</p>`;
      return;
    }
    if (this.state.isSleeping) {
      body.innerHTML = `<p class="item-desc">${escapeHtml(this.state.name)} is fast asleep. Wake it up first to play!</p>`;
      return;
    }

    if (this.playMode === 'menu') {
      body.innerHTML = `
        <div class="item-grid">
          <button type="button" class="item-card" id="start-starcatch-btn">
            <div class="item-top">
              <span class="item-name">Star Catch</span>
              <span class="item-price">Best: ${this.state.records.starCatchBest}</span>
            </div>
            <div class="item-desc">Slide to catch falling stars and dodge storm clouds in 28 seconds.</div>
            <div class="item-stats">Touch Drag / Arrow Keys</div>
          </button>
          <button type="button" class="item-card" id="start-memorypulse-btn">
            <div class="item-top">
              <span class="item-name">Memory Pulse</span>
              <span class="item-price">Best: R${this.state.records.memoryPulseBest}</span>
            </div>
            <div class="item-desc">Watch and echo the glowing chime sequence to earn Nova Coins.</div>
            <div class="item-stats">Audio + Visual Rhythm</div>
          </button>
        </div>
      `;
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
          <span>Score: <strong id="sc-score">0</strong></span>
          <span>Combo: <strong id="sc-combo">0x</strong></span>
          <span>Time: <strong id="sc-time">28s</strong></span>
        </div>
        <canvas id="starcatch-canvas" aria-label="Star Catch mini-game"></canvas>
        <p class="item-desc" style="margin:6px 0 0; text-align:center;">Drag on the sky or use ← → keys to move ${escapeHtml(this.state.name)}.</p>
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

  private renderCareSheet(body: HTMLElement): void {
    body.innerHTML = `
      <div class="sheet-tabs" role="tablist">
        <button type="button" class="sheet-tab ${this.careTab === 'shop' ? 'active' : ''}" data-tab="shop">Boutique</button>
        <button type="button" class="sheet-tab ${this.careTab === 'clinic' ? 'active' : ''}" data-tab="clinic">Clinic</button>
        <button type="button" class="sheet-tab ${this.careTab === 'journal' ? 'active' : ''}" data-tab="journal">Journal</button>
      </div>
      <div id="care-tab-body" style="margin-top:10px"></div>
    `;

    body.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((tab) => {
      tab.addEventListener('click', () => {
        soundEngine.playTap();
        this.careTab = tab.dataset.tab as CareTab;
        this.renderSheet();
      });
    });

    const content = body.querySelector<HTMLElement>('#care-tab-body');
    if (!content) return;

    if (this.careTab === 'clinic') {
      const speciesMeta = SPECIES_CATALOG[this.state.species];
      content.innerHTML = `
        <div class="settings-group">
          <div class="setting-row">
            <div>
              <div>${escapeHtml(speciesMeta.name)}</div>
              <div class="item-desc">${escapeHtml(speciesMeta.tagline)}</div>
            </div>
            <span class="stage-tag">${this.state.isSick ? 'Needs Tonic' : 'Healthy'}</span>
          </div>
          <button type="button" class="primary-btn" id="give-tonic-btn">
            Give Nova Tonic (+45 Health)
          </button>
          <div class="setting-row">
            <span>Games Played</span>
            <span class="mono-num">${this.state.records.totalGamesPlayed}</span>
          </div>
          <div class="setting-row">
            <span>Total Pets / Feeds / Cleans</span>
            <span class="mono-num">${this.state.totalPets} / ${this.state.totalFeeds} / ${this.state.totalCleans}</span>
          </div>
        </div>
      `;
      content.querySelector('#give-tonic-btn')?.addEventListener('click', () => {
        const { state, feedback } = healCompanion(this.state, Date.now());
        this.applyActionResult(state, feedback);
        if (feedback.ok) this.closeSheet();
      });
      return;
    }

    if (this.careTab === 'shop') {
      content.innerHTML = `
        <div class="settings-group">
          <div class="item-name">Habitat Rooms</div>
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

          <div class="item-name" style="margin-top:6px">Wardrobe Accessories</div>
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
        </div>
      `;

      content.querySelectorAll<HTMLButtonElement>('[data-room]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const roomId = btn.dataset.room as RoomThemeId;
          const { state, feedback } = selectOrBuyRoom(this.state, roomId, Date.now());
          this.applyActionResult(state, feedback);
          this.renderSheet();
        });
      });

      content.querySelectorAll<HTMLButtonElement>('[data-acc]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const accId = btn.dataset.acc as AccessoryId;
          const { state, feedback } = selectOrBuyAccessory(this.state, accId, Date.now());
          this.applyActionResult(state, feedback);
          this.renderSheet();
        });
      });
      return;
    }

    // Journal & Achievements tab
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

        <div class="item-name" style="margin-top:6px">Recent Care Log</div>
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

  private renderSettingsSheet(body: HTMLElement): void {
    const { settings } = this.state;
    body.innerHTML = `
      <div class="settings-group">
        <div class="setting-row">
          <label for="pet-name-input">Companion Name</label>
          <input id="pet-name-input" class="text-input" type="text" maxlength="14" value="${escapeHtml(this.state.name)}" />
        </div>

        <div class="setting-row">
          <span>Shell Finish</span>
          <div class="swatch-row">
            ${(Object.keys(SHELL_THEME_COLORS) as ShellThemeId[])
              .map(
                (shell) => `
              <button type="button" class="swatch-btn ${settings.shellTheme === shell ? 'active' : ''}" data-shell-pick="${shell}" style="background:${SHELL_THEME_COLORS[shell].swatch}" aria-label="${shell} shell"></button>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="setting-row">
          <label for="weather-select">Habitat Weather</label>
          <select id="weather-select" class="select-input">
            <option value="auto" ${settings.weatherMode === 'auto' ? 'selected' : ''}>Auto</option>
            <option value="clear" ${settings.weatherMode === 'clear' ? 'selected' : ''}>Clear</option>
            <option value="breeze" ${settings.weatherMode === 'breeze' ? 'selected' : ''}>Firefly Breeze</option>
            <option value="rain" ${settings.weatherMode === 'rain' ? 'selected' : ''}>Cozy Rain</option>
            <option value="starfall" ${settings.weatherMode === 'starfall' ? 'selected' : ''}>Starfall</option>
          </select>
        </div>

        <div class="setting-row">
          <span>Android Haptics</span>
          <button type="button" class="secondary-btn" id="toggle-haptics-btn">
            ${settings.hapticsEnabled ? 'Enabled' : 'Off'}
          </button>
        </div>

        <div class="btn-row">
          <button type="button" class="secondary-btn" id="export-save-btn">Export Backup</button>
          <button type="button" class="secondary-btn" id="import-save-btn">Import Backup</button>
          <input type="file" id="import-file-input" accept="application/json" hidden />
          <button type="button" class="danger-btn" id="reset-egg-btn">New Solar Egg</button>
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
      this.showToast('Backup file downloaded!');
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
    this.renderer?.stop();
  }
}
