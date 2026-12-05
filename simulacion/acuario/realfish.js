// Peces realistas (diseño propio): cuerpo con perfil hidrodinámico que ondula al nadar, piel con escamas,
// lomo oscuro y vientre plateado, brillo húmedo e irisaciones, aletas translúcidas con radios y ojos con iris.
// Respeta los genes del juego: color, dibujo (liso, rayas, motas, degradado), aleta (corta, larga, velo) y brillo.
import { THREE } from '../shared/engine3d.js';

const cache = new Map();
const once = (k, f) => cache.get(k) || cache.set(k, f()).get(k);
const shared = { time: { value: 0 } };
const swayers = new Set();
// plantas que se mecen suavemente con el agua
export function sway(o, amp = 0.06) { o.userData.swAmp = amp; o.userData.swPh = Math.random() * 6; swayers.add(o); return o; }
export function tickFish(t) { shared.time.value = t; for (const o of swayers) { if (!o.parent) { swayers.delete(o); continue; } o.rotation.z = Math.sin(t * 0.9 + o.userData.swPh) * o.userData.swAmp; o.rotation.x = Math.cos(t * 0.7 + o.userData.swPh) * o.userData.swAmp * 0.6; } }

// Luz ambiental con reflejos (para el brillo húmedo de las escamas y de los ojos)
export function fishEnvironment(eng) {
  if (eng.scene.environment) return;
  const sc = new THREE.Scene(); const cv = document.createElement('canvas'); cv.width = 64; cv.height = 256; const x = cv.getContext('2d');
  const gr = x.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, '#cfe8f4'); gr.addColorStop(0.6, '#5a8fb0'); gr.addColorStop(1, '#1a3048'); x.fillStyle = gr; x.fillRect(0, 0, 64, 256);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  sc.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide })));
  const pm = new THREE.PMREMGenerator(eng.gl); eng.scene.environment = pm.fromScene(sc, 0.02).texture; eng.scene.environmentIntensity = 0.22; pm.dispose();
}

// ---------- tipos de pez: forma, aletas, dibujo propio y forma de nadar ----------
// H: alto, W: ancho (respecto al alto), peak: dónde es más alto (0 cabeza - 1 cola), ped: dónde empieza el pedúnculo de la cola
export const BODIES = {
  tetra: { label: 'Tetra', H: 0.5, W: 0.42, peak: 0.42, ped: 0.66, caudal: 'fork', dorsal: 'dorsal', dS: 0.8, anal: 0.9, size: 0.8, speed: 1.35, overlay: 'neon' },
  guppy: { label: 'Guppy', H: 0.46, W: 0.5, peak: 0.35, ped: 0.6, caudal: 'fan', dorsal: 'dorsal', dS: 0.9, anal: 0.6, size: 0.75, speed: 1.1, tailK: 1.5 },
  betta: { label: 'Betta', H: 0.5, W: 0.44, peak: 0.4, ped: 0.64, caudal: 'veil', dorsal: 'betta', dS: 1.5, anal: 2.4, analShape: 'betta', size: 1.05, speed: 0.6, tailK: 1.6 },
  angel: { label: 'Pez ángel', H: 1.15, W: 0.28, peak: 0.42, ped: 0.6, caudal: 'lyre', dorsal: 'sail', dS: 1.6, anal: 2.0, analShape: 'sail', pelvic: 'long', size: 1.15, speed: 0.55, overlay: 'bars' },
  disco: { label: 'Disco', H: 1.25, W: 0.3, peak: 0.45, ped: 0.78, caudal: 'round', dorsal: 'long', dS: 1.0, anal: 1.0, analShape: 'long', size: 1.2, speed: 0.5, round: true, overlay: 'wavy' },
  goldfish: { label: 'Carpín dorado', H: 0.82, W: 0.72, peak: 0.4, ped: 0.7, caudal: 'double', dorsal: 'dorsal2', dS: 0.9, anal: 0.8, size: 1.15, speed: 0.6, round: true, tailK: 1.25 },
  payaso: { label: 'Pez payaso', H: 0.66, W: 0.5, peak: 0.45, ped: 0.72, caudal: 'round', dorsal: 'clown', dS: 1.0, anal: 0.9, size: 0.95, speed: 0.9, round: true, overlay: 'bands' },
  barbo: { label: 'Barbo', H: 0.74, W: 0.44, peak: 0.42, ped: 0.66, caudal: 'fork', dorsal: 'dorsal2', dS: 0.85, anal: 0.8, size: 0.9, speed: 1.15, overlay: 'barbs' },
};
export const BODY_KEYS = Object.keys(BODIES);
const L = 2.8; // largo en unidades del pez (se escala luego)
const hProfB = (u, B) => { const front = B.round ? Math.pow(Math.sin(Math.min(1, u / (B.peak * 2)) * Math.PI / 2), 0.55) : 0.22 + 0.78 * Math.pow(Math.sin(Math.min(1, u / (B.peak * 2)) * Math.PI / 2), 0.9); return front * (1 - (B.ped > 0.75 ? 0.9 : 0.82) * smooth(B.ped, 1, u)) * B.H; };
let CUR = BODIES.tetra;
const hProf = (u) => hProfB(u, CUR);
function smooth(a, b, x) { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
function bodyGeo(type = 'tetra') {
  const B = BODIES[type] || BODIES.tetra;
  return once('body-' + type, () => {
    const U = 40, V = 24, pos = [], uv = [], idx = [];
    for (let i = 0; i <= U; i++) { const u = i / U; const h = Math.max(0.012, hProfB(u, B)), w = Math.min(h, 0.32) * B.W * (1 - 0.3 * u) * (B.round ? 1.05 : 1);
      for (let j = 0; j <= V; j++) { const a = (j / V) * Math.PI * 2 - Math.PI; const s = Math.sin(a), c = Math.cos(a);
        const y = s * h * (s < 0 ? 0.92 : 1.06) - (u < 0.08 ? (0.08 - u) * 0.6 : 0) * 0.3; // morro algo más bajo
        pos.push(c * w, y, L / 2 - u * L); uv.push(u, j / V); } }
    for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) { const a = i * (V + 1) + j, b = a + V + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  });
}
// Textura de la piel: u = de la cabeza a la cola (x), v = vuelta alrededor del cuerpo (y). v=0.25 vientre, v=0.75 lomo
function skinTex(hex, hex2, pattern, overlay = null) {
  return once(`skin-${hex}-${hex2}-${pattern}-${overlay}`, () => {
    const W = 512, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
    const base = new THREE.Color(hex), alt = new THREE.Color(hex2);
    for (let row = 0; row < H; row++) { const a = (row / H) * Math.PI * 2 - Math.PI, up = Math.sin(a);
      for (const [x0, x1, col] of pattern === 3 ? [[0, W, null]] : [[0, W, base]]) {
        if (col) { const c = col.clone(); if (up > 0) c.lerp(new THREE.Color('#0c1018'), up * 0.6); else c.lerp(new THREE.Color('#ffffff'), Math.pow(-up, 0.9) * 0.85); x.fillStyle = '#' + c.getHexString(); x.fillRect(x0, row, x1 - x0, 1); }
        else { const g = x.createLinearGradient(0, 0, W, 0); const c1 = base.clone(), c2 = alt.clone(); [c1, c2].forEach((c) => { if (up > 0) c.lerp(new THREE.Color('#0c1018'), up * 0.6); else c.lerp(new THREE.Color('#ffffff'), Math.pow(-up, 0.9) * 0.85); }); g.addColorStop(0, '#' + c1.getHexString()); g.addColorStop(1, '#' + c2.getHexString()); x.fillStyle = g; x.fillRect(0, row, W, 1); }
      } }
    // dibujo
    if (pattern === 1) { x.fillStyle = 'rgba(16,18,26,0.6)'; for (const u of [0.3, 0.46, 0.62]) for (const v of [0, 0.5, 1]) { x.beginPath(); x.ellipse(u * W, H * v, 11, H * 0.19, 0, 0, Math.PI * 2); x.fill(); } }
    if (pattern === 2) { for (let i = 0; i < 70; i++) { const u = 0.15 + Math.random() * 0.75, v = 0.35 + Math.random() * 0.3; x.fillStyle = `rgba(255,255,255,${0.55 + Math.random() * 0.35})`; for (const vv of [v, (v + 0.5) % 1]) { x.beginPath(); x.arc(u * W, vv * H, 2 + Math.random() * 4, 0, 7); x.fill(); } } }
    // dibujo propio de cada tipo de pez
    const sides = [0, 0.5, 1];
    if (overlay === 'neon') { for (const v of [0.02, 0.52]) { const g2 = x.createLinearGradient(0.15 * W, 0, 0.85 * W, 0); g2.addColorStop(0, 'rgba(90,230,255,0.95)'); g2.addColorStop(0.65, 'rgba(60,170,255,0.9)'); g2.addColorStop(1, 'rgba(60,170,255,0)'); x.fillStyle = g2; x.fillRect(0.15 * W, H * (v + 0.06), 0.7 * W, H * 0.05); } x.fillStyle = 'rgba(230,40,50,0.75)'; for (const v of sides) x.fillRect(0.5 * W, H * (v - 0.09), 0.42 * W, H * 0.1); }
    if (overlay === 'bands') { for (const u of [0.2, 0.5, 0.78]) for (const v of sides) { x.fillStyle = 'rgba(20,20,24,0.85)'; x.beginPath(); x.ellipse(u * W, H * v, u === 0.5 ? 22 : 18, H * 0.28, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,0.97)'; x.beginPath(); x.ellipse(u * W, H * v, u === 0.5 ? 16 : 12, H * 0.27, 0, 0, 7); x.fill(); } }
    if (overlay === 'bars') { x.fillStyle = 'rgba(20,22,30,0.55)'; for (const u of [0.18, 0.4, 0.62]) for (const v of sides) { x.beginPath(); x.ellipse(u * W, H * v, 9, H * 0.3, 0, 0, 7); x.fill(); } }
    if (overlay === 'barbs') { x.fillStyle = 'rgba(10,12,16,0.8)'; for (const u of [0.16, 0.36, 0.56, 0.78]) for (const v of sides) { x.beginPath(); x.ellipse(u * W, H * v, 13, H * 0.26, 0, 0, 7); x.fill(); } }
    if (overlay === 'wavy') { x.strokeStyle = 'rgba(40,90,200,0.6)'; x.lineWidth = 4; for (let r = 0; r < 16; r++) { x.beginPath(); for (let i = 0; i <= 40; i++) { const px = 0.1 * W + i / 40 * 0.8 * W, py = r * (H / 16) + Math.sin(i * 0.9 + r) * 4; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); } }
    // opérculo (la tapa de las agallas) y línea lateral
    x.strokeStyle = 'rgba(0,0,0,0.22)'; x.lineWidth = 3; x.beginPath(); x.arc(0.13 * W, H * 0.5, H * 0.32, -1.2, 1.2); x.stroke();
    x.strokeStyle = 'rgba(255,255,255,0.18)'; x.lineWidth = 2; x.beginPath(); x.arc(0.15 * W, H * 0.5, H * 0.3, -1.1, 1.1); x.stroke();
    x.strokeStyle = 'rgba(255,255,255,0.22)'; x.lineWidth = 1.5; for (const v of [0.04, 0.54]) { x.beginPath(); x.moveTo(0.18 * W, H * (0.5 - v)); x.bezierCurveTo(0.4 * W, H * (0.47 - v), 0.7 * W, H * (0.5 - v), W, H * (0.5 - v)); x.stroke(); }
    // escamas: medias lunas que dan brillo
    x.lineWidth = 1; for (let r = 0; r < 26; r++) for (let c = 0; c < 46; c++) { const px = 0.17 * W + c * 9.5 + (r % 2) * 4.7, py = r * 10; if (px > W) continue; x.strokeStyle = `rgba(255,255,255,${0.09 + Math.random() * 0.08})`; x.beginPath(); x.arc(px, py, 5.5, 0.15, Math.PI - 0.15); x.stroke(); }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.flipY = false; return t;
  });
}
const scaleBump = () => once('bump', () => { const W = 512, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'); x.fillStyle = '#808080'; x.fillRect(0, 0, W, H);
  for (let r = 0; r < 26; r++) for (let c = 0; c < 50; c++) { const px = 0.15 * W + c * 9.5 + (r % 2) * 4.7, py = r * 10; const g = x.createRadialGradient(px, py - 2, 0, px, py, 6); g.addColorStop(0, '#b0b0b0'); g.addColorStop(1, '#606060'); x.fillStyle = g; x.beginPath(); x.arc(px, py, 5.5, 0, Math.PI); x.fill(); }
  const t = new THREE.CanvasTexture(cv); t.anisotropy = 4; t.flipY = false; return t; });

// ---------- aletas: translúcidas, con radios y borde más claro ----------
const finTex = (hex) => once('fin-' + hex, () => { const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d'); const c = new THREE.Color(hex);
  const g = x.createLinearGradient(0, 0, S, 0); g.addColorStop(0, `rgba(${c.r * 255 | 0},${c.g * 255 | 0},${c.b * 255 | 0},0.95)`); g.addColorStop(0.7, `rgba(${Math.min(255, c.r * 300) | 0},${Math.min(255, c.g * 300) | 0},${Math.min(255, c.b * 300) | 0},0.55)`); g.addColorStop(1, 'rgba(255,255,255,0.25)');
  x.fillStyle = g; x.fillRect(0, 0, S, S); x.strokeStyle = 'rgba(20,20,30,0.28)'; x.lineWidth = 1.6; for (let i = 0; i < 22; i++) { const a = -0.9 + i / 21 * 1.8; x.beginPath(); x.moveTo(0, S / 2); x.quadraticCurveTo(S * 0.5, S / 2 + Math.sin(a) * S * 0.3, S, S / 2 + Math.sin(a) * S * 0.62); x.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; });
function finShape(type) {
  return once('finshape-' + type, () => { const sh = new THREE.Shape();
    if (type === 'caudal0') { sh.moveTo(0, 0); sh.bezierCurveTo(0.25, 0.15, 0.45, 0.42, 0.62, 0.55); sh.quadraticCurveTo(0.5, 0.1, 0.52, 0); sh.quadraticCurveTo(0.5, -0.1, 0.62, -0.55); sh.bezierCurveTo(0.45, -0.42, 0.25, -0.15, 0, 0); }
    else if (type === 'caudal1') { sh.moveTo(0, 0); sh.bezierCurveTo(0.4, 0.2, 0.8, 0.55, 1.1, 0.85); sh.quadraticCurveTo(0.7, 0.2, 0.68, 0); sh.quadraticCurveTo(0.7, -0.2, 1.1, -0.85); sh.bezierCurveTo(0.8, -0.55, 0.4, -0.2, 0, 0); }
    else if (type === 'caudal2') { sh.moveTo(0, 0); sh.bezierCurveTo(0.5, 0.55, 1.3, 1.0, 1.7, 0.75); sh.bezierCurveTo(1.55, 0.3, 1.75, -0.1, 1.6, -0.5); sh.bezierCurveTo(1.3, -1.05, 0.5, -0.6, 0, 0); }
    else if (type === 'fan') { sh.moveTo(0, 0); sh.bezierCurveTo(0.5, 0.4, 1.1, 0.9, 1.25, 0.6); sh.bezierCurveTo(1.35, 0.2, 1.35, -0.2, 1.25, -0.6); sh.bezierCurveTo(1.1, -0.9, 0.5, -0.4, 0, 0); }
    else if (type === 'lyre') { sh.moveTo(0, 0); sh.bezierCurveTo(0.4, 0.3, 0.9, 0.8, 1.6, 1.25); sh.quadraticCurveTo(0.8, 0.4, 0.75, 0); sh.quadraticCurveTo(0.8, -0.4, 1.6, -1.25); sh.bezierCurveTo(0.9, -0.8, 0.4, -0.3, 0, 0); }
    else if (type === 'round') { sh.moveTo(0, 0); sh.bezierCurveTo(0.2, 0.3, 0.55, 0.45, 0.68, 0.25); sh.bezierCurveTo(0.76, 0.05, 0.76, -0.05, 0.68, -0.25); sh.bezierCurveTo(0.55, -0.45, 0.2, -0.3, 0, 0); }
    else if (type === 'sail') { sh.moveTo(0, 0); sh.bezierCurveTo(0.05, 0.6, 0.15, 1.2, 0.35, 1.8); sh.quadraticCurveTo(0.55, 0.8, 0.95, 0); sh.closePath(); }
    else if (type === 'betta') { sh.moveTo(0, 0); sh.bezierCurveTo(0.2, 0.5, 0.8, 0.9, 1.3, 0.7); sh.bezierCurveTo(1.2, 0.4, 1.1, 0.1, 1.15, 0); sh.closePath(); }
    else if (type === 'long') { sh.moveTo(0, 0); sh.bezierCurveTo(0.2, 0.18, 1.0, 0.22, 1.5, 0.1); sh.lineTo(1.5, 0); sh.closePath(); }
    else if (type === 'clown') { sh.moveTo(0, 0); sh.bezierCurveTo(0.1, 0.25, 0.3, 0.3, 0.45, 0.2); sh.bezierCurveTo(0.6, 0.35, 0.85, 0.35, 0.95, 0); sh.closePath(); }
    else if (type === 'dorsal') { sh.moveTo(0, 0); sh.bezierCurveTo(0.1, 0.35, 0.35, 0.55, 0.55, 0.45); sh.lineTo(0.75, 0); sh.closePath(); }
    else if (type === 'dorsal2') { sh.moveTo(0, 0); sh.bezierCurveTo(0.1, 0.7, 0.6, 1.0, 1.0, 0.8); sh.lineTo(1.1, 0); sh.closePath(); }
    else { sh.moveTo(0, 0); sh.bezierCurveTo(0.15, 0.2, 0.4, 0.28, 0.5, 0.15); sh.lineTo(0.45, -0.05); sh.closePath(); }
    const g = new THREE.ShapeGeometry(sh, 12); g.computeBoundingBox(); const bb = g.boundingBox, p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - bb.min.x) / (bb.max.x - bb.min.x), (p.getY(i) - bb.min.y) / (bb.max.y - bb.min.y));
    return g; });
}
const eyeTex = (iris) => once('eye-' + iris, () => { const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d'); x.fillStyle = iris; x.fillRect(0, 0, S, S);
  const g = x.createRadialGradient(S / 2, S / 2, S * 0.12, S / 2, S / 2, S / 2); g.addColorStop(0, '#05060a'); g.addColorStop(0.42, '#05060a'); g.addColorStop(0.46, iris); g.addColorStop(0.8, '#3a2a10'); g.addColorStop(1, '#151008'); x.fillStyle = g; x.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; });

// Pez completo. hex: color del gen; pattern 0-3; fin 0-3; glow; s: escala; adult
export function buildRealFish({ hex, hex2, pattern = 0, fin = 0, glow = false, s = 0.13, adult = true, body: kind = 'tetra' }) {
  const B = BODIES[kind] || BODIES.tetra; CUR = B;
  const g = new THREE.Group(); const k = s * B.size; // el cuerpo mide L*k de largo
  const uni = { uTime: shared.time, uAmp: { value: 0.05 }, uFreq: { value: 9 }, uPhase: { value: Math.random() * 6 }, uLen: { value: L } };
  const bodyM = new THREE.MeshPhysicalMaterial({ map: skinTex(hex, hex2 || hex, pattern, B.overlay), bumpMap: scaleBump(), bumpScale: 0.6, roughness: 0.38, metalness: 0.0, clearcoat: 0.55, clearcoatRoughness: 0.28,
    iridescence: 0.18, iridescenceIOR: 1.4, iridescenceThicknessRange: [250, 420], emissive: glow ? new THREE.Color(hex).multiplyScalar(0.5) : new THREE.Color(hex).multiplyScalar(0.06), sheen: 0.6, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.4, transparent: !adult, opacity: adult ? 1 : 0.85 });
  bodyM.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uAmp, uFreq, uPhase, uLen;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat uu = clamp((uLen * 0.5 - transformed.z) / uLen, 0.0, 1.0);\ntransformed.x += sin(uTime * uFreq - uu * 4.0 + uPhase) * uAmp * (uu * uu + 0.06);'); };
  bodyM.customProgramCacheKey = () => 'realfish';
  const body = new THREE.Mesh(bodyGeo(kind), bodyM); body.scale.setScalar(k); g.add(body);
  // aletas
  const finCol = new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), 0.12);
  const finM = new THREE.MeshStandardMaterial({ map: finTex('#' + finCol.getHexString()), transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.5, emissive: bodyM.emissive.clone().multiplyScalar(0.6) });
  const finLen = ([1, 1.25, 1.55, 1.8][fin] || 1) * (B.tailK || 1);
  const tail = new THREE.Group(); tail.position.z = -L / 2 * k; g.add(tail);
  // cola: la propia del tipo de pez; con el gen de velo, todas se alargan
  const cShape = fin >= 2 && !['double', 'lyre'].includes(B.caudal) ? 'caudal2' : B.caudal === 'fork' ? (fin === 1 ? 'caudal1' : 'caudal0') : B.caudal === 'veil' ? 'caudal2' : B.caudal === 'double' ? 'caudal1' : B.caudal;
  if (B.caudal === 'double') { for (const sd of [-1, 1]) { const c = new THREE.Mesh(finShape(cShape), finM); c.rotation.set(0, Math.PI / 2 + sd * 0.45, 0); c.scale.setScalar(k * 0.85 * finLen); tail.add(c); } }
  else { const caudal = new THREE.Mesh(finShape(cShape), finM); caudal.rotation.y = Math.PI / 2; caudal.scale.setScalar(k * 0.9 * finLen); tail.add(caudal); }
  const dorsal = new THREE.Mesh(finShape(B.dorsal), finM); dorsal.rotation.y = Math.PI / 2; dorsal.scale.set(k * 0.95 * B.dS, k * 0.62 * B.dS * (fin >= 2 ? 1.3 : 1), k * 0.95 * B.dS); dorsal.position.set(0, hProfB(0.5, B) * k * (B.H > 0.9 ? 0.82 : 0.92), 0.25 * k); g.add(dorsal);
  const anal = new THREE.Mesh(finShape(B.analShape || 'dorsal'), finM); anal.rotation.set(Math.PI, Math.PI / 2, 0); anal.scale.set(k * 0.7 * B.anal, k * 0.45 * B.anal * (fin >= 2 ? 1.3 : 1), k * 0.7 * B.anal); anal.position.set(0, -hProfB(0.6, B) * k * (B.H > 0.9 ? 0.75 : 0.85), -0.1 * k); g.add(anal);
  if (B.pelvic === 'long') for (const sd of [-1, 1]) { const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.01, 1, 4).translate(0, -0.5, 0), finM); pl.scale.set(k, k * 1.1, k); pl.position.set(sd * 0.05 * k, -hProfB(0.3, B) * k * 0.8, 0.5 * k); pl.rotation.x = 0.5; g.add(pl); }
  const pects = [-1, 1].map((sd) => { const pv = new THREE.Group(); pv.position.set(sd * 0.16 * k, -0.1 * k, 0.62 * k); const m = new THREE.Mesh(finShape('pect'), finM); m.rotation.set(0, sd > 0 ? -Math.PI / 2 - 0.5 : Math.PI / 2 + 0.5, sd * 0.3); m.scale.setScalar(k * 0.8); pv.add(m); g.add(pv); return pv; });
  for (const sd of [-1, 1]) { const pv = new THREE.Mesh(finShape('pect'), finM); pv.rotation.set(0.6, sd > 0 ? -Math.PI / 2 - 0.2 : Math.PI / 2 + 0.2, sd * 0.8); pv.scale.setScalar(k * 0.5); pv.position.set(sd * 0.08 * k, -0.24 * k, 0.15 * k); g.add(pv); }
  // ojos con iris y reflejo
  const eyeM = new THREE.MeshPhysicalMaterial({ map: eyeTex(glow ? '#e0f0ff' : '#c8a040'), roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 });
  const er = (adult ? 0.085 : 0.12) * k * 1.4 * (B.round ? 1.15 : 1);
  for (const sd of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(er, 16, 12), eyeM); e.position.set(sd * Math.min(hProfB(0.1, B), 0.32) * B.W * 0.95 * k + sd * 0.01 * k, (B.round ? 0.12 : 0.06) * k, (L / 2 - 0.3) * k); e.rotation.y = sd * Math.PI / 2; e.scale.z = 0.6; g.add(e); }
  // animación: el cuerpo ondula más cuanto más rápido nada; la cola sigue a la última parte del cuerpo
  const anim = (t, moving, speed = 1) => {
    const amp = (moving ? 0.07 + Math.min(0.06, speed * 0.05) : 0.025) ; uni.uAmp.value += (amp - uni.uAmp.value) * 0.1; uni.uFreq.value = moving ? 10 + speed * 6 : 5;
    const ph = t * uni.uFreq.value - 4 + uni.uPhase.value; tail.position.x = Math.sin(ph) * uni.uAmp.value * 1.06 * k; tail.rotation.y = Math.cos(ph) * uni.uAmp.value * 5;
    pects.forEach((pv, i) => (pv.rotation.y = Math.sin(t * 7 + i * 3) * 0.45));
  };
  return { g, tail, pects: [], anim, kind: 'pez', mode: 'swim', speedK: B.speed };
}

// ---------- pecera realista: grava, fondo profundo, burbujas y partículas ----------
const TEXDIR = new URL('./tex/', import.meta.url).href;
export const gravelMat = () => once('gravelMat', () => { const L2 = new THREE.TextureLoader(); const d = L2.load(TEXDIR + 'gravel_d.jpg'), n = L2.load(TEXDIR + 'gravel_n.jpg'); d.colorSpace = THREE.SRGBColorSpace;
  for (const t of [d, n]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2.4, 1.1); t.anisotropy = 8; }
  return new THREE.MeshStandardMaterial({ map: d, normalMap: n, normalScale: new THREE.Vector2(1.2, 1.2), color: '#e8dcc4', roughness: 0.95 }); });
export const backdropTex = () => once('backdrop', () => { const W = 1024, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#3a9cc0'); g.addColorStop(0.45, '#1b6488'); g.addColorStop(1, '#0a2638'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const hz = x.createRadialGradient(W * 0.45, H * 0.15, 10, W * 0.45, H * 0.15, W * 0.6); hz.addColorStop(0, 'rgba(200,240,255,0.35)'); hz.addColorStop(1, 'rgba(200,240,255,0)'); x.fillStyle = hz; x.fillRect(0, 0, W, H);
  const R = (() => { let a = 7; return () => ((a = (a * 16807) % 2147483647) / 2147483647); })();
  x.filter = 'blur(7px)'; for (let i = 0; i < 70; i++) { const bx = R() * W, h = H * (0.25 + R() * 0.55); x.strokeStyle = `rgba(${20 + R() * 20},${70 + R() * 40},${60 + R() * 30},${0.35 + R() * 0.35})`; x.lineWidth = 6 + R() * 10; x.beginPath(); x.moveTo(bx, H); x.bezierCurveTo(bx + (R() - 0.5) * 60, H - h * 0.4, bx + (R() - 0.5) * 90, H - h * 0.8, bx + (R() - 0.5) * 70, H - h); x.stroke(); }
  x.fillStyle = 'rgba(10,30,36,0.7)'; for (let i = 0; i < 9; i++) { x.beginPath(); x.ellipse(R() * W, H - 10, 50 + R() * 90, 30 + R() * 50, 0, Math.PI, 0); x.fill(); }
  x.filter = 'none'; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; });
const dotTex = (kind) => once('dot-' + kind, () => { const S = 64, cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d');
  if (kind === 'bubble') { const g = x.createRadialGradient(S * 0.5, S * 0.5, S * 0.28, S * 0.5, S * 0.5, S * 0.48); g.addColorStop(0, 'rgba(255,255,255,0.05)'); g.addColorStop(0.8, 'rgba(230,250,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); x.fillStyle = 'rgba(255,255,255,0.9)'; x.beginPath(); x.arc(S * 0.38, S * 0.36, S * 0.08, 0, 7); x.fill(); }
  else { const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); g.addColorStop(0, 'rgba(255,255,240,0.8)'); g.addColorStop(1, 'rgba(255,255,240,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); }
  const t = new THREE.CanvasTexture(cv); return t; });
// Burbujas del difusor y motas en suspensión. Devuelve { group, update(t) }
export function waterLife(TW, TH, TD) {
  const g = new THREE.Group(); const NB = 46, NP = 110;
  const bg = new THREE.BufferGeometry(), bp = new Float32Array(NB * 3), bseed = []; bg.setAttribute('position', new THREE.BufferAttribute(bp, 3));
  for (let i = 0; i < NB; i++) bseed.push({ o: Math.random(), w: Math.random() * 6, x: (Math.random() - 0.5) * 0.06 });
  const bubbles = new THREE.Points(bg, new THREE.PointsMaterial({ map: dotTex('bubble'), size: 0.045, transparent: true, depthWrite: false, sizeAttenuation: true })); g.add(bubbles);
  const pg = new THREE.BufferGeometry(), pp = new Float32Array(NP * 3), pseed = []; pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  for (let i = 0; i < NP; i++) pseed.push({ x: (Math.random() - 0.5) * (TW - 0.2), y: 0.15 + Math.random() * (TH - 0.35), z: (Math.random() - 0.5) * (TD - 0.2), p: Math.random() * 6 });
  const motes = new THREE.Points(pg, new THREE.PointsMaterial({ map: dotTex('mote'), size: 0.014, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); g.add(motes);
  const sx = -TW / 2 + 0.28, sz = -TD / 2 + 0.22;
  return { group: g, update(t) {
    for (let i = 0; i < NB; i++) { const s = bseed[i]; const k = (t * 0.32 + s.o) % 1; bp[i * 3] = sx + s.x + Math.sin(k * 14 + s.w) * 0.025 * k; bp[i * 3 + 1] = 0.14 + k * (TH - 0.28); bp[i * 3 + 2] = sz + Math.cos(k * 11 + s.w) * 0.02; }
    bg.attributes.position.needsUpdate = true;
    for (let i = 0; i < NP; i++) { const s = pseed[i]; pp[i * 3] = s.x + Math.sin(t * 0.13 + s.p) * 0.08; pp[i * 3 + 1] = s.y + Math.sin(t * 0.21 + s.p * 2) * 0.05; pp[i * 3 + 2] = s.z + Math.cos(t * 0.11 + s.p) * 0.05; }
    pg.attributes.position.needsUpdate = true;
  } };
}

// ---------- rocas y plantas realistas ----------
const rockTex = () => once('rockTex', () => { const L2 = new THREE.TextureLoader(); const d = L2.load(TEXDIR + 'rock_d.jpg'), n = L2.load(TEXDIR + 'rock_n.jpg'); d.colorSpace = THREE.SRGBColorSpace; for (const t of [d, n]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; } return { d, n }; });
function noise3(x, y, z, seed) { return Math.sin(x * 3.1 + seed) * Math.sin(y * 2.7 + seed * 1.7) * Math.sin(z * 3.3 + seed * 0.7) + 0.5 * Math.sin(x * 7.3 + y * 5.1 + seed) * Math.sin(z * 6.7 - seed); }
const rockGeo = (seed) => once('rockgeo-' + seed % 6, () => { const g = new THREE.IcosahedronGeometry(1, 4); const p = g.attributes.position; const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = 1 + noise3(v.x, v.y, v.z, seed % 6 + 1) * 0.18; v.multiplyScalar(n); v.y = v.y > 0 ? v.y * 0.75 : v.y * 0.4; if (v.y > 0.55) v.y = 0.55 + (v.y - 0.55) * 0.3; p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g; });
export function realRocks(color, seed = 1) {
  const g = new THREE.Group(); const T = rockTex();
  const m = new THREE.MeshStandardMaterial({ map: T.d, normalMap: T.n, normalScale: new THREE.Vector2(1.4, 1.4), color, roughness: 0.92 });
  [[0.16, -0.12, 0, 0.9], [0.11, 0.12, 0.06, 1.3], [0.07, 0.02, 0.13, 0.6]].forEach(([r, x, z, sy], i) => { const k = new THREE.Mesh(rockGeo(seed + i), m); k.scale.set(r * 1.3, r * sy, r); k.position.set(x, r * 0.25, z); k.rotation.y = seed + i * 2; k.castShadow = true; k.receiveShadow = true; g.add(k); });
  return g;
}
// hoja con nervio central y venas, verde degradado (base oscura, punta clara) y un poco translúcida
const leafTex = (hex, kind) => once(`leaf-${hex}-${kind}`, () => { const W = 128, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'); const c = new THREE.Color(hex).lerp(new THREE.Color('#4f6a36'), 0.45); // tono natural, menos saturado
  const g = x.createLinearGradient(0, H, 0, 0); g.addColorStop(0, '#' + c.clone().multiplyScalar(0.45).getHexString()); g.addColorStop(0.5, '#' + c.getHexString()); g.addColorStop(1, '#' + c.clone().lerp(new THREE.Color('#e8f5a0'), 0.35).getHexString());
  x.fillStyle = g; x.beginPath(); if (kind === 'ribbon') { x.moveTo(W * 0.15, H); x.lineTo(W * 0.85, H); x.quadraticCurveTo(W * 0.9, H * 0.3, W * 0.5, 0); x.quadraticCurveTo(W * 0.1, H * 0.3, W * 0.15, H); } else { x.moveTo(W * 0.5, H); x.bezierCurveTo(W * 1.05, H * 0.7, W * 1.0, H * 0.15, W * 0.5, 0); x.bezierCurveTo(W * 0.0, H * 0.15, W * -0.05, H * 0.7, W * 0.5, H); } x.fill();
  x.globalCompositeOperation = 'source-atop'; x.strokeStyle = 'rgba(230,255,200,0.35)'; x.lineWidth = kind === 'ribbon' ? 1.5 : 3; x.beginPath(); x.moveTo(W / 2, H); x.lineTo(W / 2, 0); x.stroke();
  if (kind !== 'ribbon') { x.lineWidth = 1.5; for (let i = 1; i < 12; i++) { const y = H * (i / 12); for (const sd of [-1, 1]) { x.beginPath(); x.moveTo(W / 2, y); x.quadraticCurveTo(W / 2 + sd * W * 0.25, y - H * 0.03, W / 2 + sd * W * 0.45, y - H * 0.08); x.stroke(); } } }
  else { x.strokeStyle = 'rgba(10,40,10,0.18)'; x.lineWidth = 1; for (const k of [0.32, 0.68]) { x.beginPath(); x.moveTo(W * k, H); x.lineTo(W * 0.5, 0); x.stroke(); } }
  x.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 260; i++) { x.fillStyle = Math.random() < 0.5 ? 'rgba(20,40,10,0.10)' : 'rgba(200,220,150,0.08)'; x.fillRect(Math.random() * W, Math.random() * H, 2 + Math.random() * 4, 3 + Math.random() * 10); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; });
const plantUni = { uTime: shared.time };
function plantMat(hex, kind) {
  return once(`plantmat-${hex}-${kind}`, () => { const m = new THREE.MeshStandardMaterial({ map: leafTex(hex, kind), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6, emissive: new THREE.Color(hex).multiplyScalar(0.05) });
    // se mecen con el agua: más arriba, más se mueven
    m.onBeforeCompile = (sh) => { sh.uniforms.uTime = plantUni.uTime; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <project_vertex>', 'vec4 wp0 = modelMatrix * vec4(transformed, 1.0); float hh = max(0.0, wp0.y - 0.9);\ntransformed.x += sin(uTime * 1.1 + wp0.x * 3.0 + wp0.z * 2.0) * hh * hh * 0.25;\ntransformed.z += cos(uTime * 0.9 + wp0.x * 2.0) * hh * hh * 0.12;\n#include <project_vertex>'); };
    m.customProgramCacheKey = () => 'plant-' + kind; return m; });
}
// hoja curvada (plano con muchas divisiones que se dobla hacia fuera)
function leafGeo(w, h, bend, seg = 10) { const g = new THREE.PlaneGeometry(w, h, 1, seg); g.translate(0, h / 2, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), t = y / h; p.setZ(i, p.getZ(i) + Math.pow(t, 2) * bend); } g.computeVertexNormals(); return g; }
export function realPlant(hex = '#3f9a3a', seed = 1, kind = null) {
  const g = new THREE.Group(); const R = (() => { let a = seed * 9301 + 49297; return () => ((a = (a * 16807) % 2147483647) / 2147483647); })();
  kind ||= ['vallisneria', 'espada', 'helecho'][seed % 3];
  if (kind === 'vallisneria') { const m = plantMat(hex, 'ribbon'); for (let i = 0; i < 26; i++) { const h = 0.55 + R() * 0.65; const l = new THREE.Mesh(leafGeo(0.028, h, 0.08 + R() * 0.25, 14), m); const a = R() * Math.PI * 2; l.position.set(Math.cos(a) * R() * 0.12, 0, Math.sin(a) * R() * 0.08); l.rotation.set(0, a, (R() - 0.5) * 0.25); g.add(l); } }
  else if (kind === 'espada') { const m = plantMat(hex, 'leaf'); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + R() * 0.4; const pv = new THREE.Group(); pv.rotation.set(0, a, 0); const tilt = 0.25 + R() * 0.45; const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.14, 4).translate(0, 0.07, 0), plantMat(hex, 'ribbon')); stem.rotation.x = tilt * 0.6; pv.add(stem);
      const leaf = new THREE.Mesh(leafGeo(0.07, 0.28 + R() * 0.12, 0.06, 8), m); leaf.position.set(0, 0.13 * Math.cos(tilt * 0.6), 0.13 * Math.sin(tilt * 0.6)); leaf.rotation.x = tilt; pv.add(leaf); g.add(pv); } }
  else { const m = plantMat(hex, 'leaf'); for (let i = 0; i < 16; i++) { const a = R() * Math.PI * 2; const l = new THREE.Mesh(leafGeo(0.045, 0.2 + R() * 0.14, 0.05, 6), m); l.position.set(Math.cos(a) * 0.05, 0.02, Math.sin(a) * 0.04); l.rotation.set(0.35 + R() * 0.5, a, (R() - 0.5) * 0.6); g.add(l); } }
  g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  return g;
}

// ---------- peces con fotos reales ----------
// Cada especie usa fotos reales recortadas (Wikimedia Commons, licencias libres: ver fish/CREDITOS.txt).
// La foto va sobre una superficie con volumen (más gruesa en el cuerpo, fina en las aletas) que ondula al nadar.
// Genes: el tipo elige la especie, el dibujo elige la foto, el color cambia el tono y la aleta alarga la cola.
const PDIR = new URL('./fish/', import.meta.url).href;
let MAN = null;
export let PHOTOS = {
  tetra: ['neon1'], guppy: ['guppy1', 'guppy2', 'guppy3'], betta: ['betta2', 'betta3', 'betta5'], angel: ['angel1', 'angel2', 'angel3'],
  disco: ['disc1', 'disc2', 'disc4'], goldfish: ['gold1', 'gold2', 'gold4'], payaso: ['clown1'], barbo: ['barb6', 'barb4', 'barb5'],
  gamba: ['gamba2', 'gamba3'], caracol: ['caracol1', 'caracol2'], cangrejo: ['cangrejo1'], globo: ['globo2'], caballito: ['caballo1'], medusa: ['medusa1'],
};
const texL = new THREE.TextureLoader();
const ptex = new Map();
const photoTex = (k) => ptex.get(k);
// carga la lista y todas las fotos antes de empezar (así las miniaturas del álbum salen bien desde el principio)
export const photoReady = fetch(PDIR + 'fish.json').then((r) => r.json()).then((j) => Promise.all(Object.values(PHOTOS).flat().filter((k) => j[k]).map((k) =>
  texL.loadAsync(PDIR + k + '.webp').then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; ptex.set(k, t); }).catch(() => delete j[k]))).then(() => (MAN = j))).catch(() => null);
function photoGeo(k) {
  return once('pgeo-' + k, () => {
    const m = MAN[k], [GX, GY] = m.grid, A = m.aspect, T = 0.075, pos = [], uv = [], nrm = [], idx = [];
    for (const side of [1, -1]) { const base = pos.length / 3;
      for (let j = 0; j <= GY; j++) for (let i = 0; i <= GX; i++) { const u = i / GX, v = j / GY; const th = m.thick[j * (GX + 1) + i];
        pos.push(side * th * T, (0.5 - v) * A, u - 0.5); uv.push(u, 1 - v); nrm.push(side, 0, 0); }
      for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) { const a = base + j * (GX + 1) + i, b = a + GX + 1;
        if (side > 0) idx.push(a, b, a + 1, b, b + 1, a + 1); else idx.push(a, a + 1, b, b, a + 1, b + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    // en el borde, que la luz no dé "de canto": suaviza las normales hacia los lados
    const n = g.attributes.normal; for (let q = 0; q < n.count; q++) { const s = q < n.count / 2 ? 1 : -1; const v = new THREE.Vector3(n.getX(q), n.getY(q), n.getZ(q)).lerp(new THREE.Vector3(s, 0, 0), 0.45).normalize(); n.setXYZ(q, v.x, v.y, v.z); }
    return g;
  });
}
const FIXED = new Set(['goldfish', 'payaso', 'barbo', 'tetra']);
const hueOf = (hex) => { const h = {}; new THREE.Color(hex).getHSL(h); return h; };
export function hasPhoto(kind) { return !!(MAN && (PHOTOS[kind] || []).some((k) => MAN[k] && ptex.has(k))); }
function photoMat(key, kind, { hex, fin = 0, glow = false, adult = true, emis = 0.32, fixed = FIXED.has(kind), see = false, tint = 0 }) {
  const m = MAN[key];
  const target = hex ? hueOf(hex) : { h: m.hue, s: 1 }; const white = target.s < 0.3 || target.l > 0.85;
  let dh = white ? 0 : target.h - m.hue; dh -= Math.round(dh);
  // especies de colores fijos (carpín, payaso, barbo, tetra): solo matices cercanos a los suyos, para que sigan pareciendo reales
  if (fixed) dh = Math.max(-0.07, Math.min(0.07, dh));
  const uni = { uTime: shared.time, uAmp: { value: 0.01 }, uFreq: { value: 9 }, uPhase: { value: Math.random() * 6 }, uFin: { value: [1, 1.18, 1.35][fin] || 1 },
    uHue: { value: dh }, uSat: { value: white ? (see ? 0.45 : 0.12) : 1 }, uVal: { value: white && !see ? 1.25 : 1 }, uEmis: { value: glow ? 0.9 : emis }, uTint: { value: new THREE.Color(hex || '#ffffff') }, uTintK: { value: tint } };
  const mat = new THREE.MeshStandardMaterial({ map: photoTex(key), alphaTest: see ? 0.08 : 0.5, roughness: 0.42, metalness: 0, envMapIntensity: 0.8, transparent: see || !adult, opacity: see ? 0.7 : adult ? 1 : 0.85, depthWrite: !see, side: see ? THREE.DoubleSide : THREE.FrontSide, blending: THREE.NormalBlending });
  mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uAmp, uFreq, uPhase, uFin;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
float uu = clamp(0.5 - transformed.z, 0.0, 1.0);
float tk = smoothstep(0.7, 1.0, uu); transformed.z -= tk * (uu - 0.7) * (uFin - 1.0) * 1.2; transformed.y *= 1.0 + tk * (uFin - 1.0) * 0.7;
transformed.x += sin(uTime * uFreq - uu * 4.5 + uPhase) * uAmp * (uu * uu + 0.08);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uHue, uSat, uVal, uEmis, uTintK; uniform vec3 uTint;
vec3 rgb2hsv(vec3 c){ vec4 K=vec4(0.,-1./3.,2./3.,-1.); vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g)); vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r)); float d=q.x-min(q.w,q.y); return vec3(abs(q.z+(q.w-q.y)/(6.*d+1e-10)),d/(q.x+1e-10),q.x); }
vec3 hsv2rgb(vec3 c){ vec3 p=abs(fract(c.xxx+vec3(1.,2./3.,1./3.))*6.-3.); return c.z*mix(vec3(1.),clamp(p-1.,0.,1.),c.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{ vec3 lin = diffuseColor.rgb; vec3 sr = pow(max(lin, 0.0), vec3(1.0/2.2)); vec3 h = rgb2hsv(sr); float k = smoothstep(0.12, 0.35, h.y);
  h.x = fract(h.x + uHue * k); h.y *= mix(1.0, uSat, k); h.z = min(1.0, h.z * mix(1.0, uVal, k)); diffuseColor.rgb = pow(hsv2rgb(h), vec3(2.2));
  float lu = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(diffuseColor.rgb, uTint * min(1.0, lu * 3.2 + 0.03), uTintK); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uEmis;'); };
  mat.customProgramCacheKey = () => 'photofish';
  return { mat, uni };
}
export function buildPhotoFish({ hex, pattern = 0, fin = 0, glow = false, s = 0.13, adult = true, body: kind = 'tetra' }) {
  const B = BODIES[kind] || BODIES.tetra; const list = (PHOTOS[kind] || []).filter((k) => MAN[k] && ptex.has(k)); const key = list[pattern % list.length]; const m = MAN[key];
  const len = L * s * B.size * 1.12;
  const { mat, uni } = photoMat(key, kind, { hex, fin, glow, adult });
  const g = new THREE.Group(); const mesh = new THREE.Mesh(photoGeo(key), mat); mesh.scale.setScalar(len); g.add(mesh);
  const anim = (t, moving, speed = 1) => { const amp = (moving ? 0.03 + Math.min(0.025, speed * 0.02) : 0.012); uni.uAmp.value += (amp - uni.uAmp.value) * 0.1; uni.uFreq.value = (moving ? 10 + speed * 6 : 5) * (B.speed > 1 ? 1.2 : 0.9); };
  return { g, tail: new THREE.Group(), pects: [], anim, kind: 'pez', mode: 'swim', speedK: B.speed };
}

// Invertebrados y especies raras con foto real: gamba, caracol, cangrejo, pez globo, caballito y medusa.
// size = largo (o alto, en el caballito y la medusa) en unidades de la escena. Devuelve el grupo, su animación y la altura sobre la arena.
const CRIT = { gamba: [2.3, 0, 1], caracol: [1.5, 0, 1], cangrejo: [2.9, 0, 0], globo: [2.8, 1, 0], caballito: [3.4, 0, 1], medusa: [2.1, 0, 1] }; // [tamaño, nada como pez, puede cambiar de color]
export function buildPhotoCritter(sp, { hex, pattern = 0, s = 0.13, adult = true, glow = false }) {
  const list = (PHOTOS[sp] || []).filter((k) => MAN[k] && ptex.has(k)); const key = list[pattern % list.length]; const m = MAN[key]; const [k, swim, free] = CRIT[sp];
  const upright = sp === 'caballito' || sp === 'medusa'; const len = upright ? (s * k) / Math.max(m.aspect, 1) : s * k; const h = len * m.aspect;
  const { mat, uni } = photoMat(key, sp, { hex, glow: glow && sp !== 'medusa', adult, fixed: !free, emis: sp === 'medusa' ? 0.12 : 0.3, see: sp === 'medusa', tint: sp === 'caballito' && hex ? 0.6 : 0 });
  uni.uAmp.value = swim ? 0.012 : 0; const g = new THREE.Group(); const geo = photoGeo(key);
  const mesh = new THREE.Mesh(geo, mat); mesh.scale.setScalar(len); g.add(mesh);
  const ph = Math.random() * 6; let puff = 0, nextPuff = 8 + Math.random() * 20;
  const anim = (t, moving, speed = 1) => {
    if (sp === 'gamba') { mesh.position.y = Math.abs(Math.sin(t * (moving ? 9 : 2) + ph)) * len * 0.04; mesh.rotation.x = Math.sin(t * 1.3 + ph) * 0.05; }
    else if (sp === 'caracol') { mesh.scale.set(len, len, len * (1 + Math.sin(t * 2 + ph) * 0.03)); }
    else if (sp === 'cangrejo') { mesh.position.y = Math.abs(Math.sin(t * 12 + ph)) * len * (moving ? 0.035 : 0.004); mesh.rotation.z = Math.sin(t * 12 + ph) * (moving ? 0.04 : 0); }
    else if (sp === 'caballito') { mesh.rotation.x = Math.sin(t * 0.8 + ph) * 0.08; mesh.position.y = Math.sin(t * 0.9 + ph) * len * 0.05; }
    else if (sp === 'medusa') { const q = Math.max(0, Math.sin(t * 2.2 + ph)); mesh.scale.set(len * (1 - q * 0.12), len * (0.9 + q * 0.14), len * (1 - q * 0.12)); mesh.rotation.y = Math.PI / 2 - (g.parent ? g.parent.rotation.y : 0); } // siempre de cara al cristal
    else if (sp === 'globo') {
      if (t > nextPuff) { puff = t; nextPuff = t + 10 + Math.random() * 20; } const q = puff && t - puff < 3 ? Math.sin(Math.min(1, (t - puff) / 3) * Math.PI) : 0;
      mesh.scale.set(len * (1 + q * 0.6), len * (1 + q * 0.45), len * (1 - q * 0.05));
      const amp = moving ? 0.025 : 0.01; uni.uAmp.value += (amp - uni.uAmp.value) * 0.1; uni.uFreq.value = moving ? 8 + speed * 4 : 4;
    }
  };
  return { g, anim, h, len };
}
