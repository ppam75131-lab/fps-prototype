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

  scene.add(new THREE.HemisphereLight(0xa9cfff, 0x11151a, 1.35));

  const sun = new THREE.DirectionalLight(0xffdfb5, 2.1);
  sun.position.set(24, 36, 18);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -45;
  sun.shadow.camera.right = 45;
  sun.shadow.camera.top = 45;
  sun.shadow.camera.bottom = -45;
  scene.add(sun);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 90),
    new THREE.MeshStandardMaterial({ color: 0x171e23, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  world.raycastMeshes.push(ground);

  const grid = new THREE.GridHelper(90, 90, 0x31454f, 0x202d34);
  grid.position.y = 0.012;
  scene.add(grid);

  const concrete = new THREE.MeshStandardMaterial({ color: 0x3b454b, roughness: 0.92 });
  const darkConcrete = new THREE.MeshStandardMaterial({ color: 0x242d33, roughness: 0.95 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x46545c, roughness: 0.55, metalness: 0.45 });
  const crate = new THREE.MeshStandardMaterial({ color: 0x514b3d, roughness: 0.9 });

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

  const beaconMaterial = new THREE.MeshBasicMaterial({ color: 0xff9d4d });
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
  const uniform = new THREE.MeshStandardMaterial({ color: 0x293238, roughness: 0.86 });
  const armor = new THREE.MeshStandardMaterial({ color: 0x3d484d, roughness: 0.7, metalness: 0.15 });
  const visor = new THREE.MeshStandardMaterial({ color: 0xff8a3d, emissive: 0xff5a1f, emissiveIntensity: 2 });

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

  addPart(new THREE.BoxGeometry(0.12, 0.14, 0.75), armor, [0.34, 1.18, -0.34], 'body');

  return { group, hitMeshes };
}

export function createWeaponModel(): WeaponModel {
  const group = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: 0x252d32, roughness: 0.48, metalness: 0.65 });
  const polymer = new THREE.MeshStandardMaterial({ color: 0x151b1f, roughness: 0.85 });
  const accent = new THREE.MeshStandardMaterial({ color: 0x55d6e8, emissive: 0x1b7f8c, emissiveIntensity: 0.7 });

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

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.58, 10), body);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.02, -1.36);
  group.add(barrel);

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.02, -1.68);
  group.add(muzzle);

  const muzzleFlash = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95 }),
  );
  muzzleFlash.position.copy(muzzle.position);
  muzzleFlash.visible = false;
  group.add(muzzleFlash);

  const muzzleLight = new THREE.PointLight(0xffa64d, 0, 4);
  muzzleLight.position.copy(muzzle.position);
  group.add(muzzleLight);

  return { group, muzzle, muzzleFlash, muzzleLight };
}
