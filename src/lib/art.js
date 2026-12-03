// Generates the product illustrations as SVG so the store has no image files.
const INK = '#1c1b33';
const BG = { games: '#6a4cff', keyboards: '#2ee6b0', figures: '#ff6fae', anime: '#ffd23f', accessories: '#5cc8ff', merch: '#ff8f4a' };

function hash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

function glyph(cat, a) {
  const s = `stroke="${INK}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"`;
  switch (cat) {
    case 'games':
      return `<rect x="190" y="120" width="220" height="310" rx="16" fill="#fff" ${s}/>
        <rect x="190" y="120" width="220" height="70" rx="16" fill="${a}" ${s}/>
        <circle cx="300" cy="305" r="52" fill="${a}" ${s}/>
        <polygon points="286,282 286,328 326,305" fill="${INK}"/>`;
    case 'keyboards': {
      let keys = '';
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 6; c++) {
          const x = 150 + c * 50, y = 215 + r * 50;
          keys += `<rect x="${x}" y="${y}" width="40" height="40" rx="8" fill="${(r + c) % 4 === 0 ? a : '#fff'}" ${s}/>`;
        }
      return `<rect x="125" y="185" width="350" height="190" rx="22" fill="#fff" ${s}/>${keys}`;
    }
    case 'figures':
      return `<ellipse cx="300" cy="445" rx="115" ry="26" fill="#fff" ${s}/>
        <path d="M245 430 L262 300 Q300 270 338 300 L355 430 Z" fill="${a}" ${s}/>
        <circle cx="300" cy="235" r="48" fill="#fff" ${s}/>
        <path d="M252 225 L270 150 L296 200 L322 140 L350 225 Q300 185 252 225Z" fill="${INK}" ${s}/>`;
    case 'anime':
      return `<rect x="170" y="110" width="260" height="350" rx="10" fill="#fff" ${s}/>
        <circle cx="300" cy="250" r="78" fill="${a}" ${s}/>
        <path d="M200 420 Q250 360 300 400 T400 390" fill="none" ${s}/>
        <rect x="255" y="90" width="90" height="34" rx="6" fill="${INK}"/>`;
    case 'accessories':
      return `<path d="M300 130 C400 130 440 210 440 300 C440 400 390 470 300 470 C210 470 160 400 160 300 C160 210 200 130 300 130Z" fill="#fff" ${s}/>
        <path d="M160 285 H440 M300 130 V285" fill="none" ${s}/>
        <rect x="282" y="190" width="36" height="62" rx="18" fill="${a}" ${s}/>`;
    default:
      return `<path d="M215 130 L120 190 L160 270 L205 245 L205 460 L395 460 L395 245 L440 270 L480 190 L385 130 Q300 190 215 130Z" fill="${a}" ${s}/>
        <circle cx="300" cy="320" r="38" fill="#fff" ${s}/>`;
  }
}

function productArt(slug, cat) {
  const accent = `hsl(${hash(slug) % 360} 85% 70%)`;
  const bg = BG[cat] || BG.games;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" role="img" aria-label="${slug}">
  <rect width="600" height="600" fill="${bg}"/>
  <g opacity=".18" fill="${INK}"><rect x="30" y="30" width="30" height="30"/><rect x="540" y="540" width="30" height="30"/><rect x="60" y="520" width="20" height="20"/><rect x="520" y="70" width="20" height="20"/></g>
  <ellipse cx="300" cy="500" rx="170" ry="22" fill="${INK}" opacity=".18"/>
  ${glyph(cat, accent)}
</svg>`;
}

module.exports = { productArt };
