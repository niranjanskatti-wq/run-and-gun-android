import {
  getWeaponIconDataUrl,
  getWeaponsByCategory,
  WEAPON_CATEGORIES,
  type WeaponCategory,
  type WeaponId,
} from '../data/WeaponCatalog';
import { ORDNANCE_LABELS, ORDNANCE_ORDER, type OrdnanceType } from '../entities/OrdnanceSystem';

export interface ArmoryUICallbacks {
  getPrimary: () => WeaponId;
  getSecondary: () => WeaponId | null;
  getOrdnance: () => OrdnanceType;
  getJetpackEnabled: () => boolean;
  getWingmanEnabled: () => boolean;
  onEquipSlot: (slot: 0 | 1, id: WeaponId) => void;
  onSelectOrdnance: (type: OrdnanceType) => void;
  onToggleJetpack: () => boolean;
  onToggleWingman: () => boolean;
  onClose: () => void;
}

/**
 * Sleek Military Tactical Armory Drawer (Phases 7 & 9):
 * - All 34 Call of Duty, US Military & Next-Gen weapons organized into 8 class tabs.
 * - Pre-baked pixel weapon icons, DMG/ROF/MOB bars, one-tap EQUIP P1 / EQUIP P2.
 * - Quick toggles for Jetpack ON/OFF, AI Wingman ON/OFF, and all 5 Tactical Bombs!
 */
export class ArmoryUI {
  private readonly cb: ArmoryUICallbacks;
  private readonly backdrop: HTMLDivElement;
  private activeCategory: WeaponCategory = 'AR';
  private open = false;

  constructor(container: HTMLElement, callbacks: ArmoryUICallbacks) {
    this.cb = callbacks;
    this.backdrop = document.createElement('div');
    this.backdrop.className = 'retro-modal-backdrop armory-backdrop';
    this.backdrop.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.target === this.backdrop) this.close();
    });
    container.appendChild(this.backdrop);
  }

  get isOpen(): boolean {
    return this.open;
  }

  toggle(): boolean {
    if (this.open) this.close();
    else this.show();
    return this.open;
  }

  show(): void {
    this.open = true;
    this.render();
    this.backdrop.classList.add('visible');
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.backdrop.classList.remove('visible');
    this.cb.onClose();
  }

  private renderBars(val: number, color: string): string {
    let html = '<span class="armory-bar">';
    for (let i = 1; i <= 10; i++) {
      html += `<i style="background:${i <= val ? color : '#1e2430'}"></i>`;
    }
    return html + '</span>';
  }

  private render(): void {
    const p1 = this.cb.getPrimary();
    const p2 = this.cb.getSecondary();
    const ord = this.cb.getOrdnance();
    const jp = this.cb.getJetpackEnabled();
    const wm = this.cb.getWingmanEnabled();
    const list = getWeaponsByCategory(this.activeCategory);

    const tabsHtml = WEAPON_CATEGORIES.map(
      (c) =>
        `<button type="button" class="armory-tab ${c.id === this.activeCategory ? 'active' : ''}" data-cat="${c.id}">${c.label}</button>`,
    ).join('');

    const cardsHtml = list
      .map((w) => {
        const iconUrl = getWeaponIconDataUrl(w.id);
        const isP1 = p1 === w.id;
        const isP2 = p2 === w.id;
        return `
          <div class="armory-card ${isP1 || isP2 ? 'equipped' : ''}">
            <div class="armory-card-top">
              <img src="${iconUrl}" alt="${w.name}" class="armory-gun-img" />
              <div class="armory-meta">
                <div class="armory-name">${w.name}</div>
                <div class="armory-tag" style="color:${w.accentColor}">${w.tag} · ${w.fireMode}</div>
              </div>
            </div>
            <div class="armory-stats">
              <div>DMG ${this.renderBars(w.stats.dmg, '#ff6838')}</div>
              <div>ROF ${this.renderBars(w.stats.rof, '#ffe058')}</div>
              <div>MOB ${this.renderBars(w.stats.mob, '#58e8ff')}</div>
            </div>
            <div class="armory-equip-row">
              <button type="button" class="armory-eq-btn ${isP1 ? 'on' : ''}" data-slot="0" data-wep="${w.id}">${isP1 ? '★ P1' : 'EQUIP P1'}</button>
              <button type="button" class="armory-eq-btn ${isP2 ? 'on2' : ''}" data-slot="1" data-wep="${w.id}">${isP2 ? '★ P2' : 'EQUIP P2'}</button>
            </div>
          </div>`;
      })
      .join('');

    const ordHtml = ORDNANCE_ORDER.map(
      (o) =>
        `<button type="button" class="armory-chip ${o === ord ? 'active' : ''}" data-ord="${o}">${ORDNANCE_LABELS[o]}</button>`,
    ).join('');

    this.backdrop.innerHTML = `
      <div class="armory-drawer" role="dialog" aria-label="Tactical Military Armory">
        <div class="armory-header">
          <span>★ TACTICAL ARMORY (34 WEAPONS) ★</span>
          <button type="button" class="armory-deploy-btn" data-close="1">DEPLOY [B]</button>
        </div>
        <div class="armory-tabs">${tabsHtml}</div>
        <div class="armory-grid">${cardsHtml}</div>
        <div class="armory-footer">
          <div class="armory-ord-row"><span>BOMB:</span>${ordHtml}</div>
          <div class="armory-toggles">
            <button type="button" class="armory-chip ${jp ? 'active-cyan' : ''}" data-jp="1">JETPACK: ${jp ? 'ON' : 'OFF'}</button>
            <button type="button" class="armory-chip ${wm ? 'active-cyan' : ''}" data-wm="1">AI WINGMAN: ${wm ? 'ON' : 'OFF'}</button>
          </div>
        </div>
      </div>
    `;

    this.backdrop.querySelectorAll<HTMLButtonElement>('[data-cat]').forEach((b) => {
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        this.activeCategory = b.dataset.cat as WeaponCategory;
        this.render();
      });
    });

    this.backdrop.querySelectorAll<HTMLButtonElement>('[data-wep]').forEach((b) => {
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        const slot = b.dataset.slot === '1' ? 1 : 0;
        this.cb.onEquipSlot(slot, b.dataset.wep as WeaponId);
        this.render();
      });
    });

    this.backdrop.querySelectorAll<HTMLButtonElement>('[data-ord]').forEach((b) => {
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        this.cb.onSelectOrdnance(b.dataset.ord as OrdnanceType);
        this.render();
      });
    });

    this.backdrop.querySelector('[data-jp]')?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.cb.onToggleJetpack();
      this.render();
    });

    this.backdrop.querySelector('[data-wm]')?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.cb.onToggleWingman();
      this.render();
    });

    this.backdrop.querySelector('[data-close]')?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.close();
    });
  }

  destroy(): void {
    this.backdrop.remove();
  }
}
