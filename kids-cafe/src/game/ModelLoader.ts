import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Game } from './Game';

/**
 * Optional GLTF/GLB model support.
 * Drop license-compatible .glb files into public/models and list them in
 * public/models/manifest.json, e.g.
 *   { "models": [ { "slot": "player", "file": "player.glb", "scale": 1, "rotY": 0 } ] }
 * slots: player | monsterA | monsterB | prop:<name>
 * When nothing is listed (default) or loading fails, the procedural models are used.
 */
interface ModelEntry { slot: string; file: string; scale?: number; rotY?: number; y?: number; pos?: [number, number, number] }

export async function tryLoadModels(game: Game): Promise<void> {
  let list: ModelEntry[] = [];
  try {
    const res = await fetch('models/manifest.json', { cache: 'no-cache' });
    if (!res.ok) return;
    const json = await res.json() as { models?: ModelEntry[] };
    list = json.models ?? [];
  } catch { return; }
  if (!list.length) return;
  const loader = new GLTFLoader();
  for (const e of list) {
    try {
      const gltf = await loader.loadAsync('models/' + e.file);
      const obj = gltf.scene;
      obj.scale.setScalar(e.scale ?? 1);
      obj.rotation.y = e.rotY ?? 0;
      obj.position.y = e.y ?? 0;
      obj.traverse((c) => { if ((c as THREE.Mesh).isMesh) { (c as THREE.Mesh).castShadow = true; } });
      let host: THREE.Object3D | null = null;
      let hideRig: THREE.Object3D | null = null;
      if (e.slot === 'player') { host = game.player.model; hideRig = game.player.rig.root; }
      else if (e.slot === 'monsterA') { host = game.monsterA.root; hideRig = game.monsterA.rigA?.root ?? null; }
      else if (e.slot === 'monsterB') { host = game.monsterB.root; hideRig = game.monsterB.rigB?.root ?? null; }
      else if (e.slot.startsWith('prop:') && e.pos) { obj.position.set(...e.pos); game.scene.add(obj); continue; }
      if (!host) continue;
      // keep the procedural rig for the flashlight anchor but make its meshes invisible
      hideRig?.traverse((c) => { if ((c as THREE.Mesh).isMesh && c.name !== 'lens') c.visible = false; });
      host.add(obj);
      if (gltf.animations.length) {
        const mixer = new THREE.AnimationMixer(obj);
        const clip = gltf.animations.find((a) => /walk|run|idle/i.test(a.name)) ?? gltf.animations[0];
        mixer.clipAction(clip).play();
        game.mixers.push(mixer);
      }
    } catch (err) {
      console.warn('[models] fallback to procedural model for', e.slot, err);
    }
  }
}
