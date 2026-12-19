// Enemy and allied locks are independent in a blind draft.
export const LANES = Object.freeze(['Top','Jungle','Mid','Bot','Support']);

export class TeamDraft {
  constructor(roster, size=3) {
    this.roster = roster;
    this.blue = Array.from({length:size}, () => ({pick:null, locked:false}));
    this.red = Array.from({length:size}, () => ({pick:null, locked:false}));
    if (size===5) this.red.forEach((slot,i)=>slot.lane=LANES[i]);
  }

  chooseLane(lane) {
    if (this.blue.length!==5 || this.blue[0].locked || !LANES.includes(lane)) return false;
    const order=[lane,...LANES.filter(name=>name!==lane)];
    this.blue.forEach((slot,i)=>slot.lane=order[i]);
    return true;
  }

  taken(team, pick) {
    return team.some(slot => slot.locked && slot.pick === pick);
  }

  hoverBot(team, slot) {
    const pool = this.roster.filter(id => !this.taken(team, id));
    slot.pick = pool[Math.floor(Math.random()*pool.length)];
  }

  lock(team, slot) {
    if (this.blue.length===5 && slot===this.blue[0] && !slot.lane) return false;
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
