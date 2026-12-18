import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const NIR8_ANATOMY_MODEL_URL =
  'https://cdn.jsdelivr.net/npm/open-anatomy-3d@0.1.0/models/anatomy-male.glb';

const SYSTEMS = ['skin', 'skeleton', 'muscles', 'organs', 'vessels', 'nerves'];

export async function loadNIR8Anatomy({ scale = 1, y = 0 } = {}) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [gltf, catalog] = await Promise.all([
    loader.loadAsync(NIR8_ANATOMY_MODEL_URL),
    fetch('https://cdn.jsdelivr.net/npm/open-anatomy-3d@0.1.0/catalog.json')
      .then((response) => response.ok ? response.json() : [])
      .catch(() => [])
  ]);
  const colorByKey = new Map(catalog.map((part) => [part.key, part.color]));
  const root = gltf.scene;
  root.name = 'NIR8RealisticAnatomy';
  root.scale.setScalar(scale);
  root.position.y = y;

  const systems = {};
  for (const name of SYSTEMS) {
    const group = root.getObjectByName(name);
    if (group) systems[name] = group;
  }

  // Retain the anatomical source colours and PBR surface detail. Use gentle
  // translucency for overlapping systems so organs remain visible in context.
  const opacity = {
    skin: 0.055, skeleton: 0.62, muscles: 0.76,
    organs: 1, vessels: 0.96, nerves: 0.98
  };
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    let owner = obj;
    while (owner && !colorByKey.has(owner.name) && !SYSTEMS.includes(owner.name)) owner = owner.parent;
    const partColor = owner && colorByKey.get(owner.name);
    let systemOwner = obj;
    while (systemOwner && !SYSTEMS.includes(systemOwner.name)) systemOwner = systemOwner.parent;
    const system = systemOwner && systemOwner.name;
    const alpha = opacity[system] ?? 1;
    const clone = (material) => {
      const m = material.clone();
      if (partColor && m.color) m.color.set(partColor);
      m.roughness = Math.max(m.roughness ?? 0.6, 0.48);
      m.metalness = 0;
      if (alpha < 1) {
        m.transparent = true;
        m.opacity = alpha;
        m.depthWrite = alpha >= 0.95;
      }
      m.needsUpdate = true;
      return m;
    };
    obj.material = Array.isArray(obj.material)
      ? obj.material.map(clone)
      : clone(obj.material);
    obj.castShadow = true;
    obj.receiveShadow = true;
  });

  return { root, systems, animations: gltf.animations };
}
