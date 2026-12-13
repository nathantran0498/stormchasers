import { botProfile } from './bot-profile.js';

// The loadout is locked before the opposing draft is revealed. Only allied
// definitions (excluding this bot) and the bot's own build inform the choice.
export function chooseBotRunes(def, allies = []) {
  const {build} = botProfile(def);
  const team = allies.length > 0;
  const carry = allies.some(a=>a.role==='Marksman' || a.role==='Mage');
  const mana = def.resourceType!=='None' && def.stats.maxMana>0;
  const page = (primary,first,second,secondary,last) =>
    ({primary,secondary,minors:[first,second,last]});

  switch (build) {
    case 'support':
      return team ? page('oath','benevolence','rescue','trance','resolve')
                  : page('trance','vitality','resolve','iron','renew');
    case 'magicTank':
    case 'tank':
      return carry ? page('iron','plate','ward','oath','rescue')
                   : page('iron','renew','plate','trance','impact');
    case 'mage':
      return team ? page('echo','insight','haste','changer',mana?'clarity':'grace')
                  : page('echo','insight','haste','finisher','pierce');
    case 'assassin':
      if (def.role==='Warrior') return page('blood','defy','might','iron','ward');
      return page('finisher','pierce','pursuit','echo','haste');
    case 'precision':
      return page('rapid','tempo','bounty','finisher','pursuit');
    case 'marksman':
      return team ? page('rapid','tempo','sustain','wayfarer','stride')
                  : page('rapid','tempo','sustain','finisher','pierce');
    case 'duelist':
      return page('rapid','tempo','sustain','blood','might');
    default:
      if (def.roles?.includes('Assassin') || def.role==='Assassin')
        return page('finisher','adaptive','pierce','blood','might');
      return team ? page('blood','might','leech','wayfarer','traction')
                  : page('blood','might','leech','siege','breach');
  }
}
