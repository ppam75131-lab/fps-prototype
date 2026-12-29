import * as THREE from 'three';
import { AudioManager } from './Audio';
import { createEnemyModel, createHealthBar, createWorld, createWeaponModel } from './factory';
import type { EnemyModel, HealthBar, WeaponModel, World } from './factory';

type GameState = 'menu' | 'playing' | 'paused' | 'gameover' | 'victory';

interface Enemy {
  group: THREE.Group;
  hitMeshes: THREE.Mesh[];
  health: number;
  healthBar: HealthBar;
  speed: number;
  cooldown: number;
  alive: boolean;
}

interface Effect {
  object: THREE.Object3D;
  material: THREE.Material & { opacity: number };
  life: number;
  maxLife: number;
  velocity?: THREE.Vector3;
  growth?: number;
}

interface UI {
  menu: HTMLElement;
  hud: HTMLElement;
  pause: HTMLElement;
  end: HTMLElement;
  objective: HTMLElement;
  wave: HTMLElement;
  score: HTMLElement;
  minimap: HTMLCanvasElement;
  health: HTMLElement;
  healthFill: HTMLElement;
  ammo: HTMLElement;
  reserve: HTMLElement;
  killFeed: HTMLElement;
  hitmarker: HTMLElement;
  crosshair: HTMLElement;
  damage: HTMLElement;
  resultTitle: HTMLElement;
  resultCopy: HTMLElement;
  finalScore: HTMLElement;
}

export class Game {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly clock = new THREE.Clock();
  private readonly world: World;
  private readonly weapon: WeaponModel;
  private readonly audio = new AudioManager();
  private readonly raycaster = new THREE.Raycaster();
  private readonly losRaycaster = new THREE.Raycaster();
  private readonly keys = new Set<string>();
  private readonly playerPosition: THREE.Vector3;
  private readonly ui: UI;
  private readonly minimapContext: CanvasRenderingContext2D;
  private readonly tempVector = new THREE.Vector3();
  private readonly tempVector2 = new THREE.Vector3();
  private state: GameState = 'menu';
  private enemies: Enemy[] = [];
  private effects: Effect[] = [];
  private yaw = 0;
  private pitch = 0;
  private health = 100;
  private ammo = 30;
  private reserve = 120;
  private score = 0;
  private wave = 0;
  private fireCooldown = 0;
  private reloadTimer = 0;
  private reloading = false;
  private ads = false;
  private mouseDown = false;
  private recoil = 0;
  private muzzleTimer = 0;
  private hitMarkerTimer = 0;
  private killFeedTimer = 0;
  private damageFlash = 0;
  private timeSinceDamage = 0;
  private waveTimer = 0;
  private betweenWaves = false;
  private elapsed = 0;
  private moveBob = 0;

  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    document.getElementById('game')?.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(0x1d3043);
    this.scene.fog = new THREE.Fog(0x1d3043, 35, 120);

    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.05, 200);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.world = createWorld(this.scene);
    this.playerPosition = this.world.playerStart.clone();
    this.weapon = createWeaponModel();
    this.weapon.group.position.set(0.36, -0.3, -0.55);
    this.camera.add(this.weapon.group);

    this.ui = this.getUI();
    const minimapContext = this.ui.minimap.getContext('2d');
    if (!minimapContext) throw new Error('Missing minimap context');
    this.minimapContext = minimapContext;
    this.bindEvents();
    this.updateCamera();
    this.updateHUD();
    this.renderer.setAnimationLoop(() => this.tick());
  }

  private byId<T extends HTMLElement>(id: string): T {
    const element = document.getElementById(id);
    if (!element) throw new Error(`Missing element: ${id}`);
    return element as T;
  }

  private getUI(): UI {
    return {
      menu: this.byId('menu'),
      hud: this.byId('hud'),
      pause: this.byId('pause'),
      end: this.byId('end'),
      objective: this.byId('objective'),
      wave: this.byId('wave'),
      score: this.byId('score'),
      minimap: this.byId<HTMLCanvasElement>('minimap'),
      health: this.byId('health'),
      healthFill: this.byId('health-fill'),
      ammo: this.byId('ammo'),
      reserve: this.byId('reserve'),
      killFeed: this.byId('kill-feed'),
      hitmarker: this.byId('hitmarker'),
      crosshair: this.byId('crosshair'),
      damage: this.byId('damage-vignette'),
      resultTitle: this.byId('result-title'),
      resultCopy: this.byId('result-copy'),
      finalScore: this.byId('final-score'),
    };
  }

  private bindEvents(): void {
    this.byId<HTMLButtonElement>('start-button').addEventListener('click', () => this.startGame());
    this.byId<HTMLButtonElement>('resume-button').addEventListener('click', () => this.resumeGame());
    this.byId<HTMLButtonElement>('pause-restart').addEventListener('click', () => this.startGame());
    this.byId<HTMLButtonElement>('pause-menu').addEventListener('click', () => this.returnToMenu());
    this.byId<HTMLButtonElement>('end-restart').addEventListener('click', () => this.startGame());
    this.byId<HTMLButtonElement>('end-menu').addEventListener('click', () => this.returnToMenu());

    window.addEventListener('resize', () => this.onResize());
    document.addEventListener('pointerlockchange', () => this.onPointerLockChange());
    document.addEventListener('mousemove', (event) => this.onMouseMove(event));
    document.addEventListener('mousedown', (event) => this.onMouseDown(event));
    document.addEventListener('mouseup', (event) => this.onMouseUp(event));
    document.addEventListener('keydown', (event) => this.onKeyDown(event));
    document.addEventListener('keyup', (event) => this.keys.delete(event.code));
    this.renderer.domElement.addEventListener('contextmenu', (event) => event.preventDefault());
    this.renderer.domElement.addEventListener('click', () => {
      if (this.state === 'playing' && document.pointerLockElement !== this.renderer.domElement) {
        this.requestLock();
      }
    });
  }

  private requestLock(): void {
    this.renderer.domElement.requestPointerLock();
  }

  private onResize(): void {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  private onPointerLockChange(): void {
    if (this.state === 'playing' && document.pointerLockElement !== this.renderer.domElement) {
      this.pauseGame();
    }
  }

  private onMouseMove(event: MouseEvent): void {
    if (this.state !== 'playing' || document.pointerLockElement !== this.renderer.domElement) return;
    this.yaw -= event.movementX * 0.0022;
    this.pitch -= event.movementY * 0.0022;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -1.2, 1.2);
  }

  private onMouseDown(event: MouseEvent): void {
    if (this.state !== 'playing') return;
    if (document.pointerLockElement !== this.renderer.domElement) {
      if (event.button === 0) this.requestLock();
      return;
    }
    if (event.button === 0) this.mouseDown = true;
    if (event.button === 2) this.ads = true;
  }

  private onMouseUp(event: MouseEvent): void {
    if (event.button === 0) this.mouseDown = false;
    if (event.button === 2) this.ads = false;
  }

  private onKeyDown(event: KeyboardEvent): void {
    this.keys.add(event.code);
    if (event.code === 'KeyR') this.reload();
    if (event.code === 'Escape' && this.state === 'playing') this.pauseGame();
  }

  private startGame(): void {
    this.audio.unlock();
    this.clearEnemies();
    this.clearEffects();
    this.health = 100;
    this.ammo = 30;
    this.reserve = 120;
    this.score = 0;
    this.wave = 0;
    this.fireCooldown = 0;
    this.reloadTimer = 0;
    this.reloading = false;
    this.ads = false;
    this.mouseDown = false;
    this.recoil = 0;
    this.damageFlash = 0;
    this.timeSinceDamage = 0;
    this.betweenWaves = false;
    this.waveTimer = 0;
    this.keys.clear();
    this.playerPosition.copy(this.world.playerStart);
    this.yaw = 0;
    this.pitch = 0;
    this.state = 'playing';
    this.ui.menu.classList.add('hidden');
    this.ui.pause.classList.add('hidden');
    this.ui.end.classList.add('hidden');
    this.ui.hud.classList.remove('hidden');
    this.updateCamera();
    this.updateHUD();
    this.requestLock();
    this.startWave();
  }

  private returnToMenu(): void {
    this.state = 'menu';
    this.clearEnemies();
    this.clearEffects();
    this.keys.clear();
    this.mouseDown = false;
    this.ads = false;
    if (document.pointerLockElement) document.exitPointerLock();
    this.playerPosition.copy(this.world.playerStart);
    this.yaw = 0;
    this.pitch = 0;
    this.updateCamera();
    this.ui.menu.classList.remove('hidden');
    this.ui.pause.classList.add('hidden');
    this.ui.end.classList.add('hidden');
    this.ui.hud.classList.add('hidden');
  }

  private pauseGame(): void {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.keys.clear();
    this.mouseDown = false;
    this.ads = false;
    this.ui.pause.classList.remove('hidden');
  }

  private resumeGame(): void {
    if (this.state !== 'paused') return;
    this.audio.unlock();
    this.state = 'playing';
    this.ui.pause.classList.add('hidden');
    this.clock.getDelta();
    this.requestLock();
  }

  private finishGame(victory: boolean): void {
    if (this.state !== 'playing') return;
    this.state = victory ? 'victory' : 'gameover';
    this.mouseDown = false;
    this.ads = false;
    this.keys.clear();
    if (document.pointerLockElement) document.exitPointerLock();
    this.ui.hud.classList.add('hidden');
    this.ui.end.classList.remove('hidden');
    this.ui.resultTitle.textContent = victory ? 'MISSION ACCOMPLISHED' : 'MISSION FAILED';
    this.ui.resultCopy.textContent = victory
      ? 'All hostile waves eliminated. Sector secure.'
      : 'Operator down. Redeploy and try again.';
    this.ui.finalScore.textContent = this.score.toString().padStart(5, '0');
  }

  private tick(): void {
    const delta = Math.min(this.clock.getDelta(), 0.05);
    if (this.state === 'playing') this.update(delta);
    this.renderer.render(this.scene, this.camera);
  }

  private update(delta: number): void {
    this.elapsed += delta;
    this.fireCooldown = Math.max(0, this.fireCooldown - delta);
    this.timeSinceDamage += delta;
    if (this.timeSinceDamage > 6 && this.health < 100) {
      this.health = Math.min(100, this.health + delta * 8);
    }
    this.updateMovement(delta);
    this.updateWeapon(delta);
    if (this.mouseDown) this.tryShoot();
    this.updateEnemies(delta);
    this.updateEffects(delta);
    this.updateWaves(delta);
    this.updateInterfaceTimers(delta);
    this.updateHUD();
  }

  private updateCamera(): void {
    this.camera.position.set(this.playerPosition.x, 1.7, this.playerPosition.z);
    this.camera.rotation.x = this.pitch;
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.z = 0;
  }

  private updateMovement(delta: number): void {
    const forwardInput = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const rightInput = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const forward = this.tempVector.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = this.tempVector2.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const movement = new THREE.Vector3()
      .addScaledVector(forward, forwardInput)
      .addScaledVector(right, rightInput);
    const moving = movement.lengthSq() > 0;

    if (moving) {
      movement.normalize();
      const sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      const speed = (sprinting ? 7 : 4.6) * (this.ads ? 0.62 : 1);
      this.moveWithCollisions(this.playerPosition, movement, speed * delta, 0.42);
      this.moveBob += delta * (sprinting ? 14 : 10);
    } else {
      this.moveBob += delta * 2;
    }

    const bob = moving ? Math.sin(this.moveBob) * 0.035 : 0;
    this.camera.position.set(this.playerPosition.x, 1.7 + bob, this.playerPosition.z);
    this.camera.rotation.x = this.pitch + this.recoil * 0.35;
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.z = 0;
  }

  private moveWithCollisions(position: THREE.Vector3, direction: THREE.Vector3, distance: number, radius: number): void {
    const nextX = position.x + direction.x * distance;
    if (!this.collides(new THREE.Vector3(nextX, 0, position.z), radius)) position.x = nextX;
    const nextZ = position.z + direction.z * distance;
    if (!this.collides(new THREE.Vector3(position.x, 0, nextZ), radius)) position.z = nextZ;
    position.x = THREE.MathUtils.clamp(position.x, -38.5 + radius, 38.5 - radius);
    position.z = THREE.MathUtils.clamp(position.z, -38.5 + radius, 38.5 - radius);
  }

  private collides(position: THREE.Vector3, radius: number): boolean {
    if (position.x < -38.5 + radius || position.x > 38.5 - radius) return true;
    if (position.z < -38.5 + radius || position.z > 38.5 - radius) return true;
    for (const box of this.world.colliders) {
      const closestX = THREE.MathUtils.clamp(position.x, box.min.x, box.max.x);
      const closestZ = THREE.MathUtils.clamp(position.z, box.min.z, box.max.z);
      const dx = position.x - closestX;
      const dz = position.z - closestZ;
      if (dx * dx + dz * dz < radius * radius) return true;
    }
    return false;
  }

  private updateWeapon(delta: number): void {
    this.recoil = Math.max(0, this.recoil - delta * 0.7);
    this.muzzleTimer -= delta;
    if (this.muzzleTimer <= 0) {
      this.weapon.muzzleFlash.visible = false;
      this.weapon.muzzleLight.intensity = 0;
    }

    if (this.reloading) {
      this.reloadTimer -= delta;
      if (this.reloadTimer <= 0) this.finishReload();
    }

    const targetFov = this.ads ? 55 : 75;
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-delta * 12));
    this.camera.updateProjectionMatrix();

    const target = this.ads
      ? new THREE.Vector3(0, -0.22, -0.42)
      : new THREE.Vector3(0.36, -0.3, -0.55);
    target.z += this.recoil * 0.12;
    target.y += this.recoil * 0.03;
    this.weapon.group.position.lerp(target, 1 - Math.exp(-delta * 14));
    this.weapon.group.rotation.x = this.recoil * 0.6 + (this.reloading ? Math.sin(this.elapsed * 10) * 0.08 : 0);
    this.weapon.group.rotation.z = this.reloading ? 0.35 : 0;
    this.ui.crosshair.style.opacity = this.ads ? '0.25' : '1';
  }

  private tryShoot(): void {
    if (this.reloading || this.fireCooldown > 0) return;
    if (this.ammo <= 0) {
      this.audio.empty();
      this.fireCooldown = 0.25;
      if (this.reserve > 0) this.reload();
      return;
    }

    this.ammo -= 1;
    this.fireCooldown = 0.095;
    this.recoil = Math.min(this.recoil + 0.035, 0.16);
    this.audio.shoot();
    this.muzzleTimer = 0.045;
    this.weapon.muzzleFlash.visible = true;
    this.weapon.muzzleLight.intensity = 5;

    this.scene.updateMatrixWorld();
    const origin = this.camera.getWorldPosition(new THREE.Vector3());
    const direction = this.camera.getWorldDirection(new THREE.Vector3());
    const spread = this.ads ? 0.0015 : 0.006;
    direction.x += (Math.random() - 0.5) * spread;
    direction.y += (Math.random() - 0.5) * spread;
    direction.z += (Math.random() - 0.5) * spread;
    direction.normalize();

    this.raycaster.set(origin, direction);
    this.raycaster.far = 120;
    const targets: THREE.Object3D[] = [...this.world.raycastMeshes];
    this.enemies.forEach((enemy) => targets.push(...enemy.hitMeshes));
    const hits = this.raycaster.intersectObjects(targets, false);
    const end = origin.clone().addScaledVector(direction, 120);

    if (hits.length > 0) {
      const hit = hits[0];
      end.copy(hit.point);
      const enemy = hit.object.userData.enemy as Enemy | undefined;
      if (enemy?.alive) {
        const headshot = hit.object.userData.part === 'head';
        this.damageEnemy(enemy, headshot ? 100 : 34, headshot);
        this.spawnImpact(hit.point, 0xff6b4a);
      } else {
        this.spawnImpact(hit.point, 0xffd27a);
      }
    }

    const muzzlePosition = this.weapon.muzzle.getWorldPosition(new THREE.Vector3());
    this.spawnTracer(muzzlePosition, end, 0xffd27a);
  }

  private reload(): void {
    if (this.state !== 'playing' || this.reloading || this.ammo >= 30 || this.reserve <= 0) return;
    this.reloading = true;
    this.reloadTimer = 1.8;
    this.audio.reload();
    this.updateHUD();
  }

  private finishReload(): void {
    const needed = 30 - this.ammo;
    const loaded = Math.min(needed, this.reserve);
    this.ammo += loaded;
    this.reserve -= loaded;
    this.reloading = false;
    this.reloadTimer = 0;
  }

  private damageEnemy(enemy: Enemy, amount: number, headshot: boolean): void {
    enemy.health -= amount;
    enemy.healthBar.setRatio(Math.max(0, enemy.health / 100));
    this.audio.hit(headshot);
    this.hitMarkerTimer = 0.12;
    this.ui.hitmarker.classList.add('active');
    this.ui.hitmarker.classList.toggle('headshot', headshot);
    if (enemy.health <= 0 && enemy.alive) this.killEnemy(enemy, headshot);
  }

  private killEnemy(enemy: Enemy, headshot: boolean): void {
    enemy.alive = false;
    this.scene.remove(enemy.group);
    this.scene.remove(enemy.healthBar.sprite);
    enemy.healthBar.dispose();
    this.enemies = this.enemies.filter((item) => item !== enemy);
    this.score += headshot ? 150 : 100;
    this.killFeedTimer = 2;
    this.ui.killFeed.textContent = headshot ? 'HOSTILE DOWN // HEADSHOT' : 'HOSTILE DOWN';
    this.spawnImpact(enemy.group.position.clone().add(new THREE.Vector3(0, 1, 0)), 0xff8a3d, 16, 0.12);
    this.spawnDeathRing(enemy.group.position);

    if (this.enemies.length === 0 && !this.betweenWaves) {
      if (this.wave >= 3) {
        this.finishGame(true);
      } else {
        this.betweenWaves = true;
        this.waveTimer = 3;
      }
    }
  }

  private updateEnemies(delta: number): void {
    const playerEye = new THREE.Vector3(this.playerPosition.x, 1.5, this.playerPosition.z);
    for (const enemy of [...this.enemies]) {
      if (!enemy.alive) continue;
      enemy.cooldown -= delta;
      const enemyPosition = enemy.group.position;
      enemy.healthBar.sprite.position.set(enemyPosition.x, 2.1, enemyPosition.z);
      const toPlayer = this.tempVector.set(
        this.playerPosition.x - enemyPosition.x,
        0,
        this.playerPosition.z - enemyPosition.z,
      );
      const distance = toPlayer.length();
      const lineOfSight = this.hasLineOfSight(
        new THREE.Vector3(enemyPosition.x, 1.45, enemyPosition.z),
        playerEye,
      );

      if (distance > 0.001) {
        enemy.group.lookAt(this.playerPosition.x, enemyPosition.y, this.playerPosition.z);
      }

      if ((!lineOfSight || distance > 12) && distance > 2) {
        const direction = toPlayer.normalize();
        const beforeX = enemyPosition.x;
        const beforeZ = enemyPosition.z;
        this.moveWithCollisions(enemyPosition, direction, enemy.speed * delta, 0.38);
        const blocked = Math.abs(enemyPosition.x - beforeX) < 0.0001 && Math.abs(enemyPosition.z - beforeZ) < 0.0001;
        if (blocked) {
          const strafe = new THREE.Vector3(-direction.z, 0, direction.x);
          this.moveWithCollisions(enemyPosition, strafe, enemy.speed * delta, 0.38);
        }
      } else if (distance < 5 && distance > 0.001) {
        const direction = toPlayer.normalize().multiplyScalar(-1);
        this.moveWithCollisions(enemyPosition, direction, enemy.speed * 0.5 * delta, 0.38);
      }

      if (lineOfSight && distance < 34 && enemy.cooldown <= 0) {
        this.enemyShoot(enemy, distance, playerEye);
      }
    }
  }

  private hasLineOfSight(start: THREE.Vector3, end: THREE.Vector3): boolean {
    const direction = end.clone().sub(start);
    const distance = direction.length();
    direction.normalize();
    this.losRaycaster.set(start, direction);
    this.losRaycaster.far = distance;
    const hits = this.losRaycaster.intersectObjects(this.world.raycastMeshes, false);
    return hits.length === 0 || hits[0].distance >= distance - 0.4;
  }

  private enemyShoot(enemy: Enemy, distance: number, playerEye: THREE.Vector3): void {
    enemy.cooldown = 1.1 + Math.random() * 1.1;
    this.audio.enemyShoot();
    const start = enemy.group.position.clone().add(new THREE.Vector3(0, 1.4, 0));
    const end = playerEye.clone();
    const hitChance = THREE.MathUtils.clamp(0.82 - distance * 0.018, 0.25, 0.8);
    const hit = Math.random() < hitChance;
    if (!hit) {
      end.x += (Math.random() - 0.5) * 3;
      end.y += (Math.random() - 0.5) * 2;
      end.z += (Math.random() - 0.5) * 3;
    }
    this.spawnTracer(start, end, 0xff6b4a);
    if (hit) this.damagePlayer(6 + Math.random() * 5);
  }

  private damagePlayer(amount: number): void {
    this.health = Math.max(0, this.health - amount);
    this.damageFlash = 1;
    this.timeSinceDamage = 0;
    this.audio.damage();
    if (this.health <= 0) this.finishGame(false);
  }

  private startWave(): void {
    this.wave += 1;
    if (this.wave > 3) {
      this.finishGame(true);
      return;
    }
    this.betweenWaves = false;
    const count = 2 + this.wave * 2;
    const points = [...this.world.spawnPoints].sort(() => Math.random() - 0.5);
    for (let i = 0; i < count; i += 1) {
      const point = points[i % points.length].clone();
      point.x += (Math.random() - 0.5) * 3;
      point.z += (Math.random() - 0.5) * 3;
      this.spawnEnemy(point);
    }
    this.audio.wave();
    this.updateHUD();
  }

  private spawnEnemy(position: THREE.Vector3): void {
    const model: EnemyModel = createEnemyModel();
    model.group.position.copy(position);
    const healthBar = createHealthBar();
    healthBar.sprite.position.set(position.x, 2.1, position.z);
    const enemy: Enemy = {
      group: model.group,
      hitMeshes: model.hitMeshes,
      health: 100,
      healthBar,
      speed: 1.6 + Math.random() * 0.5,
      cooldown: 1 + Math.random() * 2,
      alive: true,
    };
    model.hitMeshes.forEach((mesh) => {
      mesh.userData.enemy = enemy;
    });
    this.scene.add(model.group);
    this.scene.add(healthBar.sprite);
    this.enemies.push(enemy);
  }

  private updateWaves(delta: number): void {
    if (!this.betweenWaves) return;
    this.waveTimer -= delta;
    if (this.waveTimer <= 0) {
      this.startWave();
    } else {
      this.ui.objective.textContent = `WAVE CLEARED // NEXT WAVE IN ${Math.ceil(this.waveTimer)}`;
    }
  }

  private updateInterfaceTimers(delta: number): void {
    this.hitMarkerTimer -= delta;
    if (this.hitMarkerTimer <= 0) this.ui.hitmarker.classList.remove('active');
    this.damageFlash = Math.max(0, this.damageFlash - delta * 1.8);
    this.ui.damage.style.opacity = this.damageFlash.toString();
    this.killFeedTimer -= delta;
    this.ui.killFeed.style.opacity = this.killFeedTimer > 0 ? '1' : '0';
  }

  private updateHUD(): void {
    this.ui.health.textContent = Math.ceil(this.health).toString();
    this.ui.healthFill.style.width = `${this.health}%`;
    this.ui.healthFill.style.background = this.health < 30 ? '#ff5a4d' : '';
    this.ui.ammo.textContent = this.reloading ? '--' : this.ammo.toString().padStart(2, '0');
    this.ui.reserve.textContent = this.reserve.toString();
    this.ui.wave.textContent = this.wave.toString();
    this.ui.score.textContent = this.score.toString().padStart(5, '0');
    if (this.state === 'playing' && !this.betweenWaves) {
      this.ui.objective.textContent = `WAVE ${this.wave}/3 // HOSTILES ${this.enemies.length}`;
    }
    this.updateMinimap();
  }

  private updateMinimap(): void {
    const context = this.minimapContext;
    const canvas = this.ui.minimap;
    const width = canvas.width;
    const height = canvas.height;
    const mapX = (x: number): number => ((x + 40) / 80) * width;
    const mapY = (z: number): number => ((z + 40) / 80) * height;

    context.clearRect(0, 0, width, height);
    context.fillStyle = 'rgba(5, 12, 18, 0.78)';
    context.fillRect(0, 0, width, height);

    context.strokeStyle = 'rgba(85, 214, 232, 0.18)';
    context.lineWidth = 1;
    for (let i = 1; i < 4; i += 1) {
      context.beginPath();
      context.moveTo((width * i) / 4, 0);
      context.lineTo((width * i) / 4, height);
      context.stroke();
      context.beginPath();
      context.moveTo(0, (height * i) / 4);
      context.lineTo(width, (height * i) / 4);
      context.stroke();
    }

    context.fillStyle = 'rgba(130, 155, 170, 0.35)';
    this.world.colliders.forEach((box) => {
      context.fillRect(
        mapX(box.min.x),
        mapY(box.min.z),
        ((box.max.x - box.min.x) / 80) * width,
        ((box.max.z - box.min.z) / 80) * height,
      );
    });

    this.enemies.forEach((enemy) => {
      if (!enemy.alive) return;
      const distance = enemy.group.position.distanceTo(this.playerPosition);
      if (distance > 32) return;
      context.beginPath();
      context.arc(mapX(enemy.group.position.x), mapY(enemy.group.position.z), 3, 0, Math.PI * 2);
      context.fillStyle = distance < 15 ? '#ff7a45' : '#ffb34d';
      context.fill();
    });

    context.save();
    context.translate(mapX(this.playerPosition.x), mapY(this.playerPosition.z));
    context.rotate(-this.yaw);
    context.beginPath();
    context.moveTo(0, -7);
    context.lineTo(5, 6);
    context.lineTo(0, 3);
    context.lineTo(-5, 6);
    context.closePath();
    context.fillStyle = '#7cebf5';
    context.fill();
    context.restore();
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3, color: number): void {
    const geometry = new THREE.BufferGeometry().setFromPoints([start, end]);
    const material = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 });
    const line = new THREE.Line(geometry, material);
    this.scene.add(line);
    this.effects.push({ object: line, material, life: 0.08, maxLife: 0.08 });
  }

  private spawnImpact(position: THREE.Vector3, color: number, count = 8, size = 0.08): void {
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = position.x + (Math.random() - 0.5) * 0.25;
      positions[i * 3 + 1] = position.y + (Math.random() - 0.5) * 0.25;
      positions[i * 3 + 2] = position.z + (Math.random() - 0.5) * 0.25;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({ color, size, transparent: true, opacity: 1 });
    const points = new THREE.Points(geometry, material);
    this.scene.add(points);
    this.effects.push({
      object: points,
      material,
      life: 0.25,
      maxLife: 0.25,
      velocity: new THREE.Vector3(0, 0.4, 0),
    });
  }

  private spawnDeathRing(position: THREE.Vector3): void {
    const material = new THREE.MeshBasicMaterial({
      color: 0xff7a45,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.35, 24), material);
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(position);
    ring.position.y = 0.05;
    this.scene.add(ring);
    this.effects.push({ object: ring, material, life: 0.5, maxLife: 0.5, growth: 3 });
  }

  private updateEffects(delta: number): void {
    for (let i = this.effects.length - 1; i >= 0; i -= 1) {
      const effect = this.effects[i];
      effect.life -= delta;
      if (effect.velocity) effect.object.position.addScaledVector(effect.velocity, delta);
      if (effect.growth) effect.object.scale.addScalar(effect.growth * delta);
      effect.material.opacity = Math.max(0, effect.life / effect.maxLife);
      if (effect.life <= 0) {
        this.scene.remove(effect.object);
        if (effect.object instanceof THREE.Line || effect.object instanceof THREE.Points || effect.object instanceof THREE.Mesh) {
          effect.object.geometry.dispose();
        }
        effect.material.dispose();
        this.effects.splice(i, 1);
      }
    }
  }

  private clearEnemies(): void {
    this.enemies.forEach((enemy) => {
      this.scene.remove(enemy.group);
      this.scene.remove(enemy.healthBar.sprite);
      enemy.healthBar.dispose();
    });
    this.enemies = [];
  }

  private clearEffects(): void {
    this.effects.forEach((effect) => {
      this.scene.remove(effect.object);
      if (effect.object instanceof THREE.Line || effect.object instanceof THREE.Points || effect.object instanceof THREE.Mesh) {
        effect.object.geometry.dispose();
      }
      effect.material.dispose();
    });
    this.effects = [];
  }
}
