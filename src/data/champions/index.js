/**
 * Champion registry. Add new champion data modules here.
 */

import { ANTARES } from './antares.js';
import { ARIN } from './arin.js';
import { ANNALITA } from './annalita.js';
import { SLAYTHER } from './slayther.js';
import { REEVA } from './reeva.js';

export const CHAMPIONS = {
  antares: ANTARES,
  arin: ARIN,
  annalita: ANNALITA,
  slayther: SLAYTHER,
  reeva: REEVA,
};

export const CHAMPION_LIST = [ANNALITA, SLAYTHER, REEVA, ARIN, ANTARES];

export function getChampionDef(id) {
  return CHAMPIONS[id] || null;
}
