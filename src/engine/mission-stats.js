export function trackMission(player,key,amount=1) {
  if (!player?.isPlayer) return;
  const stats=player.missionStats??={};
  stats[key]=Math.max(0,(stats[key]??0)+amount);
}
