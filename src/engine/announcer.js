// Simulation-owned queue: all timers pause with the match and survive saves.
export const MULTIKILL_WINDOW = 10;
export const ANNOUNCEMENT_DURATION = 2.4;
const MULTIKILL_NAMES = { 2: 'Double Kill!', 3: 'Triple Kill!', 4: 'Quadra Kill!', 5: 'PENTAKILL!' };
const STREAK_TEXT = { 3: 'is on a killing spree!', 4: 'is on a rampage!', 5: 'is unstoppable!', 6: 'is godlike!' };

export function createAnnouncerState() {
  return { nextId: 1, current: null, queue: [] };
}

function portrait(champion) {
  return champion ? { championId: champion.championId, team: champion.team, ...(champion.ascension ? {ascended:true} : {}) } : null;
}

function enqueue(state, event) {
  const announcement = { ...event, id: state.nextId++, elapsed: 0, duration: ANNOUNCEMENT_DURATION };
  if (!state.current) state.current = announcement;
  else state.queue.push(announcement);
}

export function announceMatch(world, text) {
  enqueue(world.announcer, {kind: 'match', text, tier: 0, team: 'neutral', killer: null, victim: null});
}

export function announceTurretDestruction(world, champion) {
  enqueue(world.announcer, {
    kind: 'turret', text: 'has destroyed a turret!', tier: 0,
    killer: portrait(champion), victim: null, team: champion.team,
  });
}

export function recordChampionDeath(world, victim, killer) {
  const state = world.announcer ??= createAnnouncerState();
  const shutdown = victim.killStreak === 3 || victim.killStreak === 4 || victim.killStreak >= 6;
  victim.killStreak = 0;
  const championKill = killer?.kind === 'champion' && killer.team !== victim.team;
  if (championKill) {
    const previousKill = killer.lastChampionKillAt;
    const gap = previousKill === null || previousKill === undefined ? Infinity : world.elapsedTime - previousKill;
    killer.multiKillCount = gap >= 0 && gap <= MULTIKILL_WINDOW + 1e-9
      ? (killer.multiKillCount ?? 0) + 1 : 1;
    killer.lastChampionKillAt = world.elapsedTime;
    killer.killStreak = (killer.killStreak ?? 0) + 1;
    const multikill = MULTIKILL_NAMES[killer.multiKillCount];
    const firstBlood = world.champions.reduce((sum, champ) => sum + champ.kills, 0) === 1;
    if (firstBlood) {
      enqueue(state, {kind: 'firstBlood', text: 'has scored First Blood', tier: 1, killer: portrait(killer), victim: null, team: killer.team});
    }
    if (shutdown) {
      enqueue(state, {kind: 'shutdown', text: 'has shut down', tier: 0, killer: portrait(killer), victim: portrait(victim), team: killer.team});
    }
    if (multikill || (!firstBlood && !shutdown)) enqueue(state, {
      kind: multikill ? 'multikill' : 'kill',
      text: multikill ? `has scored a ${multikill}` : 'has slain',
      tier: multikill ? killer.multiKillCount : 0,
      killer: portrait(killer), victim: multikill ? null : portrait(victim), team: killer.team,
    });
    const streak = Math.min(6, killer.killStreak);
    if (STREAK_TEXT[streak] && !(streak <= 5 && killer.multiKillCount === streak)) {
      enqueue(state, { kind: 'streak', text: STREAK_TEXT[streak], tier: streak, killer: portrait(killer), victim: null, team: killer.team });
    }
  } else {
    enqueue(state, { kind: 'death', text: 'has been executed!', tier: 0, killer: null, victim: portrait(victim), team: victim.team });
  }

  // Capture the wipe at the moment of death, not after a delayed UI message.
  const opponents = world.champions.filter(champion => champion.team === victim.team);
  if (opponents.length > 0 && opponents.every(champion => !champion.alive)) {
    enqueue(state, { kind: 'ace', text: 'ACE!', tier: 0, killer: null, victim: null, team: victim.team === 'blue' ? 'red' : 'blue' });
  }
}

export function updateAnnouncer(state, dt) {
  if (!state?.current || dt <= 0) return;
  let remaining = dt;
  while (state.current && remaining > 0) {
    const available = Math.max(0, state.current.duration - state.current.elapsed);
    if (remaining + 1e-9 < available) {
      state.current.elapsed += remaining;
      return;
    }
    remaining = Math.max(0, remaining - available);
    state.current = state.queue.shift() ?? null;
  }
}
