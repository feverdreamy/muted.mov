// Everything with a name: grains, surfaces, palettes, forms and the ready-made scenes.
import { hex, ramp } from './util.js';

// A: metal, rough, glint, glint sharpness   B: iridescence, glow, solidity, -   C: tumble, colour spread, tint, own brightness
// D is what a grain looks like up close: edge crispness, stretch, clearness, how strongly it bends light
const g = (label, A, B, C, D) => ({ label, A, B, C, D });
export const GRAINS = {
  gold: g('Gold dust', [0.92, 0.35, 1.0, 420], [0.04, 0.0, 1, 0], [1, 0.34, 0.92, 0.9], [9, 1.25, 0, 1.5]),
  diamond: g('Diamond', [0.3, 0.05, 2.6, 900], [0.35, 0.02, 0.9, 0], [1.3, 0.25, 0.22, 0.95], [70, 1.0, 1, 2.1]),
  quartz: g('White quartz', [0.05, 0.4, 1.0, 500], [0.05, 0.0, 1, 0], [1, 0.3, 0.3, 0.85], [45, 1.8, 0.75, 1.5]),
  pearl: g('Pearl', [0.25, 0.5, 0.5, 160], [0.55, 0.0, 1, 0], [0.5, 0.4, 0.4, 0.85], [4.5, 1, 0, 1.5]),
  opal: g('Opal', [0.35, 0.2, 1.4, 380], [0.9, 0.1, 0.9, 0], [0.9, 0.6, 0.5, 0.8], [7, 1.1, 0.4, 1.45]),
  bismuth: g('Bismuth', [0.95, 0.15, 1.3, 520], [1, 0.0, 1, 0], [1.1, 0.7, 0.55, 0.8], [90, 1.0, 0, 1.5]),
  ember: g('Ember', [0.1, 0.7, 0.35, 300], [0, 2.3, 0.9, 0], [0.8, 0.45, 1, 0.12], [10, 1.2, 0, 1.5]),
  stardust: g('Stardust', [0.1, 0.4, 1.5, 700], [0.1, 1.25, 0.12, 0], [1, 0.6, 1, 0.4], [55, 1.0, 0.7, 1.6]),
  nebula: g('Nebula dust', [0.25, 0.35, 1.6, 700], [0.12, 0.60, 0.60, 0], [1, 0.6, 1, 0.42], [55, 1.0, 0.7, 1.6]),
  plankton: g('Living light', [0, 0.6, 0.4, 300], [0.1, 2.0, 0.3, 0], [0.6, 0.55, 1, 0.2], [4, 1, 0.7, 1.35]),
  lantern: g('Lantern roe', [0.05, 0.35, 0.7, 300], [0.1, 0.45, 0.70, 0], [0.6, 0.38, 1, 0.2], [4, 1, 0.75, 1.35]),
  ice: g('Ice', [0.15, 0.12, 1.9, 620], [0.2, 0.05, 0.75, 0], [1.1, 0.3, 0.35, 0.95], [50, 1.6, 0.95, 1.33]),
  copper: g('Copper filings', [0.96, 0.28, 1.2, 380], [0.12, 0.0, 1, 0], [1.2, 0.4, 0.95, 0.8], [26, 2.0, 0, 1.5]),
  obsidian: g('Obsidian', [0.2, 0.08, 2.1, 640], [0.12, 0.0, 1, 0], [1, 0.3, 0.3, 0.03], [55, 1.3, 0.12, 1.5]),
  pigment: g('Dry pigment', [0, 0.9, 0.15, 120], [0, 0.12, 1, 0], [0.4, 0.28, 1, 0.8], [5, 1.1, 0, 1.5]),
  silver: g('Silver', [0.96, 0.2, 1.5, 460], [0.03, 0, 1, 0], [1.1, 0.3, 0.12, 0.92], [14, 1.35, 0, 1.5]),
};

// A: metal, rough, iridescence, mirror   B: absorb, depth, caustics, glow   C: brushing, brightness, palette tint, crest light
const s = (label, liquid, A, B, C, wave) => ({ label, liquid, A, B, C, wave });
export const SURFACES = {
  glass: s('Black glass', 0, [0, 0.05, 0.03, 1.0], [0, 0, 0, 0.9], [0, 0.012, 0.2, 0], 0.010),
  brass: s('Spun brass', 0, [1, 0.32, 0.02, 0.55], [0, 0, 0, 0.6], [1, 0.32, 0.8, 0], 0.010),
  steel: s('Dark steel', 0, [1, 0.3, 0.06, 0.7], [0, 0, 0, 0.7], [0.9, 0.17, 0.15, 0], 0.010),
  oxide: s('Oxide', 0, [0.9, 0.2, 0.55, 0.55], [0, 0, 0, 0.8], [0.35, 0.2, 0.35, 0], 0.011),
  stone: s('Slate', 0, [0, 0.75, 0, 0.18], [0, 0, 0, 0.5], [0.25, 0.05, 0.25, 0], 0.009),
  water: s('Clear water', 1, [0, 0.02, 0, 0.9], [0.55, 0.16, 1.0, 0.25], [0, 0.02, 0.12, 0.2], 0.024),
  ink: s('Ink', 1, [0, 0.03, 0.05, 1.1], [4.0, 0.2, 0.35, 0.9], [0, 0.006, 0.2, 0.55], 0.026),
  mercury: s('Mercury', 1, [1, 0.03, 0.02, 1.0], [0, 0.1, 0, 0.1], [0, 0.72, 0.08, 0], 0.024),
  liquidgold: s('Liquid gold', 1, [1, 0.09, 0.03, 0.9], [0, 0.1, 0, 0.35], [0, 0.5, 0.95, 0], 0.024),
  oil: s('Oil on water', 1, [0.15, 0.04, 1, 0.9], [3.2, 0.12, 0.4, 0.3], [0, 0.01, 0.2, 0.2], 0.024),
  milk: s('Milk', 1, [0, 0.16, 0.06, 0.45], [0.35, 0.05, 0.12, 0.2], [0, 0.35, 0.22, 0.35], 0.022),
  lagoon: s('Glowing lagoon', 1, [0, 0.03, 0.05, 1.0], [2.2, 0.16, 0.8, 1.5], [0, 0.008, 0.4, 0.6], 0.026),
  magma: s('Magma', 1, [0.1, 0.35, 0, 0.4], [3.5, 0.1, 0.2, 3.4], [0, 0.02, 0.5, 1.5], 0.022),
};

const p = (label, stops, bg0, bg1, key, rim, fill) => ({ label, stops, ramp: ramp(stops), bg0: hex(bg0), bg1: hex(bg1), key: hex(key), rim: hex(rim) });
export const PALETTES = {
  honey: p('Honey', ['#4d1603', '#c25c08', '#f59a1c', '#ffc95c', '#ffecc4'], '#030203', '#17100b', '#ffdcae', '#7fa4ff'),
  ivory: p('Ivory and brass', ['#6b3d18', '#cf8f3e', '#f3dfb8', '#fffaf0', '#bcd8ff'], '#030303', '#15130f', '#fff1dc', '#ffc98a'),
  violet: p('Violet hour', ['#1a0b52', '#5b23c9', '#b44df0', '#ff7ab8', '#ffd9a8'], '#020108', '#120a26', '#f3d9ff', '#5a7bff'),
  lagoon: p('Lagoon', ['#02233f', '#0467a8', '#12c2c9', '#7af7c8', '#f0ffd6'], '#000206', '#04141f', '#d2f4ff', '#22e0c0'),
  coral: p('Coral', ['#3a0730', '#b01c56', '#ff5a4d', '#ffab5e', '#ffeccb'], '#050104', '#1b0914', '#ffe0cc', '#ff5a8a'),
  aurora: p('Aurora', ['#05203a', '#0a8a74', '#4bee8f', '#a48bff', '#ff8fe0'], '#010306', '#07131c', '#dcfff0', '#8a6bff'),
  frost: p('Frost', ['#0c2350', '#3f7fd6', '#9fd4ff', '#eaf7ff', '#ffe9f6'], '#010206', '#0b1422', '#eef6ff', '#6fa4ff'),
  furnace: p('Furnace', ['#220301', '#8f1403', '#ff4a08', '#ffa62b', '#fff2b8'], '#030101', '#170805', '#ffd9b0', '#ff5a1f'),
  rose: p('Rose quartz', ['#3a1058', '#cf3f86', '#ff9db4', '#ffe0dc', '#d9e2ff'], '#030208', '#150d20', '#ffe9e4', '#ff9ec0'),
  peacock: p('Peacock', ['#0b1a5e', '#0a7fa3', '#13c98b', '#d8c63a', '#ff7a3c'], '#010205', '#08131a', '#fff3d8', '#1fb8ff'),
  moon: p('Moonlight', ['#1c2230', '#566078', '#a9b4c9', '#eef2fb', '#fff6e6'], '#010102', '#0c0e14', '#f2f6ff', '#a9c1ff'),
  candy: p('Neon sugar', ['#2a0fff', '#00c8ff', '#ff3df2', '#ffd400', '#fff6ff'], '#030008', '#10081f', '#ffe9ff', '#00e1ff'),
  verdigris: p('Verdigris', ['#3d1405', '#c4531a', '#ff9a55', '#ffd0a0', '#5fd6bd'], '#020303', '#0d1514', '#ffe6cc', '#48e6cc'),
  spectrum: p('Spectrum', ['#ff2d55', '#ff9f1c', '#e8ff3d', '#1ce6a0', '#2d7dff', '#a03dff'], '#020205', '#0e0c16', '#fff6ea', '#bcd0ff'),
  // -- fractals
  rosewindow: p('Rose window', ['#5a2c06', '#c07a1c', '#ffc861', '#fff0c8', '#ff7a1a', '#e2152f', '#ff2f7a', '#f13fc0', '#a53cf5', '#5b35f2', '#2549ff', '#1278ff', '#10b4ff', '#12dcd0', '#1fd982', '#8fe34a'], '#010103', '#0b0912', '#fff1d8', '#9db8ff'),
  peacocklace: p('Peacock lace', ['#4a1c08', '#b8602a', '#ffb277', '#ffe9cf', '#ff8a1f', '#f2c21c', '#9fd82a', '#2fc85a', '#0fbf8f', '#0fb9c4', '#1496e0', '#1c62f0', '#3440e8', '#5c2fe0', '#9a35e6', '#e04fd0'], '#010203', '#07100f', '#fff0dc', '#5fd8ff'),
  winterrose: p('Winter rose', ['#2c3550', '#8094bd', '#cfe0ff', '#ffffff', '#0b2a9c', '#1246e6', '#1a7dff', '#22b4ff', '#35e0f2', '#2496f2', '#3a55f5', '#6636f0', '#982ae8', '#d42ac0', '#ff2c86', '#ff6a9c'], '#010103', '#0a0d18', '#f4f8ff', '#a9b8ff'),
  indra: p('Indra', ['#2a18c8', '#1f3cff', '#0f7dff', '#08b4f4', '#10d6c4', '#18cf78', '#5ee468', '#ffbc3a', '#ffa022', '#ff6e1a', '#ff3326', '#ee104a', '#ff3b8c', '#de48e6', '#963cff', '#4a28e8'], '#010103', '#0a0a14', '#fff0dc', '#8aa8ff'),
  byzantine: p('Byzantine', ['#2036e0', '#2a5cff', '#12a4d8', '#0fbf86', '#2fd06a', '#ffbe52', '#ffa628', '#ff9418', '#ffa834', '#ffc070', '#ff9a20', '#ff7414', '#ff3c1e', '#e6163a', '#c00e78', '#5a2ad8'], '#010103', '#0c0a10', '#ffe6b8', '#5f8cff'),
  pearls: p('Moonlit pearl', ['#3f5cff', '#4f8cff', '#6cbcff', '#86e4f0', '#9cf0d4', '#d4f0c0', '#ffe9b8', '#ffd49c', '#ffc0a4', '#ff9fb4', '#ff8cc8', '#e88cf0', '#b884ff', '#8c7cff', '#6a74ff', '#4a62ff'], '#010103', '#0c0e18', '#f2f4ff', '#9fb8ff'),
  faberge: p('Imperial enamel', ['#0a1a78', '#0467c8', '#04b08c', '#7a1fd0', '#e0186a', '#ff7a2a', '#ffb347', '#ffe7b0'], '#010103', '#0b0a16', '#ffeccf', '#7fa8ff'),
  cathedral: p('Cathedral', ['#7a0420', '#d8142e', '#ff5a1e', '#8a1ad8', '#1440e0', '#06a0d0', '#ffd27a', '#fff3d0'], '#020102', '#120810', '#fff0da', '#8ab4ff'),
  moonstone: p('Moonstone', ['#0a2a6a', '#1c86d8', '#4ce0d0', '#8f7cff', '#e08cff', '#ffb0d0', '#dfe8ff', '#ffffff'], '#010103', '#0a0f1c', '#f4f6ff', '#9fc0ff'),
  silk: p('Silk and fire', ['#0a5aa8', '#1f7dff', '#5a3cff', '#c42fd8', '#ff2f66', '#ff7a28', '#ffb23a'], '#010105', '#0c0a1a', '#fff0dc', '#8fa8ff'),
  quetzal: p('Quetzal', ['#0a2f9c', '#0a8fe0', '#0fd0b4', '#3ef0a0', '#ffc04a', '#ff7a1e', '#ee2440', '#a01488'], '#010204', '#06121a', '#fff2d8', '#4fd8ff'),
  orchid: p('Ghost orchid', ['#2a1fb4', '#2f7bff', '#38dcec', '#6ff0b8', '#ffcb78', '#ff7fb4', '#e83cb4', '#7a30e4'], '#010105', '#0b0c1c', '#f6f0ff', '#9fc4ff'),
  // -- end
};

import { PATTERNS, WORLDS } from './worlds/index.js';

export const FORMS = {
  round: { label: 'Round plate', stage: 0, exp: 2, bank: 'round', floor: 1 },
  square: { label: 'Square plate', stage: 0, exp: 9, bank: 'square', floor: 1 },
  dish: { label: 'Liquid dish', stage: 0, exp: 2, bank: 'liquid', floor: 1, liquid: true },
  sphere: { label: 'Singing sphere', stage: 1, exp: 2, bank: 'liquid', floor: 2.7, liquid: true },
  levitate: { label: 'Levitation', stage: 2, exp: 2, bank: 'liquid', floor: 2.7, liquid: true },
};
for (const w of [...WORLDS, ...PATTERNS]) FORMS[w.key] = { label: w.label, stage: 0, exp: 2, bank: w.bank || 'liquid', floor: w.floor || 2.4, world: w };

const c = (title, form, surface, grain, grain2, mix, palette) => ({ title, form, surface, grain, grain2, mix, palette });
const all = list => list.flatMap(w => w.scenes.map(s => c(s[0], w.key, ...s.slice(1))));
export const PLACES = all(WORLDS), FRACTALS = all(PATTERNS);
export const PLATES = [
  c('Gold on Black Glass', 'round', 'glass', 'gold', 'diamond', 0.10, 'honey'),
  c('Violet Deep', 'dish', 'ink', 'nebula', 'opal', 0.3, 'violet'),
  c('The Brass Plate', 'square', 'brass', 'quartz', 'diamond', 0.12, 'ivory'),
  c('Singing Opal', 'sphere', 'ink', 'opal', 'diamond', 0.15, 'aurora'),
  c('Mercury Bell', 'dish', 'mercury', 'nebula', 'silver', 0.4, 'violet'),
  c('Ember Forge', 'square', 'steel', 'ember', 'obsidian', 0.3, 'furnace'),
  c('Levitation', 'levitate', 'ink', 'nebula', 'diamond', 0.12, 'peacock'),
  c('Lagoon at Night', 'dish', 'lagoon', 'lantern', 'ice', 0.25, 'lagoon'),
  c('Rose Quartz', 'round', 'glass', 'pearl', 'copper', 0.25, 'rose'),
  c('Oil and Bismuth', 'dish', 'oil', 'bismuth', 'opal', 0.3, 'peacock'),
  c('Glacier', 'round', 'steel', 'ice', 'diamond', 0.35, 'frost'),
  c('Copper Moon', 'sphere', 'ink', 'copper', 'gold', 0.35, 'verdigris'),
  c('Pigment Festival', 'square', 'stone', 'pigment', 'stardust', 0.15, 'candy'),
  c('Molten', 'dish', 'liquidgold', 'gold', 'ember', 0.35, 'honey'),
  c('Coral Lattice', 'levitate', 'lagoon', 'lantern', 'pearl', 0.35, 'coral'),
  c('Milk and Pearl', 'dish', 'milk', 'pearl', 'copper', 0.3, 'rose'),
  c('Bismuth Bloom', 'round', 'oxide', 'bismuth', 'diamond', 0.15, 'spectrum'),
  c('Magma Drum', 'dish', 'magma', 'obsidian', 'ember', 0.4, 'furnace'),
  c('Aurora Glass', 'round', 'glass', 'nebula', 'ice', 0.35, 'aurora'),
  c('Clear Water', 'dish', 'water', 'gold', 'ice', 0.4, 'frost'),
];
export const SCENES = [...PLACES, ...FRACTALS, ...PLATES];
