/**
 * Placeholder SVG icon definitions for champion abilities (P, Q, W, E, R).
 * Separated by champion so artists/developers can replace individual icons without conflicts.
 */

function svgUri(bg, border, inner) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><radialGradient id="g" cx="35%" cy="30%" r="75%"><stop offset="0%" stop-color="${bg[0]}"/><stop offset="100%" stop-color="${bg[1]}"/></radialGradient></defs><rect x="2" y="2" width="60" height="60" rx="10" fill="url(#g)" stroke="${border}" stroke-width="2.5"/>${inner}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const ABILITY_ICONS = {
  annalita: {
    P: svgUri(
      ['#1b4f72', '#0b1e33'],
      '#6be0ff',
      '<path d="M32 10v44M13 21l38 22M51 21L13 43" stroke="#9beeff" stroke-width="3.5" stroke-linecap="round"/><circle cx="32" cy="32" r="7" fill="#d9f8ff"/>'
    ),
    Q: svgUri(
      ['#1e5f8a', '#0c2238'],
      '#6ce3ff',
      '<polygon points="14,48 24,18 32,48" fill="#8cebff"/><polygon points="27,48 39,12 49,48" fill="#c7f6ff"/><polygon points="41,48 52,24 56,48" fill="#5fd6ff"/>'
    ),
    W: svgUri(
      ['#1a4b73', '#091b2e'],
      '#78e5ff',
      '<polygon points="24,50 28,12 36,12 40,50" fill="#a8f1ff"/><ellipse cx="32" cy="50" rx="18" ry="5" fill="none" stroke="#5bd5ff" stroke-width="2.5"/>'
    ),
    E: svgUri(
      ['#1d5580', '#0a1f36'],
      '#7ae8ff',
      '<polygon points="10,44 52,14 38,34 46,42" fill="#b7f5ff" stroke="#57d4ff" stroke-width="2"/>'
    ),
    R: svgUri(
      ['#2d4a8a', '#111938'],
      '#a0d8ff',
      '<polygon points="32,8 50,24 44,52 20,52 14,24" fill="#63d8ff" fill-opacity="0.35" stroke="#ccf5ff" stroke-width="3"/><circle cx="32" cy="32" r="8" fill="#e5fbff"/>'
    ),
  },

  slayther: {
    P: svgUri(
      ['#6b2218', '#260b08'],
      '#ff8d6b',
      '<path d="M18 48L44 16l6 6L24 52z" fill="#e6ecf2"/><path d="M34 16c10 0 16 8 14 18-6-4-11-9-14-18z" fill="#ff7452"/>'
    ),
    Q: svgUri(
      ['#782419', '#2b0b07'],
      '#ff7b57',
      '<circle cx="32" cy="32" r="18" fill="none" stroke="#ff9575" stroke-width="4" stroke-dasharray="20 8"/><path d="M22 22l20 20" stroke="#ffd4c4" stroke-width="4" stroke-linecap="round"/>'
    ),
    W: svgUri(
      ['#613417', '#261308'],
      '#ffb169',
      '<path d="M32 11l17 7v14c0 12-7 19-17 23-10-4-17-11-17-23V18z" fill="#cc6b3b" stroke="#ffd2a6" stroke-width="2.5"/><path d="M32 20v20M23 30h18" stroke="#fff0d9" stroke-width="3.5"/>'
    ),
    E: svgUri(
      ['#7d1f26', '#2e080c'],
      '#ff6678',
      '<path d="M18 36c0-10 6-18 14-18s14 8 14 18" fill="none" stroke="#ff9aa6" stroke-width="3.5"/><circle cx="32" cy="36" r="6" fill="#ff5468"/><path d="M10 36h6M48 36h6M14 22l5 4M50 22l-5 4" stroke="#ffc2c9" stroke-width="2.5" stroke-linecap="round"/>'
    ),
    R: svgUri(
      ['#8a1a1a', '#2e0505'],
      '#ff4d4d',
      '<path d="M14 48c6-20 18-30 34-34-4 14-10 22-20 28" fill="none" stroke="#ff9980" stroke-width="4" stroke-linecap="round"/><polygon points="40,14 52,18 46,30" fill="#ff4040"/>'
    ),
  },

  reeva: {
    P: svgUri(
      ['#1d5928', '#0a210e'],
      '#7bf27f',
      '<circle cx="24" cy="24" r="6" fill="#9effa2"/><circle cx="42" cy="28" r="5" fill="#63de6a"/><circle cx="30" cy="43" r="7" fill="#b4ffb7"/>'
    ),
    Q: svgUri(
      ['#21612b', '#0a240f'],
      '#84f588',
      '<path d="M14 40l28-20 10 2-6 10-28 16z" fill="#9eff9c" stroke="#d8ffd9" stroke-width="1.5"/>'
    ),
    W: svgUri(
      ['#235e22', '#0b210b'],
      '#88ff70',
      '<ellipse cx="32" cy="40" rx="20" ry="10" fill="#4edb53" fill-opacity="0.6" stroke="#a6ff9e" stroke-width="2.5"/><circle cx="26" cy="36" r="3" fill="#dcffd9"/><circle cx="38" cy="41" r="2.5" fill="#dcffd9"/>'
    ),
    E: svgUri(
      ['#1d6338', '#082414'],
      '#6effa8',
      '<line x1="10" y1="42" x2="54" y2="22" stroke="#b8ffd4" stroke-width="4" stroke-linecap="round"/><polygon points="54,22 42,20 47,31" fill="#6effa8"/><circle cx="28" cy="34" r="5" fill="none" stroke="#ffffff" stroke-width="2"/>'
    ),
    R: svgUri(
      ['#2b6b1c', '#102908'],
      '#a2ff5e',
      '<circle cx="32" cy="32" r="17" fill="#5ce645" fill-opacity="0.35" stroke="#b6ff7d" stroke-width="2.5"/><path d="M24 26c4-6 12-6 16 0 4 6-2 16-8 16s-12-10-8-16z" fill="#c7ff99"/>'
    ),
  },
};

export function getAbilityIcon(championId, slot) {
  return ABILITY_ICONS[championId]?.[slot] || '';
}
