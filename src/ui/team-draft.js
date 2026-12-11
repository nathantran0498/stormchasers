// Enemy and allied locks are independent in a blind draft.
export class TeamDraft {
  constructor(roster) {
    this.roster = roster;
    this.blue = Array.from({length:3}, () => ({pick:null, locked:false}));
    this.red = Array.from({length:3}, () => ({pick:null, locked:false}));
  }

  taken(team, pick) {
    return team.some(slot => slot.locked && slot.pick === pick);
  }

  hoverBot(team, slot) {
    const pool = this.roster.filter(id => !this.taken(team, id));
    slot.pick = pool[Math.floor(Math.random()*pool.length)];
  }

  lock(team, slot) {
    if (slot.locked || !slot.pick || this.taken(team,slot.pick)) return false;
    slot.locked = true;
    for (const other of team) {
      if (!other.locked && other.pick === slot.pick) other.pick = null;
    }
    return true;
  }

  get complete() {
    return [...this.blue,...this.red].every(slot => slot.locked);
  }
}
