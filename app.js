import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import {
  GRID_X,
  GRID_Y,
  toWorldX,
  toWorldZ,
  DIMENSIONS,
  FLOORS,
  CAMERA_PRESETS,
  PROJECT_INFO,
} from './building-data.js';

// ============================================================================
// 1. SCENE, CAMERA, RENDERER & CONTROLS
// ============================================================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xcfe0f2);
scene.fog = new THREE.FogExp2(0xcfe0f2, 0.0022);

const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.5, 900);
camera.position.set(98, 62, 104);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.target.set(0, 36, 0);
controls.maxDistance = 360;
controls.minDistance = 2.5;
controls.maxPolarAngle = Math.PI * 0.92; // Cho phép xoay tự do mọi góc kể cả nhìn từ dưới tầng hầm lên

// ============================================================================
// 2. ENVIRONMENT & LIGHTING
// ============================================================================
const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x475569, 0.9);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff7ed, 2.2);
sunLight.position.set(95, 130, 85);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 20;
sunLight.shadow.camera.far = 360;
const d = 110;
sunLight.shadow.camera.left = -d;
sunLight.shadow.camera.right = d;
sunLight.shadow.camera.top = d;
sunLight.shadow.camera.bottom = -d;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);

const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.65);
fillLight.position.set(-80, 60, -70);
scene.add(fillLight);

// Under-canopy warm accent lights (visible especially at night)
const canopyLights = [];
const canopyLightCoords = [
  [-12, 3.8, 16.5],
  [0, 3.8, 17.5],
  [12, 3.8, 16.2],
  [23, 3.8, 9.0],
  [30.5, 3.8, -5.0],
];
canopyLightCoords.forEach(([lx, ly, lz]) => {
  const pt = new THREE.PointLight(0xffd28a, 0, 26, 1.5);
  pt.position.set(lx, ly, lz);
  scene.add(pt);
  canopyLights.push(pt);
});

// ============================================================================
// 3. SHARED MATERIALS
// ============================================================================
const materials = {
  concreteSlab: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85, metalness: 0.05 }),
  concreteBasement: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9, metalness: 0.05 }),
  retainingWall: new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.85,
    transparent: true,
    opacity: 0.32,
    side: THREE.DoubleSide,
  }),
  coreConcrete: new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 }),
  column: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.75 }),
  // Facade materials
  glassDay: new THREE.MeshPhysicalMaterial({
    color: 0x264b6e,
    roughness: 0.08,
    metalness: 0.25,
    transmission: 0.28,
    opacity: 0.86,
    transparent: true,
    reflectivity: 0.9,
  }),
  glassZigzag: new THREE.MeshPhysicalMaterial({
    color: 0x1e4068,
    roughness: 0.06,
    metalness: 0.35,
    transmission: 0.22,
    opacity: 0.88,
    transparent: true,
    reflectivity: 0.95,
  }),
  glassRetail: new THREE.MeshPhysicalMaterial({
    color: 0x3b6998,
    roughness: 0.06,
    metalness: 0.15,
    opacity: 0.65,
    transparent: true,
  }),
  mullionDark: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.75 }),
  finStone: new THREE.MeshStandardMaterial({ color: 0xe6e2da, roughness: 0.45, metalness: 0.12 }),
  spandrel: new THREE.MeshStandardMaterial({ color: 0x283547, roughness: 0.4, metalness: 0.5 }),
  canopyMetal: new THREE.MeshStandardMaterial({ color: 0x181c24, roughness: 0.35, metalness: 0.72 }),
  tensionRod: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.9 }),
  canopyLed: new THREE.MeshStandardMaterial({
    color: 0xfff3d6,
    emissive: 0xffc978,
    emissiveIntensity: 0.4,
    roughness: 0.2,
  }),
  // Floor 12 highlight
  f12Beam: new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.35,
    roughness: 0.4,
  }),
  f12VoidZone: new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  }),
  f12Railing: new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.45,
    roughness: 0.1,
  }),
  // Night interior glow panels
  interiorWarm: new THREE.MeshStandardMaterial({
    color: 0x334155,
    emissive: 0xffd59e,
    emissiveIntensity: 0.0,
    roughness: 0.9,
  }),
  interiorCool: new THREE.MeshStandardMaterial({
    color: 0x334155,
    emissive: 0xdbeafe,
    emissiveIntensity: 0.0,
    roughness: 0.9,
  }),
  // Podium / Crown warm 3000K linear LED
  ledPodiumWarm: new THREE.MeshStandardMaterial({
    color: 0xffe4b5,
    emissive: 0xffb347,
    emissiveIntensity: 0.0,
    roughness: 0.2,
  }),
};

// Dynamic DMX LED strip materials (12 columns/phases for smooth DMX wave)
const dmxStripMaterials = [];
for (let i = 0; i < 16; i++) {
  dmxStripMaterials.push(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffc570,
      emissiveIntensity: 0.0,
      roughness: 0.2,
    })
  );
}

// ============================================================================
// 4. ROOT GROUPS
// ============================================================================
const buildingRoot = new THREE.Group();
buildingRoot.name = 'Building_85_NNKT';
scene.add(buildingRoot);

const siteGroup = new THREE.Group();
siteGroup.name = 'Site_And_Streets';
scene.add(siteGroup);

const basementGroup = new THREE.Group();
basementGroup.name = 'Basements_B1_B4';
buildingRoot.add(basementGroup);

const canopyGroup = new THREE.Group();
canopyGroup.name = 'Canopy_AM_Studio';
buildingRoot.add(canopyGroup);

const ledMasterGroup = new THREE.Group();
ledMasterGroup.name = 'Night_Lighting_PA2';
buildingRoot.add(ledMasterGroup);

const floor12HighlightGroup = new THREE.Group();
floor12HighlightGroup.name = 'Floor12_Void_Highlight';
buildingRoot.add(floor12HighlightGroup);

// Per-floor groups (index matches FLOORS array) for exact slicing
const floorStructureGroups = [];
const floorFacadeGroups = [];

// ============================================================================
// 5. HELPER: CHAMFERED TOWER FOOTPRINT SHAPE (LOWER T1-T12 WITH U-NOTCH & UPPER T13+ SETBACK)
// ============================================================================
const T = DIMENSIONS.tower;
const B = DIMENSIONS.basement;

function isUpperTowerFloor(fl) {
  if (fl.id === 'TUM') return true;
  const match = /^T(\d+)$/.exec(fl.id);
  return match ? parseInt(match[1], 10) >= T.setbackFloor : false;
}

function createFloorFootprintShape(isUpper = false, inset = 0, withFloor12Hole = false) {
  const minX = (isUpper ? T.upperMinX : T.minX) + inset;
  const maxX = T.maxX - inset;
  const minZ = (isUpper ? T.upperMinZ : T.minZ) + inset;
  const maxZ = T.maxZ - inset;
  const c = Math.max(0, T.chamfer - inset * 0.5);

  // THREE.Shape lives in XY; when rotated -PI/2 around X, shape.y maps to -world.z
  // So shapeY = -worldZ
  const shape = new THREE.Shape();
  shape.moveTo(minX, -minZ);          // NW
  shape.lineTo(maxX, -minZ);          // NE
  shape.lineTo(maxX, -(maxZ - c));    // East chamfer start
  shape.lineTo(maxX - c, -maxZ);      // South chamfer end
  shape.lineTo(minX, -maxZ);          // SW
  shape.closePath();

  if (withFloor12Hole && !isUpper) {
    const v = DIMENSIONS.floor12Void;
    const hMinX = Math.max(v.minX, minX + 0.25);
    const hMaxX = Math.min(v.maxX, maxX - 0.25);
    const hMinZ = Math.max(v.minZ, minZ + 0.25);
    const hMaxZ = Math.min(v.maxZ, maxZ - 0.25);
    if (hMaxX > hMinX + 0.5 && hMaxZ > hMinZ + 0.5) {
      const hole = new THREE.Path();
      hole.moveTo(hMinX, -hMinZ);
      hole.lineTo(hMaxX, -hMinZ);
      hole.lineTo(hMaxX, -hMaxZ);
      hole.lineTo(hMinX, -hMaxZ);
      hole.closePath();
      shape.holes.push(hole);
    }
  }
  return shape;
}

function extrudeHorizontalSlab(shape, thickness, yBottom, material) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.y = yBottom;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// ============================================================================
// 6. BUILD 4 BASEMENTS (B1–B4 + PIT + RAMPS + COLUMNS)
// ============================================================================
function buildBasements() {
  const bw = B.width;
  const bd = B.depth;
  const bcx = (B.minX + B.maxX) / 2;
  const bcz = (B.minZ + B.maxZ) / 2;

  // Basement slabs B4 -> B1
  const basementFloors = FLOORS.filter((f) => f.zone === 'basement');
  basementFloors.forEach((fl, idx) => {
    const fGroup = new THREE.Group();
    fGroup.name = `Floor_${fl.id}`;
    basementGroup.add(fGroup);
    floorStructureGroups[idx] = fGroup;
    floorFacadeGroups[idx] = new THREE.Group(); // empty placeholder for basement facade

    const slabThickness = fl.id === 'B4' ? 0.9 : 0.35;
    const slabGeo = new THREE.BoxGeometry(bw, slabThickness, bd);
    const slab = new THREE.Mesh(slabGeo, materials.concreteBasement);
    slab.position.set(bcx, fl.y - slabThickness / 2, bcz);
    slab.receiveShadow = true;
    fGroup.add(slab);

    // Subtle parking bay lines on each basement floor
    const lineMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.28 });
    const linePts = [];
    for (let x = B.minX + 4; x <= B.maxX - 4; x += 5.5) {
      linePts.push(new THREE.Vector3(x, fl.y + 0.03, B.minZ + 2.5));
      linePts.push(new THREE.Vector3(x, fl.y + 0.03, B.minZ + 8.0));
      linePts.push(new THREE.Vector3(x, fl.y + 0.03, B.maxZ - 8.0));
      linePts.push(new THREE.Vector3(x, fl.y + 0.03, B.maxZ - 2.5));
    }
    const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
    fGroup.add(new THREE.LineSegments(lineGeo, lineMat));

    // Columns across full X0-X9 x Y0-Y5 grid
    const colGeo = new THREE.BoxGeometry(0.75, fl.height, 0.75);
    GRID_X.forEach((gx) => {
      GRID_Y.forEach((gy) => {
        const col = new THREE.Mesh(colGeo, materials.column);
        col.position.set(toWorldX(gx.pos), fl.y + fl.height / 2, toWorldZ(gy.pos));
        fGroup.add(col);
      });
    });

    // Central core walls inside basement
    const coreW = DIMENSIONS.core.maxX - DIMENSIONS.core.minX;
    const coreD = DIMENSIONS.core.maxZ - DIMENSIONS.core.minZ;
    const coreMesh = new THREE.Mesh(
      new THREE.BoxGeometry(coreW, fl.height, coreD),
      materials.coreConcrete
    );
    coreMesh.position.set(
      (DIMENSIONS.core.minX + DIMENSIONS.core.maxX) / 2,
      fl.y + fl.height / 2,
      (DIMENSIONS.core.minZ + DIMENSIONS.core.maxZ) / 2
    );
    fGroup.add(coreMesh);

    // Car ramp segment connecting this basement to the one above (west-rear X0-X1)
    const rampW = 5.4;
    const rampLen = Math.hypot(16.0, fl.height);
    const rampGeo = new THREE.BoxGeometry(rampW, 0.25, rampLen);
    const ramp = new THREE.Mesh(rampGeo, materials.concreteSlab);
    ramp.position.set(B.minX + 3.4, fl.y + fl.height / 2, B.minZ + 12.5);
    ramp.rotation.x = Math.atan2(fl.height, 16.0);
    fGroup.add(ramp);
  });

  // Elevator pit at -17.0m under core
  const pitW = DIMENSIONS.core.maxX - DIMENSIONS.core.minX + 0.8;
  const pitD = DIMENSIONS.core.maxZ - DIMENSIONS.core.minZ + 0.8;
  const pitH = 2.4;
  const pitMesh = new THREE.Mesh(new THREE.BoxGeometry(pitW, pitH, pitD), materials.coreConcrete);
  pitMesh.position.set(
    (DIMENSIONS.core.minX + DIMENSIONS.core.maxX) / 2,
    -14.6 - pitH / 2,
    (DIMENSIONS.core.minZ + DIMENSIONS.core.maxZ) / 2
  );
  basementGroup.add(pitMesh);

  // Perimeter retaining diaphragm wall (semi-transparent so user can see inside)
  const wallH = 14.6;
  const wallT = 0.6;
  const northW = new THREE.Mesh(new THREE.BoxGeometry(bw, wallH, wallT), materials.retainingWall);
  northW.position.set(bcx, -wallH / 2, B.minZ);
  const southW = new THREE.Mesh(new THREE.BoxGeometry(bw, wallH, wallT), materials.retainingWall);
  southW.position.set(bcx, -wallH / 2, B.maxZ);
  const westW = new THREE.Mesh(new THREE.BoxGeometry(wallT, wallH, bd), materials.retainingWall);
  westW.position.set(B.minX, -wallH / 2, bcz);
  const eastW = new THREE.Mesh(new THREE.BoxGeometry(wallT, wallH, bd), materials.retainingWall);
  eastW.position.set(B.maxX, -wallH / 2, bcz);
  basementGroup.add(northW, southW, westW, eastW);

  // Basement wireframe outline for clarity
  const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(bw, wallH, bd));
  const outline = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 })
  );
  outline.position.set(bcx, -wallH / 2, bcz);
  // Subtle fill light inside basements so B1-B4 slabs & columns are always clearly visible
  const basementFillLight = new THREE.PointLight(0xe0f2fe, 14, 90, 1.2);
  basementFillLight.position.set(bcx, -6.5, bcz);
  basementGroup.add(basementFillLight);
}

// ============================================================================
// 7. BUILD TOWER STRUCTURE, FLOOR 12 VOID & FACADES (VK1 + VK3 ZIGZAG)
// ============================================================================
function buildTowerAndFacades() {
  const lowerShape = createFloorFootprintShape(false, 0, false);
  const upperShape = createFloorFootprintShape(true, 0, false);
  const floor12Shape = createFloorFootprintShape(false, 0, true);
  const tumShape = createFloorFootprintShape(true, 3.2, false);

  const coreW = DIMENSIONS.core.maxX - DIMENSIONS.core.minX;
  const coreD = DIMENSIONS.core.maxZ - DIMENSIONS.core.minZ;
  const coreX = (DIMENSIONS.core.minX + DIMENSIONS.core.maxX) / 2;
  const coreZ = (DIMENSIONS.core.minZ + DIMENSIONS.core.maxZ) / 2;

  // Tower column grid (X1-X8 x Y1-Y3)
  const towerGridX = GRID_X.slice(1, 9);
  const towerGridY = GRID_Y.slice(1, 4);

  FLOORS.forEach((fl, idx) => {
    if (fl.zone === 'basement') return;

    const sGroup = new THREE.Group();
    sGroup.name = `Struct_${fl.id}`;
    buildingRoot.add(sGroup);
    floorStructureGroups[idx] = sGroup;

    const fGroup = new THREE.Group();
    fGroup.name = `Facade_${fl.id}`;
    buildingRoot.add(fGroup);
    floorFacadeGroups[idx] = fGroup;

    const isTum = fl.id === 'TUM';
    const isT12 = fl.id === 'T12';
    const isT13 = fl.id === 'T13';
    const isT1 = fl.id === 'T1';
    const isUpper = isUpperTowerFloor(fl);

    // 1. Structural Slab
    const slabShape = isTum ? tumShape : isT12 ? floor12Shape : isUpper ? upperShape : lowerShape;
    const slabH = isT1 ? 0.35 : 0.28;
    const slab = extrudeHorizontalSlab(slabShape, slabH, fl.y, materials.concreteSlab);
    sGroup.add(slab);

    // 1b. Tầng 12 Setback Terrace Roof & Parapet (+45.5m) attached to T13 so slicing at T12 still opens the Floor 12 void
    if (isT13) {
      buildSetbackTerraceT12(sGroup, fGroup, fl.y);
    }

    // 2. Central Elevator / Stair Core
    const coreMesh = new THREE.Mesh(
      new THREE.BoxGeometry(coreW, fl.height, coreD),
      materials.coreConcrete
    );
    coreMesh.position.set(coreX, fl.y + fl.height / 2, coreZ);
    coreMesh.castShadow = true;
    coreMesh.receiveShadow = true;
    sGroup.add(coreMesh);

    // 3. Structural Columns
    if (!isTum) {
      const colGeo = new THREE.BoxGeometry(0.65, fl.height, 0.65);
      towerGridX.forEach((gx) => {
        towerGridY.forEach((gy) => {
          const cx = toWorldX(gx.pos);
          const cz = toWorldZ(gy.pos);
          // Skip column outside SE chamfer
          if (cx + cz > T.maxX + T.maxZ - T.chamfer - 0.8) return;
          // Skip columns outside upper tower footprint (X1 and Y3 from T13 upward)
          if (isUpper && (cx < T.upperMinX + 0.2 || cz < T.upperMinZ + 0.2)) return;
          // Skip interior column inside Floor 12 void (X2 is between X1-X3, Y2-Y3)
          if (isT12) {
            const v = DIMENSIONS.floor12Void;
            if (cx > v.minX + 0.5 && cx < v.maxX - 0.5 && cz > v.minZ + 0.5 && cz < v.maxZ - 0.5) {
              return;
            }
          }
          const col = new THREE.Mesh(colGeo, materials.column);
          col.position.set(cx, fl.y + fl.height / 2, cz);
          col.castShadow = true;
          sGroup.add(col);
        });
      });
    }

    // 4. Special Floor 12 Void Details (Reinforced Perimeter Beams + Glass Balustrade)
    if (isT12) {
      buildFloor12Details(sGroup);
    }

    // 5. Interior illuminated ceiling/room bands (for realistic night depth)
    if (!isTum) {
      const innerShape = createFloorFootprintShape(isUpper, 1.6, isT12);
      const innerH = fl.height - 0.7;
      const matInt = (idx % 3 === 0) ? materials.interiorCool : materials.interiorWarm;
      const innerBlock = extrudeHorizontalSlab(innerShape, innerH * 0.45, fl.y + fl.height * 0.52, matInt);
      innerBlock.castShadow = false;
      innerBlock.receiveShadow = false;
      fGroup.add(innerBlock);
    }

    // 6. Facades (VK1 straight walls + VK3 45° sawtooth/zigzag corner + North U-notch & T13+ setbacks)
    if (isT1) {
      buildPodiumFacade(fGroup, fl);
    } else if (!isTum) {
      buildStandardFloorFacade(fGroup, fl, idx, isUpper);
    } else {
      buildRoofAndTum(sGroup, fGroup, fl);
    }
  });
}

function buildSetbackTerraceT12(sGroup, fGroup, terraceY) {
  // Mái giật cấp tầng 12 (SÀN NGĂN CHÁY REI150 tại +45.5m)
  const terraceDeckMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.82, metalness: 0.08 });
  const deckShape = createFloorFootprintShape(false, 0.05, false);
  const deck = extrudeHorizontalSlab(deckShape, 0.22, terraceY - 0.04, terraceDeckMat);
  sGroup.add(deck);

  // Tường lan can / parapet cao 1.15m bao quanh phần sân thượng tầng 12 bị giật vào ở góc Tây Bắc & mặt Bắc
  const pH = 1.15;
  const pT = 0.28;
  const pY = terraceY + pH / 2 + 0.14;

  function addParapet(x1, z1, x2, z2) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.1) return;
    const isX = Math.abs(dx) >= Math.abs(dz);
    const geo = isX ? new THREE.BoxGeometry(len + pT, pH, pT) : new THREE.BoxGeometry(pT, pH, len + pT);
    const mesh = new THREE.Mesh(geo, materials.finStone);
    mesh.position.set((x1 + x2) / 2, pY, (z1 + z2) / 2);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    fGroup.add(mesh);

    const capGeo = isX
      ? new THREE.BoxGeometry(len + pT + 0.06, 0.08, pT + 0.08)
      : new THREE.BoxGeometry(pT + 0.08, 0.08, len + pT + 0.06);
    const cap = new THREE.Mesh(capGeo, materials.mullionDark);
    cap.position.set((x1 + x2) / 2, pY + pH / 2 + 0.04, (z1 + z2) / 2);
    fGroup.add(cap);
  }

  // Viền sân thượng phía Tây (-28.2), đoạn quay vào phía Nam (-28.2 -> -19.8), mặt Bắc thẳng (-13.8) và đoạn quay vào phía Đông (-13.8 -> -9.8)
  addParapet(T.minX, T.maxZ, T.upperMinX, T.maxZ);
  addParapet(T.minX, T.minZ, T.minX, T.maxZ);
  addParapet(T.minX, T.minZ, T.maxX, T.minZ);
  addParapet(T.maxX, T.minZ, T.maxX, T.upperMinZ);
}

function buildFloor12Details(sGroup) {
  const v = DIMENSIONS.floor12Void;
  const y = v.elevation;
  const beamH = 0.85;
  const beamW = 0.55;
  const vw = v.maxX - v.minX;
  const vd = v.maxZ - v.minZ;
  const vcx = (v.minX + v.maxX) / 2;
  const vcz = (v.minZ + v.maxZ) / 2;

  // 4 reinforced perimeter beams (dầm biên gia cường) around the 17.2m x 12.0m opening
  const northBeam = new THREE.Mesh(new THREE.BoxGeometry(vw + beamW, beamH, beamW), materials.f12Beam);
  northBeam.position.set(vcx, y - beamH / 2 + 0.25, v.minZ);
  const southBeam = new THREE.Mesh(new THREE.BoxGeometry(vw + beamW, beamH, beamW), materials.f12Beam);
  southBeam.position.set(vcx, y - beamH / 2 + 0.25, v.maxZ);
  const westBeam = new THREE.Mesh(new THREE.BoxGeometry(beamW, beamH, vd + beamW), materials.f12Beam);
  westBeam.position.set(v.minX, y - beamH / 2 + 0.25, vcz);
  const eastBeam = new THREE.Mesh(new THREE.BoxGeometry(beamW, beamH, vd + beamW), materials.f12Beam);
  eastBeam.position.set(v.maxX, y - beamH / 2 + 0.25, vcz);
  sGroup.add(northBeam, southBeam, westBeam, eastBeam);

  // Glass safety balustrade along the void perimeter (1.1m high)
  const railH = 1.1;
  const railNorth = new THREE.Mesh(new THREE.BoxGeometry(vw, railH, 0.06), materials.f12Railing);
  railNorth.position.set(vcx, y + 0.28 + railH / 2, v.minZ + 0.15);
  const railSouth = new THREE.Mesh(new THREE.BoxGeometry(vw, railH, 0.06), materials.f12Railing);
  railSouth.position.set(vcx, y + 0.28 + railH / 2, v.maxZ - 0.15);
  const railEast = new THREE.Mesh(new THREE.BoxGeometry(0.06, railH, vd), materials.f12Railing);
  railEast.position.set(v.maxX - 0.15, y + 0.28 + railH / 2, vcz);
  sGroup.add(railNorth, railSouth, railEast);

  // Toggleable Glowing Highlight Volume for the Floor 12 Void
  const zoneGeo = new THREE.BoxGeometry(vw - 0.2, v.height - 0.1, vd - 0.2);
  const zoneMesh = new THREE.Mesh(zoneGeo, materials.f12VoidZone);
  zoneMesh.position.set(vcx, y + v.height / 2, vcz);
  floor12HighlightGroup.add(zoneMesh);

  const wireEdges = new THREE.EdgesGeometry(zoneGeo);
  const wireMesh = new THREE.LineSegments(
    wireEdges,
    new THREE.LineBasicMaterial({ color: 0xfbbf24 })
  );
  wireMesh.position.copy(zoneMesh.position);
  floor12HighlightGroup.add(wireMesh);
}

function buildPodiumFacade(fGroup, fl) {
  const h = fl.height;
  const yMid = fl.y + h / 2;
  const inset = 0.7;

  // Front straight glass storefront (Y1)
  const frontLen = T.width - T.chamfer - inset;
  const frontX = T.minX + inset + frontLen / 2;
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(frontLen, h, 0.12), materials.glassRetail);
  frontGlass.position.set(frontX, yMid, T.maxZ - inset);
  fGroup.add(frontGlass);

  // East straight glass storefront (X8)
  const eastLen = T.depth - T.chamfer - inset;
  const eastZ = T.minZ + inset + eastLen / 2;
  const eastGlass = new THREE.Mesh(new THREE.BoxGeometry(0.12, h, eastLen), materials.glassRetail);
  eastGlass.position.set(T.maxX - inset, yMid, eastZ);
  fGroup.add(eastGlass);

  // 45° Corner storefront glass
  const diagLen = T.chamfer * Math.SQRT2;
  const cornerGlass = new THREE.Mesh(new THREE.BoxGeometry(diagLen, h, 0.12), materials.glassRetail);
  cornerGlass.position.set(T.maxX - T.chamfer / 2 - 0.5, yMid, T.maxZ - T.chamfer / 2 - 0.5);
  cornerGlass.rotation.y = Math.PI / 4;
  fGroup.add(cornerGlass);

  // Rear & West podium walls (mặt Bắc phẳng)
  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(T.width - 1.4, h, 0.15), materials.spandrel);
  rearGlass.position.set(0, yMid, T.minZ + inset);
  const westGlass = new THREE.Mesh(new THREE.BoxGeometry(0.15, h, T.depth - 1.4), materials.spandrel);
  westGlass.position.set(T.minX + inset, yMid, 0);
  fGroup.add(rearGlass, westGlass);

  // Dark aluminum vertical mullions along front & east podium
  const mulGeo = new THREE.BoxGeometry(0.14, h, 0.24);
  for (let x = T.minX + 1.5; x < T.maxX - T.chamfer; x += 2.4) {
    const m = new THREE.Mesh(mulGeo, materials.mullionDark);
    m.position.set(x, yMid, T.maxZ - inset + 0.05);
    fGroup.add(m);
  }
}

function buildStandardFloorFacade(fGroup, fl, floorIdx, isUpper = false) {
  const h = fl.height;
  const yMid = fl.y + h / 2;
  const spandrelH = 0.62;
  const glassH = h - spandrelH;
  const glassY = fl.y + spandrelH / 2 + glassH / 2;

  const activeMinX = isUpper ? T.upperMinX : T.minX;
  const activeMinZ = isUpper ? T.upperMinZ : T.minZ;
  const activeDepth = T.maxZ - activeMinZ;
  const activeWidth = T.maxX - activeMinX;

  // --- A. FRONT STRAIGHT FACADE (Y1, South +Z) ---
  const frontStart = activeMinX;
  const frontEnd = T.maxX - T.chamfer;
  const frontLen = frontEnd - frontStart;
  const frontCx = (frontStart + frontEnd) / 2;

  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(frontLen, glassH, 0.12), materials.glassDay);
  frontGlass.position.set(frontCx, glassY, T.maxZ - 0.1);
  fGroup.add(frontGlass);

  const frontSpandrel = new THREE.Mesh(new THREE.BoxGeometry(frontLen, spandrelH, 0.22), materials.spandrel);
  frontSpandrel.position.set(frontCx, fl.y + spandrelH / 2, T.maxZ - 0.08);
  fGroup.add(frontSpandrel);

  // Vertical fins & mullions along front (1.2m glass module, strong fins every 2.4m)
  const finGeo = new THREE.BoxGeometry(0.24, h, 0.58);
  const mulGeo = new THREE.BoxGeometry(0.08, glassH, 0.18);
  let finCount = 0;
  for (let x = frontStart + 0.4; x <= frontEnd - 0.2; x += 1.2) {
    if (finCount % 2 === 0) {
      const fin = new THREE.Mesh(finGeo, materials.finStone);
      fin.position.set(x, yMid, T.maxZ + 0.18);
      fin.castShadow = true;
      fGroup.add(fin);
    } else {
      const mul = new THREE.Mesh(mulGeo, materials.mullionDark);
      mul.position.set(x, glassY, T.maxZ - 0.02);
      fGroup.add(mul);
    }
    finCount++;
  }

  // --- B. EAST STRAIGHT FACADE (X8, +X Ngụy Như Kon Tum) ---
  const eastStart = activeMinZ;
  const eastEnd = T.maxZ - T.chamfer;
  const eastLen = eastEnd - eastStart;
  const eastCz = (eastStart + eastEnd) / 2;

  const eastGlass = new THREE.Mesh(new THREE.BoxGeometry(0.12, glassH, eastLen), materials.glassDay);
  eastGlass.position.set(T.maxX - 0.1, glassY, eastCz);
  fGroup.add(eastGlass);

  const eastSpandrel = new THREE.Mesh(new THREE.BoxGeometry(0.22, spandrelH, eastLen), materials.spandrel);
  eastSpandrel.position.set(T.maxX - 0.08, fl.y + spandrelH / 2, eastCz);
  fGroup.add(eastSpandrel);

  const eastFinGeo = new THREE.BoxGeometry(0.58, h, 0.24);
  let eFinCount = 0;
  for (let z = eastStart + 0.4; z <= eastEnd - 0.2; z += 1.2) {
    if (eFinCount % 2 === 0) {
      const fin = new THREE.Mesh(eastFinGeo, materials.finStone);
      fin.position.set(T.maxX + 0.18, yMid, z);
      fin.castShadow = true;
      fGroup.add(fin);
    }
    eFinCount++;
  }

  // --- C. REAR FACADE (Y3, North -Z) & WEST FACADE (X1/X2, -X) ---
  function addNorthSegment(xStart, xEnd, zPos) {
    const segLen = xEnd - xStart;
    const segCx = (xStart + xEnd) / 2;
    const g = new THREE.Mesh(new THREE.BoxGeometry(segLen, glassH, 0.12), materials.glassDay);
    g.position.set(segCx, glassY, zPos + 0.1);
    const s = new THREE.Mesh(new THREE.BoxGeometry(segLen, spandrelH, 0.22), materials.spandrel);
    s.position.set(segCx, fl.y + spandrelH / 2, zPos + 0.08);
    fGroup.add(g, s);
    for (let x = xStart + 0.6; x <= xEnd - 0.6; x += 2.4) {
      const fin = new THREE.Mesh(finGeo, materials.finStone);
      fin.position.set(x, yMid, zPos - 0.14);
      fGroup.add(fin);
    }
  }

  // Mặt Bắc (-Z) phẳng: T2-T12 tại z = -13.8, T13-T22 giật lùi 4.0m vào z = -9.8
  addNorthSegment(activeMinX, T.maxX, activeMinZ);

  // Mặt Tây (-X): đặt tại -28.2 (T2-T12) hoặc giật lùi 8.4m vào -19.8 (T13-T22)
  const westCz = (activeMinZ + T.maxZ) / 2;
  const westGlass = new THREE.Mesh(new THREE.BoxGeometry(0.12, glassH, activeDepth), materials.glassDay);
  westGlass.position.set(activeMinX + 0.1, glassY, westCz);
  const westSpandrel = new THREE.Mesh(new THREE.BoxGeometry(0.22, spandrelH, activeDepth), materials.spandrel);
  westSpandrel.position.set(activeMinX + 0.08, fl.y + spandrelH / 2, westCz);
  fGroup.add(westGlass, westSpandrel);

  for (let z = activeMinZ + 0.6; z <= T.maxZ - 0.6; z += 2.4) {
    const fin = new THREE.Mesh(eastFinGeo, materials.finStone);
    fin.position.set(activeMinX - 0.14, yMid, z);
    fGroup.add(fin);
  }

  // --- D. ICONIC 45° SAWTOOTH / ZIGZAG GLASS CORNER (VK3) ---
  buildZigzagCornerFloor(fGroup, fl.y, h, floorIdx);
}

function buildZigzagCornerFloor(fGroup, yBottom, h, floorIdx) {
  // Diagonal runs from P0 = (T.maxX - T.chamfer, T.maxZ) to P1 = (T.maxX, T.maxZ - T.chamfer)
  const p0x = T.maxX - T.chamfer;
  const p0z = T.maxZ;
  const p1x = T.maxX;
  const p1z = T.maxZ - T.chamfer;

  const teethCount = 11; // 11 sawtooth modules along ~19.8m diagonal (~1.8m pitch, ~1.27m facet width)
  const dx = (p1x - p0x) / teethCount;
  const dz = (p1z - p0z) / teethCount;
  const facetW = Math.hypot(dx, dz) / Math.SQRT2;
  const yMid = yBottom + h / 2;

  const glassFacetGeo = new THREE.BoxGeometry(facetW, h - 0.14, 0.1);
  const ridgeMullionGeo = new THREE.BoxGeometry(0.14, h, 0.16);
  const transomGeo = new THREE.BoxGeometry(facetW, 0.18, 0.16);

  for (let i = 0; i < teethCount; i++) {
    const ax = p0x + dx * i;
    const az = p0z + dz * i;
    const bx = p0x + dx * (i + 1);
    const bz = p0z + dz * (i + 1);

    // 90° sawtooth apex protrudes outward (+X, +Z) so each tooth has one South-facing (+Z) and one East-facing (+X) facet
    const apexX = bx;
    const apexZ = az;

    // Facet 1: South-facing (+Z) from (ax, az) to (apexX, apexZ)
    const f1 = new THREE.Mesh(glassFacetGeo, materials.glassZigzag);
    f1.position.set((ax + apexX) / 2, yMid, az);
    fGroup.add(f1);

    const t1 = new THREE.Mesh(transomGeo, materials.mullionDark);
    t1.position.set((ax + apexX) / 2, yBottom + 0.1, az + 0.04);
    fGroup.add(t1);

    // Facet 2: East-facing (+X) from (apexX, apexZ) to (bx, bz)
    const f2 = new THREE.Mesh(glassFacetGeo, materials.glassZigzag);
    f2.rotation.y = Math.PI / 2;
    f2.position.set(bx, yMid, (apexZ + bz) / 2);
    fGroup.add(f2);

    const t2 = new THREE.Mesh(transomGeo, materials.mullionDark);
    t2.rotation.y = Math.PI / 2;
    t2.position.set(bx + 0.04, yBottom + 0.1, (apexZ + bz) / 2);
    fGroup.add(t2);

    // Vertical dark aluminum mullion on outer sawtooth ridge
    const ridge = new THREE.Mesh(ridgeMullionGeo, materials.mullionDark);
    ridge.position.set(apexX + 0.03, yMid, apexZ + 0.03);
    fGroup.add(ridge);
  }
}

function buildRoofAndTum(sGroup, fGroup, fl) {
  // Roof parapet wall (+84.7m -> +89.2m main roof + 1.3m parapet = +90.5m) on Upper Tower footprint (T13-T22)
  const parapetH = 1.6;
  const roofY = fl.y + fl.height; // 89.2m

  // Tum mechanical enclosure cladding
  const tumShape = createFloorFootprintShape(true, 3.2, false);
  const tumEnclosure = extrudeHorizontalSlab(tumShape, fl.height, fl.y, materials.spandrel);
  fGroup.add(tumEnclosure);

  // Roof crown parapet around upper tower perimeter
  const outerParapet = extrudeHorizontalSlab(createFloorFootprintShape(true, 0, false), parapetH, fl.y, materials.finStone);
  fGroup.add(outerParapet);

  // Sawtooth glass crown extending slightly above parapet (+84.7 -> +90.8m) matching Phối Cảnh.jpg
  buildZigzagCornerFloor(fGroup, fl.y, fl.height + 1.4, 26);

  // Roof slab on top of Tum (+89.2m)
  const topSlab = extrudeHorizontalSlab(tumShape, 0.35, roofY, materials.concreteSlab);
  sGroup.add(topSlab);
}

// ============================================================================
// 8. BUILD CANOPY (MÁI SẢNH A&M STUDIO: 5 SEGMENTS + TENSION RODS + 3500K LED)
// ============================================================================
function buildCanopy() {
  const C = DIMENSIONS.canopy;
  const yMid = (C.soffitY + C.topY) / 2; // 4.55m
  const thick = C.thickness; // 0.50m
  const stdW = C.standardCantilever; // 3.50m
  const extW = C.entranceCantilever; // 5.20m

  // Helper to add a canopy segment with under-soffit 3500K LED boxes
  function addCanopySegment(x, z, w, d, rotY = 0, ledCount = 4) {
    const segGroup = new THREE.Group();
    segGroup.position.set(x, yMid, z);
    segGroup.rotation.y = rotY;

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, thick, d), materials.canopyMetal);
    body.castShadow = true;
    body.receiveShadow = true;
    segGroup.add(body);

    // Subtle dark metallic edge trim
    const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.1, d + 0.06), materials.mullionDark);
    trim.position.y = thick / 2 - 0.04;
    segGroup.add(trim);

    // Perforated 3500K LED light boxes underneath
    const boxW = (w * 0.72) / ledCount;
    for (let i = 0; i < ledCount; i++) {
      const lx = -w / 2 + (w / (ledCount + 1)) * (i + 1);
      const ledBox = new THREE.Mesh(
        new THREE.BoxGeometry(boxW * 0.78, 0.05, d * 0.48),
        materials.canopyLed
      );
      ledBox.position.set(lx, -thick / 2 - 0.02, 0);
      segGroup.add(ledBox);
    }

    canopyGroup.add(segGroup);
  }

  // Đoạn 1 (Y1 Left: T.minX -> X3)
  const seg1Len = C.entranceMinX - T.minX;
  addCanopySegment(T.minX + seg1Len / 2, T.maxZ + stdW / 2, seg1Len, stdW, 0, 5);

  // Đoạn 2 (Y1 Main Entrance Wing: X3 -> X5, extended 5.20m with angled nose & D76x3 tension rods)
  const seg2Len = C.entranceMaxX - C.entranceMinX;
  const seg2Cx = (C.entranceMinX + C.entranceMaxX) / 2;
  addCanopySegment(seg2Cx, T.maxZ + extW / 2, seg2Len, extW, 0, 6);

  // Angled leading edge fascia (1.8m sloped front nose per A&M Studio section)
  const noseGeo = new THREE.BoxGeometry(seg2Len, 0.22, 1.8);
  const nose = new THREE.Mesh(noseGeo, materials.canopyMetal);
  nose.position.set(seg2Cx, C.topY + 0.16, T.maxZ + extW + 0.75);
  nose.rotation.x = -0.22;
  nose.castShadow = true;
  canopyGroup.add(nose);

  // 6 Inclined D76x3 steel tension rods anchored from canopy front up to Floor 2-3 column line
  const rodRadius = 0.045;
  for (let i = 0; i < 6; i++) {
    const rx = C.entranceMinX + 1.2 + (i * (seg2Len - 2.4)) / 5;
    const pBottom = new THREE.Vector3(rx, C.topY + 0.05, T.maxZ + extW - 0.4);
    const pTop = new THREE.Vector3(rx, 9.2, T.maxZ + 0.05);
    const rodVec = new THREE.Vector3().subVectors(pTop, pBottom);
    const rodLen = rodVec.length();

    const rodGeo = new THREE.CylinderGeometry(rodRadius, rodRadius, rodLen, 10);
    const rod = new THREE.Mesh(rodGeo, materials.tensionRod);
    rod.position.copy(pBottom).addScaledVector(rodVec, 0.5);
    rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), rodVec.clone().normalize());
    canopyGroup.add(rod);
  }

  // Đoạn 3 (Y1 Right: X5 -> start of 45° chamfer)
  const seg3End = T.maxX - T.chamfer;
  const seg3Len = seg3End - C.entranceMaxX;
  if (seg3Len > 0.5) {
    addCanopySegment(C.entranceMaxX + seg3Len / 2, T.maxZ + stdW / 2, seg3Len, stdW, 0, 3);
  }

  // Đoạn 4 (45° SE Corner wrap)
  const cornerDiag = T.chamfer * Math.SQRT2 + 2.4;
  const offsetDiag = stdW / 2;
  addCanopySegment(
    T.maxX - T.chamfer / 2 + offsetDiag * Math.SQRT1_2,
    T.maxZ - T.chamfer / 2 + offsetDiag * Math.SQRT1_2,
    cornerDiag,
    stdW,
    Math.PI / 4,
    6
  );

  // Đoạn 5 (X8 East side along Ngụy Như Kon Tum)
  const seg5Start = T.minZ;
  const seg5End = T.maxZ - T.chamfer;
  const seg5Len = seg5End - seg5Start;
  addCanopySegment(T.maxX + stdW / 2, seg5Start + seg5Len / 2, seg5Len, stdW, Math.PI / 2, 5);
}

// ============================================================================
// 9. BUILD NIGHT LIGHTING — PHƯƠNG ÁN 2 (CONCEALED VERTICAL DMX512 LED STRIPS)
// ============================================================================
function buildNightLightingPA2() {
  const towerBottom = 4.9;
  const setbackTop = 45.5;
  const towerTop = 89.2;
  const fullStripH = towerTop - towerBottom;
  const fullYMid = (towerBottom + towerTop) / 2;
  const lowerStripH = setbackTop - towerBottom;
  const lowerYMid = (towerBottom + setbackTop) / 2;

  const fullStripGeo = new THREE.BoxGeometry(0.11, fullStripH, 0.11);
  const lowerStripGeo = new THREE.BoxGeometry(0.11, lowerStripH, 0.11);
  let phase = 0;

  // Front straight facade (Y1): strips west of upperMinX stop at T12 setback (+45.5m)
  for (let x = T.minX + 0.4; x <= T.maxX - T.chamfer - 0.2; x += 4.8) {
    const mat = dmxStripMaterials[phase % dmxStripMaterials.length];
    const isShort = x < T.upperMinX - 0.1;
    const strip = new THREE.Mesh(isShort ? lowerStripGeo : fullStripGeo, mat);
    strip.position.set(x, isShort ? lowerYMid : fullYMid, T.maxZ + 0.48);
    ledMasterGroup.add(strip);
    phase++;
  }

  // 45° Sawtooth Corner (VK3): vertical LED strips tucked on outer sawtooth ridges (zero dots on glass!)
  const p0x = T.maxX - T.chamfer;
  const p0z = T.maxZ;
  const p1x = T.maxX;
  const p1z = T.maxZ - T.chamfer;
  const teethCount = 11;
  const dx = (p1x - p0x) / teethCount;
  const dz = (p1z - p0z) / teethCount;
  const zigzagStripGeo = new THREE.BoxGeometry(0.13, fullStripH + 1.4, 0.13);

  for (let i = 0; i < teethCount; i++) {
    const apexX = p0x + dx * (i + 1);
    const apexZ = p0z + dz * i;
    const mat = dmxStripMaterials[phase % dmxStripMaterials.length];
    const strip = new THREE.Mesh(zigzagStripGeo, mat);
    strip.position.set(apexX + 0.12, fullYMid + 0.7, apexZ + 0.12);
    ledMasterGroup.add(strip);
    phase++;
  }

  // East straight facade (X8): strips north of upperMinZ stop at T12 setback (+45.5m)
  for (let z = T.maxZ - T.chamfer - 1.2; z >= T.minZ + 0.4; z -= 4.8) {
    const mat = dmxStripMaterials[phase % dmxStripMaterials.length];
    const isShort = z < T.upperMinZ - 0.1;
    const strip = new THREE.Mesh(isShort ? lowerStripGeo : fullStripGeo, mat);
    strip.position.set(T.maxX + 0.48, isShort ? lowerYMid : fullYMid, z);
    ledMasterGroup.add(strip);
    phase++;
  }

  // Warm 3000K horizontal accent trim at Upper Roof Crown (+89.3m)
  const frontUpperLen = (T.maxX - T.chamfer) - T.upperMinX;
  const frontCrown = new THREE.Mesh(new THREE.BoxGeometry(frontUpperLen, 0.25, 0.25), materials.ledPodiumWarm);
  frontCrown.position.set(T.upperMinX + frontUpperLen / 2, 89.3, T.maxZ + 0.35);
  ledMasterGroup.add(frontCrown);

  const eastUpperLen = (T.maxZ - T.chamfer) - T.upperMinZ;
  const eastCrown = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, eastUpperLen), materials.ledPodiumWarm);
  eastCrown.position.set(T.maxX + 0.35, 89.3, T.upperMinZ + eastUpperLen / 2);
  ledMasterGroup.add(eastCrown);

  const diagLen = T.chamfer * Math.SQRT2;
  const diagCrown = new THREE.Mesh(new THREE.BoxGeometry(diagLen, 0.25, 0.25), materials.ledPodiumWarm);
  diagCrown.position.set(T.maxX - T.chamfer / 2 + 0.3, 90.6, T.maxZ - T.chamfer / 2 + 0.3);
  diagCrown.rotation.y = Math.PI / 4;
  ledMasterGroup.add(diagCrown);

  // Subtle warm 3000K trim along T12 setback terrace ledges (+46.7m)
  const westLedgeLen = T.upperMinX - T.minX;
  const southSetbackTrim = new THREE.Mesh(new THREE.BoxGeometry(westLedgeLen, 0.22, 0.22), materials.ledPodiumWarm);
  southSetbackTrim.position.set(T.minX + westLedgeLen / 2, 46.7, T.maxZ + 0.25);
  ledMasterGroup.add(southSetbackTrim);

  const northLedgeLen = T.upperMinZ - T.minZ;
  const eastSetbackTrim = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, northLedgeLen), materials.ledPodiumWarm);
  eastSetbackTrim.position.set(T.maxX + 0.25, 46.7, T.minZ + northLedgeLen / 2);
  ledMasterGroup.add(eastSetbackTrim);
}

// ============================================================================
// 10. BUILD SITE, STREETS (NGỤY NHƯ KON TUM & LÊ VĂN THIÊM) & CONTEXT
// ============================================================================
let groundCoverMesh = null;

function buildSiteAndStreets() {
  const groundY = PROJECT_INFO.sidewalkElevation; // -0.45m

  // Outer ground plane with cutout over basement footprint (so cutaway reveals B1-B4 cleanly)
  const outerShape = new THREE.Shape();
  const S = 260;
  outerShape.moveTo(-S, -S);
  outerShape.lineTo(S, -S);
  outerShape.lineTo(S, S);
  outerShape.lineTo(-S, S);
  outerShape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(B.minX - 0.3, -B.minZ + 0.3);
  hole.lineTo(B.maxX + 0.3, -B.minZ + 0.3);
  hole.lineTo(B.maxX + 0.3, -B.maxZ - 0.3);
  hole.lineTo(B.minX - 0.3, -B.maxZ - 0.3);
  hole.closePath();
  outerShape.holes.push(hole);

  const outerGroundGeo = new THREE.ShapeGeometry(outerShape);
  outerGroundGeo.rotateX(-Math.PI / 2);
  const outerGroundMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.95 });
  const outerGround = new THREE.Mesh(outerGroundGeo, outerGroundMat);
  outerGround.position.y = groundY - 0.08;
  outerGround.receiveShadow = true;
  siteGroup.add(outerGround);

  // Removable ground/paving cover right above the basement footprint
  const coverGeo = new THREE.BoxGeometry(B.width + 0.8, 0.25, B.depth + 0.8);
  const coverMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.88 });
  groundCoverMesh = new THREE.Mesh(coverGeo, coverMat);
  groundCoverMesh.position.set((B.minX + B.maxX) / 2, groundY - 0.12, (B.minZ + B.maxZ) / 2);
  groundCoverMesh.receiveShadow = true;
  siteGroup.add(groundCoverMesh);

  // Asphalt Streets: Lê Văn Thiêm (South, +Z) & Ngụy Như Kon Tum (East, +X)
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.92 });
  const roadSouth = new THREE.Mesh(new THREE.BoxGeometry(360, 0.08, 18), roadMat);
  roadSouth.position.set(0, groundY - 0.04, B.maxZ + 11);
  roadSouth.receiveShadow = true;
  siteGroup.add(roadSouth);

  const roadEast = new THREE.Mesh(new THREE.BoxGeometry(20, 0.08, 360), roadMat);
  roadEast.position.set(B.maxX + 12, groundY - 0.04, 0);
  roadEast.receiveShadow = true;
  siteGroup.add(roadEast);

  // Dashed road lane markings
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
  for (let x = -140; x <= 140; x += 10) {
    if (x > B.maxX + 1 && x < B.maxX + 23) continue;
    const dash = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.02, 0.25), dashMat);
    dash.position.set(x, groundY + 0.02, B.maxZ + 11);
    siteGroup.add(dash);
  }
  for (let z = -140; z <= 140; z += 10) {
    if (z > B.maxZ + 1 && z < B.maxZ + 21) continue;
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.02, 4.5), dashMat);
    dash.position.set(B.maxX + 12, groundY + 0.02, z);
    siteGroup.add(dash);
  }

  // Stylized urban trees along sidewalks
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f6f4e, roughness: 0.8 });
  const treeCoords = [
    [-26, 20.5], [-16, 20.5], [14, 20.5], [24, 20.5],
    [35.2, 8], [35.2, -4], [35.2, -16],
  ];
  treeCoords.forEach(([tx, tz]) => {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 2.8, 7), trunkMat);
    trunk.position.y = 1.4;
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.1, 1), leafMat);
    crown.position.y = 3.8;
    crown.castShadow = true;
    tree.add(trunk, crown);
    tree.position.set(tx, groundY, tz);
    siteGroup.add(tree);
  });

  // Subtle ghosted surrounding context buildings for urban scale
  const ctxMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    transparent: true,
    opacity: 0.28,
    roughness: 0.9,
  });
  const contextSpecs = [
    [-75, 16, -28, 36, 32, 26],
    [-68, 28, 12, 24, 56, 20],
    [10, 22, -62, 48, 44, 24],
    [76, 30, -18, 28, 60, 34],
    [74, 18, 48, 32, 36, 26],
    [-18, 14, 54, 44, 28, 22],
  ];
  contextSpecs.forEach(([x, y, z, w, h, d]) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ctxMat);
    b.position.set(x, groundY + y, z);
    siteGroup.add(b);
  });
}

// ============================================================================
// 11. LIGHTING MODE ENGINE (DAY / PA2 STATIC / PA2 DMX / COOL WHITE)
// ============================================================================
let currentLightingMode = 'day';

function setLightingMode(mode) {
  currentLightingMode = mode;

  document.querySelectorAll('#lighting-modes .btn-chip').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.lighting === mode);
  });

  const isNight = mode !== 'day';

  if (!isNight) {
    scene.background.setHex(0xcfe0f2);
    scene.fog.color.setHex(0xcfe0f2);
    scene.fog.density = 0.002;
    sunLight.intensity = 2.2;
    sunLight.color.setHex(0xfff7ed);
    hemiLight.intensity = 0.9;
    hemiLight.color.setHex(0xdbeafe);
    fillLight.intensity = 0.65;
    renderer.toneMappingExposure = 1.1;

    materials.glassDay.color.setHex(0x264b6e);
    materials.glassZigzag.color.setHex(0x1e4068);
    materials.interiorWarm.emissiveIntensity = 0.0;
    materials.interiorCool.emissiveIntensity = 0.0;
    materials.canopyLed.emissiveIntensity = 0.35;
    materials.ledPodiumWarm.emissiveIntensity = 0.0;
    canopyLights.forEach((l) => (l.intensity = 0));
    dmxStripMaterials.forEach((m) => (m.emissiveIntensity = 0.0));
  } else {
    scene.background.setHex(0x060b16);
    scene.fog.color.setHex(0x060b16);
    scene.fog.density = 0.0032;
    sunLight.intensity = 0.22;
    sunLight.color.setHex(0x64748b);
    hemiLight.intensity = 0.28;
    hemiLight.color.setHex(0x1e3a8a);
    fillLight.intensity = 0.18;
    renderer.toneMappingExposure = 1.25;

    materials.glassDay.color.setHex(0x0f1d33);
    materials.glassZigzag.color.setHex(0x0d1b30);
    materials.interiorWarm.emissiveIntensity = 0.85;
    materials.interiorCool.emissiveIntensity = 0.55;
    materials.canopyLed.emissiveIntensity = 2.4;
    materials.ledPodiumWarm.emissiveIntensity = 2.2;
    canopyLights.forEach((l) => (l.intensity = 18));

    if (mode === 'night_static') {
      // PA2 Tĩnh: Ấm áp 3000K vàng champagne sang trọng
      dmxStripMaterials.forEach((m) => {
        m.emissive.setHex(0xffb85c);
        m.emissiveIntensity = 2.2;
      });
      materials.ledPodiumWarm.emissive.setHex(0xffb347);
    } else if (mode === 'night_white') {
      // Trắng hiện đại 5000K - 6000K
      dmxStripMaterials.forEach((m) => {
        m.emissive.setHex(0x93c5fd);
        m.emissiveIntensity = 2.3;
      });
      materials.ledPodiumWarm.emissive.setHex(0xe0f2fe);
    } else if (mode === 'night_dmx') {
      // PA2 Động DMX: cập nhật màu liên tục trong animate()
      dmxStripMaterials.forEach((m) => {
        m.emissiveIntensity = 2.6;
      });
      materials.ledPodiumWarm.emissive.setHex(0xffb85c);
    }
  }
}

// ============================================================================
// 12. INTERACTIVE CONTROLS: FLOOR SLICER, CAMERA TRANSITIONS, TOGGLES, EXPORT
// ============================================================================
let targetCamPos = null;
let targetCtrlTarget = null;
let showFacade = true;

function applyFloorSlice(maxCount) {
  const clamped = Math.max(1, Math.min(FLOORS.length, maxCount));
  for (let i = 0; i < FLOORS.length; i++) {
    const visible = i < clamped;
    if (floorStructureGroups[i]) floorStructureGroups[i].visible = visible;
    if (floorFacadeGroups[i]) floorFacadeGroups[i].visible = visible && showFacade;
  }

  // Update Floor 12 highlight & banner visibility
  const f12Index = FLOORS.findIndex((f) => f.id === 'T12');
  const f12Visible = clamped > f12Index;
  const f12Toggle = document.getElementById('toggle-floor12').checked;
  floor12HighlightGroup.visible = f12Visible && f12Toggle;

  const banner = document.getElementById('floor12-banner');
  banner.classList.toggle('visible', clamped === f12Index + 1);

  // Update HUD text
  const topFl = FLOORS[clamped - 1];
  const nameEl = document.getElementById('slice-floor-name');
  const elevEl = document.getElementById('slice-floor-elev');
  const funcEl = document.getElementById('slice-floor-func');

  if (clamped === FLOORS.length) {
    nameEl.textContent = 'Toàn bộ công trình';
    elevEl.textContent = '+90.5m';
    funcEl.textContent = 'Hiển thị đầy đủ từ Hầm B4 (-14.6m) đến Tầng Tum & Mái (+90.5m).';
  } else {
    nameEl.textContent = `Cắt đến ${topFl.label}`;
    elevEl.textContent = `${topFl.y >= 0 ? '+' : ''}${topFl.y.toFixed(1)}m`;
    funcEl.textContent = topFl.func;
  }

  // Hide LED strips when slicing below full building height
  const ledsChecked = document.getElementById('toggle-leds').checked;
  ledMasterGroup.visible = ledsChecked && clamped === FLOORS.length;
}

function setBasementCutaway(enabled) {
  if (groundCoverMesh) {
    groundCoverMesh.visible = !enabled;
  }
  document.getElementById('toggle-basement-cutaway').checked = enabled;
}

function goToPreset(presetKey) {
  const preset = CAMERA_PRESETS[presetKey];
  if (!preset) return;

  if (cameraMode !== 'orbit') setCameraMode('orbit');

  document.querySelectorAll('#camera-presets .btn-chip').forEach((b) => {
    b.classList.toggle('active', b.dataset.preset === presetKey);
  });

  targetCamPos = new THREE.Vector3(...preset.pos);
  targetCtrlTarget = new THREE.Vector3(...preset.target);

  const slider = document.getElementById('floor-slider');
  slider.value = preset.sliceIndex;
  applyFloorSlice(preset.sliceIndex);
  setBasementCutaway(Boolean(preset.showBasement));

  if (preset.lighting) {
    setLightingMode(preset.lighting);
  }
}

function setupUIEvents() {
  // Camera presets
  document.querySelectorAll('#camera-presets .btn-chip').forEach((btn) => {
    btn.addEventListener('click', () => goToPreset(btn.dataset.preset));
  });

  // Lighting modes
  document.querySelectorAll('#lighting-modes .btn-chip').forEach((btn) => {
    btn.addEventListener('click', () => setLightingMode(btn.dataset.lighting));
  });

  // Floor slider
  const slider = document.getElementById('floor-slider');
  slider.max = FLOORS.length;
  slider.value = FLOORS.length;
  slider.addEventListener('input', (e) => {
    applyFloorSlice(parseInt(e.target.value, 10));
  });

  document.getElementById('reset-slice-btn').addEventListener('click', () => {
    slider.value = FLOORS.length;
    applyFloorSlice(FLOORS.length);
  });

  // Layer toggles
  document.getElementById('toggle-facade').addEventListener('change', (e) => {
    showFacade = e.target.checked;
    applyFloorSlice(parseInt(slider.value, 10));
  });

  document.getElementById('toggle-floor12').addEventListener('change', () => {
    applyFloorSlice(parseInt(slider.value, 10));
  });

  document.getElementById('toggle-canopy').addEventListener('change', (e) => {
    canopyGroup.visible = e.target.checked;
  });

  document.getElementById('toggle-basement-cutaway').addEventListener('change', (e) => {
    setBasementCutaway(e.target.checked);
  });

  document.getElementById('toggle-leds').addEventListener('change', () => {
    applyFloorSlice(parseInt(slider.value, 10));
  });

  document.getElementById('toggle-site').addEventListener('change', (e) => {
    siteGroup.visible = e.target.checked;
  });

  document.getElementById('toggle-autorotate').addEventListener('change', (e) => {
    controls.autoRotate = e.target.checked;
    controls.autoRotateSpeed = 0.8;
  });

  // Panel collapse (tự động thu gọn trên màn hình điện thoại để xem full 3D)
  const panel = document.getElementById('control-panel');
  const openFab = document.getElementById('open-panel-btn');
  if (window.innerWidth <= 768) {
    panel.classList.add('collapsed');
    openFab.classList.add('visible');
  }
  document.getElementById('close-panel-btn').addEventListener('click', () => {
    panel.classList.add('collapsed');
    openFab.classList.add('visible');
  });
  openFab.addEventListener('click', () => {
    panel.classList.remove('collapsed');
    openFab.classList.remove('visible');
  });

  // Reset view
  document.getElementById('reset-view-btn').addEventListener('click', () => {
    setLightingMode('day');
    goToPreset('overview');
  });

  // Export GLB
  document.getElementById('export-glb-btn').addEventListener('click', () => {
    const btn = document.getElementById('export-glb-btn');
    btn.textContent = 'Đang xuất file .GLB...';
    btn.disabled = true;

    const exporter = new GLTFExporter();
    exporter.parse(
      buildingRoot,
      (result) => {
        const blob = new Blob([result], { type: 'model/gltf-binary' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = '85-Nguy-Nhu-Kon-Tum-3D.glb';
        a.click();
        URL.revokeObjectURL(url);
        btn.textContent = '⬇ Xuất file 3D (.GLB)';
        btn.disabled = false;
      },
      (err) => {
        console.error('GLB Export Error:', err);
        btn.textContent = 'Lỗi xuất GLB';
        btn.disabled = false;
      },
      { binary: true }
    );
  });

  // Camera Mode Switcher (Orbit / Fly / Tour)
  document.querySelectorAll('#camera-mode-tabs .mode-tab').forEach((btn) => {
    btn.addEventListener('click', () => setCameraMode(btn.dataset.mode));
  });

  // Camera movement speed slider
  const speedSlider = document.getElementById('cam-speed-slider');
  const speedVal = document.getElementById('cam-speed-val');
  if (speedSlider) {
    speedSlider.addEventListener('input', (e) => {
      cameraMoveSpeed = parseFloat(e.target.value);
      if (speedVal) speedVal.textContent = String(cameraMoveSpeed);
    });
  }

  // On-screen D-Pad hold buttons
  document.querySelectorAll('#cam-nav-pad .nav-btn').forEach((btn) => {
    const dir = btn.dataset.move;
    const startMove = (ev) => {
      ev.preventDefault();
      if (cameraMode === 'tour') setCameraMode('orbit');
      targetCamPos = null;
      targetCtrlTarget = null;
      padState[dir] = true;
    };
    const stopMove = () => {
      padState[dir] = false;
    };
    btn.addEventListener('pointerdown', startMove);
    btn.addEventListener('pointerup', stopMove);
    btn.addEventListener('pointerleave', stopMove);
    btn.addEventListener('pointercancel', stopMove);
  });

  // Keyboard navigation (WASD / Arrow keys / Q / E / Space / Shift / 1-2-3)
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const code = e.code;
    if (code === 'Digit1') { setCameraMode('orbit'); return; }
    if (code === 'Digit2') { setCameraMode('fly'); return; }
    if (code === 'Digit3') { setCameraMode('tour'); return; }

    if (
      code === 'KeyW' || code === 'KeyS' || code === 'KeyA' || code === 'KeyD' ||
      code === 'KeyQ' || code === 'KeyE' || code === 'KeyC' || code === 'Space' ||
      code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight' ||
      code === 'ShiftLeft' || code === 'ShiftRight'
    ) {
      if (code === 'Space' || code.startsWith('Arrow')) e.preventDefault();
      if (cameraMode === 'tour' && !code.startsWith('Shift')) setCameraMode('orbit');
      if (!code.startsWith('Shift')) {
        targetCamPos = null;
        targetCtrlTarget = null;
      }
      keyState[code] = true;
    }
  });

  window.addEventListener('keyup', (e) => {
    keyState[e.code] = false;
  });

  // Double-click any point on building to smoothly focus camera target there
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  renderer.domElement.addEventListener('dblclick', (e) => {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(buildingRoot.children, true);
    if (hits.length > 0) {
      const hitPoint = hits[0].point.clone();
      if (cameraMode === 'tour') setCameraMode('orbit');
      const offset = camera.position.clone().sub(hitPoint);
      const dist = Math.max(18, Math.min(55, offset.length() * 0.65));
      offset.normalize().multiplyScalar(dist);
      targetCtrlTarget = hitPoint;
      targetCamPos = hitPoint.clone().add(offset);
    }
  });

  // Cancel smooth camera lerp & tour if user drags manually
  controls.addEventListener('start', () => {
    targetCamPos = null;
    targetCtrlTarget = null;
    if (cameraMode === 'tour') {
      setCameraMode('orbit');
    }
  });

  // Resize handler
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
}

// ============================================================================
// 12B. ADVANCED 360° CAMERA SYSTEM (ORBIT, FREE-FLY WALK, CINEMATIC TOUR)
// ============================================================================
let cameraMode = 'orbit'; // 'orbit' | 'fly' | 'tour'
let cameraMoveSpeed = 32; // m/s
let tourAngle = Math.PI * 0.25;
const keyState = {};
const padState = {};

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _moveDelta = new THREE.Vector3();

function setCameraMode(mode) {
  cameraMode = mode;
  document.querySelectorAll('#camera-mode-tabs .mode-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });

  const labelEl = document.getElementById('cam-mode-label');
  if (mode === 'orbit') {
    if (labelEl) labelEl.textContent = 'Xoay 360°';
    controls.enablePan = true;
    controls.minDistance = 2.5;
  } else if (mode === 'fly') {
    if (labelEl) labelEl.textContent = 'Đi / Bay tự do';
    // Đưa tâm xoay lại gần trước mặt camera (3.5m) để kéo chuột nhìn quanh như góc nhìn người thật / flycam
    camera.getWorldDirection(_forward);
    controls.target.copy(camera.position).addScaledVector(_forward, 3.5);
    controls.minDistance = 1.0;
    targetCamPos = null;
    targetCtrlTarget = null;
  } else if (mode === 'tour') {
    if (labelEl) labelEl.textContent = 'Tour 360°';
    targetCamPos = null;
    targetCtrlTarget = null;
    tourAngle = Math.atan2(camera.position.z, camera.position.x);
  }
}

function updateFreeCameraMovement(dt) {
  const fwd = (keyState.KeyW || keyState.ArrowUp || padState.forward ? 1 : 0) -
              (keyState.KeyS || keyState.ArrowDown || padState.backward ? 1 : 0);
  const strafe = (keyState.KeyD || keyState.ArrowRight || padState.right ? 1 : 0) -
                 (keyState.KeyA || keyState.ArrowLeft || padState.left ? 1 : 0);
  const vert = (keyState.KeyE || keyState.Space || padState.up ? 1 : 0) -
               (keyState.KeyQ || keyState.KeyC || padState.down ? 1 : 0);
  const yaw = (padState.rotLeft ? 1 : 0) - (padState.rotRight ? 1 : 0);

  if (yaw !== 0) {
    // Rotate look direction smoothly around Y
    const rotSpeed = 1.2 * dt * yaw;
    if (cameraMode === 'fly') {
      const lookOffset = controls.target.clone().sub(camera.position);
      lookOffset.applyAxisAngle(_up, rotSpeed);
      controls.target.copy(camera.position).add(lookOffset);
    } else {
      const camOffset = camera.position.clone().sub(controls.target);
      camOffset.applyAxisAngle(_up, -rotSpeed);
      camera.position.copy(controls.target).add(camOffset);
    }
  }

  if (fwd === 0 && strafe === 0 && vert === 0) return;

  const sprint = (keyState.ShiftLeft || keyState.ShiftRight) ? 2.2 : 1.0;
  const dist = cameraMoveSpeed * sprint * dt;

  camera.getWorldDirection(_forward);
  if (cameraMode !== 'fly') {
    // Trong chế độ Orbit, tiến/lùi đi song song mặt phẳng ngang để dễ kiểm soát
    _forward.y = 0;
    if (_forward.lengthSq() < 0.0001) _forward.set(0, 0, -1);
    _forward.normalize();
  }
  _right.crossVectors(_forward, _up).normalize();

  _moveDelta.set(0, 0, 0);
  if (fwd !== 0) _moveDelta.addScaledVector(_forward, fwd * dist);
  if (strafe !== 0) _moveDelta.addScaledVector(_right, strafe * dist);
  if (vert !== 0) _moveDelta.y += vert * dist;

  camera.position.add(_moveDelta);
  controls.target.add(_moveDelta);
}

function updateCinematicTour(dt) {
  if (cameraMode !== 'tour') return;
  tourAngle += dt * 0.24;
  const radius = 92 + 22 * Math.sin(tourAngle * 1.5);
  const elev = 36 + 28 * Math.sin(tourAngle * 0.75 + 0.4);
  const desiredPos = new THREE.Vector3(
    Math.cos(tourAngle) * radius,
    Math.max(5, elev),
    Math.sin(tourAngle) * radius
  );
  const desiredTarget = new THREE.Vector3(0, 32 + 12 * Math.sin(tourAngle * 0.75), 0);
  camera.position.lerp(desiredPos, 0.04);
  controls.target.lerp(desiredTarget, 0.05);
}

let telemetryFrame = 0;
function updateCameraTelemetry() {
  telemetryFrame++;
  if (telemetryFrame % 8 !== 0) return;
  const elevEl = document.getElementById('cam-elev-readout');
  const dirEl = document.getElementById('cam-dir-readout');
  if (elevEl) {
    const y = camera.position.y;
    elevEl.textContent = `Cao độ: ${y >= 0 ? '+' : ''}${y.toFixed(1)}m`;
  }
  if (dirEl) {
    // World: +X = Đông, +Z = Nam, -X = Tây, -Z = Bắc
    const angle = Math.atan2(camera.position.z, camera.position.x) * (180 / Math.PI);
    let compass = 'Đông';
    if (angle >= -22.5 && angle < 22.5) compass = 'Đông';
    else if (angle >= 22.5 && angle < 67.5) compass = 'Đông Nam';
    else if (angle >= 67.5 && angle < 112.5) compass = 'Nam';
    else if (angle >= 112.5 && angle < 157.5) compass = 'Tây Nam';
    else if (angle >= 157.5 || angle < -157.5) compass = 'Tây';
    else if (angle >= -157.5 && angle < -112.5) compass = 'Tây Bắc';
    else if (angle >= -112.5 && angle < -67.5) compass = 'Bắc';
    else compass = 'Đông Bắc';
    dirEl.textContent = `Góc: ${compass}`;
  }
}

// ============================================================================
// 13. INITIALIZE & ANIMATION LOOP
// ============================================================================
buildBasements();
buildTowerAndFacades();
buildCanopy();
buildNightLightingPA2();
buildSiteAndStreets();
setupUIEvents();
setLightingMode('day');
applyFloorSlice(FLOORS.length);

// Hide loading screen
requestAnimationFrame(() => {
  const overlay = document.getElementById('loading-overlay');
  if (overlay) overlay.classList.add('hidden');
});

const clock = new THREE.Clock();
const dmxColor = new THREE.Color();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.1);
  const elapsed = clock.elapsedTime;

  // Smooth camera transition
  if (targetCamPos && targetCtrlTarget) {
    camera.position.lerp(targetCamPos, 0.08);
    controls.target.lerp(targetCtrlTarget, 0.08);
    if (camera.position.distanceTo(targetCamPos) < 0.25) {
      targetCamPos = null;
      targetCtrlTarget = null;
    }
  }

  // Free WASD / Arrow / D-Pad movement & 360° Cinematic Tour
  updateFreeCameraMovement(dt);
  updateCinematicTour(dt);
  updateCameraTelemetry();

  // Animated DMX512 wave in PA2 Dynamic Night Mode
  if (currentLightingMode === 'night_dmx') {
    dmxStripMaterials.forEach((mat, i) => {
      // Smooth architectural palette cycling: Royal Blue -> Cyan -> Warm Gold -> Magenta
      const hue = (0.58 + 0.18 * Math.sin(elapsed * 0.55 + i * 0.35)) % 1.0;
      const sat = 0.78;
      const light = 0.56 + 0.1 * Math.sin(elapsed * 1.4 + i * 0.5);
      dmxColor.setHSL(hue < 0 ? hue + 1 : hue, sat, light);
      mat.emissive.copy(dmxColor);
    });
  }

  controls.update();
  renderer.render(scene, camera);
}

animate();
