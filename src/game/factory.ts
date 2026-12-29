import * as THREE from 'three';

export interface World {
  colliders: THREE.Box3[];
  raycastMeshes: THREE.Mesh[];
  spawnPoints: THREE.Vector3[];
  playerStart: THREE.Vector3;
}

export interface EnemyModel {
  group: THREE.Group;
  hitMeshes: THREE.Mesh[];
}

export interface WeaponModel {
  group: THREE.Group;
  muzzle: THREE.Object3D;
  muzzleFlash: THREE.Mesh;
  muzzleLight: THREE.PointLight;
}

export interface HealthBar {
  sprite: THREE.Sprite;
  setRatio: (ratio: number) => void;
  dispose: () => void;
}

function addBox(
  scene: THREE.Scene,
  world: World,
  size: [number, number, number],
  position: [number, number, number],
  material: THREE.Material,
  collide = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  world.raycastMeshes.push(mesh);
  if (collide) {
    mesh.updateMatrixWorld();
    world.colliders.push(new THREE.Box3().setFromObject(mesh));
  }
  return mesh;
}

function addStrip(scene: THREE.Scene, size: [number, number, number], position: [number, number, number], color: number): void {
  const material = new THREE.MeshBasicMaterial({ color });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  scene.add(mesh);
}

export function createWorld(scene: THREE.Scene): World {
  const world: World = {
    colliders: [],
    raycastMeshes: [],
    spawnPoints: [
      new THREE.Vector3(-34, 0, -34),
      new THREE.Vector3(34, 0, -34),
      new THREE.Vector3(-34, 0, 34),
      new THREE.Vector3(34, 0, 34),
      new THREE.Vector3(0, 0, 34),
      new THREE.Vector3(-34, 0, 0),
      new THREE.Vector3(34, 0, 0),
      new THREE.Vector3(0, 0, -36),
    ],
    playerStart: new THREE.Vector3(0, 0, 32),
  };

  scene.add(new THREE.HemisphereLight(0xd8efff, 0x5a4c3f, 2.2));

  const sun = new THREE.DirectionalLight(0xfff0d2, 3.4);
  sun.position.set(24, 42, 18);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -45;
  sun.shadow.camera.right = 45;
  sun.shadow.camera.top = 45;
  sun.shadow.camera.bottom = -45;
  scene.add(sun);

  const fill = new THREE.DirectionalLight(0x8fcfff, 1.1);
  fill.position.set(-28, 20, -24);
  scene.add(fill);

  const areaLights: Array<{ position: [number, number, number]; color: number }> = [
    { position: [-30, 6, -30], color: 0x55d6e8 },
    { position: [30, 6, -30], color: 0xff9d4d },
    { position: [-30, 6, 30], color: 0xff9d4d },
    { position: [30, 6, 30], color: 0x55d6e8 },
  ];
  areaLights.forEach(({ position, color }) => {
    const light = new THREE.PointLight(color, 65, 28, 2);
    light.position.set(...position);
    scene.add(light);
  });

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 90),
    new THREE.MeshStandardMaterial({ color: 0x3a464e, roughness: 0.96 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  world.raycastMeshes.push(ground);

  const grid = new THREE.GridHelper(90, 90, 0x5b7280, 0x3b4d57);
  grid.position.y = 0.012;
  scene.add(grid);

  const concrete = new THREE.MeshStandardMaterial({ color: 0x748189, roughness: 0.9 });
  const darkConcrete = new THREE.MeshStandardMaterial({ color: 0x4b5a64, roughness: 0.92 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x82939d, roughness: 0.45, metalness: 0.35 });
  const crate = new THREE.MeshStandardMaterial({ color: 0x8a7556, roughness: 0.88 });

  addBox(scene, world, [80, 4, 1], [0, 2, -40], darkConcrete);
  addBox(scene, world, [80, 4, 1], [0, 2, 40], darkConcrete);
  addBox(scene, world, [1, 4, 80], [-40, 2, 0], darkConcrete);
  addBox(scene, world, [1, 4, 80], [40, 2, 0], darkConcrete);

  addBox(scene, world, [14, 5, 8], [-20, 2.5, -18], concrete);
  addBox(scene, world, [10, 6, 12], [20, 3, 10], concrete);
  addBox(scene, world, [18, 4, 6], [0, 2, -30], darkConcrete);
  addBox(scene, world, [8, 3, 8], [-22, 1.5, 16], concrete);

  const barriers: Array<{ size: [number, number, number]; position: [number, number, number]; material: THREE.Material }> = [
    { size: [4, 1.2, 0.8], position: [-7, 0.6, 20], material: metal },
    { size: [4, 1.2, 0.8], position: [8, 0.6, 17], material: metal },
    { size: [1.2, 1.2, 5], position: [10, 0.6, -8], material: metal },
    { size: [5, 1.2, 0.8], position: [-10, 0.6, -6], material: metal },
    { size: [2, 2, 2], position: [-5, 1, 8], material: crate },
    { size: [2, 2, 2], position: [-3.2, 1, 8.4], material: crate },
    { size: [2.4, 1.4, 2.4], position: [15, 0.7, -18], material: crate },
    { size: [2.4, 1.4, 2.4], position: [18, 0.7, -18], material: crate },
    { size: [3, 1.6, 1], position: [-16, 0.8, 2], material: metal },
    { size: [1, 1.6, 4], position: [26, 0.8, -2], material: metal },
  ];

  barriers.forEach(({ size, position, material }) => addBox(scene, world, size, position, material));

  addStrip(scene, [8, 0.08, 0.08], [-20, 4.7, -13.95], 0x55d6e8);
  addStrip(scene, [0.08, 0.08, 7], [14.95, 5.4, 10], 0xff9d4d);
  addStrip(scene, [10, 0.08, 0.08], [0, 3.7, -26.95], 0x55d6e8);
  addStrip(scene, [12, 0.02, 0.12], [0, 0.03, 24], 0x55d6e8);
  addStrip(scene, [0.12, 0.02, 12], [-12, 0.03, 12], 0xff9d4d);
  addStrip(scene, [8, 0.02, 0.12], [12, 0.03, -12], 0x55d6e8);

  const beaconMaterial = new THREE.MeshBasicMaterial({ color: 0xffb34d });
  [[-34, -34], [34, -34], [-34, 34], [34, 34]].forEach(([x, z]) => {
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.4, 8), beaconMaterial);
    beacon.position.set(x, 1.2, z);
    scene.add(beacon);
  });

  return world;
}

export function createEnemyModel(): EnemyModel {
  const group = new THREE.Group();
  const hitMeshes: THREE.Mesh[] = [];
  const uniform = new THREE.MeshStandardMaterial({ color: 0x46586a, roughness: 0.8 });
  const armor = new THREE.MeshStandardMaterial({ color: 0x93a4ae, roughness: 0.55, metalness: 0.25 });
  const accent = new THREE.MeshStandardMaterial({ color: 0xff7a45, emissive: 0x8f2508, emissiveIntensity: 0.8, roughness: 0.5 });
  const visor = new THREE.MeshStandardMaterial({ color: 0xffb34d, emissive: 0xff5a1f, emissiveIntensity: 3 });

  const addPart = (geometry: THREE.BufferGeometry, material: THREE.Material, position: [number, number, number], part: string): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.castShadow = true;
    mesh.userData.part = part;
    group.add(mesh);
    hitMeshes.push(mesh);
    return mesh;
  };

  addPart(new THREE.CapsuleGeometry(0.34, 0.65, 4, 8), uniform, [0, 1.15, 0], 'body');
  addPart(new THREE.BoxGeometry(0.62, 0.55, 0.42), armor, [0, 1.2, -0.02], 'body');
  addPart(new THREE.BoxGeometry(0.46, 0.12, 0.06), accent, [0, 1.28, -0.25], 'body');
  addPart(new THREE.BoxGeometry(0.24, 0.18, 0.38), armor, [-0.43, 1.46, 0], 'body');
  addPart(new THREE.BoxGeometry(0.24, 0.18, 0.38), armor, [0.43, 1.46, 0], 'body');
  addPart(new THREE.SphereGeometry(0.23, 12, 8), uniform, [0, 1.83, 0], 'head');
  addPart(new THREE.BoxGeometry(0.3, 0.09, 0.08), visor, [0, 1.85, -0.2], 'head');

  const leftLeg = addPart(new THREE.BoxGeometry(0.18, 0.75, 0.22), uniform, [-0.18, 0.38, 0], 'body');
  const rightLeg = addPart(new THREE.BoxGeometry(0.18, 0.75, 0.22), uniform, [0.18, 0.38, 0], 'body');
  leftLeg.rotation.x = 0.08;
  rightLeg.rotation.x = -0.08;

  const leftArm = addPart(new THREE.BoxGeometry(0.14, 0.7, 0.16), uniform, [-0.46, 1.15, 0], 'body');
  const rightArm = addPart(new THREE.BoxGeometry(0.14, 0.7, 0.16), uniform, [0.46, 1.15, 0], 'body');
  leftArm.rotation.z = -0.18;
  rightArm.rotation.z = 0.18;

  addPart(new THREE.BoxGeometry(0.2, 0.1, 0.24), accent, [-0.18, 0.62, 0], 'body');
  addPart(new THREE.BoxGeometry(0.2, 0.1, 0.24), accent, [0.18, 0.62, 0], 'body');
  addPart(new THREE.BoxGeometry(0.12, 0.14, 0.75), armor, [0.34, 1.18, -0.34], 'body');

  const marker = new THREE.Mesh(
    new THREE.ConeGeometry(0.12, 0.26, 4),
    new THREE.MeshBasicMaterial({ color: 0xff8a3d }),
  );
  marker.position.set(0, 2.25, 0);
  marker.rotation.x = Math.PI;
  group.add(marker);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.52, 24),
    new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  group.add(ring);

  return { group, hitMeshes };
}

export function createWeaponModel(): WeaponModel {
  const group = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: 0x53636e, roughness: 0.35, metalness: 0.7, emissive: 0x101820, emissiveIntensity: 0.35 });
  const polymer = new THREE.MeshStandardMaterial({ color: 0x303b42, roughness: 0.75, emissive: 0x0b1115, emissiveIntensity: 0.3 });
  const accent = new THREE.MeshStandardMaterial({ color: 0x7cebf5, emissive: 0x2bb7c9, emissiveIntensity: 1.4 });

  const addPart = (size: [number, number, number], position: [number, number, number], material: THREE.Material, rotation: [number, number, number] = [0, 0, 0]): THREE.Mesh => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
    mesh.position.set(...position);
    mesh.rotation.set(...rotation);
    group.add(mesh);
    return mesh;
  };

  addPart([0.2, 0.18, 0.72], [0, 0, -0.18], body);
  addPart([0.16, 0.12, 0.5], [0, 0.02, -0.72], polymer);
  addPart([0.12, 0.12, 0.42], [0, 0.02, -1.08], body);
  addPart([0.18, 0.2, 0.38], [0, -0.02, 0.28], polymer);
  addPart([0.14, 0.34, 0.18], [0, -0.22, 0.02], polymer, [-0.18, 0, 0]);
  addPart([0.16, 0.38, 0.22], [0, -0.25, -0.2], polymer, [0.12, 0, 0]);
  addPart([0.08, 0.12, 0.26], [0, 0.16, -0.18], body);
  addPart([0.1, 0.04, 0.08], [0, 0.24, -0.18], accent);
  addPart([0.22, 0.03, 0.32], [0, 0.11, -0.52], accent);
  addPart([0.24, 0.04, 0.4], [0, -0.1, -0.2], accent);
  addPart([0.06, 0.06, 0.5], [0.11, 0.02, -0.72], accent);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.58, 10), body);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.02, -1.36);
  group.add(barrel);

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.02, -1.68);
  group.add(muzzle);

  const muzzleFlash = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95 }),
  );
  muzzleFlash.position.copy(muzzle.position);
  muzzleFlash.visible = false;
  group.add(muzzleFlash);

  const muzzleLight = new THREE.PointLight(0xffa64d, 0, 4);
  muzzleLight.position.copy(muzzle.position);
  group.add(muzzleLight);

  const fillLight = new THREE.PointLight(0xbfefff, 1.2, 2, 2);
  fillLight.position.set(0.3, 0.4, 0.4);
  group.add(fillLight);

  return { group, muzzle, muzzleFlash, muzzleLight };
}

export function createHealthBar(): HealthBar {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 16;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Missing health bar context');
  const texture = new THREE.CanvasTexture(canvas);
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.1, 0.14, 1);

  const setRatio = (ratio: number): void => {
    const clamped = THREE.MathUtils.clamp(ratio, 0, 1);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = 'rgba(5, 10, 15, 0.85)';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = clamped > 0.5 ? '#7cebf5' : clamped > 0.25 ? '#ffb34d' : '#ff5a4d';
    context.fillRect(2, 2, (canvas.width - 4) * clamped, canvas.height - 4);
    texture.needsUpdate = true;
  };

  setRatio(1);

  return {
    sprite,
    setRatio,
    dispose: () => {
      texture.dispose();
      material.dispose();
    },
  };
}
