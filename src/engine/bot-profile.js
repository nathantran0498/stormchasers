// Profiles are shared by champion definitions. Targets are finished items,
// with footwear after the first item and an optional adaptive defense slot.
const fighter = {
  starter:'oak', first:'brace', boots:'lifeline', counter:['redfang','ravenwake'],
  targets:['reaver','defense','bloodhearth','riftballista','bulwark'],
};
const marksman = {
  starter:'bow', first:'crossbow', boots:'agility', counter:['redfang','veilwing'],
  targets:['storm','defense','titanstring','sanguinebow','riftballista'],
};
const mage = {
  starter:'amore', first:'tome', boots:'clarity', counter:['citrine','sunward'],
  targets:['wellspring','defense','starfall','wardglass','duskneedle'],
};
const tank = {
  starter:'shield', first:'brace', boots:'fortification', counter:[],
  targets:['ironroot','hollowcrown','oathwall','citrine','blackstone'],
};
const profiles = {
  fighter, marksman, mage, tank,
  assassin:{...mage,targets:['duskneedle','defense','wardglass','starfall','dial']},
  support:{...tank,first:'linen',boots:'clarity',targets:['oathwall','dawnbeacon','stormchoir','sentinel','ironroot']},
  magicTank:{...tank,boots:'nullmagic',targets:['hollowcrown','ironroot','oathwall','sunward','blackstone']},
  precision:{...marksman,targets:['titanstring','defense','storm','riftballista','sanguinebow']},
  duelist:{...fighter,first:'cutlass',targets:['bulwark','defense','reaver','bloodhearth','dawn']},
};

function defaultBuild(def) {
  if (def.role==='Tank') return 'tank';
  if (def.role==='Support') return 'support';
  if (def.role==='Marksman') return 'marksman';
  if (def.role==='Mage') return 'mage';
  const damage = def.ai?.damageType ?? def.abilities.Q?.damageType;
  return damage==='magic' ? 'assassin' : 'fighter';
}

const cache = new WeakMap();
export function botProfile(def) {
  if (cache.has(def)) return cache.get(def);
  const build = Object.hasOwn(profiles,def.ai?.build) ? def.ai.build : defaultBuild(def);
  const profile = {...profiles[build], build};
  if (!def.stats.maxMana && profile.boots==='clarity') profile.boots='nullmagic';
  const poke = Object.values(def.ai?.skills ?? {}).some(rule=>rule?.purpose==='poke');
  const style = def.ai?.lane ?? (poke || def.attackType==='ranged' ? 'poke' : 'farm');
  // Elect one scout per team, with stable ties and no enemy information.
  profile.scoutScore = def.stats.attackRange + (style==='poke'?100:0) - (def.role==='Support'?150:0);
  profile.farmFirst = style==='farm';
  cache.set(def,profile);
  return profile;
}
