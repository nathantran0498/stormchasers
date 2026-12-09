export const CHAMPION_FRAME_COUNT = 10;
export const CHAMPION_ACTION_ROWS = Object.freeze({ idle: 0, run: 1, attack: 2, Q: 3, W: 4, E: 5, R: 6, hit: 7, stun: 8, death: 9 });

// Registration guides follow the transparent gutters in each generated atlas.
// Logical clips always contain ten distinct source poses, despite uneven gutters.
export const CHAMPION_ATLAS_GUIDES = {
  annalita: { rows: [0, 135, 265, 380, 505, 625, 750, 875, 992, 1118, 1254] },
  reeva: { rows: [0, 137, 263, 389, 513, 638, 762, 886, 1009, 1124, 1254] },
  slayther: {
    rows: [0, 160, 300, 440, 580, 710, 838, 965, 1075, 1170, 1254],
    columns: [0, 145, 275, 405, 535, 665, 795, 920, 1045, 1165, 1254],
  },
};

export function championActionPhase(phase, age, duration) {
  const progress = Math.max(0, Math.min(1, age / Math.max(0.001, duration)));
  // Release is pose 5 and must never become visible during the windup.
  return phase === 'windup' ? progress * 4 : 5 + progress * 4;
}
