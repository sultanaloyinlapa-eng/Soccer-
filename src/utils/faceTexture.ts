import * as THREE from 'three';

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

export function shadeHex(hex: string, amount: number): string {
  const clean = (hex || '#D4A17A').replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '8').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return '#D4A17A';
  const r = clamp(((num >> 16) & 255) + Math.round(amount * 255), 0, 255);
  const g = clamp(((num >> 8) & 255) + Math.round(amount * 255), 0, 255);
  const b = clamp((num & 255) + Math.round(amount * 255), 0, 255);
  return `rgb(${r},${g},${b})`;
}

export function rgbaFromHex(hex: string, alpha: number): string {
  const clean = (hex || '#D4A17A').replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '8').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(212,161,122,${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

export function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const faceTextureCache = new Map<string, THREE.CanvasTexture>();

/**
 * Generates a realistic shaded human face texture mapped around a 3D SphereGeometry head.
 * Three.js SphereGeometry puts UV u=0.5 directly facing +X (rotated cleanly to +Z with rotation.y = -Math.PI/2).
 */
export function getRealisticFaceTexture(
  skinTone: string,
  hairColor: string,
  facialHair: 'none' | 'stubble' | 'beard' = 'none',
  hairStyle: 'short' | 'fade' | 'curly' | 'long' | 'bald' | 'mohawk' = 'short',
  seedStr = ''
): THREE.CanvasTexture {
  const key = `${skinTone}|${hairColor}|${facialHair}|${hairStyle}|${seedStr ? hashString(seedStr) % 12 : 0}`;
  const cached = faceTextureCache.get(key);
  if (cached) return cached;

  const W = 256;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = new THREE.CanvasTexture(canvas);
    faceTextureCache.set(key, fallback);
    return fallback;
  }

  const hSeed = hashString(seedStr || key);
  const irisPalette = ['#3B281B', '#271A12', '#4C3B2A', '#3D5245', '#2F465C', '#5C4328'];
  const irisColor = irisPalette[hSeed % irisPalette.length];

  // Base skin fill with subtle vertical lighting gradient (forehead lighter, neck/jaw deeper)
  const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
  baseGrad.addColorStop(0, shadeHex(skinTone, 0.04));
  baseGrad.addColorStop(0.5, skinTone);
  baseGrad.addColorStop(0.84, shadeHex(skinTone, -0.09));
  baseGrad.addColorStop(1, shadeHex(skinTone, -0.18));
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  // Back of head / scalp hair shading (outside face center u ~ 0.34..0.66)
  if (hairStyle !== 'bald') {
    const scalpY = hairStyle === 'fade' ? H * 0.42 : H * 0.56;
    const hairGrad = ctx.createLinearGradient(0, 0, 0, scalpY + 18);
    hairGrad.addColorStop(0, shadeHex(hairColor, -0.08));
    hairGrad.addColorStop(0.7, hairColor);
    hairGrad.addColorStop(1, rgbaFromHex(hairColor, hairStyle === 'fade' ? 0.12 : 0.65));
    ctx.fillStyle = hairGrad;

    // Top crown across entire wrap
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(W, 0);
    ctx.lineTo(W, scalpY + 10);
    ctx.lineTo(W * 0.68, scalpY + 6);
    ctx.quadraticCurveTo(W * 0.5, H * 0.18, W * 0.32, scalpY + 6);
    ctx.lineTo(0, scalpY + 10);
    ctx.closePath();
    ctx.fill();

    // Subtle hair strand strokes for realistic texture
    ctx.strokeStyle = rgbaFromHex(shadeHex(hairColor, 0.12), 0.28);
    ctx.lineWidth = 1.2;
    for (let x = 2; x < W; x += 5) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + ((x * 7) % 3) - 1, Math.min(scalpY, x > W * 0.33 && x < W * 0.67 ? H * 0.3 : scalpY + 4));
      ctx.stroke();
    }

    // Sideburns
    ctx.fillStyle = rgbaFromHex(hairColor, 0.72);
    ctx.fillRect(W * 0.31, H * 0.36, 6, 28);
    ctx.fillRect(W * 0.69 - 6, H * 0.36, 6, 28);
  }

  // Face Center X = W * 0.5 (128)
  const cx = W * 0.5;

  // Forehead specular & warm cheek sub-surface blush
  const foreheadGlow = ctx.createRadialGradient(cx, H * 0.32, 2, cx, H * 0.32, 28);
  foreheadGlow.addColorStop(0, rgbaFromHex(shadeHex(skinTone, 0.16), 0.42));
  foreheadGlow.addColorStop(1, rgbaFromHex(skinTone, 0));
  ctx.fillStyle = foreheadGlow;
  ctx.fillRect(cx - 32, H * 0.18, 64, 34);

  const drawCheekWarmth = (x: number) => {
    const cg = ctx.createRadialGradient(x, H * 0.58, 1, x, H * 0.58, 18);
    cg.addColorStop(0, 'rgba(195, 92, 82, 0.16)');
    cg.addColorStop(1, 'rgba(195, 92, 82, 0)');
    ctx.fillStyle = cg;
    ctx.fillRect(x - 18, H * 0.44, 36, 28);
  };
  drawCheekWarmth(cx - 22);
  drawCheekWarmth(cx + 22);

  // Sculpted jawline & temple contour shadows
  const jawShadow = ctx.createLinearGradient(cx, H * 0.74, cx, H * 0.96);
  jawShadow.addColorStop(0, 'rgba(20,12,8,0)');
  jawShadow.addColorStop(1, 'rgba(20,12,8,0.28)');
  ctx.fillStyle = jawShadow;
  ctx.fillRect(cx - 46, H * 0.72, 92, 34);

  // Eye socket ambient occlusion
  const drawEye = (ex: number, side: -1 | 1) => {
    const ey = H * 0.47;
    const socket = ctx.createRadialGradient(ex, ey, 2, ex, ey, 14);
    socket.addColorStop(0, 'rgba(42, 22, 16, 0.32)');
    socket.addColorStop(1, 'rgba(42, 22, 16, 0)');
    ctx.fillStyle = socket;
    ctx.beginPath();
    ctx.ellipse(ex, ey, 14, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sclera (off-white almond)
    ctx.fillStyle = '#ECEAE6';
    ctx.beginPath();
    ctx.moveTo(ex - 9, ey + 0.5);
    ctx.quadraticCurveTo(ex, ey - 5.2, ex + 9, ey + 0.5);
    ctx.quadraticCurveTo(ex, ey + 4.5, ex - 9, ey + 0.5);
    ctx.closePath();
    ctx.fill();

    // Iris + Pupil + Specular catchlight
    ctx.save();
    ctx.clip();
    ctx.fillStyle = irisColor;
    ctx.beginPath();
    ctx.arc(ex, ey + 0.2, 4.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111214';
    ctx.beginPath();
    ctx.arc(ex, ey + 0.2, 2.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(ex - 1.3, ey - 1.2, 1.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Upper eyelid lash crease
    ctx.strokeStyle = shadeHex(skinTone, -0.36);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(ex - 9.5, ey + 0.8);
    ctx.quadraticCurveTo(ex, ey - 5.6, ex + 9.5, ey + 0.8);
    ctx.stroke();

    // Lower lid soft shadow
    ctx.strokeStyle = 'rgba(70,40,30,0.28)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(ex - 7.5, ey + 1.8);
    ctx.quadraticCurveTo(ex, ey + 5.0, ex + 7.5, ey + 1.8);
    ctx.stroke();

    // Natural tapered eyebrow
    ctx.strokeStyle = rgbaFromHex(hairColor, 0.88);
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - side * 9, ey - 8.5);
    ctx.quadraticCurveTo(ex, ey - 12.2, ex + side * 10, ey - 9.8);
    ctx.stroke();
  };
  drawEye(cx - 17, -1);
  drawEye(cx + 17, 1);

  // Sculpted Nose bridge highlight & nostril shadows
  const noseShade = ctx.createLinearGradient(cx - 8, H * 0.48, cx + 8, H * 0.48);
  noseShade.addColorStop(0, 'rgba(35,18,12,0.22)');
  noseShade.addColorStop(0.5, rgbaFromHex(shadeHex(skinTone, 0.18), 0.35));
  noseShade.addColorStop(1, 'rgba(35,18,12,0.22)');
  ctx.fillStyle = noseShade;
  ctx.beginPath();
  ctx.moveTo(cx - 5, H * 0.47);
  ctx.lineTo(cx + 5, H * 0.47);
  ctx.lineTo(cx + 8, H * 0.63);
  ctx.lineTo(cx - 8, H * 0.63);
  ctx.closePath();
  ctx.fill();

  // Nose tip highlight
  ctx.fillStyle = rgbaFromHex(shadeHex(skinTone, 0.2), 0.45);
  ctx.beginPath();
  ctx.ellipse(cx, H * 0.615, 4.5, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  // Nostrils
  ctx.fillStyle = 'rgba(35,16,12,0.52)';
  ctx.beginPath();
  ctx.ellipse(cx - 4.4, H * 0.645, 2.3, 1.3, 0.2, 0, Math.PI * 2);
  ctx.ellipse(cx + 4.4, H * 0.645, 2.3, 1.3, -0.2, 0, Math.PI * 2);
  ctx.fill();

  // Facial Hair (Realistic stubble / contoured beard)
  if (facialHair === 'stubble' || facialHair === 'beard') {
    const isFull = facialHair === 'beard';
    const bGrad = ctx.createRadialGradient(cx, H * 0.8, 6, cx, H * 0.78, 36);
    bGrad.addColorStop(0, rgbaFromHex(hairColor, isFull ? 0.88 : 0.36));
    bGrad.addColorStop(0.75, rgbaFromHex(hairColor, isFull ? 0.72 : 0.24));
    bGrad.addColorStop(1, rgbaFromHex(hairColor, 0));
    ctx.fillStyle = bGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 32, H * 0.56);
    ctx.quadraticCurveTo(cx - 28, H * 0.9, cx, H * 0.93);
    ctx.quadraticCurveTo(cx + 28, H * 0.9, cx + 32, H * 0.56);
    ctx.lineTo(cx + 23, H * 0.6);
    ctx.quadraticCurveTo(cx + 18, H * 0.76, cx, H * 0.79);
    ctx.quadraticCurveTo(cx - 18, H * 0.76, cx - 23, H * 0.6);
    ctx.closePath();
    ctx.fill();

    // Mustache shadow
    ctx.fillStyle = rgbaFromHex(hairColor, isFull ? 0.84 : 0.32);
    ctx.beginPath();
    ctx.ellipse(cx, H * 0.705, 13, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Fine follicle speckles for non-cartoon grain
    ctx.fillStyle = rgbaFromHex(shadeHex(hairColor, -0.15), isFull ? 0.5 : 0.32);
    for (let i = 0; i < (isFull ? 160 : 120); i++) {
      const fx = cx - 26 + ((i * 29 + hSeed) % 52);
      const fy = H * 0.67 + ((i * 17 + hSeed) % 28);
      ctx.fillRect(fx, fy, 1.2, 1.2);
    }
  }

  // Realistic Two-Tone Lips
  const ly = H * 0.755;
  ctx.fillStyle = shadeHex(skinTone, -0.2);
  ctx.beginPath();
  ctx.moveTo(cx - 12, ly);
  ctx.quadraticCurveTo(cx - 4, ly - 3.6, cx, ly - 2.2);
  ctx.quadraticCurveTo(cx + 4, ly - 3.6, cx + 12, ly);
  ctx.quadraticCurveTo(cx, ly + 1.2, cx - 12, ly);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = shadeHex(skinTone, -0.1);
  ctx.beginPath();
  ctx.moveTo(cx - 11, ly + 0.5);
  ctx.quadraticCurveTo(cx, ly + 5.6, cx + 11, ly + 0.5);
  ctx.quadraticCurveTo(cx, ly + 1.6, cx - 11, ly + 0.5);
  ctx.closePath();
  ctx.fill();

  // Lip parting line & chin subtle highlight
  ctx.strokeStyle = 'rgba(42,18,16,0.58)';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(cx - 12, ly + 0.3);
  ctx.quadraticCurveTo(cx, ly + 1.4, cx + 12, ly + 0.3);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  faceTextureCache.set(key, texture);
  return texture;
}

export function disposeAllFaceTextures(): void {
  faceTextureCache.forEach((tex) => tex.dispose());
  faceTextureCache.clear();
}
