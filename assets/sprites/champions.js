/**
 * Champion colors and startup portrait fallbacks. Main installs native-resolution
 * portraits before showing any player-facing UI; every screen shares these URLs.
 */

function portraitSvg(gradA, gradB, ring, emblem) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${gradA}"/><stop offset="100%" stop-color="${gradB}"/></linearGradient></defs><rect width="120" height="120" rx="18" fill="url(#bg)"/><circle cx="60" cy="60" r="44" fill="none" stroke="${ring}" stroke-width="3" stroke-opacity="0.65"/>${emblem}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const CHAMPION_ASSETS = {
  butch:{
    // Source pixels in the full splash. Keep the eyes centered in circular masks.
    densePick:true,
    crops:{portrait:[683,132,220,220],card:[573,91,440,440]},
    portrait:new URL('../art/butch-portrait.webp',import.meta.url).href,
    card:new URL('../art/butch-card.webp',import.meta.url).href,
    banner:new URL('../art/butch-banner.webp',import.meta.url).href,
    splash:new URL('../art/splashes/Butch.webp',import.meta.url).href,
    bodyColor:'#742d16',coreColor:'#ffcd8d',weaponLabel:'Twin axes'
  },
  meiko:{
    crops:{portrait:[768,38,212,212],card:[644,0,460,460],banner:[394,0,960,320]},
    portrait:new URL('../art/meiko-portrait.webp',import.meta.url).href,card:new URL('../art/meiko-card.webp',import.meta.url).href,splash:new URL('../art/splashes/Meiko.webp',import.meta.url).href,bodyColor:'#273454',coreColor:'#d1e5ff',weaponLabel:'Twin katanas'},
  lucius:{card:new URL('../art/lucius-card.webp',import.meta.url).href,splash:new URL('../art/splashes/Lucius.webp',import.meta.url).href,
    portrait:new URL('../art/lucius-portrait.webp',import.meta.url).href,
    ascended:new URL('../art/lucius-ascended.webp',import.meta.url).href,
    bodyColor:'#611d38',coreColor:'#ffbf77',weaponLabel:'Demonic claw'},
  freya:{card:new URL('../art/freya-card.webp',import.meta.url).href,splash:new URL('../art/splashes/Freya.png',import.meta.url).href,portrait:new URL('../art/freya-portrait.webp',import.meta.url).href,bodyColor:'#a43d22',coreColor:'#ffbf77',weaponLabel:'Ember bracers'},
  azzann:{splash:new URL('../art/splashes/Azzann.png',import.meta.url).href,portrait:new URL('../art/azzann-portrait.webp',import.meta.url).href,bodyColor:'#584365',coreColor:'#d3b5ee',weaponLabel:'Spectral claws'},
  lesley:{splash:new URL('../art/splashes/Lesley.png',import.meta.url).href,portrait:new URL('../art/lesley-portrait.webp',import.meta.url).href,bodyColor:'#52473e',coreColor:'#ffd09c',weaponLabel:'Repeating rifle'},
  ciara:{splash:new URL('../art/splashes/Ciara.png',import.meta.url).href,portrait:new URL('../art/ciara-portrait.webp',import.meta.url).href,bodyColor:'#9e3044',coreColor:'#ffd1bb',weaponLabel:'Rapier'},
  verosa:{splash:new URL('../art/splashes/Verosa.png',import.meta.url).href,portrait:new URL('../art/verosa-portrait.webp',import.meta.url).href,bodyColor:'#ad914f',coreColor:'#ffe6a3',weaponLabel:'Sword and shield'},
  barnard:{splash:new URL('../art/splashes/Barnard.png',import.meta.url).href,portrait:new URL('../art/barnard-portrait.webp',import.meta.url).href,bodyColor:'#925739',coreColor:'#ffd27a',weaponLabel:'Talismans'},
  antares: {splash:new URL('../art/splashes/Antares.png',import.meta.url).href,
    portrait:new URL('../art/antares-portrait.webp',import.meta.url).href,bodyColor:'#496b62',coreColor:'#abf4de',weaponLabel:'Spearhook'},
  arin: {
    splash: new URL('../art/splashes/Arin.png', import.meta.url).href,portrait: new URL('../art/arin-portrait.webp', import.meta.url).href, bodyColor:'#72459c', coreColor:'#ddc3ff', weaponLabel:'Chained Kama'},
  annalita: {
    splash: new URL('../art/splashes/Annalita.png', import.meta.url).href,
    portrait: portraitSvg(
      '#133b5c',
      '#081829',
      '#67e2ff',
      '<polygon points="60,20 82,56 60,96 38,56" fill="#63dcff" fill-opacity="0.45" stroke="#bdf4ff" stroke-width="3"/><circle cx="60" cy="56" r="11" fill="#e8fbff"/>'
    ),
    bodyColor: '#36b5e8',
    coreColor: '#b8f2ff',
    weaponLabel: 'Frost Staff',
  },
  slayther: {
    splash: new URL('../art/splashes/Slayther.png', import.meta.url).href,
    portrait: portraitSvg(
      '#5c1b14',
      '#1f0907',
      '#ff7052',
      '<path d="M36 86L80 34l8 8L44 92z" fill="#dce5ed"/><path d="M56 26c18 2 28 16 24 34-12-6-20-16-24-34z" fill="#ff6647" stroke="#ffc0b0" stroke-width="2"/>'
    ),
    bodyColor: '#d94d38',
    coreColor: '#ffb7a3',
    weaponLabel: 'Forged Greataxe',
  },
  reeva: {
    splash: new URL('../art/splashes/Reeva.png', import.meta.url).href,
    portrait: portraitSvg(
      '#174d22',
      '#091f0d',
      '#6ef076',
      '<circle cx="60" cy="60" r="22" fill="#44c950" fill-opacity="0.35" stroke="#a6ffaa" stroke-width="3"/><circle cx="52" cy="52" r="7" fill="#beffbf"/><circle cx="70" cy="62" r="5" fill="#8eff93"/><circle cx="57" cy="73" r="6" fill="#7df084"/>'
    ),
    bodyColor: '#45bf55',
    coreColor: '#c3ffc7',
    weaponLabel: 'Toxin Rifle',
  },
};

export function getChampionAsset(id) {
  return CHAMPION_ASSETS[id] || CHAMPION_ASSETS.annalita;
}
