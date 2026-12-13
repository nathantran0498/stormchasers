import { BUTCH } from '../data/champions/butch.js';
import { MEIKO } from '../data/champions/meiko.js';
import { LUCIUS } from '../data/champions/lucius.js';
import { FREYA } from '../data/champions/freya.js';
import { AZZANN } from '../data/champions/azzann.js';
import { LESLEY } from '../data/champions/lesley.js';
import { CIARA } from '../data/champions/ciara.js';
import { VEROSA } from '../data/champions/verosa.js';
import { BARNARD } from '../data/champions/barnard.js';
import { ANTARES } from '../data/champions/antares.js';
import { ARIN } from '../data/champions/arin.js';
// Qualitative Champion Select copy follows the original English ability text.
// In-game tooltips retain calculated damage and live combat values.
const OVERVIEWS = {
  butch:Object.fromEntries(Object.entries(BUTCH.abilities).map(([slot,ab],i)=>
    [slot,[['Armor reduction','Line · Physical damage','Self · Attack speed','Single target · Physical or true damage','Self · Healing and delayed death'][i],ab.description]])),
  meiko:Object.fromEntries(Object.entries(MEIKO.abilities).map(([slot,ab],i)=>
    [slot,[['Passive · Execution','Line or circle · Physical damage','Self · Defense','Piercing blade · Slow','Champion · Mark'][i],ab.description]])),
  lucius:Object.fromEntries(Object.entries(LUCIUS.abilities).map(([slot,ab],i)=>
    [slot,[['Empowered attack','Cone · Fear or slow','Champion · Polymorph','Projectile · Root','Area · Life drain'][i],ab.description]])),
  freya:Object.fromEntries(Object.entries(FREYA.abilities).map(([slot,ab],i)=>
    [slot,[['Passive · Burn','Projectile · Blast','Area · Slow','Self · Magic defense','Area · Shield'][i],ab.description]])),
  azzann:Object.fromEntries(Object.entries(AZZANN.abilities).map(([slot,ab],i)=>
    [slot,[['Self · Revival','Blink · Area','Toggle · Area','Cone · Slow','Single target · Possession'][i],ab.description]])),
  lesley:Object.fromEntries(Object.entries(LESLEY.abilities).map(([slot,ab],i)=>
    [slot,[['Empowered attack','Projectile · Physical damage','Area · Reveal','Champion · Physical damage','Dash · Self buff'][i],ab.description]])),
  ciara:Object.fromEntries(Object.entries(CIARA.abilities).map(([slot,ab],i)=>
    [slot,[['Passive · True damage','Dash · Physical damage','Directional parry','Empowered attacks','Aura · Self defense'][i],ab.description]])),
  verosa:Object.fromEntries(Object.entries(VEROSA.abilities).map(([slot,ab],i) =>
    [slot,[['Passive · Deflection','Single target · Stun','Self · Shield','Frontal arc · Healing','Area · Taunt'][i],ab.description]])),
  barnard:Object.fromEntries(Object.entries(BARNARD.abilities).map(([slot,ab],i) =>
    [slot,[['Passive · Magic damage','Enemy champion · Mark','Ally · Armor','Dash · Stun','Area · Cleanse'][i],ab.description]])),
  antares: Object.fromEntries(Object.entries(ANTARES.abilities).map(([slot,ab],i)=>
    [slot,[['Passive · Self','Single target · Pull','Area · Magic damage','Self · Magic shield','Area · Knock-up'][i],ab.description]])),
  arin: Object.fromEntries(Object.entries(ARIN.abilities).map(([slot, ab], i) =>
    [slot, [['Passive · Healing','Single target · Magic damage','Single target · Pull','Line · Magic damage','Enemy champion · Magic damage'][i], ab.description]])),
  annalita: {
    P: ['Passive · Enemy mark', "Annalita's spells mark enemies with Frostbite, reducing incoming healing. The mark becomes Unstable over time. Dealing ability damage to an Unstable mark empowers the ability and extends the mark. After it expires, the target is temporarily immune to Frostbite."],
    Q: ['Multiple targets · Magic damage', 'Summons icy spikes from below in a line, dealing magic damage and slowing enemies hit. Enemies at the end of the path are rooted, with a stronger root against targets affected by Unstable Frostbite.'],
    W: ['Circular area · Zone control', 'Places a pillar of ice at the target location. Its solid core displaces and blocks units on both teams. Enemies around the pillar are slowed and constantly have Frostbite refreshed. Annalita gains movement speed near it.'],
    E: ['Single target · Magic damage', 'Projects an icicle shard at the selected enemy, dealing magic damage. Deals increased magic damage against a target affected by Unstable Frostbite.'],
    R: ['Single enemy champion · Magic damage', 'Crystallizes an enemy champion, dealing magic damage and placing them in stasis. They are immobilized, unable to act, and untargetable while crystallized.'],
  },
  reeva: {
    P: ['Passive · True damage', 'Attacks and offensive spells apply Toxin to enemies. Toxin stacks on each target and deals true damage over time.'],
    Q: ['Single target · Physical damage', 'Shoots a poisonous bullet at the selected enemy, dealing physical damage and applying additional stacks of Toxin.'],
    W: ['Circular area · Toxin damage', 'Spills a chemical pool at the target location. Enemies inside are slowed and repeatedly gain Toxin, which deals true damage over time. When the pool dissipates, it roots enemies still inside.'],
    E: ['Piercing attacks · Physical damage', 'Empowers basic attacks to pierce through the main target in a straight line, dealing physical damage to the main target and reduced damage to enemies behind it. Applies Toxin to every target hit.'],
    R: ['Area around Reeva · Physical damage', 'Triggers a toxic blast around Reeva, dealing physical damage to nearby enemies. Each target takes additional damage for every stack of Toxin already on them. The blast also applies Toxin.'],
  },
  slayther: {
    P: ['Passive · Armor penetration', 'Slayther gains armor penetration, allowing his physical damage to bypass part of the target\'s armor.'],
    Q: ['Area around Slayther · Physical damage', 'Swings his axe to deal physical damage to all enemies in a circle around him.'],
    W: ['Empowered single attack · Physical damage', 'Empowers the next basic attack to deal increased physical damage and heal Slayther based on damage dealt, with stronger healing against champions. Resets his basic attack timer and slightly increases attack range while empowered.'],
    E: ['Area around Slayther · Debuff', 'Shouts fiercely, reducing the armor of nearby enemies and slowing them. Does not directly deal damage.'],
    R: ['Single enemy champion · Physical damage / execute', 'Leaps to an enemy champion and attempts to decapitate them. Instantly executes a sufficiently weakened target with true damage, or deals physical damage otherwise.'],
  },
};

export function getAbilityOverview(championId, slot) {
  const [targeting, description] = OVERVIEWS[championId][slot];
  return { targeting, description };
}
