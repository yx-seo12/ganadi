import * as THREE from 'three';

export interface Interactable {
  id: string;
  pos: THREE.Vector3;
  radius: number;
  label: () => string;
  enabled: () => boolean;
  use: () => void;
  /** optional height tolerance (defaults 1.6) */
  yRange?: number;
}

/** Finds the best interactable in front of the player. */
export class InteractionSystem {
  items: Interactable[] = [];
  current: Interactable | null = null;
  private tmp = new THREE.Vector3();

  add(i: Interactable): void { this.items.push(i); }

  remove(id: string): void { this.items = this.items.filter((i) => i.id !== id); }

  update(playerPos: THREE.Vector3, facing: THREE.Vector3): Interactable | null {
    let best: Interactable | null = null;
    let bestScore = Infinity;
    for (const it of this.items) {
      if (!it.enabled()) continue;
      const dy = Math.abs(it.pos.y - (playerPos.y + 0.9));
      if (dy > (it.yRange ?? 1.6)) continue;
      this.tmp.set(it.pos.x - playerPos.x, 0, it.pos.z - playerPos.z);
      const d = this.tmp.length();
      if (d > it.radius) continue;
      const dot = d > 0.01 ? this.tmp.divideScalar(d).dot(facing) : 1;
      const score = d * (1.6 - dot * 0.6) + dy * 0.5;
      if (score < bestScore) { bestScore = score; best = it; }
    }
    this.current = best;
    return best;
  }
}
