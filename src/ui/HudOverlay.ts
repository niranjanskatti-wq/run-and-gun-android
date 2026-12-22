import type { GameState } from '../core/GameStateMachine';
import type {
  DifficultyMode,
  HighScoreEntry,
  TouchVisibilityMode,
} from '../core/Storage';

export interface HudOverlayCallbacks {
  onToggleMute: () => boolean;
  onPauseClick: () => void;
  onResume: () => void;
  onRestartStage: () => void;
  onReturnTitle: () => void;
  onChangeDifficulty: (mode: DifficultyMode) => void;
  onCycleTouchMode: () => TouchVisibilityMode;
  getHighScores: () => readonly HighScoreEntry[];
  getMuted: () => boolean;
  getDifficulty: () => DifficultyMode;
  getTouchMode: () => TouchVisibilityMode;
  onModalStateChange: (open: boolean) => void;
}

const SPEAKER_ON_SVG = `
<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
  <path fill="#ffffff" d="M3 9h4l5-4v14l-5-4H3z"/>
  <path fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="square" d="M15.5 8.5c1.5 1.8 1.5 5.2 0 7M19 5.5c3 3.6 3 9.4 0 13"/>
</svg>`;

const SPEAKER_MUTED_SVG = `
<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
  <path fill="#b0b4be" d="M3 9h4l5-4v14l-5-4H3z"/>
  <path fill="none" stroke="#ff3b3b" stroke-width="2.4" stroke-linecap="square" d="M15 9l6 6M21 9l-6 6"/>
</svg>`;

const STAR_SVG = `
<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
  <path fill="#ffffff" d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2l-6.1 3.4 1.4-6.8-5.1-4.7 6.9-.8z"/>
</svg>`;

const PAUSE_SVG = `
<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
  <rect x="4" y="3" width="6" height="18" rx="1" fill="#e81818"/>
  <rect x="14" y="3" width="6" height="18" rx="1" fill="#e81818"/>
  <rect x="5" y="4" width="2" height="16" fill="#ff5858" opacity="0.5"/>
  <rect x="15" y="4" width="2" height="16" fill="#ff5858" opacity="0.5"/>
</svg>`;

/**
 * Exact arcade HUD chrome and modals matching the reference screenshots:
 * - Title left-edge metallic bevel Speaker & Star buttons
 * - Star Modal (High Scores, Controls Guide, Difficulty NORMAL / HARD)
 * - Gameplay top-left metallic silver Pause button with dual vertical red bars
 * - Compact retro Pause menu (Resume, Restart Stage, Audio, Touch Controls, Title)
 */
export class HudOverlay {
  private readonly cb: HudOverlayCallbacks;
  private readonly titleBar: HTMLDivElement;
  private readonly btnMute: HTMLButtonElement;
  private readonly btnStar: HTMLButtonElement;
  private readonly btnPause: HTMLButtonElement;
  private readonly starModal: HTMLDivElement;
  private readonly pauseModal: HTMLDivElement;

  private starOpen = false;
  private currentState: GameState = 'TITLE';

  constructor(container: HTMLElement, callbacks: HudOverlayCallbacks) {
    this.cb = callbacks;

    // === Title left-edge stacked dark metallic bevel buttons ===
    this.titleBar = document.createElement('div');
    this.titleBar.className = 'title-utility-bar';

    this.btnMute = document.createElement('button');
    this.btnMute.type = 'button';
    this.btnMute.className = 'bevel-util-btn';
    this.btnMute.setAttribute('aria-label', 'Toggle audio mute');
    this.btnMute.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.cb.onToggleMute();
      this.syncIcons();
    });

    this.btnStar = document.createElement('button');
    this.btnStar.type = 'button';
    this.btnStar.className = 'bevel-util-btn';
    this.btnStar.setAttribute('aria-label', 'High scores, controls, and difficulty');
    this.btnStar.innerHTML = STAR_SVG;
    this.btnStar.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.openStarModal();
    });

    this.titleBar.appendChild(this.btnMute);
    this.titleBar.appendChild(this.btnStar);

    // === Gameplay top-left silver-bezel Pause button with bold red bars ===
    this.btnPause = document.createElement('button');
    this.btnPause.type = 'button';
    this.btnPause.className = 'hud-pause-btn';
    this.btnPause.setAttribute('aria-label', 'Pause game');
    this.btnPause.innerHTML = PAUSE_SVG;
    this.btnPause.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.cb.onPauseClick();
    });

    // === Star Modal ===
    this.starModal = document.createElement('div');
    this.starModal.className = 'retro-modal-backdrop';
    this.starModal.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.target === this.starModal) this.closeStarModal();
    });

    // === Pause Menu Modal ===
    this.pauseModal = document.createElement('div');
    this.pauseModal.className = 'retro-modal-backdrop';
    this.pauseModal.addEventListener('pointerdown', (e) => e.stopPropagation());

    container.appendChild(this.titleBar);
    container.appendChild(this.btnPause);
    container.appendChild(this.starModal);
    container.appendChild(this.pauseModal);

    this.syncIcons();
    this.updateState('TITLE');
  }

  get isStarModalOpen(): boolean {
    return this.starOpen;
  }

  updateState(state: GameState): void {
    this.currentState = state;
    this.titleBar.classList.toggle('visible', state === 'TITLE');
    this.btnPause.classList.toggle('visible', state === 'PLAYING');

    if (state !== 'TITLE' && this.starOpen) {
      this.closeStarModal();
    }

    if (state === 'PAUSED') {
      this.renderPauseMenu();
      this.pauseModal.classList.add('visible');
    } else {
      this.pauseModal.classList.remove('visible');
    }
    this.syncIcons();
  }

  syncIcons(): void {
    const muted = this.cb.getMuted();
    this.btnMute.innerHTML = muted ? SPEAKER_MUTED_SVG : SPEAKER_ON_SVG;
    this.btnMute.title = muted ? 'Audio Off (click to unmute)' : 'Audio On (click to mute)';
  }

  private openStarModal(): void {
    if (this.currentState !== 'TITLE') return;
    this.starOpen = true;
    this.cb.onModalStateChange(true);
    this.renderStarModal();
    this.starModal.classList.add('visible');
  }

  closeStarModal(): void {
    if (!this.starOpen) return;
    this.starOpen = false;
    this.starModal.classList.remove('visible');
    this.cb.onModalStateChange(false);
  }

  private renderStarModal(): void {
    const scores = this.cb.getHighScores();
    const diff = this.cb.getDifficulty();

    const rows = scores
      .map(
        (s, idx) =>
          `<div class="score-row"><span>${idx + 1}. ${String(s.score).padStart(6, '0')}</span><span>L${s.loop} ${s.difficulty}</span></div>`,
      )
      .join('');

    this.starModal.innerHTML = `
      <div class="retro-modal-card" role="dialog" aria-label="High Scores and Settings">
        <div class="retro-modal-title">★ RECORDS &amp; OPTIONS ★</div>
        <div class="retro-section-label">HIGH SCORES</div>
        <div class="score-list">${rows}</div>
        <div class="retro-section-label">DIFFICULTY</div>
        <div class="diff-row">
          <button type="button" class="retro-menu-btn ${diff === 'NORMAL' ? 'selected' : ''}" data-diff="NORMAL">NORMAL</button>
          <button type="button" class="retro-menu-btn ${diff === 'HARD' ? 'selected' : ''}" data-diff="HARD">HARD</button>
        </div>
        <div class="retro-section-label">CONTROLS</div>
        <div class="controls-mini">
          <div>TOUCH: Joystick 8-way · Burst FIRE · Arrow JUMP · Amber GRENADE · Tap WPN to swap</div>
          <div>KEYS: WASD/Arrows · J/Z Fire · K/X/Space Jump · G/Shift Grenade · Q/Tab Swap · Esc/P Pause</div>
        </div>
        <button type="button" class="retro-menu-btn close-btn" data-close="1">CLOSE</button>
      </div>
    `;

    this.starModal.querySelectorAll<HTMLButtonElement>('[data-diff]').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        const mode: DifficultyMode = btn.dataset.diff === 'HARD' ? 'HARD' : 'NORMAL';
        this.cb.onChangeDifficulty(mode);
        this.renderStarModal();
      });
    });

    const closeBtn = this.starModal.querySelector<HTMLButtonElement>('[data-close]');
    closeBtn?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.closeStarModal();
    });
  }

  private renderPauseMenu(): void {
    const muted = this.cb.getMuted();
    const touchMode = this.cb.getTouchMode();

    this.pauseModal.innerHTML = `
      <div class="retro-modal-card compact" role="dialog" aria-label="Paused">
        <div class="retro-modal-title">PAUSED</div>
        <div class="pause-stack">
          <button type="button" class="retro-menu-btn selected" data-action="resume">RESUME</button>
          <button type="button" class="retro-menu-btn" data-action="restart">RESTART STAGE</button>
          <button type="button" class="retro-menu-btn" data-action="audio">AUDIO: ${muted ? 'OFF' : 'ON'}</button>
          <button type="button" class="retro-menu-btn" data-action="touch">TOUCH CONTROLS: ${touchMode}</button>
          <button type="button" class="retro-menu-btn" data-action="title">TITLE SCREEN</button>
        </div>
      </div>
    `;

    this.pauseModal.querySelectorAll<HTMLButtonElement>('[data-action]').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        const action = btn.dataset.action;
        if (action === 'resume') this.cb.onResume();
        else if (action === 'restart') this.cb.onRestartStage();
        else if (action === 'audio') {
          this.cb.onToggleMute();
          this.syncIcons();
          this.renderPauseMenu();
        } else if (action === 'touch') {
          this.cb.onCycleTouchMode();
          this.renderPauseMenu();
        } else if (action === 'title') {
          this.cb.onReturnTitle();
        }
      });
    });
  }

  destroy(): void {
    this.titleBar.remove();
    this.btnPause.remove();
    this.starModal.remove();
    this.pauseModal.remove();
  }
}
