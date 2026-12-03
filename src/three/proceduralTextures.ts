import * as THREE from 'three';
import type { BoardSpace, GameMode } from '../game/types';

export interface SpaceTileDisplaySpec {
  titleLines: string[];
  subtitle?: string;
  goSalary?: number;
  isWorldTravel?: boolean;
  hasFestivalBadge?: boolean;
}

export function getSpaceDisplaySpec(
  space: BoardSpace,
  gameMode: GameMode = 'classic',
): SpaceTileDisplaySpec {
  const isTycoon = gameMode === 'tycoon_rush';
  if (space.kind === 'go') {
    const goSalary = isTycoon ? 450 : 200;
    return {
      titleLines: [`COLLECT $${goSalary}`, 'AS YOU PASS'],
      subtitle: isTycoon ? '★ LAND: FESTIVAL' : undefined,
      goSalary,
      hasFestivalBadge: isTycoon,
    };
  }
  if (space.kind === 'free_parking') {
    if (isTycoon) {
      return {
        titleLines: ['WORLD', 'TRAVEL'],
        subtitle: 'FLY ANYWHERE',
        isWorldTravel: true,
      };
    }
    return {
      titleLines: ['FREE', 'PARKING'],
      isWorldTravel: false,
    };
  }
  return {
    titleLines: [space.name.toUpperCase()],
  };
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createWalnutTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const [albedoCanvas, ctx] = makeCanvas(512, 512);
  const [bumpCanvas, bctx] = makeCanvas(512, 512);

  // Rich dark walnut base (seamless periodic grain)
  ctx.fillStyle = '#331e12';
  ctx.fillRect(0, 0, 512, 512);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);

  const twoPi = Math.PI * 2;
  for (let y = 0; y < 512; y += 2) {
    const yn = (y / 512) * twoPi;
    const wave = Math.sin(yn * 3) * 10 + Math.cos(yn * 7) * 6;
    const tone = (Math.sin(yn * 11 + wave * 0.08) + 1) * 0.5;
    ctx.strokeStyle = tone > 0.5 ? 'rgba(18, 9, 4, 0.28)' : 'rgba(98, 58, 34, 0.24)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 16) {
      const xn = (x / 512) * twoPi;
      const dy = Math.sin(xn * 2 + yn * 3) * 3.0;
      if (x === 0) ctx.moveTo(x, y + dy);
      else ctx.lineTo(x, y + dy);
    }
    ctx.stroke();

    const bVal = Math.floor(112 + tone * 34);
    bctx.strokeStyle = `rgb(${bVal},${bVal},${bVal})`;
    bctx.lineWidth = 1.6;
    bctx.beginPath();
    for (let x = 0; x <= 512; x += 16) {
      const xn = (x / 512) * twoPi;
      const dy = Math.sin(xn * 2 + yn * 3) * 3.0;
      if (x === 0) bctx.moveTo(x, y + dy);
      else bctx.lineTo(x, y + dy);
    }
    bctx.stroke();
  }

  // Subtle pores
  for (let i = 0; i < 650; i++) {
    const x = (i * 97) % 512;
    const y = (i * 53) % 512;
    ctx.fillStyle = 'rgba(12, 6, 3, 0.22)';
    ctx.fillRect(x, y, 8 + (i % 10), 1);
    bctx.fillStyle = 'rgb(88,88,88)';
    bctx.fillRect(x, y, 8 + (i % 10), 1);
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

/**
 * Rich dark-walnut tabletop plank texture for the surrounding studio table surface.
 */
export function createTabletopWoodTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const [albedoCanvas, ctx] = makeCanvas(1024, 1024);
  const [bumpCanvas, bctx] = makeCanvas(1024, 1024);

  // Warm espresso-walnut base
  ctx.fillStyle = '#25150c';
  ctx.fillRect(0, 0, 1024, 1024);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 1024, 1024);

  // 4 wide luxury walnut table planks with subtle tonal variation & hairline seams
  const plankCount = 4;
  const plankH = 1024 / plankCount;
  const plankTints = ['#28170d', '#22130a', '#2c190e', '#24140b'];

  for (let p = 0; p < plankCount; p++) {
    const y0 = p * plankH;
    ctx.fillStyle = plankTints[p];
    ctx.fillRect(0, y0, 1024, plankH);

    // Subtle plank bevel join seam
    ctx.fillStyle = 'rgba(8, 4, 2, 0.55)';
    ctx.fillRect(0, y0, 1024, 3);
    ctx.fillStyle = 'rgba(120, 74, 42, 0.16)';
    ctx.fillRect(0, y0 + 3, 1024, 2);

    bctx.fillStyle = '#383838';
    bctx.fillRect(0, y0, 1024, 3);
  }

  // Flowing dark-walnut cathedral & straight woodgrain across planks
  const twoPi = Math.PI * 2;
  for (let y = 0; y < 1024; y += 3) {
    const plankIdx = Math.floor(y / plankH);
    const yn = (y / 1024) * twoPi;
    const phase = plankIdx * 1.9;
    const tone = (Math.sin(yn * 18 + phase) + Math.cos(yn * 7 - phase) + 2) * 0.25;

    ctx.strokeStyle =
      tone > 0.52 ? 'rgba(98, 58, 30, 0.20)' : 'rgba(12, 6, 3, 0.26)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let x = 0; x <= 1024; x += 24) {
      const xn = (x / 1024) * twoPi;
      const dy = Math.sin(xn * 2 + phase + yn * 2) * 4.5 + Math.cos(xn * 5 + phase) * 1.6;
      if (x === 0) ctx.moveTo(x, y + dy);
      else ctx.lineTo(x, y + dy);
    }
    ctx.stroke();

    const bv = Math.floor(114 + tone * 28);
    bctx.strokeStyle = `rgb(${bv},${bv},${bv})`;
    bctx.lineWidth = 1.8;
    bctx.beginPath();
    for (let x = 0; x <= 1024; x += 24) {
      const xn = (x / 1024) * twoPi;
      const dy = Math.sin(xn * 2 + phase + yn * 2) * 4.5;
      if (x === 0) bctx.moveTo(x, y + dy);
      else bctx.lineTo(x, y + dy);
    }
    bctx.stroke();
  }

  // Fine walnut grain flecks
  for (let i = 0; i < 1200; i++) {
    const x = (i * 131) % 1024;
    const y = (i * 73) % 1024;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(115, 70, 38, 0.14)' : 'rgba(10, 5, 2, 0.22)';
    ctx.fillRect(x, y, 14 + (i % 18), 1.5);
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3.5, 3.5);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3.5, 3.5);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

/**
 * Generates a bright, high-contrast floating +$ / -$ cash popup sprite texture.
 */
export function createCashPopupTexture(delta: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(420, 148);
  const isGain = delta >= 0;
  const label = `${isGain ? '+' : '-'}$${Math.abs(delta).toLocaleString()}`;

  // Soft outer glow halo behind pill for crisp separation over cream linen tiles
  ctx.save();
  ctx.shadowColor = isGain ? 'rgba(52, 245, 150, 0.72)' : 'rgba(255, 92, 114, 0.72)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = isGain ? 'rgba(10, 32, 20, 0.94)' : 'rgba(38, 12, 16, 0.94)';
  ctx.beginPath();
  ctx.roundRect(22, 18, 376, 112, 56);
  ctx.fill();
  ctx.restore();

  // Vibrant colored rim border
  ctx.strokeStyle = isGain ? '#3ef09c' : '#ff6b7a';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(22, 18, 376, 112, 56);
  ctx.stroke();

  // Subtle bright inner highlight line
  ctx.strokeStyle = isGain ? 'rgba(167, 243, 208, 0.4)' : 'rgba(254, 205, 211, 0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(30, 26, 360, 96, 48);
  ctx.stroke();

  ctx.font = 'bold 62px Georgia, "Palatino Linotype", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(10, 6, 4, 0.95)';
  ctx.strokeText(label, 210, 76);

  ctx.fillStyle = isGain ? '#6effb8' : '#ff8593';
  ctx.fillText(label, 210, 76);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLinenBumpTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, y, 256, 1);
  }
  for (let x = 0; x < 256; x += 3) {
    ctx.fillStyle = x % 6 === 0 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)';
    ctx.fillRect(x, 0, 1, 256);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

export function createThimbleBumpTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 16; col++) {
      const cx = col * 16 + (row % 2 === 0 ? 4 : 12);
      const cy = row * 16 + 8;
      const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, 5.5);
      g.addColorStop(0, '#303030');
      g.addColorStop(0.7, '#707070');
      g.addColorStop(1, '#a0a0a0');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1.5);
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  g.addColorStop(0, 'rgba(10, 6, 3, 0.65)');
  g.addColorStop(0.55, 'rgba(10, 6, 3, 0.28)');
  g.addColorStop(1, 'rgba(10, 6, 3, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

export function createCenterTrayTexture(
  maxAnisotropy: number,
  gameMode: GameMode = 'classic',
): THREE.CanvasTexture {
  const isTycoon = gameMode === 'tycoon_rush';
  const [canvas, ctx] = makeCanvas(1024, 1024);

  // Subtle cream-sage luxury linen center field
  const bg = ctx.createRadialGradient(512, 512, 60, 512, 512, 680);
  bg.addColorStop(0, '#e8e2cc');
  bg.addColorStop(0.7, '#ddd4bc');
  bg.addColorStop(1, '#cfc3a5');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 1024);

  // Fine woven texture overlay
  ctx.fillStyle = 'rgba(60, 48, 30, 0.03)';
  for (let i = 0; i < 1024; i += 4) {
    ctx.fillRect(0, i, 1024, 1);
    ctx.fillRect(i, 0, 1, 1024);
  }

  // Outer brass & espresso filigree border
  ctx.strokeStyle = '#3b2b1d';
  ctx.lineWidth = 6;
  ctx.strokeRect(26, 26, 972, 972);

  ctx.strokeStyle = isTycoon ? '#d4a33b' : '#b48a3e';
  ctx.lineWidth = 3;
  ctx.strokeRect(42, 42, 940, 940);

  // Corner ornaments
  const corners = [
    [54, 54],
    [970, 54],
    [54, 970],
    [970, 970],
  ];
  ctx.fillStyle = isTycoon ? '#d4a33b' : '#b48a3e';
  for (const [cx, cy] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle central compass/sunburst rosette behind the crest
  ctx.save();
  ctx.translate(512, 512);
  ctx.strokeStyle = isTycoon ? 'rgba(212, 163, 59, 0.34)' : 'rgba(180, 138, 62, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 290, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 274, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Diagonal Embossed MONOPOLY Crest
  ctx.save();
  ctx.translate(512, 512);
  ctx.rotate(-Math.PI / 4);

  // Shadow behind plaque
  ctx.fillStyle = 'rgba(30, 18, 10, 0.22)';
  ctx.fillRect(-314, -76, 628, 162);

  // Crimson luxury ribbon banner
  const bannerGrad = ctx.createLinearGradient(0, -82, 0, 82);
  if (isTycoon) {
    bannerGrad.addColorStop(0, '#9a1d19');
    bannerGrad.addColorStop(0.5, '#6e1214');
    bannerGrad.addColorStop(1, '#490a0d');
  } else {
    bannerGrad.addColorStop(0, '#9e1c1c');
    bannerGrad.addColorStop(0.5, '#7c1414');
    bannerGrad.addColorStop(1, '#5d0e0e');
  }
  ctx.fillStyle = bannerGrad;
  ctx.fillRect(-318, -82, 636, 164);

  // Double gold frame on crest
  ctx.strokeStyle = isTycoon ? '#f3cf70' : '#e4c274';
  ctx.lineWidth = 6;
  ctx.strokeRect(-308, -72, 616, 144);
  ctx.strokeStyle = '#f6e7c1';
  ctx.lineWidth = 2;
  ctx.strokeRect(-298, -62, 596, 124);

  // Embossed MONOPOLY lettering
  ctx.fillStyle = '#2c0707';
  ctx.font = 'bold 82px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MONOPOLY', 3, 6);

  ctx.fillStyle = '#f7ebd0';
  ctx.fillText('MONOPOLY', 0, 2);

  // Subtitle
  ctx.fillStyle = isTycoon ? '#f7d982' : '#e4c274';
  ctx.font = 'bold 18px Georgia, serif';
  ctx.fillText(
    isTycoon ? '★ TYCOON RUSH EDITION ★' : 'GRAND TABLETOP EDITION',
    0,
    50,
  );

  ctx.restore();

  // Card deck outlines (Community Chest top-left, Chance bottom-right)
  const drawDeckOutline = (
    cx: number,
    cy: number,
    angle: number,
    color: string,
    label: string,
  ) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 8]);
    ctx.strokeRect(-125, -80, 250, 160);
    ctx.setLineDash([]);
    ctx.fillStyle = color;
    ctx.font = 'bold 20px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 0);
    ctx.restore();
  };

  drawDeckOutline(235, 235, -Math.PI / 4, '#244b8f', 'COMMUNITY CHEST');
  drawDeckOutline(789, 789, -Math.PI / 4, '#b84c14', 'CHANCE');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createCardDeckTexture(
  deck: 'chance' | 'community_chest',
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 320);

  const isChance = deck === 'chance';
  const grad = ctx.createLinearGradient(0, 0, 512, 320);
  if (isChance) {
    grad.addColorStop(0, '#c85a1c');
    grad.addColorStop(1, '#98390d');
  } else {
    grad.addColorStop(0, '#224c94');
    grad.addColorStop(1, '#143066');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 320);

  // Ornamental gold border
  ctx.strokeStyle = '#ebd08a';
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, 476, 284);
  ctx.lineWidth = 2;
  ctx.strokeRect(30, 30, 452, 260);

  // Center emblem
  ctx.fillStyle = '#f8ecd0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (isChance) {
    ctx.font = 'bold 130px Georgia, serif';
    ctx.fillText('?', 256, 138);
    ctx.font = 'bold 34px Georgia, serif';
    ctx.fillStyle = '#f2d896';
    ctx.fillText('CHANCE', 256, 244);
  } else {
    // Draw stylized treasure chest
    ctx.save();
    ctx.translate(256, 128);
    ctx.fillStyle = '#e7c572';
    ctx.fillRect(-54, -20, 108, 56);
    ctx.fillStyle = '#b48632';
    ctx.beginPath();
    ctx.arc(0, -20, 54, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = '#2c1c0c';
    ctx.lineWidth = 4;
    ctx.strokeRect(-54, -20, 108, 56);
    ctx.fillStyle = '#fff5d8';
    ctx.fillRect(-10, -26, 20, 24);
    ctx.restore();

    ctx.font = 'bold 30px Georgia, serif';
    ctx.fillStyle = '#f2d896';
    ctx.fillText('COMMUNITY CHEST', 256, 244);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

const TILE_FONT_STACK = '"Helvetica Neue", "Segoe UI", Arial, "Liberation Sans", sans-serif';

export function formatTileLabelLines(name: string): string[] {
  const upper = name.trim().toUpperCase();
  if (upper.startsWith('ST. ')) {
    const parts = upper.split(/\s+/);
    if (parts.length >= 3) {
      return [`${parts[0]} ${parts[1]}`, parts.slice(2).join(' ')];
    }
  }
  if (upper.startsWith('NEW ')) {
    const parts = upper.split(/\s+/);
    if (parts.length >= 3) {
      return [`${parts[0]} ${parts[1]}`, parts.slice(2).join(' ')];
    }
  }
  if (upper.startsWith('B. & O.')) {
    return ['B. & O.', upper.replace(/^B\.\s*&\s*O\.\s*/, '')].filter(Boolean);
  }
  const words = upper.split(/\s+/);
  if (words.length <= 1) return [upper];
  if (words.length === 2) return words;
  if (words.length === 3 && `${words[0]} ${words[1]}`.length <= 10) {
    return [`${words[0]} ${words[1]}`, words[2]];
  }
  return words;
}

function drawFittedTileText(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  cx: number,
  centerY: number,
  maxWidth: number,
  maxFontSize: number,
  minFontSize: number,
  color: string,
  lineSpacing = 1.08,
): void {
  // Keep vertical letter height tall and legible; allow up to ~28% horizontal condensation
  // on extra-long words (e.g. MEDITERRANEAN, PENNSYLVANIA) via fillText(..., maxWidth)
  // rather than shrinking the whole label into tiny unreadable text.
  const condenseAllowance = 1.28;
  let fontSize = maxFontSize;
  while (fontSize > minFontSize) {
    ctx.font = `900 ${fontSize}px ${TILE_FONT_STACK}`;
    const widest = Math.max(...lines.map((line) => ctx.measureText(line).width));
    if (widest <= maxWidth * condenseAllowance) break;
    fontSize -= 2;
  }

  ctx.font = `900 ${fontSize}px ${TILE_FONT_STACK}`;
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2.4, fontSize * 0.055);
  ctx.lineJoin = 'round';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const lineHeight = fontSize * lineSpacing;
  const totalHeight = (lines.length - 1) * lineHeight;
  const startY = centerY - totalHeight / 2;

  lines.forEach((line, i) => {
    const y = startY + i * lineHeight;
    ctx.strokeText(line, cx, y, maxWidth);
    ctx.fillText(line, cx, y, maxWidth);
  });
}

function drawBoldPrice(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  maxWidth: number,
  fontSize = 94,
  color = '#090605',
): void {
  ctx.font = `900 ${fontSize}px ${TILE_FONT_STACK}`;
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2.6, fontSize * 0.048);
  ctx.lineJoin = 'round';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeText(text, cx, cy, maxWidth);
  ctx.fillText(text, cx, cy, maxWidth);
}

function drawLocomotive(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale = 1.65): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#120f0d';
  // Boiler
  ctx.fillRect(-52, -16, 68, 34);
  // Cab
  ctx.fillRect(10, -34, 34, 52);
  ctx.fillStyle = '#efe6d2';
  ctx.fillRect(18, -24, 18, 16);
  // Smokestack
  ctx.fillStyle = '#120f0d';
  ctx.fillRect(-44, -38, 14, 24);
  ctx.fillRect(-48, -42, 22, 6);
  // Cowcatcher
  ctx.beginPath();
  ctx.moveTo(-52, 18);
  ctx.lineTo(-68, 28);
  ctx.lineTo(-52, 28);
  ctx.closePath();
  ctx.fill();
  // Wheels
  for (const wx of [-36, -12, 16, 36]) {
    ctx.beginPath();
    ctx.arc(wx, 24, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c89e48';
    ctx.beginPath();
    ctx.arc(wx, 24, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#120f0d';
  }
  ctx.restore();
}

function drawLightbulb(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale = 1.65): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#e5ae24';
  ctx.beginPath();
  ctx.arc(0, -10, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1c1208';
  ctx.lineWidth = 5;
  ctx.stroke();

  // Filament
  ctx.strokeStyle = '#fff9df';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-10, 12);
  ctx.lineTo(-6, -12);
  ctx.lineTo(0, -4);
  ctx.lineTo(6, -12);
  ctx.lineTo(10, 12);
  ctx.stroke();

  // Base
  ctx.fillStyle = '#3c434b';
  ctx.fillRect(-14, 18, 28, 16);
  ctx.fillRect(-10, 34, 20, 7);
  ctx.restore();
}

function drawFaucet(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale = 1.65): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#20517a';
  // Pipe & spout
  ctx.fillRect(-42, -6, 62, 18);
  ctx.fillRect(10, -6, 18, 34);
  // Valve handle
  ctx.fillStyle = '#91661a';
  ctx.fillRect(-12, -26, 10, 22);
  ctx.fillRect(-32, -32, 50, 9);
  // Droplet
  ctx.fillStyle = '#1f74b4';
  ctx.beginPath();
  ctx.moveTo(19, 34);
  ctx.quadraticCurveTo(30, 48, 19, 54);
  ctx.quadraticCurveTo(8, 48, 19, 34);
  ctx.fill();
  ctx.restore();
}

export function createSpaceTileTexture(
  space: BoardSpace,
  maxAnisotropy: number,
  gameMode: GameMode = 'classic',
): THREE.CanvasTexture {
  const isCorner =
    space.kind === 'go' ||
    space.kind === 'jail' ||
    space.kind === 'free_parking' ||
    space.kind === 'go_to_jail';

  // High-DPI true-aspect tile canvases (512x880 matches 1.28:2.20 tile ratio 1:1)
  const W = isCorner ? 768 : 512;
  const H = isCorner ? 768 : 880;
  const [canvas, ctx] = makeCanvas(W, H);

  // Rich warm parchment stock (calibrated so ACES lighting never blows out dark text)
  ctx.fillStyle = '#efe6d2';
  ctx.fillRect(0, 0, W, H);

  // Gentle paper warmth gradient
  const shade = ctx.createLinearGradient(0, 0, W, H);
  shade.addColorStop(0, 'rgba(255, 250, 238, 0.22)');
  shade.addColorStop(1, 'rgba(176, 158, 126, 0.14)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

  // Crisp dark walnut ink border
  ctx.strokeStyle = '#18110b';
  ctx.lineWidth = isCorner ? 14 : 12;
  ctx.strokeRect(6, 6, W - 12, H - 12);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Top-row tiles (indices 21..29) have rotY = Math.PI so their color band stays on the
  // inner edge touching the center tray. Flipping their text/icons 180deg inside the
  // canvas keeps every label right-side up from the player's overview camera!
  const isTopRow = !isCorner && space.index >= 21 && space.index <= 29;
  const textMaxW = W - 34;

  if (space.kind === 'street') {
    const barH = 176;
    // Inner color band at top of canvas (maps toward center of board!)
    ctx.fillStyle = space.colorHex ?? '#555';
    ctx.fillRect(12, 12, W - 24, barH);

    // Subtle top highlight & crisp dark separator
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(12, 12, W - 24, 24);
    ctx.fillStyle = '#150f0a';
    ctx.fillRect(12, 12 + barH, W - 24, 12);

    const bodyTop = 12 + barH + 12; // 200
    const bodyBottom = H - 12; // 868
    const bodyMid = (bodyTop + bodyBottom) / 2; // 534

    const lines = formatTileLabelLines(space.name);
    const streetMaxFont = lines.length >= 3 ? 76 : 92;
    const streetMinFont = lines.length >= 3 ? 62 : 70;

    ctx.save();
    if (isTopRow) {
      // Flip body upright while keeping inner color bar at the center-facing edge.
      // Outer ownership plaque sits near y=760..880 (localY = -226..-346), so place name
      // in the clear middle and price right above the color bar.
      ctx.translate(W / 2, bodyMid);
      ctx.rotate(Math.PI);
      drawFittedTileText(ctx, lines, 0, -48, textMaxW, streetMaxFont, streetMinFont, '#050403', 1.08);

      ctx.strokeStyle = 'rgba(20, 14, 9, 0.34)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-140, 126);
      ctx.lineTo(140, 126);
      ctx.stroke();

      drawBoldPrice(ctx, `$${space.price}`, 0, 214, textMaxW, 96, '#070504');
    } else {
      // Upright (bottom) & side columns: name bold & tall, price cleanly above outer curb
      drawFittedTileText(ctx, lines, W / 2, 412, textMaxW, streetMaxFont, streetMinFont, '#050403', 1.08);

      ctx.strokeStyle = 'rgba(20, 14, 9, 0.34)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(W / 2 - 140, 588);
      ctx.lineTo(W / 2 + 140, 588);
      ctx.stroke();

      drawBoldPrice(ctx, `$${space.price}`, W / 2, 686, textMaxW, 96, '#070504');
    }
    ctx.restore();
  } else if (space.kind === 'railroad') {
    const lines = formatTileLabelLines(space.name);
    ctx.save();
    if (isTopRow) {
      ctx.translate(W / 2, H / 2);
      ctx.rotate(Math.PI);
      drawFittedTileText(ctx, lines, 0, -196, textMaxW, 78, 62, '#050403', 1.06);
      drawLocomotive(ctx, 0, 38, 1.85);
      drawBoldPrice(ctx, `$${space.price}`, 0, 266, textMaxW, 94, '#070504');
    } else {
      drawFittedTileText(ctx, lines, W / 2, 174, textMaxW, 78, 62, '#050403', 1.06);
      drawLocomotive(ctx, W / 2, 456, 1.85);
      drawBoldPrice(ctx, `$${space.price}`, W / 2, 694, textMaxW, 94, '#070504');
    }
    ctx.restore();
  } else if (space.kind === 'utility') {
    const lines = formatTileLabelLines(space.name);
    ctx.save();
    if (isTopRow) {
      ctx.translate(W / 2, H / 2);
      ctx.rotate(Math.PI);
      drawFittedTileText(ctx, lines, 0, -196, textMaxW, 80, 64, '#050403', 1.06);
      if (space.index === 12) {
        drawLightbulb(ctx, 0, 36, 1.9);
      } else {
        drawFaucet(ctx, 0, 34, 1.9);
      }
      drawBoldPrice(ctx, `$${space.price}`, 0, 266, textMaxW, 94, '#070504');
    } else {
      drawFittedTileText(ctx, lines, W / 2, 174, textMaxW, 80, 64, '#050403', 1.06);
      if (space.index === 12) {
        drawLightbulb(ctx, W / 2, 456, 1.9);
      } else {
        drawFaucet(ctx, W / 2, 454, 1.9);
      }
      drawBoldPrice(ctx, `$${space.price}`, W / 2, 694, textMaxW, 94, '#070504');
    }
    ctx.restore();
  } else if (space.kind === 'chance') {
    ctx.save();
    if (isTopRow) {
      ctx.translate(W / 2, H / 2);
      ctx.rotate(Math.PI);
      drawFittedTileText(ctx, ['CHANCE'], 0, -242, textMaxW, 96, 76, '#9c3105');
      ctx.font = `900 410px Georgia, "Times New Roman", serif`;
      ctx.fillStyle = '#be420a';
      ctx.strokeStyle = '#5e1e04';
      ctx.lineWidth = 10;
      ctx.strokeText('?', 0, 96);
      ctx.fillText('?', 0, 96);
    } else {
      drawFittedTileText(ctx, ['CHANCE'], W / 2, 166, textMaxW, 96, 76, '#9c3105');
      ctx.font = `900 410px Georgia, "Times New Roman", serif`;
      ctx.fillStyle = '#be420a';
      ctx.strokeStyle = '#5e1e04';
      ctx.lineWidth = 10;
      ctx.strokeText('?', W / 2, 524);
      ctx.fillText('?', W / 2, 524);
    }
    ctx.restore();
  } else if (space.kind === 'community_chest') {
    const drawChest = (cx: number, cy: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1.85, 1.85);
      ctx.fillStyle = '#cc982e';
      ctx.fillRect(-52, -16, 104, 52);
      ctx.fillStyle = '#153c84';
      ctx.beginPath();
      ctx.arc(0, -16, 52, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = '#120d09';
      ctx.lineWidth = 5;
      ctx.strokeRect(-52, -16, 104, 52);
      ctx.fillStyle = '#efe6d2';
      ctx.fillRect(-10, -24, 20, 24);
      ctx.restore();
    };

    ctx.save();
    if (isTopRow) {
      ctx.translate(W / 2, H / 2);
      ctx.rotate(Math.PI);
      drawFittedTileText(ctx, ['COMMUNITY', 'CHEST'], 0, -214, textMaxW, 80, 64, '#103478', 1.06);
      drawChest(0, 82);
    } else {
      drawFittedTileText(ctx, ['COMMUNITY', 'CHEST'], W / 2, 174, textMaxW, 80, 64, '#103478', 1.06);
      drawChest(W / 2, 522);
    }
    ctx.restore();
  } else if (space.kind === 'tax') {
    const lines = formatTileLabelLines(space.name);
    drawFittedTileText(ctx, lines, W / 2, 174, textMaxW, 86, 68, '#050403', 1.06);

    // Bold diamond emblem
    ctx.save();
    ctx.translate(W / 2, 456);
    ctx.fillStyle = '#1c130c';
    ctx.beginPath();
    ctx.moveTo(0, -76);
    ctx.lineTo(68, 0);
    ctx.lineTo(0, 76);
    ctx.lineTo(-68, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#cc9c38';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.restore();

    drawBoldPrice(ctx, `PAY $${space.taxAmount}`, W / 2, 696, textMaxW, 86, '#7f0d0d');
  } else if (space.kind === 'go') {
    const spec = getSpaceDisplaySpec(space, gameMode);
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(-Math.PI / 4);
    drawFittedTileText(
      ctx,
      spec.titleLines,
      0,
      spec.hasFestivalBadge ? -180 : -162,
      540,
      62,
      48,
      '#090605',
      1.12,
    );

    ctx.fillStyle = spec.hasFestivalBadge ? '#a61414' : '#b01212';
    ctx.strokeStyle = '#470606';
    ctx.lineWidth = 8;
    ctx.font = `900 ${spec.hasFestivalBadge ? 216 : 236}px ${TILE_FONT_STACK}`;
    ctx.strokeText('GO', 0, spec.hasFestivalBadge ? 12 : 34);
    ctx.fillText('GO', 0, spec.hasFestivalBadge ? 12 : 34);

    // Bold directional arrow
    const arrowY = spec.hasFestivalBadge ? 148 : 196;
    ctx.fillStyle = '#b01212';
    ctx.fillRect(-130, arrowY - 18, 240, 36);
    ctx.beginPath();
    ctx.moveTo(-210, arrowY);
    ctx.lineTo(-124, arrowY - 50);
    ctx.lineTo(-124, arrowY + 50);
    ctx.closePath();
    ctx.fill();

    if (spec.hasFestivalBadge && spec.subtitle) {
      // Crisp Tycoon Rush Festival banner beneath the GO arrow
      ctx.fillStyle = '#241509';
      ctx.beginPath();
      ctx.roundRect(-216, 212, 432, 64, 14);
      ctx.fill();
      ctx.strokeStyle = '#dfb24a';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.fillStyle = '#f8df90';
      ctx.font = `900 38px ${TILE_FONT_STACK}`;
      ctx.fillText(spec.subtitle, 0, 246);
    }
    ctx.restore();
  } else if (space.kind === 'jail') {
    // Classic corner Jail cell in top-right quadrant (inward corner)
    ctx.fillStyle = '#d4631a';
    ctx.fillRect(224, 12, W - 236, 512);
    ctx.strokeStyle = '#18110b';
    ctx.lineWidth = 14;
    ctx.strokeRect(224, 12, W - 236, 512);

    // Crisp iron bars
    ctx.strokeStyle = '#150f0b';
    ctx.lineWidth = 16;
    for (let bx = 294; bx <= 680; bx += 76) {
      ctx.beginPath();
      ctx.moveTo(bx, 56);
      ctx.lineTo(bx, 474);
      ctx.stroke();
    }

    // High-contrast IN JAIL badge over bars
    ctx.font = `900 94px ${TILE_FONT_STACK}`;
    ctx.lineWidth = 18;
    ctx.strokeStyle = '#140c07';
    ctx.lineJoin = 'round';
    ctx.strokeText('IN JAIL', 490, 268);
    ctx.fillStyle = '#fff9ec';
    ctx.fillText('IN JAIL', 490, 268);

    // Bold JUST VISITING along outer L-lane
    ctx.save();
    ctx.translate(114, 300);
    ctx.rotate(-Math.PI / 2);
    drawFittedTileText(ctx, ['JUST'], 0, 0, 360, 82, 66, '#050403');
    ctx.restore();
    drawFittedTileText(ctx, ['VISITING'], 436, 646, 520, 82, 66, '#050403');
  } else if (space.kind === 'free_parking') {
    const spec = getSpaceDisplaySpec(space, gameMode);
    // Oriented right-side up tilted inward toward center for effortless overview reading
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(Math.PI / 4);

    if (spec.isWorldTravel) {
      drawFittedTileText(ctx, ['WORLD'], 0, -214, 520, 92, 74, '#0c2345');
      drawFittedTileText(ctx, ['TRAVEL'], 0, 148, 540, 90, 72, '#0c2345');

      // Charter globe medallion
      ctx.fillStyle = '#143a6e';
      ctx.beginPath();
      ctx.arc(0, -32, 108, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d9ac46';
      ctx.lineWidth = 10;
      ctx.stroke();

      // Subtle latitude/longitude arcs inside globe
      ctx.strokeStyle = 'rgba(232, 206, 138, 0.45)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, -32, 48, 102, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-102, -32);
      ctx.lineTo(102, -32);
      ctx.stroke();

      // Bold golden charter jet silhouette soaring diagonally across the globe
      ctx.save();
      ctx.translate(0, -32);
      ctx.rotate(-Math.PI / 6);
      ctx.fillStyle = '#f8e39e';
      ctx.strokeStyle = '#181008';
      ctx.lineWidth = 6;
      ctx.beginPath();
      // Fuselage + swept wings + tailfin
      ctx.moveTo(96, 0);
      ctx.lineTo(28, -14);
      ctx.lineTo(-18, -86);
      ctx.lineTo(-42, -82);
      ctx.lineTo(-14, -14);
      ctx.lineTo(-74, -12);
      ctx.lineTo(-96, -38);
      ctx.lineTo(-108, -32);
      ctx.lineTo(-92, 0);
      ctx.lineTo(-108, 32);
      ctx.lineTo(-96, 38);
      ctx.lineTo(-74, 12);
      ctx.lineTo(-14, 14);
      ctx.lineTo(-42, 82);
      ctx.lineTo(-18, 86);
      ctx.lineTo(28, 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Crisp FLY ANYWHERE caption bar
      ctx.fillStyle = '#143a6e';
      ctx.beginPath();
      ctx.roundRect(-196, 204, 392, 58, 14);
      ctx.fill();
      ctx.strokeStyle = '#d9ac46';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.fillStyle = '#f8e6b0';
      ctx.font = `900 36px ${TILE_FONT_STACK}`;
      ctx.fillText(spec.subtitle ?? 'FLY ANYWHERE', 0, 236);
    } else {
      drawFittedTileText(ctx, ['FREE'], 0, -176, 520, 98, 78, '#050403');
      drawFittedTileText(ctx, ['PARKING'], 0, 180, 560, 96, 76, '#050403');
      // Vintage red car silhouette
      ctx.fillStyle = '#ba1818';
      ctx.fillRect(-124, -22, 248, 76);
      ctx.beginPath();
      ctx.roundRect(-72, -82, 144, 70, 20);
      ctx.fill();
      ctx.fillStyle = '#efe6d2';
      ctx.fillRect(-46, -64, 92, 34);
      ctx.fillStyle = '#15100c';
      ctx.beginPath();
      ctx.arc(-72, 60, 30, 0, Math.PI * 2);
      ctx.arc(72, 60, 30, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (space.kind === 'go_to_jail') {
    // Oriented right-side up tilted inward toward center for effortless overview reading
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(-Math.PI / 4);
    drawFittedTileText(ctx, ['GO TO'], 0, -184, 520, 98, 78, '#050403');
    drawFittedTileText(ctx, ['JAIL'], 0, 186, 520, 98, 78, '#050403');
    // Brass & navy shield badge
    ctx.fillStyle = '#1a305e';
    ctx.beginPath();
    ctx.moveTo(0, -104);
    ctx.lineTo(94, -52);
    ctx.lineTo(74, 72);
    ctx.lineTo(0, 110);
    ctx.lineTo(-74, 72);
    ctx.lineTo(-94, -52);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#dfb54f';
    ctx.lineWidth = 12;
    ctx.stroke();
    ctx.fillStyle = '#f2cc6b';
    ctx.font = `900 84px ${TILE_FONT_STACK}`;
    ctx.fillText('★', 0, 8);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a high-contrast hatched & dimmed "M" plaque texture for mortgaged properties.
 */
export function createMortgagedPlaqueTexture(ownerColorHex: string): THREE.CanvasTexture {
  const W = 256;
  const H = 96;
  const [canvas, ctx] = makeCanvas(W, H);

  // Dimmed slate base with muted owner tint
  ctx.fillStyle = '#332d28';
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = ownerColorHex;
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;

  // Diagonal hatched warning stripes
  ctx.strokeStyle = 'rgba(18, 13, 10, 0.72)';
  ctx.lineWidth = 12;
  for (let x = -H; x < W + H; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, H + 6);
    ctx.lineTo(x + H, -6);
    ctx.stroke();
  }

  // Border frame
  ctx.strokeStyle = 'rgba(212, 175, 90, 0.65)';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, W - 6, H - 6);

  // Center "M" medallion
  ctx.fillStyle = '#18110c';
  ctx.beginPath();
  ctx.roundRect(W / 2 - 36, 12, 72, H - 24, 14);
  ctx.fill();
  ctx.strokeStyle = '#e5bd67';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#f5dc9b';
  ctx.font = `900 54px ${TILE_FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('M', W / 2, H / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a transparent tile border glow + subtle edge tint matching an owner's color.
 */
export function createTileBorderGlowTexture(
  ownerColorHex: string,
  mortgaged: boolean,
): THREE.CanvasTexture {
  const W = 256;
  const H = 440;
  const [canvas, ctx] = makeCanvas(W, H);

  ctx.clearRect(0, 0, W, H);

  // Very subtle territory wash so dark tile lettering stays razor-sharp
  ctx.fillStyle = ownerColorHex;
  ctx.globalAlpha = mortgaged ? 0.06 : 0.1;
  ctx.fillRect(10, 10, W - 20, H - 20);

  // Dark espresso hairline outside the color band so gold/light player colors pop cleanly
  ctx.globalAlpha = mortgaged ? 0.45 : 0.72;
  ctx.strokeStyle = '#1b120b';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, W - 4, H - 4);

  // Clean outer colored perimeter border
  ctx.globalAlpha = mortgaged ? 0.5 : 0.94;
  ctx.strokeStyle = ownerColorHex;
  ctx.lineWidth = mortgaged ? 12 : 16;
  ctx.strokeRect(10, 10, W - 20, H - 20);

  if (mortgaged) {
    // Subtle diagonal hatch across mortgaged tile so it's unmistakable from overview
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = '#1b140f';
    ctx.lineWidth = 8;
    for (let y = -W; y < H + W; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y + W);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a crisp glowing gold floating Festival banner (e.g., "FESTIVAL 2×") for Tycoon Rush.
 */
export function createFestivalBadgeTexture(multiplier: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(440, 148);
  const label = `★ FESTIVAL ${multiplier}× ★`;

  ctx.save();
  ctx.shadowColor = 'rgba(246, 200, 76, 0.82)';
  ctx.shadowBlur = 18;
  const bg = ctx.createLinearGradient(0, 18, 0, 130);
  bg.addColorStop(0, '#3a2208');
  bg.addColorStop(0.5, '#251404');
  bg.addColorStop(1, '#1a0d02');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(18, 20, 404, 108, 22);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#f5ca5c';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(18, 20, 404, 108, 22);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 242, 198, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(26, 28, 388, 92, 16);
  ctx.stroke();

  ctx.font = `900 44px ${TILE_FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#120802';
  ctx.strokeText(label, 220, 76);

  ctx.fillStyle = '#ffe28a';
  ctx.fillText(label, 220, 76);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}



