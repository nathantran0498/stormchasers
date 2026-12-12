// Use the actual deadline, including kill resets and delayed starts.
// Per-target immunity (Frostbite) never locks the caster's entire passive.
const deadline = {
  spellproof_plate: 'plateReadyAt',
  darkness_embrace: 'embraceReadyAt',
  voidwalker: 'voidReadyAt',
  bolster_shot: 'bolsterReadyAt',
  righteous_fervor: 'fervorReadyAt',
};

export function passiveCooldown(player, now) {
  const key = deadline[player.def.abilities.P.id];
  return key ? Math.max(0, (player[key] ?? 0) - now) : (player.cooldowns.P ?? 0);
}

export function showCooldown(element, seconds) {
  const visible = seconds > .05;
  element.classList.toggle('hidden', !visible);
  const text = visible ? (seconds >= 10 ? String(Math.ceil(seconds)) : seconds.toFixed(1)) : '';
  if (element.textContent !== text) element.textContent = text;
}
