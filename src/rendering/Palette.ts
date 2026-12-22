/**
 * Authentic 8-bit retro color palette indexed directly from the Stage 1 Jungle
 * and Title Screen art bible references.
 */
export const PALETTE = {
  // Night sky & stars
  skyBlack: '#000000',
  starCyan: '#58e8ff',
  starDim: '#246478',
  starWhite: '#eefcff',

  // Snow-capped mountains (charcoal dither -> crisp white summit)
  mtnBlack: '#0c1016',
  mtnCharcoal: '#2e343c',
  mtnSlate: '#5c6470',
  mtnSilver: '#aeb8c4',
  mtnWhite: '#f8fcff',

  // Tropical palm treeline & jungle bushes
  palmDeep: '#002c00',
  palmDark: '#005800',
  palmMid: '#009800',
  palmBright: '#24d014',
  palmLight: '#7cf438',
  trunkDark: '#381c04',
  trunkMid: '#68340c',
  trunkLight: '#945218',

  // Playable grass overhangs
  grassShadow: '#003800',
  grassDark: '#007800',
  grassMid: '#00c400',
  grassBright: '#4cf820',
  grassTip: '#b8ff70',

  // Rocky cliff boulders (golden ochre -> rich brown -> umber -> black outline)
  rockOutline: '#000000',
  rockDeep: '#241000',
  rockUmber: '#4c2400',
  rockBrown: '#7c4200',
  rockAmber: '#b86c08',
  rockOchre: '#e49c14',
  rockGold: '#f8cc38',

  // Royal blue water & surf foam
  waterDeep: '#002888',
  waterMid: '#0058dc',
  waterBright: '#1888ff',
  waterCyan: '#60ccff',
  foamLight: '#c8f2ff',
  foamWhite: '#ffffff',

  // Military bridge steel / timber
  bridgeDark: '#262a34',
  bridgeMid: '#5c6474',
  bridgeLight: '#9ea8b8',
  bridgeRust: '#783c18',
  bridgeHighlight: '#e0e6f0',

  // Fortress wall steel (boss arena)
  fortDark: '#161a24',
  fortMid: '#3a4254',
  fortLight: '#68748c',
  fortBright: '#a4b0c8',
  fortWarn: '#d83820',

  // Player commando (red headband, sunlit skin, blue combat pants, rifle)
  skinShadow: '#983818',
  skinMid: '#d87440',
  skinLight: '#f8b484',
  skinHighlight: '#ffe0c4',
  bandDark: '#980000',
  bandBright: '#f42414',
  hairDark: '#241004',
  hairMid: '#542c0c',
  pantsDark: '#081878',
  pantsMid: '#1848d0',
  pantsBright: '#4888ff',
  bootDark: '#181820',
  bootLight: '#788090',
  gunDark: '#2c3038',
  gunMid: '#7c8494',
  gunLight: '#dce2ec',
  gunStock: '#844418',

  // Enemy crimson / silver weapon pod
  podShadow: '#181a20',
  podDark: '#545a68',
  podMid: '#9ca4b4',
  podLight: '#dce2ec',
  podWhite: '#ffffff',
  falconDark: '#941810',
  falconBright: '#e84838',

  // Title emblem & soldier busts
  logoYellow: '#fff028',
  logoGold: '#f8a810',
  logoOrange: '#f05008',
  logoRed: '#c00018',
  chromeWhite: '#ffffff',
  chromeLight: '#d8dde8',
  chromeMid: '#8a92a4',
  chromeDark: '#444854',
  chromeRed: '#d81c38',
  blondeLight: '#fff060',
  blondeMid: '#e8a810',
  blondeDark: '#985c00',
  blueHairDark: '#002878',
  blueHairMid: '#1058d0',
  blueHairBright: '#4898ff',
  tankWhite: '#f8f8ff',
  tankShade: '#9aa4b4',
  cigarBrown: '#783c18',
  cigarEmber: '#ff5818',
  goldCursorDark: '#8c6000',
  goldCursorMid: '#d8b418',
  goldCursorBright: '#fff478',

  // HUD medals (rich purple ribbon + silver crest matching reference)
  medalRibbonDark: '#4a1ca8',
  medalRibbonBright: '#8c54ff',
  medalSilver: '#e8eeff',
  medalShade: '#9aa0c8',
} as const;

export type PaletteKey = keyof typeof PALETTE;
export type PaletteMap = Readonly<Record<string, string>>;
