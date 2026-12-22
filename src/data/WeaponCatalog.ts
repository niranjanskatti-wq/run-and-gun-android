import type { WeaponCode } from '../levels/LevelTypes';
import { bakeCanvas, type BakedSprite } from '../rendering/SpriteBaker';

export type WeaponCategory = 'AR' | 'SMG' | 'SG' | 'LMG' | 'SNIPER' | 'PISTOL' | 'HEAVY' | 'NEXTGEN';

export type WeaponId =
  // A. Assault Rifles (6)
  | 'M4A1'
  | 'M16A4'
  | 'XM7'
  | 'SCAR_H'
  | 'ACR'
  | 'AK47'
  // B. Submachine Guns (4)
  | 'MP5'
  | 'VECTOR'
  | 'P90'
  | 'MP7'
  // C. Shotguns (4)
  | 'M1014'
  | 'AA12'
  | 'R870'
  | 'M1887'
  // D. Light Machine Guns & Rotary Heavy (3)
  | 'M249'
  | 'M240B'
  | 'M134'
  // E. Marksman & Sniper Rifles (3)
  | 'M82'
  | 'M200'
  | 'MK14'
  // F. Tactical Sidearms (4)
  | 'M17'
  | 'M1911'
  | 'DEAGLE'
  | 'GLOCK18'
  // G. US Military Launchers & Iconic CoD Specials (4)
  | 'JAVELIN'
  | 'STINGER'
  | 'M32_MGL'
  | 'RAY_GUN'
  // H. Phase 9 Next-Gen / Tactical Systems (6)
  | 'XM25'
  | 'SWITCHBLADE'
  | 'RAILGUN'
  | 'GAU19'
  | 'DESIGNATOR'
  | 'BALLISTIC_SHIELD';

export type FireMode = 'AUTO' | 'BURST3' | 'SEMI' | 'SPINUP' | 'CHARGE' | 'BEAM';
export type ShellType = 'BRASS' | 'SHOTGUN' | 'HEAVY' | 'NONE';

export type ProjectileBehavior =
  | 'BULLET'
  | 'TRACER'
  | 'BUCKSHOT'
  | 'PIERCE_RAIL'
  | 'SNIPER_VAPOR'
  | 'JAVELIN'
  | 'STINGER'
  | 'M32_GL'
  | 'RAY_GUN'
  | 'XM25_AIRBURST'
  | 'SWITCHBLADE'
  | 'RAILGUN'
  | 'DESIGNATOR';

export interface WeaponAudioProfile {
  readonly wave: OscillatorType;
  readonly fStart: number;
  readonly fEnd: number;
  readonly dur: number;
  readonly vol: number;
  readonly noiseFreq: number;
  readonly noiseDur: number;
  readonly noiseVol: number;
  readonly noiseType: BiquadFilterType;
  readonly subFreq?: number;
  readonly sciFi?: boolean;
}

export interface WeaponSpec {
  readonly id: WeaponId;
  readonly shortLabel: string;
  readonly name: string;
  readonly category: WeaponCategory;
  readonly fireMode: FireMode;
  readonly cooldownTicks: number;
  readonly burstGapTicks: number;
  readonly spinUpTicks: number;
  readonly pellets: number;
  readonly spreadDeg: number;
  readonly bulletSpeed: number;
  readonly damage: number;
  readonly radius: number;
  readonly splashRadius: number;
  readonly piercing: boolean;
  readonly behavior: ProjectileBehavior;
  readonly projectileColor: string;
  readonly coreColor: string;
  readonly muzzleColor: string;
  readonly recoilKick: number;
  readonly shellType: ShellType;
  readonly accentColor: string;
  readonly stats: { readonly dmg: number; readonly rof: number; readonly mob: number };
  readonly tag: string;
  // Sprite parameters for crisp pixel-art gun silhouette
  readonly sprite: {
    readonly len: number;
    readonly h: number;
    readonly primary: string;
    readonly accent: string;
    readonly stock: string;
    readonly scope?: boolean;
    readonly drum?: boolean;
    readonly tube?: boolean;
    readonly rayGun?: boolean;
    readonly lever?: boolean;
    readonly shield?: boolean;
  };
  readonly audio: WeaponAudioProfile;
}

export const WEAPON_CATEGORIES: readonly { id: WeaponCategory; label: string }[] = [
  { id: 'AR', label: 'AR' },
  { id: 'SMG', label: 'SMG' },
  { id: 'SG', label: 'SG' },
  { id: 'LMG', label: 'LMG' },
  { id: 'SNIPER', label: 'SNIPER' },
  { id: 'PISTOL', label: 'PISTOL' },
  { id: 'HEAVY', label: 'HEAVY' },
  { id: 'NEXTGEN', label: 'NEXT-GEN' },
];

export const WEAPON_CATALOG: readonly WeaponSpec[] = [
  // === A. ASSAULT RIFLES (6) ===
  {
    id: 'M4A1',
    shortLabel: 'M4A1',
    name: 'M4A1 SOPMOD',
    category: 'AR',
    fireMode: 'AUTO',
    cooldownTicks: 6,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 1,
    spreadDeg: 2.2,
    bulletSpeed: 310,
    damage: 1.25,
    radius: 2,
    splashRadius: 0,
    piercing: false,
    behavior: 'TRACER',
    projectileColor: '#ffe060',
    coreColor: '#ffffff',
    muzzleColor: '#ffe060',
    recoilKick: 0.6,
    shellType: 'BRASS',
    accentColor: '#68c8ff',
    stats: { dmg: 5, rof: 7, mob: 7 },
    tag: 'US CARBINE',
    sprite: { len: 18, h: 4, primary: '#383e48', accent: '#7c8698', stock: '#262a32', scope: true },
    audio: { wave: 'square', fStart: 560, fEnd: 150, dur: 0.052, vol: 0.14, noiseFreq: 2400, noiseDur: 0.04, noiseVol: 0.13, noiseType: 'bandpass' },
  },
  {
    id: 'M16A4',
    shortLabel: 'M16A4',
    name: 'M16A4',
    category: 'AR',
    fireMode: 'BURST3',
    cooldownTicks: 14,
    burstGapTicks: 3,
    spinUpTicks: 0,
    pellets: 1,
    spreadDeg: 0.9,
    bulletSpeed: 345,
    damage: 1.4,
    radius: 2,
    splashRadius: 0,
    piercing: false,
    behavior: 'TRACER',
    projectileColor: '#fff088',
    coreColor: '#ffffff',
    muzzleColor: '#ffe870',
    recoilKick: 0.7,
    shellType: 'BRASS',
    accentColor: '#98e0ff',
    stats: { dmg: 6, rof: 7, mob: 6 },
    tag: '3-RD BURST',
    sprite: { len: 20, h: 4, primary: '#2d333c', accent: '#8e98aa', stock: '#1c2028', scope: true },
    audio: { wave: 'square', fStart: 640, fEnd: 170, dur: 0.048, vol: 0.15, noiseFreq: 2600, noiseDur: 0.036, noiseVol: 0.13, noiseType: 'bandpass' },
  },
  {
    id: 'XM7',
    shortLabel: 'XM7',
    name: 'XM7 SIG Spear',
    category: 'AR',
    fireMode: 'AUTO',
    cooldownTicks: 7,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 1,
    spreadDeg: 1.8,
    bulletSpeed: 350,
    damage: 2.1,
    radius: 3,
    splashRadius: 0,
    piercing: true,
    behavior: 'PIERCE_RAIL',
    projectileColor: '#ffaa40',
    coreColor: '#ffffff',
    muzzleColor: '#ffcc66',
    recoilKick: 1.1,
    shellType: 'HEAVY',
    accentColor: '#d4b468',
    stats: { dmg: 7, rof: 6, mob: 6 },
    tag: '6.8MM AP',
    sprite: { len: 20, h: 5, primary: '#a68b58', accent: '#d8c28a', stock: '#52442c', scope: true },
    audio: { wave: 'sawtooth', fStart: 420, fEnd: 110, dur: 0.068, vol: 0.17, noiseFreq: 1850, noiseDur: 0.052, noiseVol: 0.16, noiseType: 'bandpass', subFreq: 140 },
  },
  {
    id: 'SCAR_H',
    shortLabel: 'SCAR',
    name: 'FN SCAR-H',
    category: 'AR',
    fireMode: 'AUTO',
    cooldownTicks: 8,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 1,
    spreadDeg: 2.5,
    bulletSpeed: 325,
    damage: 2.4,
    radius: 3,
    splashRadius: 0,
    piercing: false,
    behavior: 'TRACER',
    projectileColor: '#ff9030',
    coreColor: '#fff6d0',
    muzzleColor: '#ffaa38',
    recoilKick: 1.4,
    shellType: 'HEAVY',
    accentColor: '#e8c468',
    stats: { dmg: 8, rof: 5, mob: 6 },
    tag: '7.62MM',
    sprite: { len: 19, h: 5, primary: '#c8a862', accent: '#f0dc9c', stock: '#6e5832', scope: true },
    audio: { wave: 'square', fStart: 320, fEnd: 88, dur: 0.08, vol: 0.18, noiseFreq: 1400, noiseDur: 0.065, noiseVol: 0.18, noiseType: 'lowpass', subFreq: 120 },
  },
  {
    id: 'ACR',
    shortLabel: 'ACR',
    name: 'ACR (MW2)',
    category: 'AR',
    fireMode: 'AUTO',
    cooldownTicks: 5,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 1,
    spreadDeg: 0.5,
    bulletSpeed: 340,
    damage: 1.35,
    radius: 2,
    splashRadius: 0,
    piercing: false,
    behavior: 'TRACER',
    projectileColor: '#7cf0ff',
    coreColor: '#ffffff',
    muzzleColor: '#a8f8ff',
    recoilKick: 0.25,
    shellType: 'BRASS',
    accentColor: '#7cf0ff',
    stats: { dmg: 5, rof: 8, mob: 8 },
    tag: 'LASER ACC',
    sprite: { len: 18, h: 4, primary: '#b4bcc8', accent: '#eef4ff', stock: '#58606e', scope: true },
    audio: { wave: 'triangle', fStart: 780, fEnd: 240, dur: 0.044, vol: 0.14, noiseFreq: 3100, noiseDur: 0.032, noiseVol: 0.1, noiseType: 'highpass' },
  },
  {
    id: 'AK47',
    shortLabel: 'AK47',
    name: 'AK-47',
    category: 'AR',
    fireMode: 'AUTO',
    cooldownTicks: 7,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 1,
    spreadDeg: 3.4,
    bulletSpeed: 295,
    damage: 2.0,
    radius: 3,
    splashRadius: 0,
    piercing: false,
    behavior: 'TRACER',
    projectileColor: '#ff7020',
    coreColor: '#ffe888',
    muzzleColor: '#ff6418',
    recoilKick: 1.3,
    shellType: 'BRASS',
    accentColor: '#e87838',
    stats: { dmg: 7, rof: 6, mob: 6 },
    tag: 'CLASSIC',
    sprite: { len: 19, h: 5, primary: '#343840', accent: '#7c8490', stock: '#9e5420' },
    audio: { wave: 'sawtooth', fStart: 280, fEnd: 78, dur: 0.075, vol: 0.18, noiseFreq: 1180, noiseDur: 0.06, noiseVol: 0.19, noiseType: 'bandpass', subFreq: 115 },
  },

  // === B. SUBMACHINE GUNS (4) ===
  {
    id: 'MP5',
    shortLabel: 'MP5',
    name: 'HK MP5',
    category: 'SMG',
    fireMode: 'AUTO',
    cooldownTicks: 4,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 1,
    spreadDeg: 3.0,
    bulletSpeed: 285,
    damage: 1.0,
    radius: 2,
    splashRadius: 0,
    piercing: false,
    behavior: 'TRACER',
    projectileColor: '#ffe880',
    coreColor: '#ffffff',
    muzzleColor: '#ffd050',
    recoilKick: 0.4,
    shellType: 'BRASS',
    accentColor: '#58e8b0',
    stats: { dmg: 4, rof: 9, mob: 9 },
    tag: 'CQB SMG',
    sprite: { len: 14, h: 4, primary: '#262b34', accent: '#687282', stock: '#181c22' },
    audio: { wave: 'square', fStart: 720, fEnd: 240, dur: 0.036, vol: 0.12, noiseFreq: 3200, noiseDur: 0.025, noiseVol: 0.1, noiseType: 'bandpass' },
  },
  {
    id: 'VECTOR',
    shortLabel: 'VECT',
    name: 'KRISS Vector',
    category: 'SMG',
    fireMode: 'AUTO',
    cooldownTicks: 2,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 1,
    spreadDeg: 4.5,
    bulletSpeed: 290,
    damage: 0.85,
    radius: 2,
    splashRadius: 0,
    piercing: false,
    behavior: 'TRACER',
    projectileColor: '#ffaa40',
    coreColor: '#ffffff',
    muzzleColor: '#ffbb48',
    recoilKick: 0.35,
    shellType: 'BRASS',
    accentColor: '#68f8c0',
    stats: { dmg: 3, rof: 10, mob: 9 },
    tag: 'ULTRA RPM',
    sprite: { len: 13, h: 5, primary: '#383e48', accent: '#8c96a8', stock: '#1e2228' },
    audio: { wave: 'square', fStart: 860, fEnd: 320, dur: 0.024, vol: 0.11, noiseFreq: 3900, noiseDur: 0.02, noiseVol: 0.09, noiseType: 'highpass' },
  },
  {
    id: 'P90',
    shortLabel: 'P90',
    name: 'FN P90',
    category: 'SMG',
    fireMode: 'AUTO',
    cooldownTicks: 3,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 1,
    spreadDeg: 2.8,
    bulletSpeed: 335,
    damage: 1.05,
    radius: 2,
    splashRadius: 0,
    piercing: true,
    behavior: 'TRACER',
    projectileColor: '#88f4ff',
    coreColor: '#ffffff',
    muzzleColor: '#b8fcff',
    recoilKick: 0.4,
    shellType: 'BRASS',
    accentColor: '#4cd8e8',
    stats: { dmg: 4, rof: 9, mob: 9 },
    tag: '5.7MM AP',
    sprite: { len: 14, h: 5, primary: '#444c58', accent: '#9aa4b4', stock: '#2a3038', scope: true },
    audio: { wave: 'triangle', fStart: 920, fEnd: 290, dur: 0.032, vol: 0.12, noiseFreq: 3400, noiseDur: 0.022, noiseVol: 0.1, noiseType: 'highpass' },
  },
  {
    id: 'MP7',
    shortLabel: 'MP7',
    name: 'HK MP7',
    category: 'SMG',
    fireMode: 'AUTO',
    cooldownTicks: 3,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 1,
    spreadDeg: 3.4,
    bulletSpeed: 305,
    damage: 0.95,
    radius: 2,
    splashRadius: 0,
    piercing: false,
    behavior: 'TRACER',
    projectileColor: '#ffe078',
    coreColor: '#ffffff',
    muzzleColor: '#ffe058',
    recoilKick: 0.3,
    shellType: 'BRASS',
    accentColor: '#78e8a8',
    stats: { dmg: 4, rof: 9, mob: 10 },
    tag: 'PDW',
    sprite: { len: 12, h: 4, primary: '#303640', accent: '#7c8494', stock: '#1c2026' },
    audio: { wave: 'square', fStart: 790, fEnd: 260, dur: 0.03, vol: 0.11, noiseFreq: 3600, noiseDur: 0.022, noiseVol: 0.09, noiseType: 'bandpass' },
  },

  // === C. SHOTGUNS (4) ===
  {
    id: 'M1014',
    shortLabel: 'M1014',
    name: 'Benelli M1014',
    category: 'SG',
    fireMode: 'SEMI',
    cooldownTicks: 15,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 5,
    spreadDeg: 22,
    bulletSpeed: 280,
    damage: 1.15,
    radius: 2,
    splashRadius: 0,
    piercing: false,
    behavior: 'BUCKSHOT',
    projectileColor: '#ff7030',
    coreColor: '#fff0a8',
    muzzleColor: '#ff9820',
    recoilKick: 2.0,
    shellType: 'SHOTGUN',
    accentColor: '#ff6838',
    stats: { dmg: 8, rof: 5, mob: 7 },
    tag: '5-PELLET',
    sprite: { len: 19, h: 4, primary: '#2d323a', accent: '#8e96a4', stock: '#1e2228' },
    audio: { wave: 'triangle', fStart: 220, fEnd: 52, dur: 0.14, vol: 0.24, noiseFreq: 980, noiseDur: 0.14, noiseVol: 0.24, noiseType: 'lowpass', subFreq: 100 },
  },
  {
    id: 'AA12',
    shortLabel: 'AA12',
    name: 'AA-12 Auto SG',
    category: 'SG',
    fireMode: 'AUTO',
    cooldownTicks: 10,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 4,
    spreadDeg: 24,
    bulletSpeed: 265,
    damage: 1.0,
    radius: 2,
    splashRadius: 0,
    piercing: false,
    behavior: 'BUCKSHOT',
    projectileColor: '#ff4828',
    coreColor: '#ffe078',
    muzzleColor: '#ff7018',
    recoilKick: 1.6,
    shellType: 'SHOTGUN',
    accentColor: '#ff4838',
    stats: { dmg: 7, rof: 7, mob: 5 },
    tag: 'FULL-AUTO',
    sprite: { len: 18, h: 5, primary: '#383e46', accent: '#909aa8', stock: '#242830', drum: true },
    audio: { wave: 'sawtooth', fStart: 190, fEnd: 50, dur: 0.11, vol: 0.22, noiseFreq: 860, noiseDur: 0.11, noiseVol: 0.22, noiseType: 'lowpass', subFreq: 92 },
  },
  {
    id: 'R870',
    shortLabel: 'R870',
    name: 'Remington 870',
    category: 'SG',
    fireMode: 'SEMI',
    cooldownTicks: 22,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 7,
    spreadDeg: 26,
    bulletSpeed: 270,
    damage: 1.35,
    radius: 3,
    splashRadius: 0,
    piercing: false,
    behavior: 'BUCKSHOT',
    projectileColor: '#ffaa28',
    coreColor: '#ffffff',
    muzzleColor: '#ffc840',
    recoilKick: 2.8,
    shellType: 'SHOTGUN',
    accentColor: '#ff8838',
    stats: { dmg: 9, rof: 3, mob: 6 },
    tag: 'PUMP 7-PL',
    sprite: { len: 20, h: 4, primary: '#343840', accent: '#a4aebc', stock: '#8e4e20' },
    audio: { wave: 'triangle', fStart: 175, fEnd: 40, dur: 0.19, vol: 0.28, noiseFreq: 760, noiseDur: 0.18, noiseVol: 0.26, noiseType: 'lowpass', subFreq: 84 },
  },
  {
    id: 'M1887',
    shortLabel: '1887',
    name: 'Model 1887',
    category: 'SG',
    fireMode: 'SEMI',
    cooldownTicks: 20,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 6,
    spreadDeg: 32,
    bulletSpeed: 260,
    damage: 1.4,
    radius: 3,
    splashRadius: 0,
    piercing: false,
    behavior: 'BUCKSHOT',
    projectileColor: '#ff5828',
    coreColor: '#fff4b8',
    muzzleColor: '#ffa830',
    recoilKick: 2.4,
    shellType: 'SHOTGUN',
    accentColor: '#d8a848',
    stats: { dmg: 9, rof: 4, mob: 7 },
    tag: 'LEVER SPIN',
    sprite: { len: 18, h: 4, primary: '#68707c', accent: '#d8e0ec', stock: '#945224', lever: true },
    audio: { wave: 'square', fStart: 210, fEnd: 46, dur: 0.16, vol: 0.26, noiseFreq: 920, noiseDur: 0.15, noiseVol: 0.25, noiseType: 'bandpass', subFreq: 90 },
  },

  // === D. LMGs & ROTARY HEAVY (3) ===
  {
    id: 'M249',
    shortLabel: 'SAW',
    name: 'M249 SAW',
    category: 'LMG',
    fireMode: 'AUTO',
    cooldownTicks: 4,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 1,
    spreadDeg: 4.2,
    bulletSpeed: 315,
    damage: 1.5,
    radius: 3,
    splashRadius: 0,
    piercing: false,
    behavior: 'TRACER',
    projectileColor: '#ff9020',
    coreColor: '#ffffff',
    muzzleColor: '#ffaa30',
    recoilKick: 0.9,
    shellType: 'BRASS',
    accentColor: '#ffaa28',
    stats: { dmg: 6, rof: 9, mob: 4 },
    tag: 'US SAW',
    sprite: { len: 21, h: 5, primary: '#384048', accent: '#8e9aa8', stock: '#242a30', drum: true },
    audio: { wave: 'square', fStart: 390, fEnd: 110, dur: 0.048, vol: 0.16, noiseFreq: 1900, noiseDur: 0.04, noiseVol: 0.16, noiseType: 'bandpass' },
  },
  {
    id: 'M240B',
    shortLabel: '240B',
    name: 'M240B MMG',
    category: 'LMG',
    fireMode: 'AUTO',
    cooldownTicks: 5,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 1,
    spreadDeg: 3.6,
    bulletSpeed: 330,
    damage: 2.3,
    radius: 3,
    splashRadius: 0,
    piercing: true,
    behavior: 'TRACER',
    projectileColor: '#ff6818',
    coreColor: '#fff8b0',
    muzzleColor: '#ff8828',
    recoilKick: 1.3,
    shellType: 'HEAVY',
    accentColor: '#ff7828',
    stats: { dmg: 8, rof: 8, mob: 3 },
    tag: '7.62MM AP',
    sprite: { len: 23, h: 5, primary: '#2d333c', accent: '#7e8898', stock: '#1c2028', drum: true },
    audio: { wave: 'sawtooth', fStart: 270, fEnd: 74, dur: 0.062, vol: 0.19, noiseFreq: 1320, noiseDur: 0.055, noiseVol: 0.19, noiseType: 'lowpass', subFreq: 110 },
  },
  {
    id: 'M134',
    shortLabel: 'MINI',
    name: 'M134 Minigun',
    category: 'LMG',
    fireMode: 'SPINUP',
    cooldownTicks: 2,
    burstGapTicks: 0,
    spinUpTicks: 15, // 0.25s barrel spin-up
    pellets: 1,
    spreadDeg: 6.2,
    bulletSpeed: 345,
    damage: 1.65,
    radius: 3,
    splashRadius: 0,
    piercing: false,
    behavior: 'TRACER',
    projectileColor: '#ffaa18',
    coreColor: '#ffffff',
    muzzleColor: '#ffe040',
    recoilKick: 1.1,
    shellType: 'HEAVY',
    accentColor: '#ffd428',
    stats: { dmg: 8, rof: 10, mob: 2 },
    tag: 'ROTARY',
    sprite: { len: 24, h: 6, primary: '#282e38', accent: '#b8c2d2', stock: '#161a20', drum: true },
    audio: { wave: 'sawtooth', fStart: 310, fEnd: 92, dur: 0.032, vol: 0.17, noiseFreq: 2100, noiseDur: 0.028, noiseVol: 0.18, noiseType: 'bandpass', subFreq: 95 },
  },

  // === E. MARKSMAN & SNIPER RIFLES (3) ===
  {
    id: 'M82',
    shortLabel: 'M82',
    name: 'Barrett M82 .50',
    category: 'SNIPER',
    fireMode: 'SEMI',
    cooldownTicks: 24,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 1,
    spreadDeg: 0.0,
    bulletSpeed: 460,
    damage: 7.5,
    radius: 4,
    splashRadius: 16,
    piercing: true,
    behavior: 'SNIPER_VAPOR',
    projectileColor: '#ffe878',
    coreColor: '#ffffff',
    muzzleColor: '#fff080',
    recoilKick: 3.6,
    shellType: 'HEAVY',
    accentColor: '#ffe058',
    stats: { dmg: 10, rof: 2, mob: 3 },
    tag: '.50 CAL AP',
    sprite: { len: 26, h: 5, primary: '#343a44', accent: '#9ca8ba', stock: '#1c2028', scope: true },
    audio: { wave: 'sawtooth', fStart: 240, fEnd: 38, dur: 0.24, vol: 0.3, noiseFreq: 820, noiseDur: 0.24, noiseVol: 0.28, noiseType: 'lowpass', subFreq: 72 },
  },
  {
    id: 'M200',
    shortLabel: 'M200',
    name: 'M200 Intervention',
    category: 'SNIPER',
    fireMode: 'SEMI',
    cooldownTicks: 26,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 1,
    spreadDeg: 0.0,
    bulletSpeed: 510,
    damage: 9.5,
    radius: 3,
    splashRadius: 0,
    piercing: true,
    behavior: 'SNIPER_VAPOR',
    projectileColor: '#d0f4ff',
    coreColor: '#ffffff',
    muzzleColor: '#d8f8ff',
    recoilKick: 3.0,
    shellType: 'HEAVY',
    accentColor: '#7ce8ff',
    stats: { dmg: 10, rof: 2, mob: 4 },
    tag: 'BOLT CRIT',
    sprite: { len: 25, h: 4, primary: '#4c5460', accent: '#cbd6e6', stock: '#222830', scope: true },
    audio: { wave: 'square', fStart: 980, fEnd: 65, dur: 0.22, vol: 0.26, noiseFreq: 1650, noiseDur: 0.2, noiseVol: 0.26, noiseType: 'bandpass', subFreq: 85 },
  },
  {
    id: 'MK14',
    shortLabel: 'MK14',
    name: 'Mk 14 EBR',
    category: 'SNIPER',
    fireMode: 'SEMI',
    cooldownTicks: 11,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 1,
    spreadDeg: 0.6,
    bulletSpeed: 390,
    damage: 3.2,
    radius: 3,
    splashRadius: 0,
    piercing: true,
    behavior: 'TRACER',
    projectileColor: '#a8e8ff',
    coreColor: '#ffffff',
    muzzleColor: '#d8f4ff',
    recoilKick: 1.5,
    shellType: 'HEAVY',
    accentColor: '#70c8ff',
    stats: { dmg: 8, rof: 5, mob: 6 },
    tag: 'MARKSMAN',
    sprite: { len: 22, h: 4, primary: '#444c54', accent: '#aeb8c6', stock: '#242a30', scope: true },
    audio: { wave: 'sawtooth', fStart: 480, fEnd: 105, dur: 0.1, vol: 0.2, noiseFreq: 1700, noiseDur: 0.08, noiseVol: 0.18, noiseType: 'bandpass' },
  },

  // === F. TACTICAL SIDEARMS (4) ===
  {
    id: 'M17',
    shortLabel: 'M17',
    name: 'M17 SIG P320',
    category: 'PISTOL',
    fireMode: 'SEMI',
    cooldownTicks: 7,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 1,
    spreadDeg: 1.5,
    bulletSpeed: 295,
    damage: 1.2,
    radius: 2,
    splashRadius: 0,
    piercing: false,
    behavior: 'BULLET',
    projectileColor: '#ffe078',
    coreColor: '#ffffff',
    muzzleColor: '#ffe878',
    recoilKick: 0.4,
    shellType: 'BRASS',
    accentColor: '#d8be80',
    stats: { dmg: 4, rof: 7, mob: 10 },
    tag: '9MM US',
    sprite: { len: 10, h: 4, primary: '#b49860', accent: '#e4cca0', stock: '#423624' },
    audio: { wave: 'square', fStart: 690, fEnd: 210, dur: 0.042, vol: 0.13, noiseFreq: 2900, noiseDur: 0.03, noiseVol: 0.1, noiseType: 'highpass' },
  },
  {
    id: 'M1911',
    shortLabel: '1911',
    name: 'M1911 .45',
    category: 'PISTOL',
    fireMode: 'SEMI',
    cooldownTicks: 9,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 1,
    spreadDeg: 1.2,
    bulletSpeed: 300,
    damage: 1.85,
    radius: 2,
    splashRadius: 0,
    piercing: false,
    behavior: 'BULLET',
    projectileColor: '#ffaa40',
    coreColor: '#ffffff',
    muzzleColor: '#ffbb58',
    recoilKick: 0.9,
    shellType: 'BRASS',
    accentColor: '#c8d0dc',
    stats: { dmg: 6, rof: 6, mob: 10 },
    tag: '.45 ACP',
    sprite: { len: 10, h: 4, primary: '#808894', accent: '#d8e0ec', stock: '#8c5228' },
    audio: { wave: 'triangle', fStart: 440, fEnd: 115, dur: 0.064, vol: 0.18, noiseFreq: 1900, noiseDur: 0.05, noiseVol: 0.15, noiseType: 'bandpass' },
  },
  {
    id: 'DEAGLE',
    shortLabel: 'DEAG',
    name: 'Desert Eagle .50',
    category: 'PISTOL',
    fireMode: 'SEMI',
    cooldownTicks: 13,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 1,
    spreadDeg: 1.0,
    bulletSpeed: 360,
    damage: 3.8,
    radius: 3,
    splashRadius: 0,
    piercing: true,
    behavior: 'TRACER',
    projectileColor: '#ffe040',
    coreColor: '#ffffff',
    muzzleColor: '#fff060',
    recoilKick: 2.2,
    shellType: 'HEAVY',
    accentColor: '#ffe048',
    stats: { dmg: 9, rof: 4, mob: 9 },
    tag: '.50 AE',
    sprite: { len: 12, h: 5, primary: '#b8c0ce', accent: '#ffffff', stock: '#30343c' },
    audio: { wave: 'sawtooth', fStart: 300, fEnd: 58, dur: 0.15, vol: 0.25, noiseFreq: 1100, noiseDur: 0.14, noiseVol: 0.24, noiseType: 'lowpass', subFreq: 95 },
  },
  {
    id: 'GLOCK18',
    shortLabel: 'G18',
    name: 'Glock 18 Auto',
    category: 'PISTOL',
    fireMode: 'AUTO',
    cooldownTicks: 3,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 1,
    spreadDeg: 5.5,
    bulletSpeed: 280,
    damage: 0.85,
    radius: 2,
    splashRadius: 0,
    piercing: false,
    behavior: 'BULLET',
    projectileColor: '#ffdd68',
    coreColor: '#ffffff',
    muzzleColor: '#ffcc48',
    recoilKick: 0.5,
    shellType: 'BRASS',
    accentColor: '#b0b8c8',
    stats: { dmg: 3, rof: 10, mob: 10 },
    tag: 'FULL-AUTO',
    sprite: { len: 10, h: 4, primary: '#282c34', accent: '#68707c', stock: '#181a20' },
    audio: { wave: 'square', fStart: 780, fEnd: 280, dur: 0.028, vol: 0.11, noiseFreq: 3500, noiseDur: 0.022, noiseVol: 0.1, noiseType: 'highpass' },
  },

  // === G. US MILITARY LAUNCHERS & ICONIC COD SPECIALS (4) ===
  {
    id: 'JAVELIN',
    shortLabel: 'JAV',
    name: 'FGM-148 Javelin',
    category: 'HEAVY',
    fireMode: 'SEMI',
    cooldownTicks: 32,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 1,
    spreadDeg: 0,
    bulletSpeed: 195,
    damage: 13.0,
    radius: 5,
    splashRadius: 56,
    piercing: false,
    behavior: 'JAVELIN',
    projectileColor: '#ffaa28',
    coreColor: '#ffffff',
    muzzleColor: '#ffe088',
    recoilKick: 3.2,
    shellType: 'NONE',
    accentColor: '#58ff68',
    stats: { dmg: 10, rof: 1, mob: 3 },
    tag: 'TOP-ATTACK',
    sprite: { len: 22, h: 7, primary: '#4a5a3a', accent: '#8da468', stock: '#262e20', tube: true },
    audio: { wave: 'sawtooth', fStart: 220, fEnd: 880, dur: 0.28, vol: 0.22, noiseFreq: 960, noiseDur: 0.34, noiseVol: 0.26, noiseType: 'bandpass', subFreq: 68 },
  },
  {
    id: 'STINGER',
    shortLabel: 'STNG',
    name: 'FIM-92 Stinger',
    category: 'HEAVY',
    fireMode: 'SEMI',
    cooldownTicks: 22,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 1,
    spreadDeg: 0,
    bulletSpeed: 280,
    damage: 9.0,
    radius: 4,
    splashRadius: 36,
    piercing: false,
    behavior: 'STINGER',
    projectileColor: '#ffffff',
    coreColor: '#ff3838',
    muzzleColor: '#e8ffea',
    recoilKick: 2.0,
    shellType: 'NONE',
    accentColor: '#ff5858',
    stats: { dmg: 9, rof: 3, mob: 4 },
    tag: 'ANTI-AIR',
    sprite: { len: 23, h: 5, primary: '#3f5236', accent: '#98b478', stock: '#262c20', tube: true },
    audio: { wave: 'sawtooth', fStart: 540, fEnd: 1280, dur: 0.22, vol: 0.2, noiseFreq: 1450, noiseDur: 0.26, noiseVol: 0.22, noiseType: 'bandpass' },
  },
  {
    id: 'M32_MGL',
    shortLabel: 'M32',
    name: 'M32 6-Rd GL',
    category: 'HEAVY',
    fireMode: 'AUTO',
    cooldownTicks: 14,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 1,
    spreadDeg: 2.0,
    bulletSpeed: 235,
    damage: 6.5,
    radius: 4,
    splashRadius: 42,
    piercing: false,
    behavior: 'M32_GL',
    projectileColor: '#ffe048',
    coreColor: '#ff5828',
    muzzleColor: '#ffaa38',
    recoilKick: 2.4,
    shellType: 'NONE',
    accentColor: '#ff9028',
    stats: { dmg: 9, rof: 5, mob: 5 },
    tag: '40MM GL',
    sprite: { len: 19, h: 6, primary: '#343a40', accent: '#909ca8', stock: '#22262a', drum: true, tube: true },
    audio: { wave: 'triangle', fStart: 205, fEnd: 58, dur: 0.16, vol: 0.26, noiseFreq: 580, noiseDur: 0.16, noiseVol: 0.22, noiseType: 'lowpass', subFreq: 80 },
  },
  {
    id: 'RAY_GUN',
    shortLabel: 'RAY',
    name: 'CoD Ray Gun',
    category: 'HEAVY',
    fireMode: 'SEMI',
    cooldownTicks: 10,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 1,
    spreadDeg: 0.5,
    bulletSpeed: 275,
    damage: 6.0,
    radius: 5,
    splashRadius: 32,
    piercing: false,
    behavior: 'RAY_GUN',
    projectileColor: '#48ff58',
    coreColor: '#e8ffbe',
    muzzleColor: '#68ff78',
    recoilKick: 1.5,
    shellType: 'NONE',
    accentColor: '#48ff58',
    stats: { dmg: 9, rof: 6, mob: 9 },
    tag: 'PLASMA',
    sprite: { len: 15, h: 6, primary: '#d02828', accent: '#80e8ff', stock: '#484c58', rayGun: true },
    audio: { wave: 'sine', fStart: 1560, fEnd: 280, dur: 0.18, vol: 0.24, noiseFreq: 3200, noiseDur: 0.08, noiseVol: 0.08, noiseType: 'highpass', sciFi: true },
  },

  // === H. NEXT-GEN / TACTICAL MODERN MILITARY SYSTEMS (6) ===
  {
    id: 'XM25',
    shortLabel: 'XM25',
    name: 'XM25 Airburst',
    category: 'NEXTGEN',
    fireMode: 'SEMI',
    cooldownTicks: 16,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 1,
    spreadDeg: 0.8,
    bulletSpeed: 290,
    damage: 4.8,
    radius: 3,
    splashRadius: 46,
    piercing: false,
    behavior: 'XM25_AIRBURST',
    projectileColor: '#ffe078',
    coreColor: '#ffffff',
    muzzleColor: '#ffaa40',
    recoilKick: 1.9,
    shellType: 'HEAVY',
    accentColor: '#ffbe48',
    stats: { dmg: 8, rof: 4, mob: 5 },
    tag: 'SMART AB',
    sprite: { len: 21, h: 6, primary: '#8e8a62', accent: '#d8d09c', stock: '#42402c', scope: true },
    audio: { wave: 'triangle', fStart: 240, fEnd: 72, dur: 0.14, vol: 0.22, noiseFreq: 1100, noiseDur: 0.12, noiseVol: 0.2, noiseType: 'bandpass', subFreq: 95 },
  },
  {
    id: 'SWITCHBLADE',
    shortLabel: 'SWBL',
    name: 'Switchblade Drone',
    category: 'NEXTGEN',
    fireMode: 'SEMI',
    cooldownTicks: 28,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 1,
    spreadDeg: 0,
    bulletSpeed: 180,
    damage: 11.5,
    radius: 5,
    splashRadius: 48,
    piercing: false,
    behavior: 'SWITCHBLADE',
    projectileColor: '#58f0ff',
    coreColor: '#ff3838',
    muzzleColor: '#a8f8ff',
    recoilKick: 1.2,
    shellType: 'NONE',
    accentColor: '#58f0ff',
    stats: { dmg: 10, rof: 2, mob: 7 },
    tag: 'LOITER UAV',
    sprite: { len: 18, h: 6, primary: '#3a4648', accent: '#58f0ff', stock: '#1c2426', tube: true },
    audio: { wave: 'sawtooth', fStart: 320, fEnd: 940, dur: 0.24, vol: 0.16, noiseFreq: 1900, noiseDur: 0.22, noiseVol: 0.15, noiseType: 'bandpass' },
  },
  {
    id: 'RAILGUN',
    shortLabel: 'RAIL',
    name: 'US Navy Railgun',
    category: 'NEXTGEN',
    fireMode: 'CHARGE',
    cooldownTicks: 26,
    burstGapTicks: 0,
    spinUpTicks: 18, // 0.3s capacitor charge
    pellets: 1,
    spreadDeg: 0,
    bulletSpeed: 560,
    damage: 16.0,
    radius: 5,
    splashRadius: 22,
    piercing: true,
    behavior: 'RAILGUN',
    projectileColor: '#48f0ff',
    coreColor: '#ffffff',
    muzzleColor: '#88ffff',
    recoilKick: 4.0,
    shellType: 'NONE',
    accentColor: '#48f0ff',
    stats: { dmg: 10, rof: 2, mob: 3 },
    tag: 'EM MACH-7',
    sprite: { len: 26, h: 6, primary: '#344052', accent: '#58f4ff', stock: '#1a202c', scope: true },
    audio: { wave: 'sawtooth', fStart: 1980, fEnd: 85, dur: 0.28, vol: 0.3, noiseFreq: 2400, noiseDur: 0.24, noiseVol: 0.26, noiseType: 'bandpass', subFreq: 64, sciFi: true },
  },
  {
    id: 'GAU19',
    shortLabel: 'GAU19',
    name: 'GAU-19 .50 Exo',
    category: 'NEXTGEN',
    fireMode: 'AUTO',
    cooldownTicks: 3,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 1,
    spreadDeg: 3.4,
    bulletSpeed: 365,
    damage: 2.6,
    radius: 3,
    splashRadius: 0,
    piercing: true,
    behavior: 'TRACER',
    projectileColor: '#ff4818',
    coreColor: '#fff080',
    muzzleColor: '#ff8820',
    recoilKick: 1.5,
    shellType: 'HEAVY',
    accentColor: '#ff6428',
    stats: { dmg: 9, rof: 9, mob: 3 },
    tag: '.50 ROTARY',
    sprite: { len: 24, h: 6, primary: '#2b303a', accent: '#d87838', stock: '#181c22', drum: true },
    audio: { wave: 'sawtooth', fStart: 220, fEnd: 58, dur: 0.056, vol: 0.21, noiseFreq: 1180, noiseDur: 0.05, noiseVol: 0.21, noiseType: 'lowpass', subFreq: 86 },
  },
  {
    id: 'DESIGNATOR',
    shortLabel: 'DESIG',
    name: 'Laser Designator',
    category: 'NEXTGEN',
    fireMode: 'BEAM',
    cooldownTicks: 4,
    burstGapTicks: 0,
    spinUpTicks: 48, // 0.8s laser paint -> Tomahawk strike
    pellets: 1,
    spreadDeg: 0,
    bulletSpeed: 420,
    damage: 0.6,
    radius: 2,
    splashRadius: 0,
    piercing: false,
    behavior: 'DESIGNATOR',
    projectileColor: '#ff2828',
    coreColor: '#ffffff',
    muzzleColor: '#ff4848',
    recoilKick: 0.2,
    shellType: 'NONE',
    accentColor: '#ff3848',
    stats: { dmg: 10, rof: 3, mob: 8 },
    tag: 'TOMAHAWK',
    sprite: { len: 14, h: 5, primary: '#4a5242', accent: '#ff3838', stock: '#262a20', scope: true },
    audio: { wave: 'sine', fStart: 1840, fEnd: 1620, dur: 0.05, vol: 0.08, noiseFreq: 4200, noiseDur: 0.02, noiseVol: 0.03, noiseType: 'highpass' },
  },
  {
    id: 'BALLISTIC_SHIELD',
    shortLabel: 'SHLD',
    name: 'Ballistic Shield',
    category: 'NEXTGEN',
    fireMode: 'AUTO',
    cooldownTicks: 6,
    burstGapTicks: 0,
    spinUpTicks: 0,
    pellets: 1,
    spreadDeg: 2.0,
    bulletSpeed: 300,
    damage: 1.35,
    radius: 2,
    splashRadius: 0,
    piercing: false,
    behavior: 'BULLET',
    projectileColor: '#88e8ff',
    coreColor: '#ffffff',
    muzzleColor: '#ffe078',
    recoilKick: 0.5,
    shellType: 'BRASS',
    accentColor: '#80c8ff',
    stats: { dmg: 5, rof: 7, mob: 7 },
    tag: 'DEFLECT+SMG',
    sprite: { len: 14, h: 9, primary: '#2d3644', accent: '#68e8ff', stock: '#161b24', shield: true },
    audio: { wave: 'square', fStart: 620, fEnd: 195, dur: 0.04, vol: 0.13, noiseFreq: 2800, noiseDur: 0.028, noiseVol: 0.1, noiseType: 'bandpass' },
  },
];

const WEAPON_MAP = new Map<WeaponId, WeaponSpec>(WEAPON_CATALOG.map((w) => [w.id, w]));

export function getWeaponSpec(id: WeaponId): WeaponSpec {
  return WEAPON_MAP.get(id) ?? WEAPON_CATALOG[0]!;
}

export function getWeaponsByCategory(category: WeaponCategory): readonly WeaponSpec[] {
  return WEAPON_CATALOG.filter((w) => w.category === category);
}

/**
 * Maps classic Falcon Weapon Pod / Supply Crate letter codes to showcase modern US/CoD weapons.
 */
export function weaponCodeToId(code: WeaponCode): WeaponId | null {
  switch (code) {
    case 'M':
      return 'M249';
    case 'S':
      return 'RAY_GUN';
    case 'H':
      return 'JAVELIN';
    case 'F':
      return 'M134';
    case 'Z':
      return 'M32_MGL';
    case 'L':
      return 'M82';
    default:
      return null;
  }
}

const bakedIconCache = new Map<WeaponId, BakedSprite>();
const bakedHudDataUrlCache = new Map<WeaponId, string>();

/**
 * Generates a crisp pre-baked pixel-art weapon silhouette sprite (used in Armory UI & overlays).
 */
export function getWeaponIconSprite(id: WeaponId): BakedSprite {
  const cached = bakedIconCache.get(id);
  if (cached) return cached;

  const spec = getWeaponSpec(id);
  const w = 32;
  const h = 14;
  const s = spec.sprite;

  const draw = (ctx: CanvasRenderingContext2D): void => {
    const startX = Math.max(2, Math.floor((w - s.len) / 2));
    const midY = 7;

    if (s.shield) {
      ctx.fillStyle = '#08060a';
      ctx.fillRect(10, 1, 10, 12);
      ctx.fillStyle = s.primary;
      ctx.fillRect(11, 2, 8, 10);
      ctx.fillStyle = s.accent;
      ctx.fillRect(13, 3, 5, 3); // armored glass viewport
      ctx.fillStyle = '#cbd4e2';
      ctx.fillRect(19, 6, 7, 2); // protruding auto-pistol
      return;
    }

    if (s.rayGun) {
      // Classic retro sci-fi Ray Gun silhouette
      ctx.fillStyle = '#08060a';
      ctx.fillRect(startX - 1, midY - 4, 15, 8);
      ctx.fillStyle = s.primary;
      ctx.fillRect(startX, midY - 3, 12, 5);
      ctx.fillStyle = '#ff6868';
      ctx.fillRect(startX + 1, midY - 3, 10, 2);
      ctx.fillStyle = '#48ff58'; // glowing tip ring
      ctx.fillRect(startX + 12, midY - 3, 2, 5);
      ctx.fillRect(startX + 14, midY - 2, 2, 3);
      ctx.fillStyle = s.accent;
      ctx.fillRect(startX + 4, midY - 5, 4, 2); // fin
      ctx.fillStyle = '#282c34'; // grip
      ctx.fillRect(startX + 2, midY + 2, 4, 4);
      return;
    }

    // Dark ink outline
    ctx.fillStyle = '#08060a';
    ctx.fillRect(startX - 1, midY - Math.ceil(s.h / 2) - 1, s.len + 2, s.h + 2);

    // Stock
    const stockW = s.tube ? 2 : Math.min(5, Math.floor(s.len * 0.25));
    ctx.fillStyle = s.stock;
    ctx.fillRect(startX, midY - 2, stockW, 4);

    // Receiver & Barrel
    ctx.fillStyle = s.primary;
    ctx.fillRect(startX + stockW, midY - Math.floor(s.h / 2), s.len - stockW, s.h);
    ctx.fillStyle = s.accent;
    ctx.fillRect(startX + stockW, midY - Math.floor(s.h / 2), Math.max(4, s.len - stockW - 3), 1);

    // Barrel muzzle highlight
    if (!s.tube) {
      ctx.fillStyle = '#cbd4e2';
      ctx.fillRect(startX + s.len - 4, midY - 1, 4, 2);
    } else {
      ctx.fillStyle = '#ffe058';
      ctx.fillRect(startX + s.len - 3, midY - 2, 2, 4);
    }

    // Scope / optic rail
    if (s.scope) {
      ctx.fillStyle = '#08060a';
      ctx.fillRect(startX + stockW + 1, midY - 5, 7, 3);
      ctx.fillStyle = '#58e8ff';
      ctx.fillRect(startX + stockW + 6, midY - 4, 2, 1);
      ctx.fillStyle = '#485060';
      ctx.fillRect(startX + stockW + 2, midY - 4, 4, 1);
    }

    // Drum / Box Mag / Grip
    if (s.drum) {
      ctx.fillStyle = '#08060a';
      ctx.fillRect(startX + stockW + 2, midY + 1, 6, 5);
      ctx.fillStyle = '#5a6850';
      ctx.fillRect(startX + stockW + 3, midY + 2, 4, 3);
    } else if (s.lever) {
      ctx.fillStyle = '#d8a848';
      ctx.fillRect(startX + 4, midY + 2, 4, 3);
    } else {
      ctx.fillStyle = '#20242c';
      ctx.fillRect(startX + stockW + 2, midY + 2, 3, 4);
    }
  };

  const normal = bakeCanvas(w, h, draw);
  const sprite: BakedSprite = { width: w, height: h, normal, flippedX: normal };
  bakedIconCache.set(id, sprite);
  return sprite;
}

/**
 * Returns a cached pixel-art data URL for rendering weapon icons inside DOM Armory cards.
 */
export function getWeaponIconDataUrl(id: WeaponId): string {
  const cached = bakedHudDataUrlCache.get(id);
  if (cached) return cached;
  const sprite = getWeaponIconSprite(id);
  const url = typeof sprite.normal.toDataURL === 'function' ? sprite.normal.toDataURL() : '';
  bakedHudDataUrlCache.set(id, url);
  return url;
}
