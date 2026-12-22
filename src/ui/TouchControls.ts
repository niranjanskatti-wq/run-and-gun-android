import type { InputManager } from '../core/InputManager';

const SHOOT_BURST_SVG = `
<svg viewBox="0 0 64 64" width="38" height="38" aria-hidden="true">
  <path fill="#120404" d="M8 25h15l2-9 9 11 9-12-2 13 15-4-11 10 11 9-16-2 3 13-11-11-7 10-2-12-15 2 10-9z"/>
  <path fill="#120404" d="M12 22h11v20H12z"/>
</svg>`;

const JUMP_ARROW_SVG = `
<svg viewBox="0 0 64 64" width="38" height="38" aria-hidden="true">
  <path fill="#120404" d="M12 40c2-15 16-24 31-20l5-7 7 19-20 2 5-7c-10-4-21 1-24 13z"/>
</svg>`;

const GRENADE_SVG = `
<svg viewBox="0 0 48 48" width="28" height="28" aria-hidden="true">
  <rect x="20" y="6" width="8" height="6" rx="1" fill="#180a02"/>
  <path fill="#180a02" d="M27 8l9 5-2 3-7-4z"/>
  <ellipse cx="24" cy="27" rx="11" ry="13" fill="#180a02"/>
  <path stroke="#ffae42" stroke-width="1.8" d="M15 24h18M15 30h18M24 16v22"/>
</svg>`;

/**
 * Glossy multi-touch arcade controls forming the classic mobile shooter triangle:
 * - Bottom-left: glossy red virtual joystick inside directional ring (8-way aim)
 * - Bottom-right: glossy red SHOOT + JUMP buttons + amber-orange GRENADE button tucked above-left
 * Uses isolated pointerId tracking with zero stuck inputs on cancel/blur/pause.
 */
export class TouchControls {
  private readonly input: InputManager;
  private readonly onAnyTouch: () => void;
  private readonly root: HTMLDivElement;
  private readonly joyRing: HTMLDivElement;
  private readonly joyKnob: HTMLDivElement;
  private readonly btnShoot: HTMLButtonElement;
  private readonly btnJump: HTMLButtonElement;
  private readonly btnGrenade: HTMLButtonElement;
  private readonly btnCycleBomb: HTMLButtonElement;
  private readonly grenadeCountBadge: HTMLSpanElement;

  private joyPointerId: number | null = null;
  private joyCenterX = 0;
  private joyCenterY = 0;
  private readonly maxRadius = 42;

  private readonly shootIds = new Set<number>();
  private readonly jumpIds = new Set<number>();
  private readonly grenadeIds = new Set<number>();

  constructor(container: HTMLElement, input: InputManager, onAnyTouch: () => void) {
    this.input = input;
    this.onAnyTouch = onAnyTouch;

    this.root = document.createElement('div');
    this.root.className = 'arcade-touch-layer';
    this.root.setAttribute('aria-label', 'Arcade touch controls');

    this.joyRing = document.createElement('div');
    this.joyRing.className = 'arcade-joy-ring';
    this.joyRing.setAttribute('aria-label', '8-way virtual joystick');
    this.joyKnob = document.createElement('div');
    this.joyKnob.className = 'arcade-joy-knob';
    this.joyRing.appendChild(this.joyKnob);

    const actions = document.createElement('div');
    actions.className = 'arcade-actions';

    this.btnCycleBomb = document.createElement('button');
    this.btnCycleBomb.type = 'button';
    this.btnCycleBomb.className = 'bomb-cycle-pill';
    this.btnCycleBomb.textContent = 'M67';
    this.btnCycleBomb.setAttribute('aria-label', 'Cycle bomb type');
    this.btnCycleBomb.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.onAnyTouch();
      this.input.setTouchButton('ordnance', true);
      window.setTimeout(() => this.input.setTouchButton('ordnance', false), 40);
    });

    this.btnGrenade = document.createElement('button');
    this.btnGrenade.type = 'button';
    this.btnGrenade.className = 'arcade-btn-grenade';
    this.btnGrenade.setAttribute('aria-label', 'Throw bomb or detonate C4');
    this.btnGrenade.innerHTML = GRENADE_SVG;

    this.grenadeCountBadge = document.createElement('span');
    this.grenadeCountBadge.className = 'grenade-btn-badge';
    this.grenadeCountBadge.textContent = '8';
    this.btnGrenade.appendChild(this.grenadeCountBadge);

    this.btnShoot = document.createElement('button');
    this.btnShoot.type = 'button';
    this.btnShoot.className = 'arcade-btn arcade-btn-shoot';
    this.btnShoot.setAttribute('aria-label', 'Shoot');
    this.btnShoot.innerHTML = SHOOT_BURST_SVG;

    this.btnJump = document.createElement('button');
    this.btnJump.type = 'button';
    this.btnJump.className = 'arcade-btn arcade-btn-jump';
    this.btnJump.setAttribute('aria-label', 'Jump / Hold for Jetpack');
    this.btnJump.innerHTML = JUMP_ARROW_SVG;

    actions.appendChild(this.btnCycleBomb);
    actions.appendChild(this.btnGrenade);
    actions.appendChild(this.btnShoot);
    actions.appendChild(this.btnJump);

    this.root.appendChild(this.joyRing);
    this.root.appendChild(actions);
    container.appendChild(this.root);

    this.joyRing.addEventListener('pointerdown', this.onJoyDown);
    this.joyRing.addEventListener('pointermove', this.onJoyMove);
    this.joyRing.addEventListener('pointerup', this.onJoyUp);
    this.joyRing.addEventListener('pointercancel', this.onJoyUp);

    this.btnShoot.addEventListener('pointerdown', this.onShootDown);
    this.btnShoot.addEventListener('pointerup', this.onShootUp);
    this.btnShoot.addEventListener('pointercancel', this.onShootUp);

    this.btnJump.addEventListener('pointerdown', this.onJumpDown);
    this.btnJump.addEventListener('pointerup', this.onJumpUp);
    this.btnJump.addEventListener('pointercancel', this.onJumpUp);

    this.btnGrenade.addEventListener('pointerdown', this.onGrenadeDown);
    this.btnGrenade.addEventListener('pointerup', this.onGrenadeUp);
    this.btnGrenade.addEventListener('pointercancel', this.onGrenadeUp);

    window.addEventListener('blur', this.resetAll);
  }

  setGrenadeCount(count: number, label = 'M67', detReady = false): void {
    this.grenadeCountBadge.textContent = detReady ? 'DET' : String(count);
    this.btnCycleBomb.textContent = label;
    this.btnGrenade.classList.toggle('empty', !detReady && count <= 0);
  }

  setVisible(visible: boolean): void {
    this.root.classList.toggle('visible', visible);
    if (!visible) this.resetAll();
  }

  readonly resetAll = (): void => {
    this.joyPointerId = null;
    this.joyKnob.style.transform = 'translate(0px, 0px)';
    this.joyKnob.classList.remove('active');
    this.shootIds.clear();
    this.jumpIds.clear();
    this.grenadeIds.clear();
    this.btnShoot.classList.remove('active');
    this.btnJump.classList.remove('active');
    this.btnGrenade.classList.remove('active');
    this.input.clearTouchInput();
  };

  destroy(): void {
    this.resetAll();
    this.joyRing.removeEventListener('pointerdown', this.onJoyDown);
    this.joyRing.removeEventListener('pointermove', this.onJoyMove);
    this.joyRing.removeEventListener('pointerup', this.onJoyUp);
    this.joyRing.removeEventListener('pointercancel', this.onJoyUp);
    this.btnShoot.removeEventListener('pointerdown', this.onShootDown);
    this.btnShoot.removeEventListener('pointerup', this.onShootUp);
    this.btnShoot.removeEventListener('pointercancel', this.onShootUp);
    this.btnJump.removeEventListener('pointerdown', this.onJumpDown);
    this.btnJump.removeEventListener('pointerup', this.onJumpUp);
    this.btnJump.removeEventListener('pointercancel', this.onJumpUp);
    this.btnGrenade.removeEventListener('pointerdown', this.onGrenadeDown);
    this.btnGrenade.removeEventListener('pointerup', this.onGrenadeUp);
    this.btnGrenade.removeEventListener('pointercancel', this.onGrenadeUp);
    window.removeEventListener('blur', this.resetAll);
    this.root.remove();
  }

  private updateJoystick(clientX: number, clientY: number): void {
    const dx = clientX - this.joyCenterX;
    const dy = clientY - this.joyCenterY;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, this.maxRadius);
    const angle = Math.atan2(dy, dx);
    const ox = dist > 0 ? Math.cos(angle) * clamped : 0;
    const oy = dist > 0 ? Math.sin(angle) * clamped : 0;

    this.joyKnob.style.transform = `translate(${ox.toFixed(1)}px, ${oy.toFixed(1)}px)`;
    const nx = dist > 0.5 ? dx / Math.max(dist, this.maxRadius) : 0;
    const ny = dist > 0.5 ? dy / Math.max(dist, this.maxRadius) : 0;
    this.input.setTouchAxis(nx, ny);
  }

  private readonly onJoyDown = (event: PointerEvent): void => {
    if (event.pointerType === 'mouse' && event.buttons !== 1) return;
    if (this.joyPointerId !== null) return;
    event.preventDefault();
    event.stopPropagation();
    this.onAnyTouch();
    this.joyPointerId = event.pointerId;
    this.joyRing.setPointerCapture(event.pointerId);
    const rect = this.joyRing.getBoundingClientRect();
    this.joyCenterX = rect.left + rect.width / 2;
    this.joyCenterY = rect.top + rect.height / 2;
    this.joyKnob.classList.add('active');
    this.updateJoystick(event.clientX, event.clientY);
  };

  private readonly onJoyMove = (event: PointerEvent): void => {
    if (event.pointerId !== this.joyPointerId) return;
    event.preventDefault();
    event.stopPropagation();
    this.updateJoystick(event.clientX, event.clientY);
  };

  private readonly onJoyUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.joyPointerId) return;
    event.preventDefault();
    event.stopPropagation();
    this.joyPointerId = null;
    this.joyKnob.style.transform = 'translate(0px, 0px)';
    this.joyKnob.classList.remove('active');
    this.input.setTouchAxis(0, 0);
  };

  private readonly onShootDown = (event: PointerEvent): void => {
    event.preventDefault();
    event.stopPropagation();
    this.onAnyTouch();
    this.shootIds.add(event.pointerId);
    this.btnShoot.setPointerCapture(event.pointerId);
    this.btnShoot.classList.add('active');
    this.input.setTouchButton('fire', true);
  };

  private readonly onShootUp = (event: PointerEvent): void => {
    if (!this.shootIds.has(event.pointerId)) return;
    event.preventDefault();
    event.stopPropagation();
    this.shootIds.delete(event.pointerId);
    if (this.shootIds.size === 0) {
      this.btnShoot.classList.remove('active');
      this.input.setTouchButton('fire', false);
    }
  };

  private readonly onJumpDown = (event: PointerEvent): void => {
    event.preventDefault();
    event.stopPropagation();
    this.onAnyTouch();
    this.jumpIds.add(event.pointerId);
    this.btnJump.setPointerCapture(event.pointerId);
    this.btnJump.classList.add('active');
    this.input.setTouchButton('jump', true);
  };

  private readonly onJumpUp = (event: PointerEvent): void => {
    if (!this.jumpIds.has(event.pointerId)) return;
    event.preventDefault();
    event.stopPropagation();
    this.jumpIds.delete(event.pointerId);
    if (this.jumpIds.size === 0) {
      this.btnJump.classList.remove('active');
      this.input.setTouchButton('jump', false);
    }
  };

  private readonly onGrenadeDown = (event: PointerEvent): void => {
    event.preventDefault();
    event.stopPropagation();
    this.onAnyTouch();
    this.grenadeIds.add(event.pointerId);
    this.btnGrenade.setPointerCapture(event.pointerId);
    this.btnGrenade.classList.add('active');
    this.input.setTouchButton('grenade', true);
  };

  private readonly onGrenadeUp = (event: PointerEvent): void => {
    if (!this.grenadeIds.has(event.pointerId)) return;
    event.preventDefault();
    event.stopPropagation();
    this.grenadeIds.delete(event.pointerId);
    if (this.grenadeIds.size === 0) {
      this.btnGrenade.classList.remove('active');
      this.input.setTouchButton('grenade', false);
    }
  };
}
