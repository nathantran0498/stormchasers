const slots = ['P', 'Q', 'W', 'E', 'R'];

function championIcons(id) {
  return Object.fromEntries(slots.map(slot => [
    slot, new URL(`./${id}/${slot}.webp`, import.meta.url).href,
  ]));
}

export const ABILITY_ICONS = {
  butch:championIcons('butch'),
  meiko:championIcons('meiko'),
  lucius:championIcons('lucius'),
  freya:championIcons('freya'),
  azzann:championIcons('azzann'),
  lesley:championIcons('lesley'),
  ciara:championIcons('ciara'),
  verosa:championIcons('verosa'),
  barnard:championIcons('barnard'),
  antares: championIcons('antares'),
  arin: championIcons('arin'),
  annalita: championIcons('annalita'),
  reeva: championIcons('reeva'),
  slayther: championIcons('slayther'),
};

export function getAbilityIcon(championId, slot) {
  return ABILITY_ICONS[championId]?.[slot] || '';
}
