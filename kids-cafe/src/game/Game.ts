import * as THREE from 'three';
import { CollisionWorld } from './Collision';
import { Physics } from './Physics';
import { NavGrid } from './Pathfinding';
import { ThirdPersonCamera } from './Camera';
import { Controls } from './Controls';
import { Player, type HideSpot } from './Player';
import { Monster, CONFIG_A, CONFIG_B, type PlayerSense } from './MonsterAI';
import { InteractionSystem } from './Interaction';
import { Inventory, ITEMS, RECORD_IDS } from './Inventory';
import { AudioManager, type LoopHandle } from './AudioManager';
import { SaveManager, type SaveData, type Settings } from './SaveManager';
import { GameState, QuestManager, STAGES } from './QuestManager';
import { BuildCtx, LightPool, type Area, type Door, type Pickup, type VLight } from './World';
import { HorrorDirector, emptyProps, type Props } from './Events';
import { CCTVSystem } from './CCTV';
import { setMaxAnisotropy } from './Textures';
import { tryLoadModels } from './ModelLoader';
import type { PlushKind } from './Characters';
import { buildEntrance } from '../scenes/Entrance';
import { buildBallPit } from '../scenes/BallPit';
import { buildJungleGym } from '../scenes/JungleGym';
import { buildPartyRoom } from '../scenes/PartyRoom';
import { buildBasement } from '../scenes/Basement';
import { HUD } from '../ui/HUD';
import { MainMenu, openHowTo } from '../ui/MainMenu';
import { openSettings } from '../ui/Settings';
import { openInventory } from '../ui/InventoryUI';
import { EndingScreen, type EndingKind } from '../ui/Ending';
import { openPuzzle, type PuzzleKind } from '../ui/Puzzles';
import { showDocument } from '../ui/Documents';
import { showCCTV } from '../ui/CCTVViewer';
import { playPrologue } from '../ui/Intro';
import { MobileControls, isTouchDevice } from '../ui/MobileControls';
import { h } from '../ui/dom';

type Mode = 'boot' | 'menu' | 'intro' | 'play' | 'paused' | 'ui' | 'cutscene' | 'ending';

interface Cutscene { t: number; update: (dt: number, c: Cutscene) => boolean; skip?: () => void }

const A_HOME = new THREE.Vector3(-8, 0, -33.5);
const A_PATROL = [[-16, -33], [-16, -9.5], [-4, -9.5], [15, -9.5], [16, -33], [4, -14], [0, -28.5], [-8, -33.5]];
const B_PIT_HOME = new THREE.Vector3(-2, 0, 5);
const B_PIT_PATROL = [[-2, 5], [-11, 15], [8, 16], [8, -3], [-10, -3], [2, 9]];
const B_PARTY_HOME = new THREE.Vector3(-29, 0, -19);
const B_PARTY_PATROL = [[-29, -19], [-35, -27], [-22, -32], [-22, -12], [-35, -20], [-29, -30]];

export class Game {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  collision = new CollisionWorld();
  physics = new Physics(this.collision);
  nav: NavGrid;
  cam: ThirdPersonCamera;
  controls: Controls;
  lights: LightPool;
  hemi: THREE.HemisphereLight;
  player: Player;
  monsterA: Monster;
  monsterB: Monster;
  interaction = new InteractionSystem();
  inventory = new Inventory();
  state = new GameState();
  quest: QuestManager;
  audio = new AudioManager();
  horror!: HorrorDirector;
  cctv!: CCTVSystem;
  settings: Settings;
  ui: HTMLElement;
  hud: HUD;
  menu: MainMenu;
  ending: EndingScreen;
  mobile: MobileControls;

  areas: Area[] = [];
  currentArea = 1;
  props: Props = emptyProps();
  syncers: (() => void)[] = [];
  hideSpots: HideSpot[] = [];
  slowZones: { box: THREE.Box3; mul: number; surface: string }[] = [];
  concealZones: { box: THREE.Box3; amount: number }[] = [];
  searchHints: THREE.Vector3[] = [];
  powerLights: VLight[] = [];
  introLights: VLight[] = [];
  doors = new Map<string, Door>();
  pickups: Pickup[] = [];
  dollOrder: PlushKind[] = ['cat', 'duck', 'rabbit', 'bear'];
  placeDolls: () => void = () => {};
  escapeTimer = 0;
  mixers: THREE.AnimationMixer[] = [];

  mode: Mode = 'boot';
  private prevMode: Mode = 'play';
  private time = 0;
  private clock = new THREE.Timer();
  private cutscene: Cutscene | null = null;
  fps = 60;
  private scareLight = new THREE.PointLight(0xffd9c0, 0, 4, 2);
  private riding: { curve: THREE.CatmullRomCurve3; t: number; dur: number } | null = null;
  private visited = new Set<number>();
  private menuAngle = 0;
  private skipBtn: HTMLElement | null = null;
  private introMusic: LoopHandle | null = null;
  private dangerOn = false;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.settings = SaveManager.loadSettings();
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.settings.quality !== 'low', powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    setMaxAnisotropy(Math.min(8, this.renderer.capabilities.getMaxAnisotropy()));
    this.ui = uiRoot;

    this.scene.background = new THREE.Color(0x020304);
    this.scene.fog = new THREE.FogExp2(0x030405, 0.055);
    this.hemi = new THREE.HemisphereLight(0x5a6a88, 0x1a1414, 0.55);
    this.scene.add(this.hemi);
    this.scene.add(this.scareLight);
    this.lights = new LightPool(this.scene, 6);

    this.cam = new ThirdPersonCamera(innerWidth / innerHeight, this.collision);
    this.controls = new Controls(canvas);
    this.nav = new NavGrid(this.collision, -42, -66, 22, 47);
    this.player = new Player(this.scene, this.physics);
    this.monsterA = new Monster(CONFIG_A, this.scene, this.nav, this.collision, this.audio);
    this.monsterB = new Monster(CONFIG_B, this.scene, this.nav, this.collision, this.audio);
    for (const m of [this.monsterA, this.monsterB]) {
      m.searchHints = this.searchHints;
      m.onStateChange = (mm, prev, next) => this.onMonsterState(mm, prev, next);
    }
    this.quest = new QuestManager(this);

    this.hud = new HUD(uiRoot, () => this.pause(), () => this.openInventory(), () => this.useBattery());
    this.menu = new MainMenu(uiRoot, {
      newGame: () => this.newGame(),
      continueGame: () => this.continueGame(),
      settings: () => openSettings(this.ui, this.settings, (s) => this.applySettings(s), () => {}),
      howTo: () => openHowTo(this.ui, () => {}),
    });
    this.ending = new EndingScreen(uiRoot);
    this.mobile = new MobileControls(uiRoot, this.controls);

    this.player.onStep = (pos, loud, landing) => this.onPlayerStep(pos, loud, landing);
    this.player.onFlashToggle = (on) => { this.audio.play('click', undefined, 0.6); if (!on && this.player.battery <= 0) this.hud.message('배터리가 다 됐다. 건전지가 필요하다. [R]'); };
    this.inventory.onChange = () => this.refreshQuickInv();

    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'play') this.pause(); });
    // resume audio on any user gesture (mobile browsers)
    const unlock = () => this.audio.init();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    this.applySettings(this.settings);
  }

  /* ================================================================ */
  /*  build                                                            */
  /* ================================================================ */

  async build(progress: (p: number, msg: string) => void): Promise<void> {
    const ctx = new BuildCtx(this, this.scene, this.collision, this.lights);
    const steps: [string, () => Area][] = [
      ['안내 데스크', () => buildEntrance(ctx)],
      ['볼풀장', () => buildBallPit(ctx)],
      ['정글짐', () => buildJungleGym(ctx)],
      ['파티룸', () => buildPartyRoom(ctx)],
      ['지하 창고', () => buildBasement(ctx)],
    ];
    for (let i = 0; i < steps.length; i++) {
      progress(i / (steps.length + 2), steps[i][0] + ' 만드는 중...');
      await new Promise((r) => setTimeout(r, 0));
      this.areas.push(steps[i][1]());
    }
    this.doors = ctx.doors;
    this.pickups = ctx.pickups;
    progress(0.8, '길 찾기 지도 계산 중...');
    await new Promise((r) => setTimeout(r, 0));
    this.nav.rebuild();
    this.horror = new HorrorDirector(this);
    this.cctv = new CCTVSystem(this);
    this.cctv.attachScreens();
    progress(0.9, '외부 모델 확인 중...');
    await tryLoadModels(this);
    progress(0.95, '셰이더 준비 중...');
    this.areas.forEach((a) => (a.group.visible = true));
    this.renderer.compile(this.scene, this.cam.camera);
    progress(1, '완료');
  }

  /* ================================================================ */
  /*  settings                                                         */
  /* ================================================================ */

  applySettings(s: Settings): void {
    this.settings = s;
    SaveManager.saveSettings(s);
    this.audio.setVolumes(s.master, s.sfx, s.music);
    this.cam.sensitivity = s.sensitivity;
    this.renderer.toneMappingExposure = 1.1 * s.brightness;
    const dpr = window.devicePixelRatio || 1;
    const pr = s.quality === 'low' ? Math.min(dpr, 1) * 0.8 : s.quality === 'medium' ? Math.min(dpr, 1.5) : Math.min(dpr, 2);
    this.renderer.setPixelRatio(pr);
    const shadows = s.quality !== 'low';
    if (this.renderer.shadowMap.enabled !== shadows) {
      this.renderer.shadowMap.enabled = shadows;
      this.scene.traverse((o) => { const m = (o as THREE.Mesh).material; if (m) (Array.isArray(m) ? m : [m]).forEach((x) => (x.needsUpdate = true)); });
    }
    this.player.flashlight.castShadow = shadows;
    const ms = s.quality === 'high' ? 2048 : 1024;
    if (this.player.flashlight.shadow.mapSize.x !== ms) {
      this.player.flashlight.shadow.mapSize.set(ms, ms);
      this.player.flashlight.shadow.map?.dispose();
      (this.player.flashlight.shadow as unknown as { map: null }).map = null;
    }
    const count = s.quality === 'low' ? 4 : s.quality === 'medium' ? 6 : 8;
    if (this.lights.real.length !== count) this.lights.setCount(count);
    this.resize();
  }

  resize(): void {
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.cam.camera.aspect = innerWidth / innerHeight;
    this.cam.camera.updateProjectionMatrix();
  }

  /* ================================================================ */
  /*  flow                                                             */
  /* ================================================================ */

  showMenu(): void {
    this.mode = 'menu';
    this.closeAllModals();
    this.hud.show(false);
    this.mobile.show(false);
    this.ending.hide();
    this.cutscene = null;
    this.riding = null;
    this.removeSkip();
    this.menu.show(true, SaveManager.hasSave(), SaveManager.endings());
    this.controls.enabled = false;
    this.player.model.visible = false;
    this.player.flashOn = false;
    this.player.flashlight.intensity = 0;
    this.monsterA.despawn();
    this.monsterB.despawn();
    this.horror?.reset();
    this.audio.setChase(false);
    this.audio.heartRate = 0;
    this.lights.areaPower.fill(1);
    for (const v of this.introLights) v.on = true;
    for (const v of this.powerLights) v.on = false;
    for (const v of this.props.alarmLights) v.on = false;
    if (this.props.exitLight) this.props.exitLight.on = false;
    // creepy rabbit standing in the pit for the menu backdrop
    this.monsterB.root.visible = true;
    this.monsterB.root.position.set(-1, 0, 4);
    this.monsterB.root.rotation.y = 0.5;
    this.audio.stopAmbience(0.5);
    if (this.audio.ctx) { this.audio.menuMusic(); this.audio.startAmbience('menu'); }
  }

  newGame(): void {
    this.audio.init();
    SaveManager.clear();
    this.menu.show(false);
    this.audio.stopMusic(1);
    this.applyState(null);
    this.mode = 'intro';
    this.hud.show(false);
    playPrologue(this.ui, (n) => this.audio.play(n)).then(() => this.startIntroCinematic());
  }

  continueGame(): void {
    const d = SaveManager.load();
    if (!d) return;
    this.audio.init();
    this.menu.show(false);
    this.audio.stopMusic(1);
    this.applyState(d);
    this.enterPlay();
    this.hud.message('마지막 체크포인트에서 계속합니다.');
  }

  private enterPlay(): void {
    this.mode = 'play';
    this.controls.enabled = true;
    this.controls.clearAll();
    this.hud.show(true);
    this.hud.setLetterbox(false);
    this.mobile.show(isTouchDevice());
    this.quest.refresh();
    this.audio.startAmbience(this.currentArea === 5 ? 'basement' : 'cafe');
    const a = this.areas[this.currentArea - 1];
    if (a) this.hud.showArea(a.name, a.en);
  }

  /** reset everything to a save (or fresh game when null) */
  applyState(d: SaveData | null): void {
    this.closeAllModals();
    this.state = new GameState();
    if (d) {
      this.state.stage = Math.min(d.stage, 10);
      d.flags.forEach((f) => this.state.flags.add(f));
      this.state.playTime = d.playTime;
      this.inventory.load(d.inventory);
    } else this.inventory.clear();
    const st = this.state;
    this.player.battery = d ? d.battery : 100;
    this.player.flashOn = true;
    this.player.hidden = null;
    this.player.frozen = false;
    this.player.crouching = false;
    this.player.stamina = 1;
    this.player.speedMul = 1;
    this.hud.setHidden(false);
    this.hud.setDanger(false);
    this.hud.fade(false);
    this.cam.override = null;
    this.cam.chase = false;
    this.riding = null;
    this.cutscene = null;
    this.escapeTimer = 0;
    this.horror.reset();
    this.audio.setChase(false);
    this.audio.heartRate = 0;
    this.introMusic?.stop(0.2);
    // pickups
    for (const p of this.pickups) {
      p.taken = st.has('took:' + p.id);
      p.obj.visible = !p.taken;
      p.sparkle.visible = !p.taken;
    }
    for (const door of this.doors.values()) door.setOpen(false, true);
    this.lights.areaPower.fill(1);
    for (const v of this.introLights) v.on = st.stage > 0 || st.has('intro_done') || d !== null;
    for (const v of this.powerLights) v.on = st.has('power');
    for (const v of this.props.alarmLights) v.on = false;
    if (this.props.exitLight) this.props.exitLight.on = false;
    if (this.props.monsterALight) this.props.monsterALight.on = false;
    if (this.props.giantLid) { this.props.giantLid.position.set(-36.3, 2.12, -12.2); this.props.giantLid.rotation.set(0, 0, 0); }
    for (const b of this.props.balloons) b.visible = true;
    this.props.pitBump = null;
    for (const s of this.syncers) s();
    // monsters
    this.monsterA.despawn();
    this.monsterB.despawn();
    if (st.has('b_awake')) {
      if (st.has('b_party')) this.monsterB.spawn(B_PARTY_HOME, B_PARTY_HOME, this.pts(B_PARTY_PATROL, 0), 'PATROL');
      else this.monsterB.spawn(B_PIT_HOME, B_PIT_HOME, this.pts(B_PIT_PATROL, 0), 'PATROL');
    }
    if (st.stage >= 4 && st.has('a_seen')) this.monsterA.spawn(A_HOME, A_HOME, this.pts(A_PATROL, 0), 'PATROL');
    // player
    const sp = STAGES[Math.min(st.stage, 10)].spawn;
    this.player.teleport(sp[0], sp[1], sp[2], sp[3]);
    this.player.model.visible = true;
    this.cam.yaw = sp[3] + Math.PI;
    this.cam.pitch = 0.25;
    this.cam.snap();
    this.visited = new Set([...this.state.flags].filter((f) => f.startsWith('visit:')).map((f) => +f.slice(6)));
    this.currentArea = this.areaAt(this.player.pos) || STAGES[st.stage].area;
    this.visited.add(this.currentArea);
    this.updateAreaVisibility();
    this.refreshQuickInv();
  }

  private pts(list: number[][], y: number): THREE.Vector3[] {
    return list.map(([x, z]) => {
      const n = this.nav.nearestWalkable(x, z, 8, y);
      return n ? this.nav.cellCenter(n[0], n[1]) : new THREE.Vector3(x, y, z);
    });
  }

  save(): void {
    if (this.state.stage >= 11) return;
    SaveManager.save({
      version: 1,
      stage: this.state.stage,
      flags: [...this.state.flags],
      inventory: this.inventory.serialize(),
      battery: this.player.battery,
      playTime: this.state.playTime,
      savedAt: Date.now(),
    });
  }

  pause(): void {
    if (this.mode !== 'play') return;
    this.mode = 'paused';
    this.controls.enabled = false;
    this.mobile.show(false);
    const layer = h('div', { class: 'layer pause', id: 'pause-layer' },
      h('h1', {}, 'PAUSE'),
      h('button', { class: 'btn primary', onclick: () => this.resume() }, '계속하기'),
      h('button', { class: 'btn', onclick: () => openSettings(this.ui, this.settings, (s) => this.applySettings(s), () => {}) }, '설정'),
      h('button', { class: 'btn', onclick: () => openHowTo(this.ui, () => {}) }, '조작법'),
      h('button', { class: 'btn', onclick: () => { layer.remove(); this.save(); this.showMenu(); } }, '메인 화면으로'),
      h('div', { style: 'font-size:12px;color:#8a979c;margin-top:8px' }, '진행 상황은 목표 달성과 아이템 획득 시 자동 저장됩니다.'),
    );
    this.ui.append(layer);
  }

  resume(): void {
    document.getElementById('pause-layer')?.remove();
    if (this.mode !== 'paused') return;
    this.mode = 'play';
    this.controls.enabled = true;
    this.controls.clearAll();
    this.mobile.show(isTouchDevice());
  }

  /** enter a modal UI state; returns a function that restores play */
  private enterUI(): () => void {
    const prev = this.mode === 'ui' ? this.prevMode : this.mode;
    this.prevMode = prev;
    this.mode = 'ui';
    this.controls.enabled = false;
    this.controls.clearAll();
    this.mobile.show(false);
    this.hud.setPrompt(null);
    return () => {
      if (this.mode !== 'ui') return;
      if (this.ui.querySelector('.modal-wrap')) return; // another modal still open
      this.mode = prev === 'ui' ? 'play' : prev;
      if (this.mode === 'play') { this.controls.enabled = true; this.mobile.show(isTouchDevice()); }
      this.controls.clearAll();
    };
  }

  private closeAllModals(): void {
    this.ui.querySelectorAll('.modal-wrap, #pause-layer, .story, .skip').forEach((e) => e.remove());
  }
  private closeTopModal(): boolean {
    const wraps = this.ui.querySelectorAll('.modal-wrap');
    const top = wraps[wraps.length - 1] as HTMLElement | undefined;
    if (!top) return false;
    const x = top.querySelector('.close-x') as HTMLElement | null;
    if (x) x.click(); else top.remove();
    return true;
  }

  /* ================================================================ */
  /*  API used by scenes                                               */
  /* ================================================================ */

  giveItem(id: string, n = 1): void {
    const d = ITEMS[id];
    this.inventory.add(id, n);
    this.state.set('got:' + id);
    this.audio.play('pickup');
    this.hud.itemToast(d?.icon ?? '❔', (d?.name ?? id) + (n > 1 ? ` ×${n}` : ''));
    if (d?.kind === 'record') {
      const found = RECORD_IDS.filter((r) => this.state.has('got:' + r)).length;
      this.hud.message(`숨겨진 기록 ${found} / ${RECORD_IDS.length}`);
    }
    if (id === 'battery' && this.player.battery < 25) this.hud.message('[R] 키로 건전지를 교체할 수 있다.');
    this.quest.refresh();
    if (this.state.stage < 11) this.save();
  }

  partsCount(): number {
    if (this.state.has('power')) return 3;
    return ['part_fuse', 'part_coil', 'part_cable'].filter((p) => this.inventory.has(p)).length;
  }

  onPartTaken(): void {
    this.story('b_emerge');
    if (this.partsCount() >= 3) this.quest.advance(3);
    else this.quest.refresh();
  }

  useGenerator(): void {
    if (this.state.has('power')) { this.hud.message('발전기가 낮게 웅웅거린다.'); return; }
    const n = this.partsCount();
    if (n < 3) { this.audio.play('error'); this.hud.message(`발전기 부품이 부족하다. (${n}/3) 퓨즈, 점화 코일, 전선 뭉치가 필요하다.`); return; }
    this.openPuzzle('circuit', () => this.story('power_on'));
  }

  useBattery(): void {
    if (!this.inventory.has('battery')) { this.hud.message('여분의 건전지가 없다.'); return; }
    if (this.player.battery > 95) { this.hud.message('배터리가 이미 가득 차 있다.'); return; }
    this.inventory.remove('battery');
    this.player.battery = Math.min(100, this.player.battery + 60);
    this.audio.play('click');
    this.audio.play('pickup', undefined, 0.5);
    this.hud.message('건전지를 교체했다. (+60%)');
    if (!this.player.flashOn) this.player.toggleFlash(true);
  }

  readDoc(id: string): void {
    const d = ITEMS[id];
    if (!d?.text) return;
    const done = this.enterUI();
    this.audio.play('paper');
    showDocument(this.ui, d.name, d.text, d.kind === 'record' && id.startsWith('photo') ? id : null, done);
  }

  showText(title: string, text: string): void {
    const done = this.enterUI();
    this.audio.play('paper');
    showDocument(this.ui, title, text, null, done);
  }

  openPuzzle(kind: PuzzleKind, onSolve: () => void): void {
    const done = this.enterUI();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    void notes;
    openPuzzle(this.ui, kind, {
      sfx: (n) => this.audio.play(n),
      tone: () => this.audio.play('beep'),
      light: (i, on) => { const m = this.props.colorButtons[i]; if (m) m.emissiveIntensity = on ? 2.2 : 0.15; },
      dollOrder: this.dollOrder,
      onDollOrder: (o) => { this.dollOrder = o; this.placeDolls(); },
    }, () => { done(); onSolve(); }, done);
  }

  openInventory(): void {
    if (this.mode !== 'play') return;
    const done = this.enterUI();
    openInventory(this.ui, this.inventory, this.state.flags, { read: (id) => { done(); this.readDoc(id); }, useBattery: () => this.useBattery() }, done);
  }

  openCCTV(): void {
    const done = this.enterUI();
    showCCTV(this.ui, () => {
      done();
      if (!this.state.has('seen:cctv')) {
        this.state.set('seen:cctv');
        this.giveItem('memo_cctv');
        this.quest.advance(10);
        setTimeout(() => {
          if (this.mode !== 'play') return;
          this.horror.lightsOff(5, 3);
          this.audio.play('giggle', this.player.pos.clone().add(new THREE.Vector3(0, 1, 2)), 1);
          this.hud.subtitle('???: 언니... 찾았다.', 3);
        }, 900);
      }
    }, (n) => this.audio.play(n));
  }

  hide(spot: HideSpot): void {
    // seen while hiding -> caught
    for (const m of [this.monsterA, this.monsterB]) {
      if (m.active && m.state === 'CHASE' && m.canSeePlayer && m.pos.distanceTo(this.player.pos) < 4.5) {
        this.hud.message('들켰다! 괴물이 보는 앞에서 숨었다...');
        this.caught(m);
        return;
      }
    }
    this.player.hidden = spot;
    this.player.crouching = false;
    this.cam.override = { pos: spot.view.clone(), look: spot.look.clone() };
    this.hud.setHidden(true);
    this.audio.play('creak', spot.view, 0.6);
  }

  private unhide(): void {
    const s = this.player.hidden;
    if (!s) return;
    this.player.hidden = null;
    this.player.teleport(s.exit.x, s.exit.y, s.exit.z);
    this.cam.override = null;
    this.cam.snap();
    this.hud.setHidden(false);
    this.audio.play('creak', s.view, 0.6);
  }

  ride(points: THREE.Vector3[], dur: number): void {
    if (this.riding) return;
    this.riding = { curve: new THREE.CatmullRomCurve3(points), t: 0, dur };
    this.player.frozen = true;
    this.audio.play('slide', points[0], 1);
  }

  noise(pos: THREE.Vector3, radius: number): void {
    this.monsterA.hear(pos, radius);
    this.monsterB.hear(pos, radius);
  }

  monstersChasing(): boolean {
    return (this.monsterA.active && this.monsterA.state === 'CHASE') || (this.monsterB.active && this.monsterB.state === 'CHASE');
  }

  canScare(): boolean {
    return this.mode === 'play' && !this.player.hidden && !this.riding && !this.monstersChasing() && this.state.stage >= 1 && this.state.stage < 11;
  }

  checkPartyDone(): void {
    this.quest.refresh();
    if (this.state.stage === 6 && this.inventory.has('photo_1') && this.state.has('got:diary_4') && this.state.has('solved:dolls')) this.quest.advance(7);
  }

  /* ================================================================ */
  /*  story events                                                     */
  /* ================================================================ */

  story(name: string): void {
    const st = this.state;
    const P = this.player.pos;
    switch (name) {
      case 'b_emerge': {
        if (st.has('b_awake')) return;
        st.set('b_awake');
        const at = new THREE.Vector3(-2, 0, 5);
        this.props.pitBump = { x: at.x, z: at.z, t: 2.0 };
        this.audio.play('rustle', at, 1.4);
        setTimeout(() => {
          this.monsterB.spawn(at, B_PIT_HOME, this.pts(B_PIT_PATROL, 0), 'IDLE', true);
          this.monsterB.lastKnown.copy(this.player.pos);
          this.audio.play('sting', undefined, 0.8);
          this.audio.play('giggle', at.clone().setY(2), 1.2);
          this.cam.shake(0.6);
          this.hud.subtitle('볼풀 속에서 무언가가 솟아올랐다! — 소리를 내지 마라.', 4);
          setTimeout(() => { if (this.monsterB.active && this.monsterB.state === 'IDLE') this.monsterB.setState('INVESTIGATE'); }, 2500);
        }, 900);
        break;
      }
      case 'power_on': {
        st.set('power');
        this.inventory.remove('part_fuse'); this.inventory.remove('part_coil'); this.inventory.remove('part_cable');
        this.audio.play('generator', new THREE.Vector3(14, 1, 6), 1.4);
        this.powerLights.forEach((v, i) => setTimeout(() => { v.on = true; v.blackout = 0.3; this.audio.play('breaker', v.pos, 0.7); }, 1200 + i * 450));
        setTimeout(() => {
          const sh = this.doors.get('shutter');
          sh?.setOpen(true);
          this.audio.play('shutter', new THREE.Vector3(0, 1.5, -6), 1);
          this.noise(new THREE.Vector3(0, 0, -6), 12);
        }, 3200);
        setTimeout(() => { this.audio.play('giggle', P.clone().add(new THREE.Vector3(0, 1.5, -3)), 1); this.hud.subtitle('???: 찾았다~', 2.5); }, 4600);
        for (const s of this.syncers) s();
        this.quest.advance(4);
        break;
      }
      case 'enter_jungle': {
        if (st.has('a_seen')) return;
        st.set('a_seen');
        const L = this.props.monsterALight;
        if (L) L.on = true;
        const at = new THREE.Vector3(0, 0, -34);
        this.monsterA.spawn(at, A_HOME, this.pts(A_PATROL, 0), 'IDLE', true);
        this.monsterA.forcedChase = 0;
        this.audio.play('sting', undefined, 0.9);
        this.hud.subtitle('저 멀리... 누군가 서 있다.', 3.5);
        this.cam.shake(0.3);
        setTimeout(() => {
          if (L) { L.blackout = 0.5; }
          this.horror.lightsOff(3, 1.6);
          setTimeout(() => {
            if (L) L.on = false;
            if (this.monsterA.active && this.monsterA.state !== 'CHASE') this.monsterA.warp(A_HOME, A_HOME, this.pts(A_PATROL, 0));
            this.audio.play('mstep_a', at, 0.6);
          }, 700);
        }, 3600);
        this.save();
        break;
      }
      case 'card_taken': {
        this.quest.advance(5);
        if (!this.monsterA.active) this.monsterA.spawn(A_HOME, A_HOME, this.pts(A_PATROL, 0), 'PATROL');
        const from = this.pts([[0, -9]], 0)[0];
        this.monsterA.warp(from, A_HOME, this.pts(A_PATROL, 0));
        this.horror.lightsOff(3, 1.2);
        setTimeout(() => {
          this.monsterA.startChase(10);
          this.cam.shake(0.7);
          this.hud.subtitle('키다리가 너를 봤다 — 도망쳐! (튜브 미끄럼틀로 빠르게 내려갈 수 있다)', 4.5);
        }, 1300);
        break;
      }
      case 'enter_party': {
        if (st.has('party_seen')) return;
        st.set('party_seen');
        this.hud.subtitle('생일 파티가... 아직 끝나지 않은 것 같다.', 3.5);
        this.introMusic = this.audio.musicBox(new THREE.Vector3(-29, 1.2, -25), { tempo: 64, detune: -60, loop: false, vol: 0.6, wrong: 0.15 });
        break;
      }
      case 'photo_taken': {
        if (st.has('b_party')) return;
        st.set('b_party');
        if (!st.has('b_awake')) st.set('b_awake');
        const lid = this.props.giantLid;
        const at = this.pts([[-33.5, -12.2]], 0)[0];
        this.audio.play('thud', new THREE.Vector3(-36.3, 1, -12.2), 1.2);
        setTimeout(() => {
          if (lid) {
            let k = 0;
            this.horror.add((dt) => { k += dt * 2; lid.position.y = 2.12 + Math.sin(Math.min(1, k) * Math.PI) * 1.5; lid.position.x = -36.3 - k * 1.6; lid.rotation.z = k * 1.4; if (k >= 1) { lid.position.set(-38.5 + 1.0, 0.15, -12.2); return false; } return true; });
          }
          this.monsterB.despawn();
          this.monsterB.spawn(at, B_PARTY_HOME, this.pts(B_PARTY_PATROL, 0), 'IDLE', true);
          this.monsterB.lastKnown.copy(this.player.pos);
          this.audio.play('sting', undefined, 0.9);
          this.audio.play('giggle', at.clone().setY(2), 1.3);
          this.cam.shake(0.7);
          this.hud.subtitle('선물 상자가 열렸다... 토토가 따라왔다!', 3.5);
          setTimeout(() => { if (this.monsterB.active && this.monsterB.state === 'IDLE') this.monsterB.setState('INVESTIGATE'); }, 2200);
        }, 1200);
        break;
      }
      case 'enter_basement': {
        if (st.has('basement_seen')) return;
        st.set('basement_seen');
        this.quest.advance(9);
        this.hud.subtitle('지하 창고... 구석에서 CCTV 모니터 불빛이 깜빡인다.', 4);
        this.audio.startAmbience('basement');
        break;
      }
      case 'final_power': {
        if (st.stage >= 11) return;
        this.quest.advance(11);
        this.escapeTimer = 80;
        this.audio.play('generator', P, 1.2);
        this.audio.play('alarm', P, 0.9);
        for (const v of this.props.alarmLights) v.on = true;
        this.cam.shake(0.6);
        this.hud.subtitle('경보가 울린다! 동쪽 비상구가 열린다 — 도망쳐!', 4);
        setTimeout(() => {
          this.doors.get('gate')?.setOpen(true);
          this.audio.play('shutter', new THREE.Vector3(-10, -3, -54), 1.2);
          if (this.props.exitLight) this.props.exitLight.on = true;
        }, 2500);
        setTimeout(() => {
          if (this.state.stage < 11) return;
          this.monsterA.despawn();
          this.monsterA.spawn(this.pts([[-29.5, -34.5]], 0)[0], new THREE.Vector3(-29.5, -4, -46), this.pts([[-29.5, -46], [-20, -51.5], [-14, -46]], -4), 'IDLE', true);
          this.monsterA.startChase(12);
          this.monsterB.despawn();
          this.monsterB.spawn(new THREE.Vector3(-19.4, -4, -57.6), new THREE.Vector3(-19.4, -4, -57.6), this.pts([[-19, -57], [-14, -51.5], [-28, -51.5]], -4), 'IDLE', true);
          this.monsterB.lastKnown.copy(this.player.pos);
          setTimeout(() => { if (this.monsterB.active) this.monsterB.setState('INVESTIGATE'); }, 1800);
          this.audio.play('roar', new THREE.Vector3(-29.5, 0, -36), 1.3);
        }, 3500);
        break;
      }
    }
  }

  private onMonsterState(m: Monster, prev: string, next: string): void {
    void m;
    if (next === 'CHASE' && prev !== 'CHASE' && this.mode === 'play') this.hud.flash('rgba(120,0,0,0.6)');
  }

  /* ================================================================ */
  /*  intro cinematic                                                  */
  /* ================================================================ */

  private startIntroCinematic(): void {
    this.mode = 'cutscene';
    this.hud.show(true);
    this.hud.setLetterbox(true);
    this.hud.setObjective('');
    this.controls.enabled = false;
    const front = this.doors.get('front');
    front?.setOpen(true, true);
    this.player.teleport(0, 0, 40, Math.PI);
    this.player.frozen = true;
    this.player.flashOn = true;
    for (const v of this.introLights) v.on = false;
    this.cam.override = { pos: new THREE.Vector3(3.5, 1.7, 45), look: new THREE.Vector3(0, 1.8, 34) };
    this.cam.camera.position.set(3.5, 1.7, 45);
    this.currentArea = 1;
    this.updateAreaVisibility();
    this.audio.startAmbience('cafe');
    this.audio.play('whisper', new THREE.Vector3(0, 2, 34), 0.3);
    const marks = new Set<string>();
    const once = (k: string, t: number, now: number, f: () => void) => { if (now >= t && !marks.has(k)) { marks.add(k); f(); } };
    const finish = () => {
      this.removeSkip();
      front?.setOpen(false, true);
      for (const v of this.introLights) v.on = true;
      this.player.teleport(0, 0, 30.5, Math.PI);
      this.player.frozen = false;
      this.cam.override = null;
      this.cam.yaw = 0; this.cam.pitch = 0.25; this.cam.snap();
      this.state.set('intro_done');
      this.cutscene = null;
      this.enterPlay();
      this.quest.advance(0);
      this.hud.setObjective(this.quest.objective(), true);
      this.save();
    };
    this.cutscene = {
      t: 0,
      skip: finish,
      update: (dt, c) => {
        const t = c.t;
        const p = this.player;
        if (t < 4.6) {
          const z = 40 - Math.min(1, t / 4.6) * 9.5;
          p.body.pos.set(0, 0, z);
          p.model.position.copy(p.body.pos);
          p.rig.animate(dt, { speed: 2.0, time: this.time, aim: true });
          const cz = Math.max(z + 3.4, 33);
          this.cam.override!.pos.set(0.9, 1.9, t < 1.5 ? 45 - t : cz);
          this.cam.override!.look.set(0, 1.4, z - 3);
        }
        once('enter', 2.4, t, () => this.audio.play('step_hard', new THREE.Vector3(0, 0, 34), 0.5));
        once('slam', 4.8, t, () => {
          front?.setOpen(false, true);
          this.audio.play('slam', new THREE.Vector3(0, 1.4, 34), 1.4);
          this.cam.shake(0.8);
          this.hud.flash('#000');
          this.hud.subtitle('쾅—! ...문이 저절로 닫혔다. 잠겼다!', 3);
        });
        if (t >= 4.8 && t < 6.2) {
          // turn around towards the door
          const k = Math.min(1, (t - 4.8) / 0.6);
          p.model.rotation.y = Math.PI + k * Math.PI;
          p.rig.animate(dt, { speed: 0, time: this.time, aim: true });
          this.cam.override!.pos.set(-1.5, 1.8, 27.5);
          this.cam.override!.look.set(0, 1.3, 33.5);
        }
        once('l1', 6.4, t, () => { this.introLights[0].on = true; this.introLights[0].blackout = 0.2; this.audio.play('breaker', this.introLights[0].pos, 1); });
        once('l2', 7.2, t, () => { this.introLights[1].on = true; this.introLights[1].blackout = 0.2; this.audio.play('breaker', this.introLights[1].pos, 1); });
        once('l3', 8.0, t, () => { this.introLights[2].on = true; this.introLights[2].blackout = 0.2; this.audio.play('breaker', this.introLights[2].pos, 1); });
        if (t >= 6.2 && t < 11.5) {
          const k = Math.min(1, (t - 6.2) / 1.5);
          p.model.rotation.y = Math.PI * 2 - k * Math.PI;
          p.rig.animate(dt, { speed: 0, time: this.time, aim: true });
          this.cam.override!.pos.set(2.5, 2.6, 33);
          this.cam.override!.look.set(-1, 1.2, 24);
        }
        once('rhyme', 8.6, t, () => {
          this.introMusic = this.audio.musicBox(new THREE.Vector3(5.5, 1.3, 21), { tempo: 70, detune: -25, loop: false, vol: 0.6 });
          this.hud.subtitle('아무도 없는데... 동요가 흘러나온다.', 3.5);
          this.horror.car();
        });
        once('think', 12.0, t, () => this.hud.subtitle('하린아... 여기 있는 거야? 볼풀장 쪽 문부터 열어 봐야겠어.', 4));
        if (t > 14.5) { finish(); return false; }
        return true;
      },
    };
    this.addSkip(() => this.cutscene?.skip?.());
  }

  private addSkip(f: () => void): void {
    this.removeSkip();
    this.skipBtn = h('button', { class: 'btn small skip', onclick: f }, 'SKIP ▶▶');
    this.ui.append(this.skipBtn);
  }
  private removeSkip(): void { this.skipBtn?.remove(); this.skipBtn = null; }

  /* ================================================================ */
  /*  caught / endings                                                 */
  /* ================================================================ */

  caught(m: Monster): void {
    if (this.mode !== 'play' && this.mode !== 'ui') return;
    this.closeAllModals();
    this.mode = 'cutscene';
    this.controls.enabled = false;
    this.mobile.show(false);
    this.player.frozen = true;
    this.audio.setChase(false);
    this.audio.play('scare', undefined, 1.2);
    this.hud.setHidden(false);
    this.hud.flash('#fff');
    const head = m.headPos();
    const dir = new THREE.Vector3(this.player.pos.x - m.pos.x, 0, this.player.pos.z - m.pos.z);
    if (dir.lengthSq() < 1e-4) dir.set(Math.sin(m.yaw), 0, Math.cos(m.yaw));
    dir.normalize();
    m.yaw = Math.atan2(dir.x, dir.z);
    m.root.rotation.y = m.yaw;
    this.cam.override = { pos: head.clone().addScaledVector(dir, 1.7).setY(head.y - 0.05), look: head.clone().addScaledVector(dir, 0.35).setY(head.y - 0.15) };
    this.cam.camera.position.copy(this.cam.override.pos);
    this.cam.camera.lookAt(this.cam.override.look);
    this.player.model.visible = false;
    this.cam.shake(1);
    // light the face so the scare reads even in a blackout
    const faceLight = this.scareLight;
    faceLight.position.copy(head).addScaledVector(dir, 1.1).setY(head.y - 0.3);

    let t = 0;
    this.cutscene = {
      t: 0,
      update: (dt) => {
        t += dt;
        // face toward camera
        const want = Math.atan2(this.cam.camera.position.x - m.pos.x, this.cam.camera.position.z - m.pos.z);
        m.root.rotation.y = want;
        m.rigA?.animate(dt, { speed: 0, time: this.time, jerky: true, reach: 1.2 });
        m.rigB?.animate(dt, 0, this.time, true);
        if (t > 1.6) this.hud.fade(true);
        faceLight.intensity = 6 * (0.6 + 0.4 * Math.sin(t * 40));
        if (t > 2.8) { faceLight.intensity = 0; this.cutscene = null; this.showEnding('bad'); return false; }
        return true;
      },
    };
  }

  showEnding(kind: EndingKind): void {
    this.mode = 'ending';
    this.removeSkip();
    this.controls.enabled = false;
    this.mobile.show(false);
    this.hud.show(false);
    this.hud.fade(false);
    this.cam.override = null;
    this.audio.setChase(false);
    this.audio.heartRate = 0;
    this.audio.stopAmbience(1);
    this.introMusic?.stop(0.3);
    this.audio.endingMusic(kind);
    this.monsterA.despawn();
    this.monsterB.despawn();
    SaveManager.addEnding(kind);
    const found = RECORD_IDS.filter((r) => this.state.has('got:' + r)).length;
    const mins = Math.floor(this.state.playTime / 60), secs = Math.floor(this.state.playTime % 60);
    const stats = `플레이 시간 ${mins}분 ${secs}초 · 숨겨진 기록 ${found}/${RECORD_IDS.length}` + (kind === 'normal' ? ' · 모든 기록을 찾으면 진실에 다가갈 수 있다…' : '');
    if (kind !== 'bad') SaveManager.clear();
    const canRetry = kind === 'bad' && SaveManager.hasSave();
    this.ending.show(kind, stats, () => { this.audio.stopMusic(1); this.showMenu(); }, canRetry ? () => { this.audio.stopMusic(0.5); this.continueGame(); } : undefined);
  }

  /* ================================================================ */
  /*  frame loop                                                       */
  /* ================================================================ */

  start(): void {
    const loop = () => {
      requestAnimationFrame(loop);
      this.clock.update();
      const dt = Math.min(0.05, this.clock.getDelta());
      this.fps = this.fps * 0.95 + (dt > 0 ? 1 / dt : 60) * 0.05;
      this.tick(dt);
    };
    loop();
  }

  areaAt(p: THREE.Vector3): number {
    for (const a of this.areas) for (const z of a.zones) if (z.containsPoint(p)) return a.id;
    return 0;
  }

  updateAreaVisibility(): void {
    const cur = this.areas.find((a) => a.id === this.currentArea);
    for (const a of this.areas) a.group.visible = !cur || a.id === cur.id || cur.neighbors.includes(a.id);
  }

  private onPlayerStep(pos: THREE.Vector3, loud: number, landing: boolean): void {
    let surface: 'step_soft' | 'step_hard' | 'step_balls' | 'step_metal' = 'step_soft';
    if (this.slowZones.some((z) => z.box.containsPoint(pos))) surface = 'step_balls';
    else if (this.currentArea === 5 || this.currentArea === 1) surface = 'step_hard';
    else if (this.currentArea === 3 && pos.y > 0.5) surface = 'step_metal';
    if (landing) this.audio.play('land', pos, 0.8);
    this.audio.play(surface, pos, this.player.crouching ? 0.35 : this.player.running ? 1 : 0.7);
    const radius = surface === 'step_balls' ? loud * 1.4 : surface === 'step_metal' ? loud * 1.3 : loud;
    if (radius > 1) this.noise(pos, radius);
  }

  private refreshQuickInv(): void {
    const list: { icon: string; count: number }[] = [];
    for (const [id, n] of this.inventory.items) if (ITEMS[id] && ITEMS[id].kind !== 'record' && ITEMS[id].kind !== 'memo') list.push({ icon: ITEMS[id].icon, count: n });
    this.hud.setQuickInv(list);
  }

  private tick(dt: number): void {
    this.time += dt;
    const t = this.time;
    // global input that works in several modes
    if (this.controls.consume('pause')) {
      if (this.mode === 'play') this.pause();
      else if (this.mode === 'paused') { if (!this.closeTopModal()) this.resume(); }
      else if (this.mode === 'ui') this.closeTopModal();
      else if (this.mode === 'cutscene' && this.cutscene?.skip) this.cutscene.skip();
      else if (this.mode === 'menu') this.closeTopModal();
    }
    if (this.controls.consume('inventory')) {
      if (this.mode === 'play') this.openInventory();
      else if (this.mode === 'ui') this.closeTopModal();
    }

    if (this.mode === 'menu' || this.mode === 'boot') this.tickMenu(dt, t);
    else if (this.mode === 'play' || this.mode === 'cutscene' || this.mode === 'intro') this.tickWorld(dt, t);
    else if (this.mode === 'ui' || this.mode === 'paused') {
      // frozen world, still render
      this.lights.update(this.player.pos, 0, t);
    }
    this.hud.update(dt);
    if (this.mode !== 'boot') this.renderer.render(this.scene, this.cam.camera);
  }

  private tickMenu(dt: number, t: number): void {
    this.menuAngle += dt * 0.05;
    const c = this.cam.camera;
    const center = new THREE.Vector3(-2, 1.2, 6);
    c.position.set(center.x + Math.sin(this.menuAngle) * 11, 4.2 + Math.sin(t * 0.2) * 0.6, center.z + Math.cos(this.menuAngle) * 11);
    c.lookAt(center);
    this.currentArea = 2;
    this.updateAreaVisibility();
    this.lights.update(c.position, dt, t);
    if (this.monsterB.rigB && this.monsterB.root.visible) {
      this.monsterB.rigB.animate(dt, 0, t, false);
      this.monsterB.root.rotation.y = Math.atan2(c.position.x - this.monsterB.root.position.x, c.position.z - this.monsterB.root.position.z);
    }
    for (const a of this.areas) a.update?.(dt, t);
    this.audio.updateListener(c);
  }

  private tickWorld(dt: number, t: number): void {
    const p = this.player;
    const playing = this.mode === 'play';
    if (playing) this.state.playTime += dt;

    if (this.cutscene) {
      this.cutscene.t += dt;
      this.cutscene.update(dt, this.cutscene);
    }

    if (playing) {
      if (this.controls.consume('flashlight')) p.toggleFlash();
      if (this.controls.consume('battery')) this.useBattery();
      if (this.controls.consume('interact')) {
        if (p.hidden) this.unhide();
        else if (!this.riding && this.interaction.current) this.interaction.current.use();
      }
      const look = this.controls.takeLook();
      if (look.dx || look.dy) this.cam.addLook(look.dx, look.dy);
      const z = this.controls.takeZoom();
      if (z) this.cam.addZoom(z);
    }

    // ride (slides)
    if (this.riding) {
      const r = this.riding;
      r.t += dt / r.dur;
      const k = Math.min(1, r.t);
      const pt = r.curve.getPoint(k * k * 0.3 + k * 0.7);
      p.body.pos.copy(pt);
      p.model.position.copy(pt);
      const tan = r.curve.getTangent(Math.min(0.99, k));
      p.model.rotation.y = Math.atan2(tan.x, tan.z);
      p.rig.animate(dt, { speed: 0, time: t, crouch: 0.6, aim: p.flashOn });
      if (k >= 1) {
        this.riding = null;
        p.frozen = false;
        p.body.vel.set(0, 0, 0);
        this.audio.play('land', p.pos, 0.6);
        this.noise(p.pos, 6);
      }
    }

    // player
    let slow = 1;
    for (const z of this.slowZones) if (z.box.containsPoint(p.pos)) slow = Math.min(slow, z.mul);
    if (!this.cutscene && !this.riding) p.update(dt, this.controls, this.cam, slow);
    for (const mx of this.mixers) mx.update(dt);

    // area tracking
    const a = this.areaAt(p.pos);
    if (a && a !== this.currentArea) {
      this.currentArea = a;
      this.updateAreaVisibility();
      const area = this.areas[a - 1];
      if (playing) this.hud.showArea(area.name, area.en);
      if (!this.visited.has(a)) {
        this.visited.add(a);
        this.state.set('visit:' + a);
        if (a === 2) this.hud.subtitle('불 꺼진 볼풀장... 누군가 방금까지 놀고 있었던 것 같다.', 3.5);
        if (a === 3) this.story('enter_jungle');
        if (a === 4) this.story('enter_party');
      }
      if (a === 5 && this.state.stage < 11) this.audio.startAmbience('basement');
      else if (a === 4 && this.state.stage < 11 && this.state.has('basement_seen')) this.audio.startAmbience('cafe');
    }
    if (a === 5 && p.pos.y < -2.5 && this.state.stage >= 8) this.story('enter_basement');

    // monsters
    const concealed = this.concealZones.reduce((m, z) => (z.box.containsPoint(p.pos) ? Math.max(m, p.crouching ? z.amount : z.amount * 0.3) : m), 0);
    const sense: PlayerSense = { pos: p.pos, hidden: !!p.hidden || this.mode !== 'play', crouching: p.crouching, flashOn: p.flashOn, concealed };
    let nearest = Infinity;
    for (const m of [this.monsterA, this.monsterB]) {
      if (!m.active) continue;
      const caught = m.update(dt, t, sense);
      const d = m.pos.distanceTo(p.pos);
      if (m.state === 'CHASE' || d < 9) nearest = Math.min(nearest, d);
      if (caught && playing && !this.riding) { this.caught(m); return; }
    }
    const chasing = this.monstersChasing();
    if (chasing !== this.dangerOn) {
      this.dangerOn = chasing;
      this.hud.setDanger(chasing);
      this.cam.chase = chasing;
      this.audio.setChase(chasing && playing);
    }
    this.audio.heartRate = playing && nearest < 14 ? Math.min(1, (14 - nearest) / 11) : 0;

    // escape sequence
    if (this.state.stage === 11 && playing) {
      this.escapeTimer -= dt;
      if (Math.floor(this.escapeTimer + dt) !== Math.floor(this.escapeTimer)) this.quest.refresh();
      if (p.pos.x > 3 && p.pos.y < -2) {
        const all = RECORD_IDS.every((r) => this.state.has('got:' + r));
        this.showEnding(all ? 'true' : 'normal');
        return;
      }
      if (this.escapeTimer <= 0) {
        this.doors.get('gate')?.setOpen(false);
        this.audio.play('slam', new THREE.Vector3(-10, -3, -54), 1.3);
        this.hud.subtitle('철문이 다시 닫혔다...', 2.5);
        const m = this.monsterA.active ? this.monsterA : this.monsterB;
        if (m.active) { m.pos.copy(p.pos).add(new THREE.Vector3(0.8, 0, 0.8)); this.caught(m); }
        else this.showEnding('bad');
        return;
      }
    }

    // interaction prompt
    if (playing) {
      if (p.hidden) this.hud.setPrompt('밖으로 나가기');
      else if (this.riding) this.hud.setPrompt(null);
      else {
        const it = this.interaction.update(p.pos, this.cam.forward(_f));
        this.hud.setPrompt(it ? it.label() : null);
      }
      this.hud.setBattery(p.battery, p.flashOn, this.inventory.count('battery'));
      this.hud.setStamina(p.stamina);
    }

    // world updates
    this.horror.update(dt, t);
    this.horror.updatePit(dt);
    for (const d of this.doors.values()) d.update(dt);
    for (const ar of this.areas) if (ar.group.visible) ar.update?.(dt, t);
    this.cam.update(dt, p.pos, p.crouching ? 0.95 : 1.45);
    this.lights.update(p.pos, dt, t);
    this.cctv.update(dt, this.renderer);
    this.audio.updateListener(this.cam.camera);
  }

  /* debug helpers for automated testing */
  debug = {
    teleport: (x: number, y: number, z: number) => { this.riding = null; this.player.frozen = false; this.player.teleport(x, y, z); this.cam.snap(); },
    fps: () => this.fps,
    stage: (n: number) => { this.state.stage = n; this.quest.refresh(); },
    give: (id: string) => this.giveItem(id),
    use: (id: string) => { const it = this.interaction.items.find((i) => i.id === id); if (it && it.enabled()) { it.use(); return true; } return false; },
    current: () => this.interaction.current?.id ?? null,
    monsters: () => [this.monsterA, this.monsterB].map((m) => ({ active: m.active, state: m.state, pos: m.pos.toArray() })),
  };
}

const _f = new THREE.Vector3();
