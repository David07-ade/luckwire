// The Luckwire mark: a four-leaf clover whose leaves are NAND gates.
// Each leaf points outward with the NAND output bubble at its tip; the gate
// inputs meet at a hub in the middle. Returns SVG markup centred on (0,0).
window.luckwireMark = function ({ size = 1, colors = ['#2F5BFF', '#FF7A1A', '#FF4F9A', '#FFD23F'], ink = '#1A1038', stem = '#22D3A0', hub = '#FFFFFF' } = {}) {
  const r = 33, g = 26, h = 22, br = 10, stroke = 8;
  const leaf = (rot, fill) => `
    <g transform="rotate(${rot})">
      <path d="M ${-r},${-g} L ${-r},${-g - h} A ${r} ${r} 0 0 1 ${r},${-g - h} L ${r},${-g} Z" fill="${fill}" stroke="${ink}" stroke-width="${stroke}" stroke-linejoin="round"/>
      <circle cx="0" cy="${-g - h - r - br + 2}" r="${br}" fill="${fill}" stroke="${ink}" stroke-width="${stroke - 2}"/>
    </g>`;
  return `<g transform="scale(${size})">
    <path d="M 0,10 C 0,64 12,92 32,116" fill="none" stroke="${ink}" stroke-width="22" stroke-linecap="round"/>
    <path d="M 0,10 C 0,64 12,92 32,116" fill="none" stroke="${stem}" stroke-width="10" stroke-linecap="round"/>
    ${leaf(-45, colors[0])}${leaf(45, colors[1])}${leaf(135, colors[2])}${leaf(225, colors[3])}
    <circle r="13" fill="${hub}" stroke="${ink}" stroke-width="7"/>
  </g>`;
};
