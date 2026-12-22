import type { GameState } from '../core/GameStateMachine';
import type {
  DifficultyMode,
  HighScoreEntry,
  StageId,
  TouchVisibilityMode,
  VfxQualityMode,
} from '../core/Storage';

export interface HudOverlayCallbacks {
  onToggleMute: () => boolean;
  onPauseClick: () => void;
  onArmoryClick: () => void;
  onKillstreakClick: () => void;
  onResume: () => void;
  onRestartStage: () => void;
  onReturnTitle: () => void;
  onSelectStage: (stage: StageId, launchImmediately: boolean) => void;
  onChangeDifficulty: (mode: DifficultyMode) => void;
  onCycleTouchMode: () => TouchVisibilityMode;
  onToggleVfxQuality: () => VfxQualityMode;
  onToggleWingman: () => boolean;
  onToggleJetpack: () => boolean;
  getHighScores: () => readonly HighScoreEntry[];
  getMuted: () => boolean;
  getDifficulty: () => DifficultyMode;
  getTouchMode: () => TouchVisibilityMode;
  getVfxQuality: () => VfxQualityMode;
  getWingmanEnabled: () => boolean;
  getJetpackEnabled: () => boolean;
  getSelectedStage: () => StageId;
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
 * Brushed-Gunmetal Tactical HUD Overlay:
 * - Title left-edge Speaker & Star buttons + direct Stage Select strip (STAGE 1 / STAGE 2)
 * - Top-left Pause + ARMORY button [B] + glowing Killstreak button (AC-130 / B-2 BOMBER)
 * - Pause Menu with Stage Select, Difficulty (NORMAL/HARD/VETERAN), VFX Quality (HIGH/PERF), Wingman, Jetpack
 */
export class HudOverlay {
  private readonly cb: HudOverlayCallbacks;
  private readonly titleBar: HTMLDivElement;
  private readonly stageSelectBar: HTMLDivElement;
  private readonly btnMute: HTMLButtonElement;
  private readonly btnStar: HTMLButtonElement;
  private readonly gameplayTopBar: HTMLDivElement;
  private readonly btnPause: HTMLButtonElement;
  private readonly btnArmory: HTMLButtonElement;
  private readonly btnKillstreak: HTMLButtonElement;
  private readonly starModal: HTMLDivElement;
  private readonly pauseModal: HTMLDivElement;

  private starOpen = false;
  private currentState: GameState = 'TITLE';

  constructor(container: HTMLElement, callbacks: HudOverlayCallbacks) {
    this.cb = callbacks;

    // Title left-edge utility buttons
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

    // Direct Stage Select strip pinned neatly at bottom of Title screen
    this.stageSelectBar = document.createElement('div');
    this.stageSelectBar.className = 'stage-select-strip';

    // Gameplay top-left bar: Pause + ARMORY + Killstreak STRIKE/BOMBER
    this.gameplayTopBar = document.createElement('div');
    this.gameplayTopBar.className = 'hud-top-left-bar';

    this.btnPause = document.createElement('button');
    this.btnPause.type = 'button';
    this.btnPause.className = 'hud-pause-btn visible';
    this.btnPause.style.position = 'relative';
    this.btnPause.style.left = '0';
    this.btnPause.style.top = '0';
    this.btnPause.setAttribute('aria-label', 'Pause game');
    this.btnPause.innerHTML = PAUSE_SVG;
    this.btnPause.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.cb.onPauseClick();
    });

    this.btnArmory = document.createElement('button');
    this.btnArmory.type = 'button';
    this.btnArmory.className = 'hud-gunmetal-pill';
    this.btnArmory.textContent = 'ARMORY [B]';
    this.btnArmory.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.cb.onArmoryClick();
    });

    this.btnKillstreak = document.createElement('button');
    this.btnKillstreak.type = 'button';
    this.btnKillstreak.className = 'hud-killstreak-pill';
    this.btnKillstreak.textContent = '0/12';
    this.btnKillstreak.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.cb.onKillstreakClick();
    });

    this.gameplayTopBar.appendChild(this.btnPause);
    this.gameplayTopBar.appendChild(this.btnArmory);
    this.gameplayTopBar.appendChild(this.btnKillstreak);

    this.starModal = document.createElement('div');
    this.starModal.className = 'retro-modal-backdrop';
    this.starModal.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.target === this.starModal) this.closeStarModal();
    });

    this.pauseModal = document.createElement('div');
    this.pauseModal.className = 'retro-modal-backdrop';
    this.pauseModal.addEventListener('pointerdown', (e) => e.stopPropagation());

    container.appendChild(this.titleBar);
    container.appendChild(this.stageSelectBar);
    container.appendChild(this.gameplayTopBar);
    container.appendChild(this.starModal);
    container.appendChild(this.pauseModal);

    this.syncIcons();
    this.renderStageSelectBar();
    this.updateState('TITLE');
  }

  get isStarModalOpen(): boolean {
    return this.starOpen;
  }

  syncKillstreak(label: string, readyKind: 'NONE' | 'PREDATOR' | 'BOMBER'): void {
    this.btnKillstreak.textContent = label;
    this.btnKillstreak.classList.toggle('ready', readyKind === 'PREDATOR');
    this.btnKillstreak.classList.toggle('bomber', readyKind === 'BOMBER');
  }

  updateState(state: GameState): void {
    this.currentState = state;
    this.titleBar.classList.toggle('visible', state === 'TITLE');
    this.stageSelectBar.classList.toggle('visible', state === 'TITLE');
    this.gameplayTopBar.classList.toggle('visible', state === 'PLAYING');

    if (state === 'TITLE') this.renderStageSelectBar();
    if (state !== 'TITLE' && this.starOpen) this.closeStarModal();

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
  }

  private renderStageSelectBar(): void {
    const stage = this.cb.getSelectedStage();
    this.stageSelectBar.innerHTML = `
      <button type="button" class="stage-sel-btn ${stage === 1 ? 'active' : ''}" data-st="1">STAGE 1: JUNGLE</button>
      <button type="button" class="stage-sel-btn ${stage === 2 ? 'active' : ''}" data-st="2">STAGE 2: AIRBASE</button>
    `;
    this.stageSelectBar.querySelectorAll<HTMLButtonElement>('[data-st]').forEach((b) => {
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        const st: StageId = b.dataset.st === '2' ? 2 : 1;
        this.cb.onSelectStage(st, true);
      });
    });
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
    const wm = this.cb.getWingmanEnabled();
    const jp = this.cb.getJetpackEnabled();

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
          <button type="button" class="retro-menu-btn ${diff === 'VETERAN' ? 'selected' : ''}" data-diff="VETERAN">VETERAN</button>
        </div>
        <div class="diff-row" style="margin-top:6px">
          <button type="button" class="retro-menu-btn ${jp ? 'selected' : ''}" data-jp="1">JETPACK: ${jp ? 'ON' : 'OFF'}</button>
          <button type="button" class="retro-menu-btn ${wm ? 'selected' : ''}" data-wm="1">WINGMAN: ${wm ? 'ON' : 'OFF'}</button>
        </div>
        <div class="retro-section-label">CONTROLS</div>
        <div class="controls-mini">
          <div>HOLD JUMP (Air): Jetpack · Dbl-Tap L/R: Air-Dash · B: 34-Weapon Armory · Q: Swap · E/C: Cycle Bombs · V: Killstreak</div>
          <div>G/Shift: Throw Bomb / Detonate C4 · J/Z: Fire · K/X/Space: Jump · Esc/P: Pause</div>
        </div>
        <button type="button" class="retro-menu-btn close-btn" data-close="1">CLOSE</button>
      </div>
    `;

    this.starModal.querySelectorAll<HTMLButtonElement>('[data-diff]').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        const mode: DifficultyMode =
          btn.dataset.diff === 'VETERAN' ? 'VETERAN' : btn.dataset.diff === 'HARD' ? 'HARD' : 'NORMAL';
        this.cb.onChangeDifficulty(mode);
        this.renderStarModal();
      });
    });

    this.starModal.querySelector('[data-jp]')?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.cb.onToggleJetpack();
      this.renderStarModal();
    });

    this.starModal.querySelector('[data-wm]')?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.cb.onToggleWingman();
      this.renderStarModal();
    });

    this.starModal.querySelector('[data-close]')?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.closeStarModal();
    });
  }

  private renderPauseMenu(): void {
    const muted = this.cb.getMuted();
    const touchMode = this.cb.getTouchMode();
    const vfx = this.cb.getVfxQuality();
    const wm = this.cb.getWingmanEnabled();
    const jp = this.cb.getJetpackEnabled();
    const stage = this.cb.getSelectedStage();

    this.pauseModal.innerHTML = `
      <div class="retro-modal-card compact" role="dialog" aria-label="Paused">
        <div class="retro-modal-title">PAUSED — STAGE ${stage}</div>
        <div class="pause-stack">
          <button type="button" class="retro-menu-btn selected" data-action="resume">RESUME</button>
          <button type="button" class="retro-menu-btn" data-action="armory">ARMORY (34 WEAPONS)</button>
          <div class="diff-row">
            <button type="button" class="retro-menu-btn ${stage === 1 ? 'selected' : ''}" data-action="st1">STAGE 1</button>
            <button type="button" class="retro-menu-btn ${stage === 2 ? 'selected' : ''}" data-action="st2">STAGE 2</button>
          </div>
          <button type="button" class="retro-menu-btn" data-action="restart">RESTART STAGE</button>
          <button type="button" class="retro-menu-btn" data-action="vfx">VFX: ${vfx}</button>
          <div class="diff-row">
            <button type="button" class="retro-menu-btn" data-action="jp">JP: ${jp ? 'ON' : 'OFF'}</button>
            <button type="button" class="retro-menu-btn" data-action="wm">AI: ${wm ? 'ON' : 'OFF'}</button>
          </div>
          <button type="button" class="retro-menu-btn" data-action="audio">AUDIO: ${muted ? 'OFF' : 'ON'}</button>
          <button type="button" class="retro-menu-btn" data-action="touch">TOUCH: ${touchMode}</button>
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
        else if (action === 'armory') this.cb.onArmoryClick();
        else if (action === 'st1') this.cb.onSelectStage(1, true);
        else if (action === 'st2') this.cb.onSelectStage(2, true);
        else if (action === 'restart') this.cb.onRestartStage();
        else if (action === 'vfx') {
          this.cb.onToggleVfxQuality();
          this.renderPauseMenu();
        } else if (action === 'jp') {
          this.cb.onToggleJetpack();
          this.renderPauseMenu();
        } else if (action === 'wm') {
          this.cb.onToggleWingman();
          this.renderPauseMenu();
        } else if (action === 'audio') {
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
    this.stageSelectBar.remove();
    this.gameplayTopBar.remove();
    this.starModal.remove();
    this.pauseModal.remove();
  }
}
