export function visionSources(world, team) {
  return [...world.champions,...world.structures,...world.minions].filter(unit =>
    unit.alive && !unit.possession && (unit.team === team ||
      unit.controllerId && world.findUnitById(unit.controllerId)?.team === team));
}

export const sightRadius = unit => unit.kind === 'minion' ? 300 : 400;

export function visibleTo(world, team, unit, sources) {
  if (!unit) return false;
  if (unit.kind === 'structure') return true;
  if (unit.team === team || unit.controllerId && world.findUnitById(unit.controllerId)?.team === team) return true;
  if (unit.effects?.some(e => e.type === 'invisible')) return false;
  if (unit.effects?.some(e => e.type === 'revealed' && e.tag === team)) return true;
  return (sources ?? visionSources(world,team)).some(s =>
    (s.x-unit.x)**2 + (s.y-unit.y)**2 <= sightRadius(s)**2);
}
