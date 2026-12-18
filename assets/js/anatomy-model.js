import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const MODEL_URLS = [
  'https://cdn.jsdelivr.net/npm/open-anatomy-3d@0.1.0/models/anatomy-male.glb',
  'https://raw.githubusercontent.com/MervinR07/open-anatomy-3d/main/packages/open-anatomy-3d/models/anatomy-male.glb'
];
const CATALOG_URL = '/assets/anatomy/catalog.json';
const SYSTEMS = ['skin', 'skeleton', 'muscles', 'organs', 'vessels', 'nerves'];
let modelPromise;

async function loadModel(loader) {
  let lastError;
  for (const url of MODEL_URLS) {
    try { return await loader.loadAsync(url); }
    catch (error) { lastError = error; console.warn('NIR8 anatomy source failed; trying backup.', url, error); }
  }
  throw lastError || new Error('Anatomy model could not be downloaded.');
}

export async function loadNIR8Anatomy({ scale = 1, y = 0 } = {}) {
  if (!modelPromise) {
    modelPromise = (async () => {
      const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
      const [gltf, catalogResponse] = await Promise.all([
        loadModel(loader),
        fetch(CATALOG_URL, { cache: 'force-cache' })
      ]);
      if (!catalogResponse.ok) throw new Error('Anatomy colour catalog unavailable: ' + catalogResponse.status);
      const catalog = await catalogResponse.json();
      const colorByKey = new Map(catalog.map((part) => [part.key, part.color]));
      const root = gltf.scene;
      root.name = 'NIR8RealisticAnatomy';
      const systems = {};
      for (const name of SYSTEMS) {
        const group = root.getObjectByName(name);
        if (group) systems[name] = group;
      }
      if (!Object.keys(systems).length) throw new Error('The anatomy model has no expected body-system groups.');

      const opacity = { skin: 0.045, skeleton: 0.84, muscles: 0.72, organs: 1, vessels: 0.98, nerves: 1 };
      root.traverse((obj) => {
        if (!obj.isMesh || !obj.material) return;
        const partColor = colorByKey.get(obj.name);
        let systemOwner = obj;
        while (systemOwner && !SYSTEMS.includes(systemOwner.name)) systemOwner = systemOwner.parent;
        const alpha = opacity[systemOwner?.name] ?? 1;
        const clone = (material) => {
          const m = material.clone();
          if (partColor && m.color) m.color.set(partColor);
          m.roughness = Math.max(m.roughness ?? 0.6, 0.48);
          m.metalness = 0;
          if (alpha < 1) {
            m.transparent = true;
            m.opacity = alpha;
            m.depthWrite = false;
          }
          m.needsUpdate = true;
          return m;
        };
        obj.material = Array.isArray(obj.material) ? obj.material.map(clone) : clone(obj.material);
        obj.castShadow = true;
        obj.receiveShadow = true;
      });
      return { root, systems, animations: gltf.animations };
    })().catch((error) => { modelPromise = null; throw error; });
  }
  const loaded = await modelPromise;
  const root = loaded.root.clone(true);
  root.name = 'NIR8RealisticAnatomy';
  root.scale.setScalar(scale);
  root.position.y = y;
  const systems = {};
  for (const name of SYSTEMS) {
    const group = root.getObjectByName(name);
    if (group) systems[name] = group;
  }
  return { root, systems, animations: loaded.animations };
}
