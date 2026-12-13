import { BUTCH } from './butch.js';
import { MEIKO } from './meiko.js';
import { LUCIUS } from './lucius.js';
/**
 * Champion registry. Add new champion data modules here.
 */

import { FREYA } from './freya.js';
import { AZZANN } from './azzann.js';
import { LESLEY } from './lesley.js';
import { CIARA } from './ciara.js';
import { VEROSA } from './verosa.js';
import { BARNARD } from './barnard.js';
import { ANTARES } from './antares.js';
import { ARIN } from './arin.js';
import { ANNALITA } from './annalita.js';
import { SLAYTHER } from './slayther.js';
import { REEVA } from './reeva.js';

export const CHAMPIONS = {
  butch:BUTCH,
  meiko:MEIKO,
  lucius:LUCIUS, freya:FREYA,
  azzann:AZZANN,
  lesley:LESLEY,
  ciara:CIARA,
  verosa:VEROSA,
  barnard:BARNARD,
  antares: ANTARES,
  arin: ARIN,
  annalita: ANNALITA,
  slayther: SLAYTHER,
  reeva: REEVA,
};

export const CHAMPION_LIST = [ANNALITA, SLAYTHER, REEVA, ARIN, ANTARES, BARNARD, VEROSA, CIARA, LESLEY, AZZANN, FREYA, LUCIUS, MEIKO, BUTCH];

export function getChampionDef(id) {
  return CHAMPIONS[id] || null;
}
