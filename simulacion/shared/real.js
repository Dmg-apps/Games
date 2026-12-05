// Estilo realista común a los tres juegos: texturas fotográficas y modelos escaneados de Poly Haven (CC0),
// luz ambiental con reflejos de interior y utilidades para colocar muchas copias de un modelo a bajo coste.
import { THREE } from './engine3d.js';
import { peek, instance, preload } from './assets.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';

const TEX = new URL('./tex/', import.meta.url).href;
const loader = new THREE.TextureLoader();
const texCache = new Map(), matCache = new Map();
function tex(file, srgb, rep) {
  const k = file + rep.join('x');
  if (!texCache.has(k)) { const t = loader.load(TEX + file); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; texCache.set(k, t); }
  return texCache.get(k);
}
// Material con textura real: id de Poly Haven (archivos id_d / id_n / id_r en shared/tex), repetición y ajustes
export function pbr(id, rep = [1, 1], { color = null, rough = 1, normal = 1, metal = 0, side, env = 1, bright = 0 } = {}) {
  const k = `${id}|${rep}|${color}|${rough}|${normal}|${metal}|${side}|${env}|${bright}`;
  if (!matCache.has(k)) {
    const m = new THREE.MeshStandardMaterial({ map: tex(id + '_d.jpg', true, rep), normalMap: tex(id + '_n.jpg', false, rep), roughnessMap: tex(id + '_r.jpg', false, rep), roughness: rough, metalness: metal, envMapIntensity: env });
    m.normalScale.set(normal, normal); if (color) m.color.set(color); if (bright) { m.emissiveMap = m.map; m.emissive.setScalar(bright); } /* bright: aclara texturas oscuras */ if (side != null) m.side = side; matCache.set(k, m);
  }
  return matCache.get(k);
}
// Reflejos de una habitación iluminada (sin descargar nada): da brillo real al cristal, la madera y los objetos
export function roomLight(eng, intensity = 0.6) {
  const pm = new THREE.PMREMGenerator(eng.gl); eng.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; eng.scene.environmentIntensity = intensity; pm.dispose();
}

export const P = (n) => `ph/${n}.glb`;
export const loadAll = (names) => preload(names.map(P));
// Una copia de un modelo realista (con sus materiales), a una altura (o largo) dada
export function one(name, { height = null, length = null, yaw = 0, shadows = true } = {}) {
  const gl = peek(P(name)); if (!gl) return null; const it = instance(gl, { height, length, yaw });
  it.g.traverse((o) => { if (o.isMesh) { o.castShadow = shadows; o.receiveShadow = true; } }); return it.g;
}
// Muchas copias: list = [{ name, x, y, z, h (alto), ry }]. Una InstancedMesh por pieza: pocas llamadas de dibujo.
export function many(list, { shadows = true } = {}) {
  const g = new THREE.Group(); const by = new Map();
  for (const it of list) { if (!peek(P(it.name))) continue; (by.get(it.name) || by.set(it.name, []).get(it.name)).push(it); }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), s = new THREE.Vector3();
  for (const [name, items] of by) {
    const root = peek(P(name)).scene; root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root); const h0 = Math.max(1e-3, box.max.y - box.min.y); const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
    root.traverse((o) => {
      if (!o.isMesh) return;
      const local = new THREE.Matrix4().makeTranslation(-cx, -box.min.y, -cz).premultiply(new THREE.Matrix4().makeScale(1 / h0, 1 / h0, 1 / h0)); local.multiply(o.matrixWorld);
      const im = new THREE.InstancedMesh(o.geometry, o.material, items.length);
      items.forEach((it, i) => { q.setFromAxisAngle(up, it.ry || 0); m4.compose(v.set(it.x, it.y || 0, it.z), q, s.setScalar(it.h)); m4.multiply(local); im.setMatrixAt(i, m4); });
      im.castShadow = shadows; im.receiveShadow = true; g.add(im);
    });
  }
  return g;
}
// Una sola pieza de un modelo que trae varias variantes (p. ej. 4 helechos distintos): idx = cuál
export function part(name, idx = 0, { height = 1, bright = 0 } = {}) {
  const gl = peek(P(name)); if (!gl) return null; const ms = []; gl.scene.updateMatrixWorld(true); gl.scene.traverse((o) => o.isMesh && ms.push(o)); if (!ms.length) return null;
  const src = ms[idx % ms.length]; const k = `${name}#${idx % ms.length}`;
  let geo = partGeo.get(k); if (!geo) { geo = src.geometry.clone().applyMatrix4(src.matrixWorld); geo.computeBoundingBox(); const b = geo.boundingBox; geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); geo.userData.h = Math.max(b.max.y - b.min.y, Math.max(b.max.x - b.min.x, b.max.z - b.min.z) * 0.75); partGeo.set(k, geo); }
  let mat = src.material; if (bright) { mat = partMat.get(k + bright) || partMat.set(k + bright, Object.assign(mat.clone(), { emissiveMap: mat.map })).get(k + bright); mat.emissive.setScalar(bright); }
  const m = new THREE.Mesh(geo, mat); m.scale.setScalar(height / Math.max(1e-3, geo.userData.h)); m.receiveShadow = true; return m;
}
const partGeo = new Map(), partMat = new Map();
