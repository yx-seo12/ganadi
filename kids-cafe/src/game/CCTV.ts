import * as THREE from 'three';
import type { Game } from './Game';
import { createGhostChild, HumanoidRig } from './Characters';

interface CamDef { pos: THREE.Vector3; look: THREE.Vector3; ghost: THREE.Vector3[] }

/**
 * Live security monitors in the basement. Each monitor renders the scene
 * from a remote room. A ghost child exists only on render layer 1, which
 * only these cameras can see.
 */
export class CCTVSystem {
  private cams: THREE.PerspectiveCamera[] = [];
  private targets: THREE.WebGLRenderTarget[] = [];
  private defs: CamDef[];
  private ghost: HumanoidRig;
  private idx = 0;
  private ghostCam = 0;
  private ghostStep = 0;
  private ghostTimer = 0;
  private time = 0;

  constructor(private g: Game) {
    this.defs = [
      { pos: new THREE.Vector3(8.5, 3.6, 21), look: new THREE.Vector3(-3, 0.6, 29), ghost: [new THREE.Vector3(-6, 0, 31), new THREE.Vector3(-3, 0, 28), new THREE.Vector3(1, 0, 25), new THREE.Vector3(5, 0, 22.5)] },
      { pos: new THREE.Vector3(14.5, 6.4, 18.5), look: new THREE.Vector3(-2, 0, 5), ghost: [new THREE.Vector3(-8, 0, -3), new THREE.Vector3(-2, 0.3, 5), new THREE.Vector3(5, 0, 12), new THREE.Vector3(11, 0, 16)] },
      { pos: new THREE.Vector3(-18.5, 7, -8), look: new THREE.Vector3(2, 0.5, -26), ghost: [new THREE.Vector3(8, 0, -33), new THREE.Vector3(2, 0, -26), new THREE.Vector3(-4, 1.6, -21), new THREE.Vector3(-14, 0, -12)] },
      { pos: new THREE.Vector3(-21, 4.1, -11), look: new THREE.Vector3(-31, 0.4, -27), ghost: [new THREE.Vector3(-34, 0, -33), new THREE.Vector3(-31, 0, -28), new THREE.Vector3(-28, 0, -21), new THREE.Vector3(-23.5, 0, -13)] },
    ];
    for (const d of this.defs) {
      const c = new THREE.PerspectiveCamera(70, 16 / 10, 0.1, 40);
      c.position.copy(d.pos);
      c.lookAt(d.look);
      c.layers.enable(1);
      this.cams.push(c);
      const rt = new THREE.WebGLRenderTarget(256, 160);
      rt.texture.colorSpace = THREE.SRGBColorSpace;
      this.targets.push(rt);
    }
    this.ghost = createGhostChild();
    this.ghost.root.traverse((o) => o.layers.set(1));
    this.ghost.root.visible = false;
    g.scene.add(this.ghost.root);
  }

  attachScreens(): void {
    this.g.props.cctvScreens.forEach((s, i) => {
      const m = s.material as THREE.MeshBasicMaterial;
      m.map = this.targets[i].texture;
      m.color.set(0xa8ffb8);
      m.needsUpdate = true;
    });
  }

  /** move the ghost one step closer to the camera on a random monitor */
  advanceGhost(): void {
    this.ghostStep++;
    if (this.ghostStep >= 4) { this.ghostStep = 0; this.ghostCam = (this.ghostCam + 1 + Math.floor(Math.random() * 3)) % 4; }
    const p = this.defs[this.ghostCam].ghost[this.ghostStep];
    this.ghost.root.position.copy(p);
    const c = this.defs[this.ghostCam].pos;
    this.ghost.root.rotation.y = Math.atan2(c.x - p.x, c.z - p.z);
    this.ghost.root.visible = true;
  }

  update(dt: number, renderer: THREE.WebGLRenderer): void {
    this.time += dt;
    const screens = this.g.props.cctvScreens;
    if (!screens.length) return;
    const near = this.g.currentArea === 5 && this.g.player.pos.distanceTo(screens[0].position) < 14;
    if (!near) return;
    this.ghostTimer -= dt;
    if (this.ghostTimer <= 0) {
      this.ghostTimer = 3 + Math.random() * 3;
      this.advanceGhost();
      if (this.ghostStep === 3) this.g.audio.play('static', screens[0].position, 0.5);
    }
    // render one camera per frame (round robin)
    const i = this.idx++ % this.cams.length;
    const scene = this.g.scene;
    const vis = this.g.areas.map((a) => a.group.visible);
    this.g.areas.forEach((a) => (a.group.visible = true));
    const hemi = this.g.hemi;
    const hi = hemi.intensity;
    hemi.intensity = 2.2;
    const fog = scene.fog;
    scene.fog = null;
    const flash = this.g.player.flashlight.intensity;
    this.g.player.flashlight.intensity = 0;
    const prevRT = renderer.getRenderTarget();
    const prevShadow = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.targets[i]);
    renderer.render(scene, this.cams[i]);
    renderer.setRenderTarget(prevRT);
    renderer.shadowMap.autoUpdate = prevShadow;
    this.g.player.flashlight.intensity = flash;
    scene.fog = fog;
    hemi.intensity = hi;
    this.g.areas.forEach((a, k) => (a.group.visible = vis[k]));
    // screen flicker
    for (const s of screens) {
      const m = s.material as THREE.MeshBasicMaterial;
      const f = 0.75 + Math.random() * 0.25;
      m.color.setRGB(0.66 * f, 1.0 * f, 0.72 * f);
    }
    this.ghost.animate(dt, { speed: 0, time: this.time });
  }
}
