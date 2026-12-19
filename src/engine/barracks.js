// Fallen Relics uses match seconds. A siege wave keeps its cannon and gains
// one additional front-line unit when the opposing barracks is down.
export const SUPER_MINION = Object.freeze({
  id: 'super', name: 'Super Minion', radius: 38, maxHp: 1500,
  attackDamage: 65, attackSpeed: .7, attackRange: 130, moveSpeed: 235,
});
export const BARRACKS_RESPAWN = 180;

export class BaseDefenses {
  constructor(forts) {
    this.halls = forts.filter(f => f.kind === 'hall');
    this.guards = forts.filter(f => f.kind === 'tower' && !f.lane);
    this.structures = forts.filter(f => f.kind === 'tower' || f.kind === 'hall');
    this.reset();
  }

  reset() {
    for (const f of this.structures) {
      f.hp = 1200;
      f.down = false;
      f.destroyedAt = f.restoreAt = null;
    }
  }

  opposingHall(lane, attackingTeam) {
    return this.halls.find(h => h.route === lane && h.team !== attackingTeam);
  }

  reinforce(lane, team, waveTime) {
    const hall = this.opposingHall(lane, team);
    return !!hall?.down && hall.destroyedAt < waveTime && waveTime < hall.restoreAt;
  }

  exposed(team, time) {
    let count = 0;
    for (const h of this.halls) {
      if (h.team !== team) continue;
      if (!h.down || time >= h.restoreAt) return false;
      count++;
    }
    return count === 3;
  }

  damage(f, amount, time) {
    if (!f || f.down || !(amount > 0) || !this.structures.includes(f)) return false;
    if (this.guards.includes(f) && !this.exposed(f.team, time)) return false;
    if (f.kind === 'hall' && this.structures.some(t =>
      t.kind === 'tower' && t.team === f.team && t.lane === f.route && !t.down)) return false;
    f.hp = Math.max(0, f.hp - amount);
    if (!f.hp) {
      f.down = true;
      f.destroyedAt = time;
      if (f.kind === 'hall') f.restoreAt = time + BARRACKS_RESPAWN;
    }
    return true;
  }

  restore(time) {
    let changed = false;
    for (const hall of this.halls) {
      if (hall.down && time >= hall.restoreAt) {
        hall.hp = 1200;
        hall.down = false;
        hall.destroyedAt = hall.restoreAt = null;
        changed = true;
      }
    }
    return changed;
  }
}
