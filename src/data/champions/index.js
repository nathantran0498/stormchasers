/**
 * Champion registry. Add new champion data modules here.
 */

import { ANNALITA } from './annalita.js';
import { SLAYTHER } from './slayther.js';
import { REEVA } from './reeva.js';

export const CHAMPIONS = {
  annalita: ANNALITA,
  slayther: SLAYTHER,
  reeva: REEVA,
};

export const CHAMPION_LIST = [ANNALITA, SLAYTHER, REEVA];

export function getChampionDef(id) {
  return CHAMPIONS[id] || null;
}
