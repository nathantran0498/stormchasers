// The two keystones are both active. The primary path supplies two minor runes.
export const RUNES = {
  rapid: {
    name:'Rapid Fire', color:'#f5b654', cooldown:8,
    text:'Land 3 consecutive attacks on the same champion within 6s to gain 30% Attack Speed for 4.5s. Takedowns refresh the buff.',
    minors:[
      ['tempo','Quickdraw','Gain 6% Attack Speed.'],
      ['sustain','Second Wind','Your next attack restores 3 Health + 1 per level after the first + 2% missing Health. 12s cooldown.'],
      ['bounty','Payday','Earn 3 extra Gold every fourth minion kill.']
    ]
  },
  trance: {
    name:'Break the Trance', color:'#65d8cf', cooldown:12,
    text:'Your first attack against a champion reduces their damage output by 12% for 3s.',
    minors:[
      ['vitality','Vitality','Gain 15 Health + 7 per level after the first.'],
      ['resolve','Hold Fast','Taking champion damage grants 5% bonus Armor and Magic Resist for 4s. 10s cooldown.'],
      ['impact','Heavy Impact','Damaging abilities that hinder movement or apply hard control deal 6% more damage. 12s cooldown.']
    ]
  },
  finisher: {
    name:'Finisher', color:'#ff7e82', cooldown:40,
    text:'Damage an enemy below 35% Health to deal 12 + 6 per level after the first + 15% AD + 12.5% AP as adaptive damage. Each trigger adds 2 damage permanently. Takedowns reset the cooldown.',
    minors:[
      ['adaptive','Adaptation','Gain 8 AD or 12 AP, based on which stat is higher before this bonus.'],
      ['pursuit','Pursuit','After a movement ability, your next attack deals 9% more damage. 30s cooldown.'],
      ['pierce','Piercing Edge','Gain 4 Armor Penetration and 4 Magic Penetration.']
    ]
  },
  changer: {
    name:'Gamechanger', color:'#ba9afd', cooldown:25,
    text:'Damage at least 2 different champions with one area ability to restore 6% missing Health and gain 10 Move Speed, Armor and AP for 3s.',
    minors:[
      ['tenacity','Defiance','Gain 5% Tenacity.'],
      ['grace','Grace','Receive 7.5% more healing and shielding.'],
      ['clarity','Clarity','Killing a unit restores 7.5% missing Mana. 20s cooldown.']
    ]
  },
  echo: {
    name:'Arcane Echo',color:'#78aaff',cooldown:15,
    text:'Hit the same champion with 2 different abilities within 4s to deal 20 + 15% AP bonus magic damage.',
    minors:[
      ['insight','Insight','Gain 9 Ability Power.'],
      ['haste','Haste','Reduce ability cooldowns by 5%.'],
      ['wellspring','Wellspring','Gain 50% Mana regeneration.']
    ]
  },
  oath: {
    name:'Guardian’s Oath',color:'#ffdb82',cooldown:18,
    text:'When champion damage leaves an ally within 325 units below 40% Health, shield both of you for 4% of your maximum Health for 2.5s.',
    minors:[
      ['benevolence','Benevolence','Increase healing and shields you give other allies by 8%.'],
      ['rescue','Rescue','Gain 15 Move Speed toward allies below 40% Health.'],
      ['reserve','Deep Reserves','Gain 100 Mana.']
    ]
  },
  wayfarer: {
    name:'Wayfarer',color:'#60e7ff',cooldown:18,
    text:'Hit the same champion with 3 separate attacks or casts in 4s to gain 25% Move Speed and 40% slow resistance for 2s.',
    minors:[
      ['stride','Long Stride','Gain 5 Move Speed.'],
      ['roam','Roaming','Gain 10 Move Speed after 5s out of combat.'],
      ['traction','Traction','Gain 10% slow resistance.']
    ]
  },
  iron: {
    name:'Ironclad',color:'#a5ceff',cooldown:20,
    text:'Apply hard control to an enemy champion to gain 15 Armor and Magic Resist for 3s. When it ends, deal 3% of your maximum Health as magic damage within 225 units.',
    minors:[
      ['plate','Steel Plate','Gain 6 Armor.'],
      ['ward','Runic Ward','Gain 6 Magic Resist.'],
      ['renew','Renewal','Regenerate 3 Health per second.']
    ]
  },
  blood: {
    name:'Blood Pact',color:'#ff707c',cooldown:0,
    text:'Each attack or cast that hits a champion grants 1% damage against champions for 5s, up to 5 stacks. At 5, heal for 5% of damage dealt to champions (2.5% if ranged).',
    minors:[
      ['might','Might','Gain 5 Attack Damage.'],
      ['leech','Leech','Gain 3% Lifesteal.'],
      ['defy','Second Heart','Receive 6% more healing while below 40% Health.']
    ]
  },
  siege: {
    name:'Siegebreaker',color:'#ff995b',cooldown:30,
    text:'Stay within 250 units of an enemy turret for 3s with allied minions in its range. Your next attack on it deals 50 + 4% of your maximum Health as bonus physical damage.',
    minors:[
      ['harvest','Harvest','Attacks deal 5 extra damage to minions.'],
      ['breach','Breach','Deal 5% more damage to structures.'],
      ['salvage','Salvage','Earn 2 extra Gold for each siege minion last hit.']
    ]
  }
};

export function recommendedRunes(champion) {
  const mana = champion?.resourceType !== 'None';
  switch (champion?.role) {
    case 'Marksman': return {primary:'rapid', secondary:'finisher', minors:['tempo','sustain','pierce']};
    case 'Assassin': return {primary:'finisher', secondary:'rapid', minors:['pursuit','pierce','sustain']};
    case 'Mage': return {primary:'changer', secondary:'finisher', minors:['grace','clarity','pierce']};
    case 'Support': return {primary:'trance', secondary:'changer', minors:['vitality','resolve',mana?'clarity':'grace']};
    case 'Tank': case 'Warrior': return {primary:'trance', secondary:'changer', minors:['vitality','impact','grace']};
    default: return {primary:'rapid', secondary:'trance', minors:['tempo','sustain','vitality']};
  }
}

export function validRunes(page) {
  if (!page || !Object.hasOwn(RUNES,page.primary) || !Object.hasOwn(RUNES,page.secondary) ||
      page.primary===page.secondary || !Array.isArray(page.minors) || page.minors.length!==3 ||
      new Set(page.minors).size!==3) return false;
  return page.minors.every((key,i)=>RUNES[i<2?page.primary:page.secondary].minors.some(([id])=>id===key));
}

export function choosePath(page,side,key) {
  const other=side==='primary'?'secondary':'primary';
  if (page[side]===key) return page;
  const swap=page[other]===key;
  const primary=side==='primary'?key:swap?page.secondary:page.primary;
  const secondary=side==='secondary'?key:swap?page.primary:page.secondary;
  const picks=(id,n)=>{
    const keys=RUNES[id].minors.map(([k])=>k);
    return [...new Set([...page.minors.filter(k=>keys.includes(k)),...keys])].slice(0,n);
  };
  return {primary,secondary,minors:[...picks(primary,2),...picks(secondary,1)]};
}

export function chooseMinor(page,side,key) {
  const [a,b,c]=page.minors;
  if (side==='secondary') return {...page,minors:[a,b,key]};
  // Selecting an equipped minor exchanges that exact slot with the remaining option.
  const [unused]=RUNES[page.primary].minors.find(([id])=>id!==a && id!==b);
  return {...page,minors:key===a?[unused,b,c]:key===b?[a,unused,c]:[b,key,c]};
}

// Flat values before mitigation, healing and shield modifiers. Shared with
// the live HUD so that level, equipment and permanent stacks stay in sync.
export const runeAmount = {
  finisher: (c,s)=>12+6*(c.level-1)+.15*s.attackDamage+.125*s.abilityPower+2*c.runes.charges,
  echo: (c,s)=>20+.15*s.abilityPower,
  iron: (c,s)=>s.maxHp*.03,
  oath: (c,s)=>.04*s.maxHp,
  siege: (c,s)=>50+.04*s.maxHp,
  changer: (c,s)=>.06*(s.maxHp-c.hp),
  sustain: (c,s)=>3+(c.level-1)+.02*(s.maxHp-c.hp),
  clarity: (c,s)=>.075*(s.maxMana-c.mana),
};

export function runeRemaining(page,key,now) {
  const left=(page.ready[key] ?? 0)-now;
  return left>1e-9 ? left : 0;
}
