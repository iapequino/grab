const BELT_STYLES = {
  'Branca': { main: '#F4F3EC', border: '#CBD5E1', bar: '#111827', split: null },
  'Azul': { main: '#1D4ED8', border: '#1E40AF', bar: '#111827', split: null },
  'Roxa': { main: '#6D28D9', border: '#5B21B6', bar: '#111827', split: null },
  'Marrom': { main: '#6B4226', border: '#4A2C18', bar: '#111827', split: null },
  'Preta': { main: '#111827', border: '#000000', bar: '#B91C1C', split: null },
  'Cinza': { main: '#6B7280', border: '#4B5563', bar: '#111827', split: null },
  'Cinza e Branca': { main: '#6B7280', border: '#4B5563', bar: '#111827', split: '#F8FAFC' },
  'Cinza e Preta': { main: '#6B7280', border: '#4B5563', bar: '#111827', split: '#111827' },
  'Amarela': { main: '#EAB308', border: '#CA8A04', bar: '#111827', split: null },
  'Amarela e Branca': { main: '#EAB308', border: '#CA8A04', bar: '#111827', split: '#F8FAFC' },
  'Amarela e Preta': { main: '#EAB308', border: '#CA8A04', bar: '#111827', split: '#111827' },
  'Laranja': { main: '#EA580C', border: '#C2410C', bar: '#111827', split: null },
  'Laranja e Branca': { main: '#EA580C', border: '#C2410C', bar: '#111827', split: '#F8FAFC' },
  'Laranja e Preta': { main: '#EA580C', border: '#C2410C', bar: '#111827', split: '#111827' },
  'Verde': { main: '#15803D', border: '#166534', bar: '#111827', split: null },
  'Verde e Branca': { main: '#15803D', border: '#166534', bar: '#111827', split: '#F8FAFC' },
  'Verde e Preta': { main: '#15803D', border: '#166534', bar: '#111827', split: '#111827' },
};

export function renderBeltSVG(belt, stripes = 0, width = 128) {
  const st = BELT_STYLES[belt] || BELT_STYLES['Branca'];
  const h = Math.round(width * 0.22);
  const barX = Math.round(width * 0.64);
  const barW = Math.round(width * 0.27);
  const maxStripes = Math.min(4, Math.max(0, Number(stripes) || 0));
  const stripeW = Math.max(3, Math.round(width * 0.028));
  const gap = Math.max(3, Math.round(width * 0.025));

  let stripeRects = '';
  for (let i = 0; i < maxStripes; i++) {
    const sx = barX + 5 + i * (stripeW + gap);
    stripeRects += `<rect x="${sx}" y="2" width="${stripeW}" height="${h - 4}" rx="1" fill="#FCFAF1" />`;
  }

  const splitLine = st.split
    ? `<rect x="1" y="${Math.round(h * 0.34)}" width="${width - 2}" height="${Math.round(h * 0.32)}" fill="${st.split}" />`
    : '';

  const blackWhiteEdge = belt === 'Preta'
    ? `<rect x="${barX - 2}" y="1" width="2" height="${h - 2}" fill="#FCFAF1" /><rect x="${barX + barW}" y="1" width="2" height="${h - 2}" fill="#FCFAF1" />`
    : '';

  return `
    <svg class="belt-svg" width="${width}" height="${h}" viewBox="0 0 ${width} ${h}" role="img" aria-label="Faixa ${belt} ${stripes} graus">
      <rect x="0.5" y="0.5" width="${width - 1}" height="${h - 1}" rx="4" fill="${st.main}" stroke="${st.border}" stroke-width="1"/>
      ${splitLine}
      <rect x="${barX}" y="1" width="${barW}" height="${h - 2}" fill="${st.bar}" />
      ${blackWhiteEdge}
      ${stripeRects}
      <line x1="0" y1="3" x2="${width}" y2="3" stroke="rgba(255,255,255,0.22)" stroke-width="1" />
    </svg>
  `;
}

export function renderQRCodeSVG(payload, size = 210) {
  const n = 21;
  const cell = size / n;
  const grid = Array.from({ length: n }, () => Array(n).fill(false));

  function drawFinder(r0, c0) {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const isEdge = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = isEdge || isCenter;
      }
    }
  }
  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const inFinder = (r < 8 && c < 8) || (r < 8 && c >= n - 8) || (r >= n - 8 && c < 8);
      if (inFinder) continue;
      if (r === 6 || c === 6) {
        grid[r][c] = (r + c) % 2 === 0;
        continue;
      }
      hash ^= (r * 31 + c * 17 + 7);
      hash = Math.imul(hash, 16777619);
      grid[r][c] = (Math.abs(hash) % 10) < 5;
    }
  }

  let rects = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (grid[r][c]) {
        rects += `<rect x="${(c * cell).toFixed(2)}" y="${(r * cell).toFixed(2)}" width="${(cell + 0.2).toFixed(2)}" height="${(cell + 0.2).toFixed(2)}" fill="#161F28" />`;
      }
    }
  }

  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="QR Code ${payload}">${rects}</svg>`;
}

const ICONS = {
  home: '<path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
  message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22M18 2H6v7a6 6 0 0 0 12 0V2z"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  kids: '<circle cx="12" cy="8" r="4"/><path d="M5 21a7 7 0 0 1 14 0"/><path d="M9 12h6"/>',
  qr: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM18 14h3v3h-3zM14 18h7v3h-7z"/>',
  bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
  heart: '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  card: '<rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/>',
  swap: '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  award: '<circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
};

export function icon(name, size = 18) {
  const path = ICONS[name] || ICONS.star;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}
