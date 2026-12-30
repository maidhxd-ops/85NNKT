import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  GRID_X,
  GRID_Y,
  toWorldX,
  toWorldZ,
  DIMENSIONS,
  FLOORS,
  CAMERA_PRESETS,
  PROJECT_INFO,
  BASEMENT_SYSTEMS,
} from './building-data.js?v=24';

// ============================================================================
// 1. SCENE, CAMERA, RENDERER & CONTROLS
// ============================================================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xcfe0f2);
scene.fog = new THREE.FogExp2(0xcfe0f2, 0.0022);

const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.15, 900);
camera.position.set(98, 62, 104);

const isMobileDevice = window.innerWidth < 768 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
const renderer = new THREE.WebGLRenderer({ antialias: !isMobileDevice, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobileDevice ? 1.15 : 1.35));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false; // Chỉ cập nhật bóng đổ khi đổi tầng hoặc đổi ánh sáng -> giảm 50% tải GPU!
renderer.shadowMap.needsUpdate = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
container.appendChild(renderer.domElement);

// Phản chiếu môi trường thực tế (PMREM RoomEnvironment) giúp kính, inox vàng đồng & sơn xe bóng mượt như thật
const pmremGen = new THREE.PMREMGenerator(renderer);
scene.environment = pmremGen.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.65;
pmremGen.dispose();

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
sunLight.shadow.mapSize.set(1024, 1024);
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
  // Facade materials (bỏ transmission > 0 để tắt pass render thứ 2 của Three.js -> tăng gấp đôi FPS!)
  glassDay: new THREE.MeshPhysicalMaterial({
    color: 0x264b6e,
    roughness: 0.08,
    metalness: 0.35,
    clearcoat: 0.75,
    clearcoatRoughness: 0.08,
    opacity: 0.80,
    transparent: true,
    reflectivity: 0.9,
  }),
  glassZigzag: new THREE.MeshPhysicalMaterial({
    color: 0x1e4068,
    roughness: 0.06,
    metalness: 0.42,
    clearcoat: 0.85,
    clearcoatRoughness: 0.06,
    opacity: 0.84,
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
  // Wall material (tường gạch xây trát vữa 110-220mm nổi bật tách biệt với cột bê tông)
  masonryWall: new THREE.MeshStandardMaterial({
    color: 0xe2dfd7,
    roughness: 0.88,
    metalness: 0.02,
  }),
  masonryWallBasement: new THREE.MeshStandardMaterial({
    color: 0xd8dee9,
    roughness: 0.85,
    metalness: 0.04,
  }),
  basementDadoYellow: new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.65,
    metalness: 0.05,
  }),
  basementDadoDark: new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.78,
    metalness: 0.08,
  }),
  louverMetal: new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.42,
    metalness: 0.72,
  }),

  // Detailed Staircase materials (bậc bê tông hoàn thiện, mũi bậc chống trượt, tay vịn thép, cửa EI60 & đèn EXIT)
  stairStep: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.72, metalness: 0.06 }),
  stairNosing: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.25 }),
  stairRail: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.75 }),
  stairWallGlass: new THREE.MeshPhysicalMaterial({
    color: 0x94a3b8,
    transparent: true,
    opacity: 0.16,
    roughness: 0.4,
    side: THREE.DoubleSide,
  }),
  fireDoorEI60: new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.5 }),
  exitSignGreen: new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x16a34a,
    emissiveIntensity: 1.5,
  }),
  // Elevator Core, WC Sanitary & Partition Glass materials
  liftDoorInox: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.85 }),
  liftCabinGlow: new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.4,
    transparent: true,
    opacity: 0.65,
  }),
  liftWallSemi: new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.85,
    metalness: 0.08,
    transparent: true,
    opacity: 0.62,
  }),
  partitionGlass: new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
  }),
  wcCeramic: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.18, metalness: 0.05 }),
  wcPartition: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.1 }),
  wcCounter: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.25, metalness: 0.2 }),
  wcTileFloor: new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.5, metalness: 0.05 }),
  // Vật liệu hệ thống đường ống Cơ điện (MEP) chuẩn màu BIM theo Đ-1.04, N-101, N-200, FA-01
  mepFireRed: new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.45 }),
  mepWaterBlue: new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3, metalness: 0.35 }),
  mepDrainGreen: new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.4, metalness: 0.25 }),
  mepElecAmber: new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.32, metalness: 0.65 }),
  mepHvacSilver: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.38, metalness: 0.72 }),
  mepFreshAirCyan: new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35, metalness: 0.5 }),
  mepSmokeExhaust: new THREE.MeshStandardMaterial({ color: 0xfb923c, roughness: 0.4, metalness: 0.55 }),
  // Vật liệu Inox Vàng Đồng (Brushed Brass / Gold) & Kính cường lực trong cho Cửa Sảnh Tầng 1 "X TOWER"
  brassGold: new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    roughness: 0.28,
    metalness: 0.85,
  }),
  brassGoldDark: new THREE.MeshStandardMaterial({
    color: 0x8b6b2e,
    roughness: 0.34,
    metalness: 0.82,
  }),
  lobbyDoorGlass: new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    roughness: 0.06,
    metalness: 0.25,
    clearcoat: 0.9,
    transparent: true,
    opacity: 0.36,
    reflectivity: 0.9,
  }),
  // Bộ vật liệu Nội thất Sảnh Tầng 1 chuẩn hồ sơ A&M Studio (261216_85NNKT_04_Chi tiet sanh t1.pdf)
  lobbyFloorS1: new THREE.MeshStandardMaterial({ color: 0x7e8690, roughness: 0.32, metalness: 0.10 }), // Gạch Porcelain 1000x1000 vân đá ghi xám
  lobbyFloorS2: new THREE.MeshStandardMaterial({ color: 0x6b5138, roughness: 0.45, metalness: 0.35 }), // Gạch chân cửa thang máy giả rỉ sắt màu đồng
  lobbyRug: new THREE.MeshStandardMaterial({ color: 0xcabca6, roughness: 0.92, metalness: 0.02 }),     // Thảm sảnh chờ màu be ấm
  lobbyTravertine: new THREE.MeshStandardMaterial({ color: 0xd8cdb8, roughness: 0.42, metalness: 0.06 }), // Gạch 600x1200 vân đá Travertine vàng nhạt
  lobbyBronzeInox: new THREE.MeshStandardMaterial({ color: 0x6e563b, roughness: 0.28, metalness: 0.78 }), // Inox 304 vân xước màu đồng (cửa thang máy, len tường)
  lobbyAluFin: new THREE.MeshStandardMaterial({ color: 0xb08d57, roughness: 0.30, metalness: 0.78 }),     // Vách lam nhôm 30x120 bước 150 màu vàng đồng
  lobbyWarmLed: new THREE.MeshStandardMaterial({ color: 0xfff4d6, emissive: 0xffc66e, emissiveIntensity: 1.65, roughness: 0.15 }), // LED hắt khe 3500K
  lobbySofaFabric: new THREE.MeshStandardMaterial({ color: 0xf2eee6, roughness: 0.85, metalness: 0.02 }), // Nỉ trắng kem (SF)
  lobbyPillowOrange: new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.82, metalness: 0.02 }), // Gối tựa cam đất (SH_CT_05.01)
  lobbyPillowCream: new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.82, metalness: 0.02 }),  // Gối tựa vàng kem
  lobbyArmchairBrown: new THREE.MeshStandardMaterial({ color: 0x7c4d2b, roughness: 0.65, metalness: 0.05 }), // Da/nỉ nâu ghế bành (G2)
  lobbyOakLight: new THREE.MeshStandardMaterial({ color: 0xc9a06b, roughness: 0.55, metalness: 0.05 }),     // Gỗ màu sồi sáng băng ghế (G1)
  lobbyWoodDark: new THREE.MeshStandardMaterial({ color: 0x452c1b, roughness: 0.52, metalness: 0.08 }),     // Gỗ tự nhiên nâu đậm kệ sách (T1)
  lobbyBlackMarble: new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.18, metalness: 0.25 }),  // Đá vân mây màu đen bàn tròn (B1)
  lobbyTeaGlass: new THREE.MeshPhysicalMaterial({ color: 0x785028, roughness: 0.1, metalness: 0.15, transparent: true, opacity: 0.52 }), // Kính cường lực màu trà 6.38
  lobbyBlackFrame: new THREE.MeshStandardMaterial({ color: 0x161920, roughness: 0.32, metalness: 0.72 }),   // Khung nhôm đen 100x200 cửa quay CX1 & vách kính VK2
  lobbyPlanterDark: new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.55, metalness: 0.2 }),   // Chậu cây trụ đen có gân sọc (CX)
  lobbyFoliage: new THREE.MeshStandardMaterial({ color: 0x2e5e32, roughness: 0.78, metalness: 0.02 }),      // Tán lá cây nội thất (CX)

  // Ramp & Street Infrastructure materials
  rampAsphalt: new THREE.MeshStandardMaterial({ color: 0x26303e, roughness: 0.9, metalness: 0.05 }),
  rampCanopyGlass: new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    roughness: 0.1,
    metalness: 0.15,
    opacity: 0.45,
    transparent: true,
    side: THREE.DoubleSide,
  }),
  rampLed: new THREE.MeshStandardMaterial({
    color: 0xfff7ed,
    emissive: 0xffcf7a,
    emissiveIntensity: 0.55,
    roughness: 0.2,
  }),
  streetLampGlow: new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xffcf70,
    emissiveIntensity: 0.15,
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

// Danh sách toàn bộ cửa tự động mở/xoay khi nhân vật hoạt hình bước đến gần
const interactiveDoors = [];

// Hệ thống va chạm vật lý 2D theo từng tầng (AABB) — ngăn nhân vật đi xuyên qua tường, kính, cột, lõi thang, cầu thang, nội thất
const walkerColliders = [];
function registerColliderBox(x1, x2, z1, z2, y1, y2) {
  const minX = Math.min(x1, x2), maxX = Math.max(x1, x2);
  const minZ = Math.min(z1, z2), maxZ = Math.max(z1, z2);
  const minY = Math.min(y1, y2), maxY = Math.max(y1, y2);
  if (maxX - minX < 0.02 || maxZ - minZ < 0.02 || maxY - minY < 0.1) return;
  walkerColliders.push({ minX, maxX, minZ, maxZ, minY, maxY });
}
function registerColliderGrid(gx1, gy1, gx2, gy2, y1, y2) {
  registerColliderBox(toWorldX(gx1), toWorldX(gx2), toWorldZ(gy1), toWorldZ(gy2), y1, y2);
}

const ledMasterGroup = new THREE.Group();
ledMasterGroup.name = 'Night_Lighting_PA2';
buildingRoot.add(ledMasterGroup);

const floor12HighlightGroup = new THREE.Group();
floor12HighlightGroup.name = 'Floor12_Void_Highlight';
buildingRoot.add(floor12HighlightGroup);

// Per-floor groups (index matches FLOORS array) for exact slicing
const floorStructureGroups = [];
const floorFacadeGroups = [];
const floorMepGroups = [];
let showMep = true;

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
  if (!isUpper && inset === 0 && T.rearCoreMinX !== undefined) {
    // Theo chính xác A-6.37 KEY PLAN 1 (T2-T12): 2 cánh Bắc nhô 2.6m quá Y3, khoang lõi giữa (14-13) lùi về đúng trục Y3 (-12.4)
    shape.lineTo(T.rearCoreMinX, -minZ);        // Điểm 15
    shape.lineTo(T.rearCoreMinX, -T.upperMinZ); // Điểm 14 (trục Y3)
    shape.lineTo(T.rearCoreMaxX, -T.upperMinZ); // Điểm 13 (trục Y3)
    shape.lineTo(T.rearCoreMaxX, -minZ);        // Điểm 12
  }
  shape.lineTo(maxX, -minZ);          // NE
  if (inset === 0 && T.zigzagSteps) {
    // Góc Đông Nam răng cưa chính xác theo A-6.37 (VK3) & A-2B.09: 4 bậc lõm 2.5m x 2.5m từ điểm 10 xuống điểm 2
    const steps = T.zigzagSteps;
    const step = T.chamfer / steps;
    let cx = maxX;
    let cz = maxZ - T.chamfer;
    shape.lineTo(cx, -cz); // Điểm 10 (mép Đông)
    for (let i = 0; i < steps; i++) {
      cx -= step; // Lùi vào Tây 2.5m (cạnh mặt Nam)
      shape.lineTo(cx, -cz);
      cz += step; // Tiến ra Nam 2.5m (cạnh mặt Đông)
      shape.lineTo(cx, -cz);
    }
  } else {
    shape.lineTo(maxX, -(maxZ - c));    // East chamfer start
    shape.lineTo(maxX - c, -maxZ);      // South chamfer end
  }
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
// 6. BUILD 4 BASEMENTS (B1–B4 + PIT + DETAILED 2-LANE DD1 RAMPS + CURVE + COLUMNS)
// ============================================================================
// Đường dốc DD1 theo chính xác bản vẽ KT (A-7.01, A-7.02, A-7.03) & KC (KC-7.28, KC-7.29, KC-7.30):
// - Đoạn thẳng nằm giữa trục X2-X3 (rộng 8.15m), đi từ BẮC (-Z, cao hơn) xuống NAM (+Z, thấp hơn)
// - Tầng 1 -> Hầm 1 có đoạn cua cong 90° sang phía TÂY (R1000 / R8200) vào khoang X1-X2 chạm cốt -5.00m
function createDetailedRampSegment(yBottom, yTop, zTop, zBottom, isEntry = false) {
  const R = DIMENSIONS.ramp;
  const rGroup = new THREE.Group();
  const cx = (R.minX + R.maxX) / 2;
  const w = R.width;
  const dz = zBottom - zTop; // dương khi đi từ Bắc (-Z) xuống Nam (+Z)
  const horizLen = Math.abs(dz);
  const dy = yTop - yBottom;
  const slopeLen = Math.hypot(horizLen, dy);
  // Khi dz > 0 (zTop < zBottom, Bắc cao -> Nam thấp): local -Z nâng lên (+Y), local +Z hạ xuống (-Y) => rotation.x = +atan2(dy, horizLen)
  // Wait: trong Three.js, quay quanh trục X góc +alpha: y' = y*cos(a) - z*sin(a) => z < 0 cho y' > 0 (Bắc cao), z > 0 cho y' < 0 (Nam thấp)!
  const slopeAngle = Math.atan2(dy, horizLen) * (dz >= 0 ? 1 : -1);

  const pivot = new THREE.Group();
  pivot.position.set(cx, (yBottom + yTop) / 2, (zTop + zBottom) / 2);
  pivot.rotation.x = slopeAngle;
  rGroup.add(pivot);

  // 1. Kết cấu bản dốc bê tông dày 200-250mm + lớp mặt đường chống trượt
  const structDeck = new THREE.Mesh(new THREE.BoxGeometry(w, 0.25, slopeLen), materials.concreteSlab);
  structDeck.position.y = -0.14;
  structDeck.receiveShadow = true;
  structDeck.castShadow = true;
  pivot.add(structDeck);

  const asphaltDeck = new THREE.Mesh(new THREE.BoxGeometry(w - 0.5, 0.06, slopeLen), materials.rampAsphalt);
  asphaltDeck.position.y = 0.01;
  asphaltDeck.receiveShadow = true;
  pivot.add(asphaltDeck);

  // 2. Rãnh xẻ chống trượt ngang mặt dốc (bản vẽ A-7.01: sâu 20 rộng 30, a=150 — thể hiện trực quan)
  const ribMat = new THREE.MeshStandardMaterial({ color: 0x3b485b, roughness: 0.95 });
  const ribGeo = new THREE.BoxGeometry(w - 0.7, 0.025, 0.14);
  for (let s = -slopeLen / 2 + 0.7; s <= slopeLen / 2 - 0.7; s += 0.95) {
    const rib = new THREE.Mesh(ribGeo, ribMat);
    rib.position.set(0, 0.045, s);
    pivot.add(rib);
  }

  // 3. Vạch kẻ làn vàng đôi ở giữa (chia 2 chiều: Tây X2 đi xuống, Đông X3 đi lên — đúng A-7.01/A-7.02)
  const yellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9 });
  const centerLineL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, slopeLen - 0.4), yellowMat);
  centerLineL.position.set(-0.09, 0.052, 0);
  const centerLineR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, slopeLen - 0.4), yellowMat);
  centerLineR.position.set(0.09, 0.052, 0);
  pivot.add(centerLineL, centerLineR);

  [-w / 2 + 0.35, w / 2 - 0.35].forEach((ex) => {
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, slopeLen - 0.4), whiteMat);
    edge.position.set(ex, 0.052, 0);
    pivot.add(edge);
  });

  // Mũi tên chỉ hướng 2 làn: làn phía Tây (-X, gần X2) đi xuống (+Z); làn phía Đông (+X, gần X3) đi lên (-Z)
  function addLaneArrow(laneX, zPos, dirSign) {
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, 1.6), whiteMat);
    shaft.position.set(laneX, 0.055, zPos);
    const headL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.7), whiteMat);
    headL.position.set(laneX - 0.22, 0.055, zPos + dirSign * 0.68);
    headL.rotation.y = dirSign * 0.65;
    const headR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.7), whiteMat);
    headR.position.set(laneX + 0.22, 0.055, zPos + dirSign * 0.68);
    headR.rotation.y = -dirSign * 0.65;
    pivot.add(shaft, headL, headR);
  }
  const arrowOffsets = isEntry ? [-slopeLen * 0.3, 0, slopeLen * 0.3] : [-slopeLen * 0.24, slopeLen * 0.24];
  arrowOffsets.forEach((zOff) => {
    addLaneArrow(-w * 0.24, zOff, 1);  // Làn phía Tây (X2): XUỐNG HẦM (về phía Nam +Z)
    addLaneArrow(w * 0.24, zOff, -1);  // Làn phía Đông (X3): LÊN HẦM (về phía Bắc -Z)
  });

  // 4. Bó vỉa chống va 2 bên có sọc phản quang vàng-đen + dải LED dẫn hướng
  const blackMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });
  const curbGeo = new THREE.BoxGeometry(0.26, 0.32, slopeLen);
  const ledGeo = new THREE.BoxGeometry(0.06, 0.08, slopeLen - 0.6);
  [-1, 1].forEach((side) => {
    const curbX = side * (w / 2 - 0.13);
    const curb = new THREE.Mesh(curbGeo, materials.concreteSlab);
    curb.position.set(curbX, 0.16, 0);
    pivot.add(curb);

    let idx = 0;
    for (let s = -slopeLen / 2 + 0.6; s <= slopeLen / 2 - 0.6; s += 1.2) {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.16, 0.6),
        idx % 2 === 0 ? yellowMat : blackMat
      );
      stripe.position.set(curbX, 0.22, s);
      pivot.add(stripe);
      idx++;
    }

    const led = new THREE.Mesh(ledGeo, materials.rampLed);
    led.position.set(side * (w / 2 - 0.27), 0.26, 0);
    pivot.add(led);
  });

  return rGroup;
}

// Đoạn cua cong 90° sang phía Tây của Đường dốc DD1 Hầm 1 (A-7.02 & KC-7.30)
// Dựng bằng lưới xoắn ốc liên tục 40 phân đoạn mịn (Continuous Helical BufferGeometry): KHÔNG gãy khúc, KHÔNG chồng mí z-fighting,
// khớp tuyệt đối bề rộng 8.15m tại điểm nối với đoạn dốc thẳng!
function createB1CurvedRampSegment(yStart, yEnd) {
  const R = DIMENSIONS.ramp;
  const cGroup = new THREE.Group();
  const rIn = R.entryCurveInnerR;          // 1.0m (R1000)
  const rOut = rIn + R.width;              // 9.15m -> tại góc 0° khớp chính xác 100% từ R.minX (-18.00) tới R.maxX (-9.85)!
  const centerX = R.minX - rIn;            // -19.00
  const centerZ = R.entryStraightEndZ;     // +3.10
  const segs = 40;
  const totalAngle = Math.PI / 2;

  // Hàm tạo dải lưới xoắn ốc khép kín mượt mà từ bán kính rA -> rB, độ cao mặt dưới yOffBot -> mặt trên yOffTop
  function createHelicalRibbon(rA, rB, yOffBot, yOffTop, mat) {
    const pos = [];
    const idx = [];
    const vertsPerRing = 4; // 0: (rA, top), 1: (rB, top), 2: (rB, bot), 3: (rA, bot)
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const a = t * totalAngle;
      // Chuyển tiếp cao độ mượt dần về sàn phẳng ở cuối cung cong
      const yBase = yStart + (yEnd - yStart) * (t * (1.2 - 0.2 * t));
      const ca = Math.cos(a), sa = Math.sin(a);
      const ax = centerX + rA * ca, az = centerZ + rA * sa;
      const bx = centerX + rB * ca, bz = centerZ + rB * sa;
      pos.push(
        ax, yBase + yOffTop, az,
        bx, yBase + yOffTop, bz,
        bx, yBase + yOffBot, bz,
        ax, yBase + yOffBot, az
      );
      if (i < segs) {
        const p = i * vertsPerRing;
        const n = (i + 1) * vertsPerRing;
        // Mặt trên (0-1-n1-n0)
        idx.push(p + 0, n + 0, n + 1, p + 0, n + 1, p + 1);
        // Mặt dưới (3-2-n2-n3)
        idx.push(p + 3, p + 2, n + 2, p + 3, n + 2, n + 3);
        // Thành ngoài (1-2-n2-n1)
        idx.push(p + 1, n + 1, n + 2, p + 1, n + 2, p + 2);
        // Thành trong (3-0-n0-n3)
        idx.push(p + 3, n + 3, n + 0, p + 3, n + 0, p + 0);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    return mesh;
  }

  const yellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9 });
  const rMid = (rIn + rOut) / 2;

  // 1. Bản dốc bê tông dày 250mm mượt liên tục
  cGroup.add(createHelicalRibbon(rIn, rOut, -0.26, -0.01, materials.concreteSlab));
  // 2. Lớp mặt đường nhựa chống trượt mịn liên tục
  cGroup.add(createHelicalRibbon(rIn + 0.25, rOut - 0.25, -0.01, 0.04, materials.rampAsphalt));
  // 3. Bó vỉa cong bo mượt hai bên trong & ngoài
  cGroup.add(createHelicalRibbon(rIn, rIn + 0.26, 0.0, 0.30, materials.concreteSlab));
  cGroup.add(createHelicalRibbon(rOut - 0.26, rOut, 0.0, 0.30, materials.concreteSlab));
  // 4. Vạch kẻ làn vàng đôi ở giữa & vạch biên trắng uốn cong liên tục không đứt gãy
  cGroup.add(createHelicalRibbon(rMid - 0.14, rMid - 0.04, 0.04, 0.055, yellowMat));
  cGroup.add(createHelicalRibbon(rMid + 0.04, rMid + 0.14, 0.04, 0.055, yellowMat));
  cGroup.add(createHelicalRibbon(rIn + 0.32, rIn + 0.41, 0.04, 0.055, whiteMat));
  cGroup.add(createHelicalRibbon(rOut - 0.41, rOut - 0.32, 0.04, 0.055, whiteMat));

  // Đoạn vuốt phẳng cuối đường cong vào khoang X1-X2 (chạm sàn -5.00m)
  const exitLen = 3.2;
  const exitDeck = new THREE.Mesh(new THREE.BoxGeometry(exitLen, 0.08, R.width - 0.5), materials.rampAsphalt);
  exitDeck.position.set(centerX - exitLen / 2, yEnd + 0.02, centerZ + rMid);
  exitDeck.receiveShadow = true;
  cGroup.add(exitDeck);

  return cGroup;
}

// Tạo nhãn 3D nổi gọn sắc nét cho từng bể nước, phòng kỹ thuật & lõi thang dưới hầm
function createBasementLabel(text, accentHex = '#38bdf8') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
  ctx.fillRect(6, 10, 500, 76);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 10, 500, 76);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 30px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 49);

  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(9.2, 1.75, 1);
  sprite.renderOrder = 20;
  sprite.userData.isFloorLabel = true;
  sprite.visible = false; // Mặc định ẩn; chỉ hiện khi người dùng chuyển đến đúng tầng chứa cấu kiện này
  return sprite;
}

// Dựng chi tiết cầu thang bộ 3D chân thực (từng bậc thang 280mm + nẹp mũi bậc + cốn thang + chiếu nghỉ + lan can tay vịn + cửa EI60 + đèn EXIT)
// Chuẩn theo A-5.13 (TH1), A-5.16 (TH2), A-5.19 (TH3), A-5.20 (TH4)
function buildDetailedStaircase(targetGroup, st, baseY, floorH, showLabel = false) {
  const x1 = toWorldX(st.gx1), x2 = toWorldX(st.gx2);
  const z1 = toWorldZ(st.gy2), z2 = toWorldZ(st.gy1); // z1 = Bắc (-Z), z2 = Nam (+Z)
  const wWorld = Math.abs(x2 - x1);
  const dWorld = Math.abs(z2 - z1);
  const cx = (x1 + x2) / 2;
  const cz = (z1 + z2) / 2;
  // Đăng ký va chạm 3 vách tường bao buồng cầu thang bộ (CHỪA LỐI VÀO phía cửa để nhân vật bước vào leo cầu thang!)
  const wT = 0.22;
  if (st.axis === 'EW') {
    // TH2 (chạy Đông-Tây, cửa vào ở phía Đông +X): chặn tường Bắc, tường Nam & tường Tây
    registerColliderBox(x1, x2, z1, z1 + wT, baseY, baseY + floorH);
    registerColliderBox(x1, x2, z2 - wT, z2, baseY, baseY + floorH);
    registerColliderBox(x1, x1 + wT, z1, z2, baseY, baseY + floorH);
  } else {
    // TH1, TH3, TH4 (chạy Bắc-Nam, cửa vào ở phía Nam +Z): chặn tường Tây, tường Đông & tường Bắc
    registerColliderBox(x1, x1 + wT, z1, z2, baseY, baseY + floorH);
    registerColliderBox(x2 - wT, x2, z1, z2, baseY, baseY + floorH);
    registerColliderBox(x1, x2, z1, z1 + wT, baseY, baseY + floorH);
  }

  const stGroup = new THREE.Group();
  stGroup.position.set(cx, baseY, cz);
  // Hệ tọa độ cục bộ: trục +Z chạy theo chiều dài vế thang, trục +X chạy theo chiều ngang 2 vế thang
  const isEW = st.axis === 'EW';
  if (isEW) stGroup.rotation.y = Math.PI / 2;
  const boxW = isEW ? dWorld : wWorld;
  const boxL = isEW ? wWorld : dWorld;

  const wallT = 0.2;
  const innerW = boxW - wallT * 2;
  const innerL = boxL - wallT * 2;
  const gap = st.wellGap; // 0.20m khe giữa 2 vế
  const fw = Math.min(st.flightWidth, (innerW - gap) / 2);
  const landingD = Math.max(1.25, Math.min(1.55, innerL * 0.24));
  const runL = Math.max(2.2, innerL - landingD * 2);

  // Số bậc mỗi vế (tỉ lệ chính xác theo chiều cao tầng: Hầm 3.2m = 10 bậc/vế, Tầng 3.7m = 11 bậc/vế, Tầng 4.8–5.0m = 14 bậc/vế)
  const stepsPerFlight = Math.max(8, Math.round(floorH / 2 / 0.165));
  const stepH = (floorH / 2) / stepsPerFlight;
  const stepD = runL / stepsPerFlight;
  const railH = 0.92;

  // 1. Khung tường buồng thang ngăn cháy bán trong suốt + viền cạnh để dễ quan sát các bậc bên trong
  const shell = new THREE.Mesh(new THREE.BoxGeometry(boxW, floorH, boxL), materials.stairWallGlass);
  shell.position.y = floorH / 2;
  const shellEdge = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(boxW, floorH, boxL)),
    new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.45 })
  );
  shellEdge.position.y = floorH / 2;
  stGroup.add(shell, shellEdge);

  // 2. Chiếu nghỉ giữa tầng (phía đầu -Z cục bộ, cao floorH / 2) & chiếu tới đầu tầng (+Z cục bộ, cao 0)
  const midLanding = new THREE.Mesh(new THREE.BoxGeometry(innerW, 0.2, landingD), materials.stairStep);
  midLanding.position.set(0, floorH / 2 - 0.1, -innerL / 2 + landingD / 2);
  const botLanding = new THREE.Mesh(new THREE.BoxGeometry(innerW, 0.16, landingD), materials.stairStep);
  botLanding.position.set(0, 0.08, innerL / 2 - landingD / 2);
  stGroup.add(midLanding, botLanding);

  // 3. Hàm dựng 1 vế thang có đầy đủ từng bậc (mặt bậc + cổ bậc + nẹp mũi bậc), cốn thang & lan can tay vịn
  const stepGeo = new THREE.BoxGeometry(fw, stepH + 0.04, stepD + 0.02);
  const noseGeo = new THREE.BoxGeometry(fw, 0.022, 0.045);
  const balusterGeo = new THREE.CylinderGeometry(0.018, 0.018, railH, 6);

  function addFlight(laneSignX, yStart, zStart, zEnd) {
    const laneX = laneSignX * (gap / 2 + fw / 2);
    const dz = zEnd - zStart;
    const stepDz = dz / stepsPerFlight;

    // Cốn thang / bản dốc bê tông đỡ bên dưới vế thang
    const slopeLen = Math.hypot(Math.abs(dz), floorH / 2);
    const slopeAng = Math.atan2(floorH / 2, Math.abs(dz)) * (dz < 0 ? 1 : -1);
    const waist = new THREE.Mesh(new THREE.BoxGeometry(fw, 0.16, slopeLen), materials.concreteSlab);
    waist.position.set(laneX, yStart + floorH / 4 - 0.12, (zStart + zEnd) / 2);
    waist.rotation.x = slopeAng;
    stGroup.add(waist);

    // Từng bậc thang + nẹp mũi bậc chống trượt
    for (let i = 0; i < stepsPerFlight; i++) {
      const sy = yStart + (i + 0.5) * stepH;
      const sz = zStart + (i + 0.5) * stepDz;
      const tread = new THREE.Mesh(stepGeo, materials.stairStep);
      tread.position.set(laneX, sy, sz);
      stGroup.add(tread);

      const nosing = new THREE.Mesh(noseGeo, materials.stairNosing);
      nosing.position.set(laneX, yStart + (i + 1) * stepH + 0.01, sz - Math.sign(dz) * (stepD * 0.45));
      stGroup.add(nosing);

      // Trụ đứng lan can thép đặt cách mỗi 2 bậc dọc mép khe thang giữa
      if (i % 2 === 0 || i === stepsPerFlight - 1) {
        const post = new THREE.Mesh(balusterGeo, materials.stairRail);
        post.position.set(laneSignX * (gap / 2 + 0.06), yStart + (i + 1) * stepH + railH / 2, sz);
        stGroup.add(post);
      }
    }

    // Tay vịn thép ống nghiêng liền mạch dọc mép khe thang + thanh giữa an toàn
    const railX = laneSignX * (gap / 2 + 0.06);
    const handrail = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, slopeLen + 0.15, 8), materials.stairRail);
    handrail.position.set(railX, yStart + floorH / 4 + railH, (zStart + zEnd) / 2);
    handrail.rotation.x = Math.PI / 2 + slopeAng;
    const midRail = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, slopeLen, 6), materials.stairRail);
    midRail.position.set(railX, yStart + floorH / 4 + railH * 0.52, (zStart + zEnd) / 2);
    midRail.rotation.x = Math.PI / 2 + slopeAng;
    stGroup.add(handrail, midRail);
  }

  const zBot = innerL / 2 - landingD;
  const zMid = -innerL / 2 + landingD;
  // Vế 1: đi lên từ chiếu tới (+Z, y=0) về chiếu nghỉ (-Z, y=floorH/2)
  addFlight(-1, 0, zBot, zMid);
  // Vế 2: quay 180° đi tiếp từ chiếu nghỉ (-Z, y=floorH/2) lên sàn tầng trên (+Z, y=floorH)
  addFlight(1, floorH / 2, zMid, zBot);

  // Tay vịn ngang nối 2 vế tại chiếu nghỉ giữa tầng
  const turnRail = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, gap + 0.24, 8), materials.stairRail);
  turnRail.rotation.z = Math.PI / 2;
  turnRail.position.set(0, floorH / 2 + railH, zMid - 0.06);
  stGroup.add(turnRail);

  // 4. Cửa thoát hiểm chống cháy EI60 + ô kính quan sát + đèn EXIT xanh lục ở lối vào chiếu tới (tự động mở quay khi nhân vật đến gần!)
  const doorH = Math.min(2.15, floorH - 0.45);
  const doorPivot = new THREE.Group();
  doorPivot.userData.isInteractiveDoor = true;
  doorPivot.position.set(-0.525, 0, boxL / 2 - 0.04);
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.05, doorH, 0.08), materials.fireDoorEI60);
  door.position.set(0.525, doorH / 2, 0);
  const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.65, 0.10), materials.glassDay);
  doorGlass.position.set(0.74, doorH * 0.62, 0);
  doorPivot.add(door, doorGlass);
  const exitSign = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.08), materials.exitSignGreen);
  exitSign.position.set(0, doorH + 0.18, boxL / 2 + 0.04);
  stGroup.add(doorPivot, exitSign);
  // Tọa độ World của cửa buồng thang để mở tự động khi nhân vật bước tới gần
  const doorWorldX = isEW ? (cx + boxL / 2) : cx;
  const doorWorldZ = isEW ? cz : (cz + boxL / 2);
  interactiveDoors.push({
    type: 'swing',
    pivots: [{ node: doorPivot, openAngle: 1.48, current: 0 }],
    x: doorWorldX, y: baseY, z: doorWorldZ, radius: 2.6,
  });

  if (showLabel) {
    const lbl = createBasementLabel(st.label, '#e2e8f0');
    lbl.scale.set(6.8, 1.3, 1);
    lbl.position.set(0, floorH + 0.7, 0);
    stGroup.add(lbl);
  }

  targetGroup.add(stGroup);
}

// Dựng Cụm Lõi Thang Máy chi tiết chuẩn A-5.02, A-5.03, A-5.04 (TMPC + 4 thang Tây P1-P4 + Sảnh 3.1m + 5 thang Đông P5-P9 + Cửa inox + Cabin + Phòng máy Tum)
function buildDetailedElevatorCore(targetGroup, fl, isTum = false) {
  const by = fl.y + (fl.zone === 'basement' ? 0 : 0.28);
  const h = fl.height;
  // Tọa độ chính xác theo A-5.02/A-5.03 quanh trục X4 (34.4m):
  // - Dãy Tây P1-P4: gx 28.6..30.9 (rộng 2.3m), gy 19.3..28.5
  // - Sảnh thang giữa (3.1m): gx 30.9..34.0, gy 19.3..30.5
  // - Dãy Đông P5-P9: gx 34.0..36.4 (rộng 2.4m), gy 19.3..30.5
  // - Thang PCCC (TMPC): gx 25.4..28.4, gy 25.6..29.8
  const banks = [
    { gx1: 25.4, gx2: 28.4, gy1: 25.6, gy2: 29.8, count: 1, doorSign: 1 },  // TMPC
    { gx1: 28.6, gx2: 30.9, gy1: 19.3, gy2: 28.5, count: 4, doorSign: 1 },  // P1-P4
    { gx1: 34.0, gx2: 36.4, gy1: 19.3, gy2: 30.5, count: 5, doorSign: -1 }, // P5-P9
  ];
  // Đăng ký va chạm cho 3 khối giếng thang máy (chừa trống hành lang sảnh thang máy 30.9..34.0 ở giữa)
  if (!isTum) {
    banks.forEach((b) => registerColliderGrid(b.gx1, b.gy1, b.gx2, b.gy2, by, by + h));
  }

  // Nền đá sảnh thang máy ở giữa
  if (!isTum) {
    const lx1 = toWorldX(30.9), lx2 = toWorldX(34.0);
    const lz1 = toWorldZ(30.5), lz2 = toWorldZ(19.3);
    const lobbyFloor = new THREE.Mesh(
      new THREE.BoxGeometry(Math.abs(lx2 - lx1), 0.06, Math.abs(lz2 - lz1)),
      materials.wcTileFloor
    );
    lobbyFloor.position.set((lx1 + lx2) / 2, by + 0.03, (lz1 + lz2) / 2);
    targetGroup.add(lobbyFloor);
  }

  banks.forEach((bk, bIdx) => {
    const x1 = toWorldX(bk.gx1), x2 = toWorldX(bk.gx2);
    const z1 = toWorldZ(bk.gy2), z2 = toWorldZ(bk.gy1);
    const w = Math.abs(x2 - x1);
    const d = Math.abs(z2 - z1);
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;

    if (isTum) {
      // Tầng Tum (A-5.04): Phòng máy kéo KTTM gồm các cụm động cơ kéo màu xanh công nghiệp + tủ điện điều khiển
      const motorMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4, metalness: 0.6 });
      for (let i = 0; i < bk.count; i++) {
        const mz = z1 + (d * (i + 0.5)) / bk.count;
        const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.9, 12), motorMat);
        motor.rotation.z = Math.PI / 2;
        motor.position.set(cx, by + 0.65, mz);
        const bed = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.25, 1.1), materials.stairRail);
        bed.position.set(cx, by + 0.14, mz);
        targetGroup.add(motor, bed);
      }
      return;
    }

    // Vách bê tông lõi thang (dựng 3 mặt ngoài + vách ngăn từng hố, hở đỉnh để khi cắt tầng thấy rõ từng giếng & cabin)
    const wallT = 0.22;
    const wH = h - 0.15;
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, wH, d), materials.liftWallSemi);
    backWall.position.set(cx - bk.doorSign * (w / 2 - wallT / 2), by + wH / 2, cz);
    const northW = new THREE.Mesh(new THREE.BoxGeometry(w, wH, wallT), materials.liftWallSemi);
    northW.position.set(cx, by + wH / 2, z1 + wallT / 2);
    const southW = new THREE.Mesh(new THREE.BoxGeometry(w, wH, wallT), materials.liftWallSemi);
    southW.position.set(cx, by + wH / 2, z2 - wallT / 2);
    targetGroup.add(backWall, northW, southW);

    const cellD = d / bk.count;
    const doorH = Math.min(2.2, h - 0.5);
    for (let i = 0; i < bk.count; i++) {
      const sz = z1 + cellD * (i + 0.5);
      // Vách ngăn giếng giữa các thang
      if (i > 0) {
        const div = new THREE.Mesh(new THREE.BoxGeometry(w - 0.15, wH, 0.14), materials.liftWallSemi);
        div.position.set(cx, by + wH / 2, z1 + cellD * i);
        targetGroup.add(div);
      }
      // Cửa thang máy inox 2 cánh mở vào sảnh giữa (ở T1 dãy khách L1-L8 đã dựng cửa đồng xước + cabin nội thất trong buildDetailedLobbyT1)
      const doorX = cx + bk.doorSign * (w / 2 - 0.06);
      const isT1LobbyLift = (fl.id === 'T1' && bIdx > 0);
      if (!isT1LobbyLift) {
        const doorL = new THREE.Mesh(new THREE.BoxGeometry(0.08, doorH, 0.52), materials.liftDoorInox);
        doorL.userData.isInteractiveDoor = true;
        doorL.position.set(doorX, by + doorH / 2, sz - 0.28);
        const doorR = new THREE.Mesh(new THREE.BoxGeometry(0.08, doorH, 0.52), materials.liftDoorInox);
        doorR.userData.isInteractiveDoor = true;
        doorR.position.set(doorX, by + doorH / 2, sz + 0.28);
        targetGroup.add(doorL, doorR);
        interactiveDoors.push({
          type: 'slideZ',
          leftNode: doorL,
          rightNode: doorR,
          baseZLeft: sz - 0.28,
          baseZRight: sz + 0.28,
          slideDist: 0.46,
          current: 0,
          x: doorX + bk.doorSign * 0.4, y: by, z: sz, radius: 2.3,
        });
      }
      const header = new THREE.Mesh(new THREE.BoxGeometry(0.18, h - doorH - 0.15, cellD - 0.12), materials.liftWallSemi);
      header.position.set(doorX, by + doorH + (h - doorH - 0.15) / 2, sz);
      targetGroup.add(header);

      // Ray dẫn hướng thép dọc trong hố thang
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, wH, 0.08), materials.stairRail);
      rail.position.set(cx, by + wH / 2, z1 + cellD * i + 0.14);
      targetGroup.add(rail);

      // Bố trí cabin thang máy phát sáng phân bổ thực tế theo các tầng (trừ L1-L8 T1 đã có cabin nội thất mở cửa nhìn vào trong!)
      const flNum = parseInt(fl.id.replace(/\D/g, ''), 10) || 1;
      if (!isT1LobbyLift && ((flNum + i * 3 + bIdx * 2) % 5 === 0 || fl.id === 'B1')) {
        const cab = new THREE.Mesh(new THREE.BoxGeometry(w - 0.55, 2.25, cellD - 0.42), materials.liftCabinGlow);
        cab.position.set(cx, by + 1.18, sz);
        targetGroup.add(cab);
      }
    }
  });
}

// Dựng chi tiết Nhà vệ sinh WC Nam/Nữ (WC3 ở T2-T20, WC2 ở T1, WC1 ở B1): sàn gạch, vách ngăn compact, bồn cầu sứ, bàn đá lavabo & tiểu nam
function buildDetailedRestroom(targetGroup, baseY, gx1, gx2, gy1, gy2, isHotelSmall = false) {
  const x1 = toWorldX(gx1), x2 = toWorldX(gx2);
  const z1 = toWorldZ(gy2), z2 = toWorldZ(gy1); // z1 = Bắc, z2 = Nam
  const w = Math.abs(x2 - x1);
  const d = Math.abs(z2 - z1);
  const cx = (x1 + x2) / 2;
  const cz = (z1 + z2) / 2;

  // Sàn lát gạch chống trượt sáng màu
  const tile = new THREE.Mesh(new THREE.BoxGeometry(w - 0.3, 0.04, d - 0.3), materials.wcTileFloor);
  tile.position.set(cx, baseY + 0.02, cz);
  targetGroup.add(tile);

  if (isHotelSmall) {
    // WC khép kín phòng khách sạn: vách kính tắm đứng + bàn lavabo + bồn cầu trắng
    const showerGlass = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.0, d * 0.45), materials.partitionGlass);
    showerGlass.position.set(cx, baseY + 1.0, z1 + d * 0.3);
    const vanity = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, 0.8, 0.52), materials.wcCounter);
    vanity.position.set(x2 - w * 0.28, baseY + 0.4, z2 - 0.38);
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.12, 10), materials.wcCeramic);
    basin.position.set(x2 - w * 0.28, baseY + 0.84, z2 - 0.38);
    const toilet = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.45, 0.62), materials.wcCeramic);
    toilet.position.set(x1 + 0.45, baseY + 0.24, z2 - 0.45);
    targetGroup.add(showerGlass, vanity, basin, toilet);
    return;
  }

  // Khu WC công cộng lớn (WC3: chia đôi Nam bên Tây, Nữ bên Đông; mỗi bên 3-4 buồng cầu + dãy lavabo bàn đá)
  const midX = (x1 + x2) / 2;
  // 2 dãy buồng xí áp tường Bắc (z1 + 0.75) với vách ngăn compact cao 1.85m & bồn cầu sứ trắng
  const stallCount = 6;
  const stallW = (w - 0.5) / stallCount;
  for (let i = 0; i < stallCount; i++) {
    const sx = x1 + 0.25 + stallW * (i + 0.5);
    if (i > 0) {
      const part = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.85, 1.45), materials.wcPartition);
      part.position.set(x1 + 0.25 + stallW * i, baseY + 0.98, z1 + 0.85);
      targetGroup.add(part);
    }
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.78, 0.18), materials.wcCeramic);
    tank.position.set(sx, baseY + 0.42, z1 + 0.28);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.42, 10), materials.wcCeramic);
    bowl.position.set(sx, baseY + 0.22, z1 + 0.56);
    targetGroup.add(tank, bowl);
  }

  // 2 cụm bàn đá granite + 3 chậu rửa mặt lavabo sứ trắng áp tường Nam (mỗi bên Nam/Nữ)
  [x1 + w * 0.24, x1 + w * 0.76].forEach((vx) => {
    const cW = w * 0.38;
    const counter = new THREE.Mesh(new THREE.BoxGeometry(cW, 0.82, 0.58), materials.wcCounter);
    counter.position.set(vx, baseY + 0.42, z2 - 0.45);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(cW - 0.1, 0.95, 0.04), materials.liftDoorInox);
    mirror.position.set(vx, baseY + 1.45, z2 - 0.18);
    targetGroup.add(counter, mirror);
    for (let b = -1; b <= 1; b++) {
      const sink = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.12, 10), materials.wcCeramic);
      sink.position.set(vx + b * (cW * 0.3), baseY + 0.86, z2 - 0.45);
      targetGroup.add(sink);
    }
  });

  // 3 bồn tiểu nam treo tường vách giữa phía Tây (WC Nam)
  for (let u = 0; u < 3; u++) {
    const uz = z1 + 2.2 + u * 0.85;
    const urinal = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.65, 0.34), materials.wcCeramic);
    urinal.position.set(midX - 0.24, baseY + 0.95, uz);
    targetGroup.add(urinal);
  }
}

// Dựng chi tiết Hệ bể kết cấu (PCCC, Nước thô, Nước tinh, XLNT), Phòng kỹ thuật (Trạm biến áp, Máy phát, Bơm) & Lõi thang máy hầm
function buildBasementCoreAndTechnical(fl, fGroup) {
  const S = BASEMENT_SYSTEMS;
  const concreteWallMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.85,
    metalness: 0.08,
  });
  const glassRoomMat = (hex) => new THREE.MeshPhysicalMaterial({
    color: hex,
    transparent: true,
    opacity: 0.24,
    roughness: 0.25,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });

  // 1. HỆ BỂ KẾT CẤU BTCT (BỂ PCCC 270m³, BỂ NƯỚC THÔ 350m³, BỂ NƯỚC TINH 100m³, BỂ XLNT 260m³/NG.Đ)
  S.tanks.forEach((tk) => {
    if (tk.floor !== fl.id) return;
    const x1 = toWorldX(tk.gx1), x2 = toWorldX(tk.gx2);
    const z1 = toWorldZ(tk.gy2), z2 = toWorldZ(tk.gy1); // gy lớn -> z nhỏ (Bắc)
    const w = Math.abs(x2 - x1);
    const d = Math.abs(z2 - z1);
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    const h = tk.height;
    const wallT = 0.25; // Thành bể BTCT dày 250mm theo KC-8.01..10
    registerColliderBox(x1, x2, z1, z2, fl.y, fl.y + h);

    // 4 thành bể BTCT bao quanh
    const wN = new THREE.Mesh(new THREE.BoxGeometry(w, h, wallT), concreteWallMat);
    wN.position.set(cx, fl.y + h / 2, z1 + wallT / 2);
    const wS = new THREE.Mesh(new THREE.BoxGeometry(w, h, wallT), concreteWallMat);
    wS.position.set(cx, fl.y + h / 2, z2 - wallT / 2);
    const wW = new THREE.Mesh(new THREE.BoxGeometry(wallT, h, d), concreteWallMat);
    wW.position.set(x1 + wallT / 2, fl.y + h / 2, cz);
    const wE = new THREE.Mesh(new THREE.BoxGeometry(wallT, h, d), concreteWallMat);
    wE.position.set(x2 - wallT / 2, fl.y + h / 2, cz);
    fGroup.add(wN, wS, wW, wE);

    // Các vách ngăn bên trong bể (ngăn lắng / ngăn điều hòa của XLNT & vách chống sóng bể nước)
    const numBaffles = tk.id === 'wwtp_tank' ? 5 : tk.id === 'raw_water_tank' ? 2 : 1;
    for (let b = 1; b <= numBaffles; b++) {
      const bx = x1 + (w * b) / (numBaffles + 1);
      const baffle = new THREE.Mesh(new THREE.BoxGeometry(0.2, h * 0.85, d - 0.6), concreteWallMat);
      baffle.position.set(bx, fl.y + (h * 0.85) / 2, cz);
      fGroup.add(baffle);
    }

    // Khối nước bên trong bể (màu phân biệt theo công năng, phát sáng nhẹ dễ quan sát)
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: tk.color,
      emissive: tk.color,
      emissiveIntensity: 0.22,
      transparent: true,
      opacity: 0.52,
      roughness: 0.15,
      metalness: 0.05,
    });
    const waterH = h * 0.78;
    const water = new THREE.Mesh(new THREE.BoxGeometry(w - wallT * 2.2, waterH, d - wallT * 2.2), waterMat);
    water.position.set(cx, fl.y + waterH / 2 + 0.1, cz);
    fGroup.add(water);

    // Viền khung đỉnh bể màu sắc nhận diện + nắp thăm bể (manhole inox)
    const rim = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)),
      new THREE.LineBasicMaterial({ color: tk.color })
    );
    rim.position.set(cx, fl.y + h / 2, cz);
    fGroup.add(rim);

    if (tk.label) {
      const lbl = createBasementLabel(tk.label, '#' + tk.color.toString(16).padStart(6, '0'));
      lbl.position.set(cx, fl.y + h + 0.9, cz);
      fGroup.add(lbl);
    }
  });

  // Tiện ích dựng tường xây kiến trúc hầm chi tiết: thân tường cao kịch dầm + chân tường sơn cảnh báo xám/vàng (dado) + mạch trên
  function addMasonryWall(targetGroup, baseY, h, gx1, gy1, gx2, gy2, t = 0.22, mat = materials.masonryWallBasement, withDado = true) {
    const x1 = toWorldX(gx1), z1 = toWorldZ(gy1);
    const x2 = toWorldX(gx2), z2 = toWorldZ(gy2);
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 0.1) return;
    const rotY = -Math.atan2(z2 - z1, x2 - x1);
    const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, h, t), mat);
    mesh.position.set(mx, baseY + h / 2, mz);
    mesh.rotation.y = rotY;
    mesh.receiveShadow = true;
    targetGroup.add(mesh);

    if (withDado && h >= 1.5) {
      // Chân tường sơn xám chống bẩn (0.75m) + dải chỉ vàng cảnh báo an toàn giao thông tầng hầm (0.12m)
      const dado = new THREE.Mesh(new THREE.BoxGeometry(len + 0.01, 0.72, t + 0.02), materials.basementDadoDark);
      dado.position.set(mx, baseY + 0.36, mz);
      dado.rotation.y = rotY;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(len + 0.015, 0.12, t + 0.025), materials.basementDadoYellow);
      stripe.position.set(mx, baseY + 0.78, mz);
      stripe.rotation.y = rotY;
      targetGroup.add(dado, stripe);
    }
  }

  // Dựng hộp phòng tường xây hầm chi tiết kịch dầm: có lanh tô đầu cửa, khung & cánh cửa thép EI60 (1 hoặc 2 cánh) + ô chớp gió louver
  function addMasonryRoomEnclosure(targetGroup, baseY, h, gx1, gx2, gy1, gy2, doorSide = 'S', t = 0.22, mat = materials.masonryWallBasement) {
    const midX = (gx1 + gx2) / 2;
    const midY = (gy1 + gy2) / 2;
    const spanX = gx2 - gx1;
    const spanY = gy2 - gy1;
    const doorW = Math.min(1.8, Math.max(1.0, (doorSide === 'N' || doorSide === 'S' ? spanX : spanY) * 0.28));
    const doorH = Math.min(2.2, h - 0.35);
    const lintelH = Math.max(0.25, h - doorH);

    function buildWallWithDoor(ax1, ay1, ax2, ay2, isDoorWall) {
      if (!isDoorWall) {
        addMasonryWall(targetGroup, baseY, h, ax1, ay1, ax2, ay2, t, mat, true);
        return;
      }
      const horiz = Math.abs(ay2 - ay1) < 0.01;
      const midA = horiz ? (ax1 + ax2) / 2 : (ay1 + ay2) / 2;
      // 2 đoạn tường 2 bên cửa
      if (horiz) {
        addMasonryWall(targetGroup, baseY, h, ax1, ay1, midA - doorW / 2, ay1, t, mat, true);
        addMasonryWall(targetGroup, baseY, h, midA + doorW / 2, ay1, ax2, ay1, t, mat, true);
        // Lanh tô tường phía trên đầu cửa
        addMasonryWall(targetGroup, baseY + doorH, lintelH, midA - doorW / 2, ay1, midA + doorW / 2, ay1, t, mat, false);
        // Khung & cánh cửa thép chống cháy EI60 + ô chớp thoáng louver
        const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.08, doorH - 0.04, 0.09), materials.fireDoorEI60);
        doorMesh.position.set(toWorldX(midA), baseY + doorH / 2, toWorldZ(ay1));
        const louver = new THREE.Mesh(new THREE.BoxGeometry(doorW * 0.55, 0.45, 0.13), materials.louverMetal);
        louver.position.set(toWorldX(midA), baseY + 0.52, toWorldZ(ay1));
        targetGroup.add(doorMesh, louver);
      } else {
        addMasonryWall(targetGroup, baseY, h, ax1, ay1, ax1, midA - doorW / 2, t, mat, true);
        addMasonryWall(targetGroup, baseY, h, ax1, midA + doorW / 2, ax1, ay2, t, mat, true);
        addMasonryWall(targetGroup, baseY + doorH, lintelH, ax1, midA - doorW / 2, ax1, midA + doorW / 2, t, mat, false);
        const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.09, doorH - 0.04, doorW - 0.08), materials.fireDoorEI60);
        doorMesh.position.set(toWorldX(ax1), baseY + doorH / 2, toWorldZ(midA));
        const louver = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.45, doorW * 0.55), materials.louverMetal);
        louver.position.set(toWorldX(ax1), baseY + 0.52, toWorldZ(midA));
        targetGroup.add(doorMesh, louver);
      }
    }

    buildWallWithDoor(gx1, gy2, gx2, gy2, doorSide === 'N');
    buildWallWithDoor(gx1, gy1, gx2, gy1, doorSide === 'S');
    buildWallWithDoor(gx1, gy1, gx1, gy2, doorSide === 'W');
    buildWallWithDoor(gx2, gy1, gx2, gy2, doorSide === 'E');
  }

  // 2. CÁC PHÒNG CHỨC NĂNG TRẠM BIẾN ÁP, MÁY PHÁT, HẠ THẾ, TRUNG THẾ, BƠM & QUẠT (KÈM TƯỜNG XÂY NGĂN CHÁY 220MM)
  const metalDark = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.6 });
  const copperMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.35, metalness: 0.8 });
  const genYellow = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.4, metalness: 0.35 });
  const pumpRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.4 });
  const pumpBlue = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.4 });
  const cabinetMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.55 });
  const ledGreen = new THREE.MeshBasicMaterial({ color: 0x22c55e });

  S.techRooms.forEach((rm) => {
    if (rm.floor !== 'ALL' && rm.floor !== fl.id) return;
    if (rm.floor === 'ALL' && fl.id === 'B1') return; // Giữ gọn nhãn ở B2-B4; B1 vẫn vẽ khung quạt
    const x1 = toWorldX(rm.gx1), x2 = toWorldX(rm.gx2);
    const z1 = toWorldZ(rm.gy2), z2 = toWorldZ(rm.gy1);
    const w = Math.abs(x2 - x1);
    const d = Math.abs(z2 - z1);
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    const h = Math.min(rm.h, fl.height - 0.15);
    registerColliderBox(x1, x2, z1, z2, fl.y, fl.y + h);

    // Tường xây gạch ngăn cháy dày 220mm cao kịch dầm, có lanh tô, cửa thép EI60, ô chớp thoáng & chân tường cảnh báo (A-2C.01..04)
    const wallH = Math.max(2.6, h - 0.25);
    const doorSide = rm.gy1 > 30 ? 'S' : rm.gy2 < 10 ? 'N' : 'W';
    addMasonryRoomEnclosure(fGroup, fl.y, wallH, rm.gx1, rm.gx2, rm.gy1, rm.gy2, doorSide, 0.22, materials.masonryWallBasement);

    // Khung nhận diện màu mảnh trên đỉnh phòng kỹ thuật
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)),
      new THREE.LineBasicMaterial({ color: rm.color, transparent: true, opacity: 0.75 })
    );
    edges.position.set(cx, fl.y + h / 2, cz);
    fGroup.add(edges);

    // Thiết bị 3D đặc trưng bên trong từng phòng chức năng
    if (rm.type === 'transformer') {
      // 3 Máy biến áp khô (cuộn dây đồng + vỏ lưới bảo vệ + thanh cái)
      for (let i = -1; i <= 1; i++) {
        const tx = cx + i * (w / 3.4);
        const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.25, 2.2), metalDark);
        base.position.set(tx, fl.y + 0.14, cz);
        fGroup.add(base);
        [-0.45, 0, 0.45].forEach((czOff) => {
          const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.85, 14), copperMat);
          coil.position.set(tx, fl.y + 1.18, cz + czOff);
          fGroup.add(coil);
        });
        const yoke = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.22, 1.6), metalDark);
        yoke.position.set(tx, fl.y + 2.2, cz);
        fGroup.add(yoke);
      }
    } else if (rm.type === 'generator') {
      // 2 Tổ máy phát điện Diesel G1 & G2 công suất lớn
      [-1, 1].forEach((row) => {
        const gz = cz + row * (d * 0.24);
        const skid = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.3, 2.0), metalDark);
        skid.position.set(cx, fl.y + 0.16, gz);
        const engine = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.75, 1.65), genYellow);
        engine.position.set(cx - 0.2, fl.y + 1.18, gz);
        const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 3.2, 12), metalDark);
        muffler.rotation.z = Math.PI / 2;
        muffler.position.set(cx, fl.y + 2.35, gz);
        fGroup.add(skid, engine, muffler);
      });
    } else if (rm.type === 'oil') {
      // Bồn dầu ngày trụ nằm ngang
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 4.2, 16), metalDark);
      tank.rotation.z = Math.PI / 2;
      tank.position.set(cx, fl.y + 1.15, cz);
      fGroup.add(tank);
    } else if (rm.type === 'lv' || rm.type === 'mv' || rm.type === 'server') {
      // Dãy tủ điện Hạ thế / Trung thế / Tủ Rack Server có đèn trạng thái
      const count = rm.type === 'lv' ? 8 : rm.type === 'server' ? 6 : 3;
      const alongX = w >= d;
      for (let i = 0; i < count; i++) {
        const frac = (i + 0.5) / count - 0.5;
        const cab = new THREE.Mesh(
          new THREE.BoxGeometry(alongX ? (w * 0.78) / count : 0.9, 2.2, alongX ? 1.0 : (d * 0.78) / count),
          cabinetMat
        );
        cab.position.set(cx + (alongX ? frac * w * 0.84 : 0), fl.y + 1.1, cz + (alongX ? 0 : frac * d * 0.84));
        const ind = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), ledGreen);
        ind.position.set(cab.position.x, fl.y + 1.95, cab.position.z + (alongX ? 0.52 : 0));
        fGroup.add(cab, ind);
      }
    } else if (rm.type === 'pump') {
      // Cụm 3 máy bơm PCCC / Bơm cấp nước + ống góp
      const pMat = fl.id === 'B1' ? pumpRed : pumpBlue;
      for (let i = -1; i <= 1; i++) {
        const px = cx + i * Math.min(2.6, w / 3.5);
        const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.2, 12), pMat);
        motor.rotation.x = Math.PI / 2;
        motor.position.set(px, fl.y + 0.65, cz);
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.25, 1.5), concreteWallMat);
        plinth.position.set(px, fl.y + 0.14, cz);
        fGroup.add(motor, plinth);
      }
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, w * 0.75, 10), pMat);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(cx, fl.y + 1.35, cz - 0.6);
      fGroup.add(pipe);
    }

    if (rm.label && (rm.floor !== 'ALL' || fl.id === 'B2')) {
      const lbl = createBasementLabel(rm.label, '#' + rm.color.toString(16).padStart(6, '0'));
      lbl.position.set(cx, fl.y + h + 0.75, cz);
      fGroup.add(lbl);
    }
  });

  // 3. HỆ LÕI THANG MÁY (TMPC, P1–P4, P5–P9, TMPB) & 3 CẦU THANG BỘ (TH2, TH3, TH4)
  const coreWallMat = materials.coreConcrete;
  const doorMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.85 });
  const cabGlowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.55,
  });

  function addLiftBank(cfg, doorFaceSignX) {
    const x1 = toWorldX(cfg.gx1), x2 = toWorldX(cfg.gx2);
    const z1 = toWorldZ(cfg.gy2), z2 = toWorldZ(cfg.gy1);
    const w = Math.abs(x2 - x1);
    const d = Math.abs(z2 - z1);
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    const h = fl.height;

    // Vách bê tông giếng thang
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), coreWallMat);
    shaft.position.set(cx, fl.y + h / 2, cz);
    fGroup.add(shaft);

    // Các cửa thang máy inox & khe sáng giếng thang theo số lượng thang thực tế
    const count = cfg.count || 1;
    for (let i = 0; i < count; i++) {
      const sz = z1 + (d * (i + 0.5)) / count;
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.25, 1.2), doorMat);
      door.position.set(cx + doorFaceSignX * (w / 2 + 0.03), fl.y + 1.15, sz);
      fGroup.add(door);

      // Vẽ cabin phát sáng nhẹ ở tầng B1 & B4 để nhận diện rõ từng hố thang
      if (fl.id === 'B1' || fl.id === 'B4') {
        const cab = new THREE.Mesh(new THREE.BoxGeometry(w - 0.5, 2.1, (d / count) - 0.35), cabGlowMat);
        cab.position.set(cx, fl.y + 1.2, sz);
        fGroup.add(cab);
      }
    }
  }

  addLiftBank(S.cores.fireLift, 1);  // Thang máy PCCC (TMPC)
  addLiftBank(S.cores.westBank, 1);  // 4 thang khách Tây (P1–P4) quay cửa vào sảnh giữa (+X)
  addLiftBank(S.cores.eastBank, -1); // 5 thang khách Đông (P5–P9) quay cửa vào sảnh giữa (-X)
  if (fl.id === 'B1') {
    addLiftBank(S.cores.serviceLift, -1); // Thang chở hàng PB ở Hầm 1
  }

  // Nhãn Cụm Lõi Thang Máy Trung Tâm trên tầng B1
  if (fl.id === 'B1') {
    const cltX = (toWorldX(S.cores.fireLift.gx1) + toWorldX(S.cores.eastBank.gx2)) / 2;
    const cltZ = (toWorldZ(S.cores.westBank.gy2) + toWorldZ(S.cores.westBank.gy1)) / 2;
    const cltLbl = createBasementLabel('LÕI THANG MÁY (PCCC + P1–P9)', '#e2e8f0');
    cltLbl.position.set(cltX, fl.y + fl.height + 0.9, cltZ);
    fGroup.add(cltLbl);
  }

  // 4 buồng thang bộ thoát hiểm TH1, TH2, TH3, TH4 dựng chi tiết từng bậc, chiếu nghỉ, lan can & cửa EI60 (A-5.13..A-5.20)
  S.staircases.forEach((st) => {
    buildDetailedStaircase(fGroup, st, fl.y, fl.height, fl.id === 'B1');
  });

  // 4. HỆ TƯỜNG XÂY CHI TIẾT TẦNG HẦM THEO CHÍNH XÁC A-2C.01..A-2C.04:
  const fullWallH = Math.max(2.7, fl.height - 0.28);

  // 4a. Tường xây ngăn cháy 200mm hai bên đường dốc DD1 (X2 & X3, kéo dài suốt từ Y3 xuống chân dốc Y2-5.5m)
  addMasonryWall(fGroup, fl.y, fullWallH, 16.4, 13.4, 16.4, 30.9, 0.22, materials.masonryWallBasement, true);
  addMasonryWall(fGroup, fl.y, fullWallH, 24.9, 13.4, 24.9, 30.9, 0.22, materials.masonryWallBasement, true);

  // 4b. Tường xây phân ngăn hộp kỹ thuật CTĐ+ĐN (4.25m), KT (1.2m), CTN (2.0m) & Buồng đệm 3.4m² phía Đông TH2 (A-2C.02/04)
  addMasonryRoomEnclosure(fGroup, fl.y, fullWallH, 37.6, 41.8, 19.3, 21.6, 'S', 0.20, materials.masonryWallBasement); // CTĐ+ĐN
  addMasonryRoomEnclosure(fGroup, fl.y, fullWallH, 41.8, 43.0, 19.3, 21.6, 'S', 0.15, materials.masonryWallBasement); // KT
  addMasonryRoomEnclosure(fGroup, fl.y, fullWallH, 43.0, 45.0, 19.3, 21.6, 'S', 0.20, materials.masonryWallBasement); // CTN
  addMasonryRoomEnclosure(fGroup, fl.y, fullWallH, 43.0, 45.0, 21.6, 23.4, 'E', 0.20, materials.masonryWallBasement); // Buồng đệm TH2 3.4m²

  // 4c. Tường xây buồng đệm 6.3m² phía Tây lõi thang (giữa TH1 và sảnh thang), buồng đệm TH3 (3m²) & TH4 (3.4m²)
  addMasonryRoomEnclosure(fGroup, fl.y, fullWallH, 25.0, 28.4, 19.1, 21.5, 'S', 0.20, materials.masonryWallBasement);
  addMasonryRoomEnclosure(fGroup, fl.y, fullWallH, 7.9, 11.05, 25.0, 26.8, 'E', 0.20, materials.masonryWallBasement);
  addMasonryRoomEnclosure(fGroup, fl.y, fullWallH, 63.5, 66.95, 31.1, 33.2, 'W', 0.20, materials.masonryWallBasement);

  // 4d. Tường xây hộp kỹ thuật dày 150mm bao quanh các cột biên trục Y4 (Bắc) & Y1 (Nam) (đặc trưng trên A-2C.01..04!)
  [16.2, 25.0, 34.4, 42.8, 51.4].forEach((gx) => {
    if (fl.id === 'B3' || fl.id === 'B4') {
      // Hộp tường xây 500x1800 quanh cột trục Y4 (Bắc)
      addMasonryWall(fGroup, fl.y, fullWallH, gx - 0.45, 38.9, gx - 0.45, 40.7, 0.15, materials.masonryWallBasement, true);
      addMasonryWall(fGroup, fl.y, fullWallH, gx + 0.45, 38.9, gx + 0.45, 40.7, 0.15, materials.masonryWallBasement, true);
      addMasonryWall(fGroup, fl.y, fullWallH, gx - 0.45, 40.7, gx + 0.45, 40.7, 0.15, materials.masonryWallBasement, true);
    }
    if (fl.id === 'B4') {
      // Hộp tường xây 500x2100 quanh cột trục Y1 (Nam)
      addMasonryWall(fGroup, fl.y, fullWallH, gx - 0.45, 4.0, gx - 0.45, 6.1, 0.15, materials.masonryWallBasement, true);
      addMasonryWall(fGroup, fl.y, fullWallH, gx + 0.45, 4.0, gx + 0.45, 6.1, 0.15, materials.masonryWallBasement, true);
      addMasonryWall(fGroup, fl.y, fullWallH, gx - 0.45, 4.0, gx + 0.45, 4.0, 0.15, materials.masonryWallBasement, true);
    }
  });

  // 4e. Tường xây lót bảo vệ chống thấm dày 150mm dọc sát 4 mặt tường vây hầm (có dải sơn chân tường vàng-đen)
  addMasonryWall(fGroup, fl.y, 1.35, 0.6, 43.3, 67.3, 43.3, 0.15, materials.masonryWallBasement, true);
  addMasonryWall(fGroup, fl.y, 1.35, 0.6, 0.7, 67.3, 0.7, 0.15, materials.masonryWallBasement, true);
  addMasonryWall(fGroup, fl.y, 1.35, 0.6, 0.7, 0.6, 43.3, 0.15, materials.masonryWallBasement, true);
  addMasonryWall(fGroup, fl.y, 1.35, 67.3, 0.7, 67.3, 43.3, 0.15, materials.masonryWallBasement, true);

  if (fl.id === 'B1') {
    // Cụm WC1 phía Đông lõi thang (A-2B.04: X5-X6, Y2.5-Y3) + chi tiết thiết bị vệ sinh & Phòng Kích sóng / Đệm
    addMasonryRoomEnclosure(fGroup, fl.y, fullWallH, 38.2, 46.8, 25.4, 30.6, 'S', 0.2, materials.masonryWallBasement);
    buildDetailedRestroom(fGroup, fl.y, 38.4, 44.6, 25.6, 30.4, false);
    addMasonryRoomEnclosure(fGroup, fl.y, fullWallH, 8.2, 16.0, 1.0, 5.8, 'N', 0.2, materials.masonryWallBasement);
  }
}


// Bộ dựng mô hình Ô TÔ & XE MÁY 3D khí động học mượt mà (bo cạnh bevel, sơn bóng clearcoat, lazang bạc, đèn LED — không còn khối hộp Lego!)
const realisticVehicleCache = { ready: false };
function initRealisticVehicleAssets() {
  if (realisticVehicleCache.ready) return;
  realisticVehicleCache.ready = true;

  // 1. Biên dạng sườn xe Sedan/SUV hiện đại vuốt cong mượt (chiều dài ~4.3m, rộng ~1.82m)
  const carProfile = new THREE.Shape();
  carProfile.moveTo(-2.12, 0.32);
  carProfile.lineTo(-2.15, 0.72);
  carProfile.quadraticCurveTo(-2.05, 0.96, -1.70, 1.00);
  carProfile.lineTo(-1.05, 1.44);
  carProfile.quadraticCurveTo(-0.20, 1.52, 0.55, 1.44);
  carProfile.lineTo(1.18, 1.02);
  carProfile.quadraticCurveTo(1.85, 0.96, 2.12, 0.76);
  carProfile.quadraticCurveTo(2.20, 0.52, 2.08, 0.32);
  carProfile.closePath();

  const carBodyGeo = new THREE.ExtrudeGeometry(carProfile, {
    depth: 1.58,
    bevelEnabled: true,
    bevelThickness: 0.11,
    bevelSize: 0.07,
    bevelSegments: 3,
  });
  carBodyGeo.translate(0, 0, -0.79);
  carBodyGeo.rotateY(-Math.PI / 2);

  // Kính cabin đen bóng ôm khít thân trên xe
  const glassProfile = new THREE.Shape();
  glassProfile.moveTo(-1.42, 0.96);
  glassProfile.lineTo(-0.98, 1.38);
  glassProfile.quadraticCurveTo(-0.20, 1.45, 0.50, 1.38);
  glassProfile.lineTo(1.06, 0.96);
  glassProfile.closePath();
  const carGlassGeo = new THREE.ExtrudeGeometry(glassProfile, {
    depth: 1.50,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  carGlassGeo.translate(0, 0, -0.75);
  carGlassGeo.rotateY(-Math.PI / 2);

  const tireGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.23, 16);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.20, 0.20, 0.25, 12);
  rimGeo.rotateZ(Math.PI / 2);

  // 2. Biên dạng sườn XE MÁY tay ga hiện đại (dáng SH/Vespa bo mượt)
  const bikeProfile = new THREE.Shape();
  bikeProfile.moveTo(-0.78, 0.42);
  bikeProfile.quadraticCurveTo(-0.55, 0.80, -0.05, 0.78);
  bikeProfile.lineTo(0.18, 0.46);
  bikeProfile.lineTo(0.42, 0.48);
  bikeProfile.quadraticCurveTo(0.58, 0.92, 0.46, 1.08);
  bikeProfile.lineTo(0.62, 1.04);
  bikeProfile.quadraticCurveTo(0.76, 0.74, 0.62, 0.42);
  bikeProfile.closePath();
  const bikeBodyGeo = new THREE.ExtrudeGeometry(bikeProfile, {
    depth: 0.30,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  bikeBodyGeo.translate(0, 0, -0.15);
  bikeBodyGeo.rotateY(-Math.PI / 2);

  const bikeWheelGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.10, 14);
  bikeWheelGeo.rotateZ(Math.PI / 2);
  const bikeRimGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.11, 10);
  bikeRimGeo.rotateZ(Math.PI / 2);

  realisticVehicleCache.carBodyGeo = carBodyGeo;
  realisticVehicleCache.carGlassGeo = carGlassGeo;
  realisticVehicleCache.tireGeo = tireGeo;
  realisticVehicleCache.rimGeo = rimGeo;
  realisticVehicleCache.bikeBodyGeo = bikeBodyGeo;
  realisticVehicleCache.bikeWheelGeo = bikeWheelGeo;
  realisticVehicleCache.bikeRimGeo = bikeRimGeo;
  realisticVehicleCache.tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85, metalness: 0.05 });
  realisticVehicleCache.rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.88 });
  realisticVehicleCache.glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.08, metalness: 0.3, clearcoat: 1.0 });
  realisticVehicleCache.headMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
  realisticVehicleCache.tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  realisticVehicleCache.seatMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
  realisticVehicleCache.carPaintMats = [0xf8fafc, 0xcbd5e1, 0x334155, 0x1e3a8a, 0x0f172a, 0x991b1b, 0x475569].map(
    (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.22, metalness: 0.45, clearcoat: 1.0, clearcoatRoughness: 0.12 })
  );
  realisticVehicleCache.bikePaintMats = [0xdc2626, 0x2563eb, 0xf8fafc, 0x1e293b, 0x059669, 0xd97706].map(
    (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.25, metalness: 0.4, clearcoat: 0.9 })
  );
}

function createRealisticCarMesh(paintMat) {
  initRealisticVehicleAssets();
  const v = realisticVehicleCache;
  const g = new THREE.Group();
  const body = new THREE.Mesh(v.carBodyGeo, paintMat);
  const glass = new THREE.Mesh(v.carGlassGeo, v.glassMat);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.06), v.tireMat);
  grille.position.set(0, 0.56, 2.15);
  const headL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.06), v.headMat);
  headL.position.set(-0.62, 0.68, 2.12);
  const headR = headL.clone();
  headR.position.x = 0.62;
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.10, 0.06), v.tailMat);
  tailBar.position.set(0, 0.76, -2.14);
  const mirL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 0.12), paintMat);
  mirL.position.set(-0.94, 1.02, 0.65);
  const mirR = mirL.clone();
  mirR.position.x = 0.94;
  g.add(body, glass, grille, headL, headR, tailBar, mirL, mirR);

  [[-0.86, 1.32], [0.86, 1.32], [-0.86, -1.28], [0.86, -1.28]].forEach(([wx, wz]) => {
    const tire = new THREE.Mesh(v.tireGeo, v.tireMat);
    tire.position.set(wx, 0.32, wz);
    const rim = new THREE.Mesh(v.rimGeo, v.rimMat);
    rim.position.set(wx, 0.32, wz);
    g.add(tire, rim);
  });
  return g;
}

function createRealisticMotorbikeMesh(paintMat) {
  initRealisticVehicleAssets();
  const v = realisticVehicleCache;
  const g = new THREE.Group();
  const body = new THREE.Mesh(v.bikeBodyGeo, paintMat);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.72), v.seatMat);
  seat.position.set(0, 0.80, -0.32);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.68, 8), v.rimMat);
  handle.rotation.z = Math.PI / 2;
  handle.position.set(0, 1.06, 0.44);
  const headLight = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), v.headMat);
  headLight.position.set(0, 1.02, 0.58);
  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.06), v.tailMat);
  tailLight.position.set(0, 0.74, -0.78);
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.55, 8), v.rimMat);
  exhaust.rotation.x = Math.PI / 2 - 0.18;
  exhaust.position.set(0.22, 0.34, -0.45);
  g.add(body, seat, handle, headLight, tailLight, exhaust);

  [0.54, -0.52].forEach((wz) => {
    const tire = new THREE.Mesh(v.bikeWheelGeo, v.tireMat);
    tire.position.set(0, 0.25, wz);
    const rim = new THREE.Mesh(v.bikeRimGeo, v.rimMat);
    rim.position.set(0, 0.25, wz);
    g.add(tire, rim);
  });
  return g;
}

// Dựng hệ bãi đỗ Ô TÔ (Hầm B2, B3, B4) & KHU ĐỖ XE MÁY 2 BÁNH (Hầm B2) theo chính xác A-2B.01, A-2B.02, A-2B.03
function buildBasementParking(fl, fGroup) {
  if (fl.id === 'B1') return;
  initRealisticVehicleAssets();
  const v = realisticVehicleCache;

  const y = fl.y + 0.02;
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const stopperMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });
  const stopperGeo = new THREE.BoxGeometry(1.6, 0.11, 0.16);

  let seed = fl.id === 'B4' ? 11 : fl.id === 'B3' ? 23 : 37;
  function nextRand() {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  }

  function addCarBay(gx, gy, rotY, forceCar = null) {
    const cx = toWorldX(gx);
    const cz = toWorldZ(gy);
    const bay = new THREE.Group();
    bay.position.set(cx, y, cz);
    bay.rotation.y = rotY;

    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.015, 5.0), lineMat);
    sideL.position.set(-1.25, 0, 0);
    const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.015, 5.0), lineMat);
    sideR.position.set(1.25, 0, 0);
    const backL = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.015, 0.08), lineMat);
    backL.position.set(0, 0, -2.5);
    const stop = new THREE.Mesh(stopperGeo, stopperMat);
    stop.position.set(0, 0.055, -1.85);
    bay.add(sideL, sideR, backL, stop);

    const hasCar = forceCar !== null ? forceCar : nextRand() < 0.55;
    if (hasCar) {
      const pMat = v.carPaintMats[Math.floor(nextRand() * v.carPaintMats.length)];
      bay.add(createRealisticCarMesh(pMat));
    }
    fGroup.add(bay);
  }

  function addCarRowX(gxStart, gxEnd, gy, rotY, step = 2.65) {
    for (let gx = gxStart; gx <= gxEnd; gx += step) addCarBay(gx, gy, rotY);
  }
  function addCarRowY(gx, gyStart, gyEnd, rotY, step = 2.65) {
    for (let gy = gyStart; gy <= gyEnd; gy += step) addCarBay(gx, gy, rotY);
  }

  if (fl.id === 'B4' || fl.id === 'B3') {
    addCarRowX(10.0, 58.0, 41.0, 0, 2.75);
    addCarRowX(31.0, 52.5, 16.0, Math.PI, 2.75);
    addCarRowY(50.2, 20.5, 29.0, -Math.PI / 2, 2.75);
    addCarRowY(63.2, 11.5, 27.5, Math.PI / 2, 2.75);
    addCarRowX(10.0, 15.2, 28.2, 0, 2.6);
    if (fl.id === 'B4') addCarRowX(10.0, 54.0, 3.2, Math.PI, 2.75);
  } else if (fl.id === 'B2') {
    addCarRowX(31.0, 44.5, 16.0, Math.PI, 2.75);
    addCarRowX(10.0, 15.2, 28.2, 0, 2.6);

    const zoneMinX = toWorldX(45.5), zoneMaxX = toWorldX(64.5);
    const zoneMinZ = toWorldZ(30.0), zoneMaxZ = toWorldZ(10.5);
    const zw = zoneMaxX - zoneMinX;
    const zd = zoneMaxZ - zoneMinZ;
    const zcx = (zoneMinX + zoneMaxX) / 2;
    const zcz = (zoneMinZ + zoneMaxZ) / 2;

    const epoxyMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.7, transparent: true, opacity: 0.32 });
    const epoxyFloor = new THREE.Mesh(new THREE.BoxGeometry(zw, 0.02, zd), epoxyMat);
    epoxyFloor.position.set(zcx, y, zcz);
    fGroup.add(epoxyFloor);

    const rowGYs = [12.5, 17.5, 22.5, 27.5];
    rowGYs.forEach((rgy) => {
      const rz = toWorldZ(rgy);
      const rowLine = new THREE.Mesh(new THREE.BoxGeometry(zw - 1.2, 0.015, 0.07), lineMat);
      rowLine.position.set(zcx, y + 0.01, rz);
      fGroup.add(rowLine);

      for (let gx = 46.8; gx <= 63.4; gx += 1.25) {
        if (nextRand() > 0.65) continue;
        const bx = toWorldX(gx);
        [-1, 1].forEach((side) => {
          if (nextRand() > 0.68) return;
          const pMat = v.bikePaintMats[Math.floor(nextRand() * v.bikePaintMats.length)];
          const bike = createRealisticMotorbikeMesh(pMat);
          bike.position.set(bx, y + 0.02, rz + side * 0.95);
          bike.rotation.y = side === 1 ? 0 : Math.PI;
          fGroup.add(bike);
        });
      }
    });

    const bikeLbl = createBasementLabel('KHU ĐỖ XE MÁY (HẦM 2)', '#14b8a6');
    bikeLbl.position.set(zcx, fl.y + 3.4, zcz);
    fGroup.add(bikeLbl);
  }
}

// Dựng mạng lưới đường ống Cơ điện MEP & PCCC 3D cho từng tầng theo hồ sơ BVTC (Đ-1.04, N-101, N-200, FA-01):
// - ĐỎ: PCCC Sprinkler & Vách tường DN150 (từ Bể PCCC 270m³ -> P. Bơm PCCC -> trục đứng & vòng trần hầm/tầng)
// - XANH DƯƠNG: Cấp nước lạnh DN100/DN75 (từ Bể nước thô 350m³ -> P. Bơm -> Bể tinh 100m³ -> trục đứng CTN -> Bể mái 80m³ + 20m³)
// - XANH LÁ: Thoát nước thải DN150 (trục đứng WC -> gom về Bể XLNT 260m³/ng.đ)
// - VÀNG CAM: Điện Busway 1000A/800A & Máng cáp (Trạm biến áp khô / Máy phát -> P. Hạ thế LV -> trục đứng CTĐ+ĐN)
// - BẠC: Ống gió HVAC cấp/thải (từ TG1, TG2, TG5 chạy dọc trần hầm & trục đứng tăng áp/hút khói)
function buildFloorMEP(fl, targetGroup) {
  const mGroup = new THREE.Group();
  mGroup.name = `MEP_${fl.id}`;
  const ceilY = fl.y + fl.height - 0.38;
  const h = fl.height;

  function addPipe(gx1, gy1, y1, gx2, gy2, y2, radius, mat) {
    const p1 = new THREE.Vector3(toWorldX(gx1), y1, toWorldZ(gy1));
    const p2 = new THREE.Vector3(toWorldX(gx2), y2, toWorldZ(gy2));
    const dist = p1.distanceTo(p2);
    if (dist < 0.05) return;
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, dist, 8), mat);
    mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p2.clone().sub(p1).normalize());
    mGroup.add(mesh);
  }

  function addDuct(gx1, gy1, y1, gx2, gy2, y2, w, dh, mat) {
    const p1 = new THREE.Vector3(toWorldX(gx1), y1, toWorldZ(gy1));
    const p2 = new THREE.Vector3(toWorldX(gx2), y2, toWorldZ(gy2));
    const dist = p1.distanceTo(p2);
    if (dist < 0.05) return;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, dh, dist), mat);
    mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
    mesh.lookAt(p2);
    mGroup.add(mesh);
  }

  // 1. HỆ TRỤC ĐỨNG KỸ THUẬT (RISERS) XUYÊN SUỐT TỪ HẦM B4 LÊN ĐẾN TẦNG TUM
  // Trục PCCC (2 ống đứng DN150: cạnh TMPC & cạnh TH2)
  addPipe(28.3, 25.3, fl.y, 28.3, 25.3, fl.y + h, 0.11, materials.mepFireRed);
  addPipe(42.8, 23.2, fl.y, 42.8, 23.2, fl.y + h, 0.11, materials.mepFireRed);
  // Trục Cấp nước lạnh CNB1/CN1 (DN100 & DN75 trong hộp kỹ thuật CTN)
  addPipe(43.8, 24.4, fl.y, 43.8, 24.4, fl.y + h, 0.09, materials.mepWaterBlue);
  addPipe(43.5, 24.4, fl.y, 43.5, 24.4, fl.y + h, 0.075, materials.mepWaterBlue);
  // Trục Thoát nước thải & thoát nước mưa (DN150 trong hộp CTN)
  addPipe(44.2, 24.8, fl.y, 44.2, 24.8, fl.y + h, 0.10, materials.mepDrainGreen);
  // Trục Điện Busway BW1-800A & Thang cáp đứng (trong hộp CTĐ+ĐN)
  addDuct(43.3, 21.6, fl.y, 43.3, 21.6, fl.y + h, 0.36, 0.18, materials.mepElecAmber);
  // Trục Ống gió tăng áp cầu thang TAKE & Hút khói hành lang
  addDuct(41.2, 24.4, fl.y, 41.2, 24.4, fl.y + h, 0.65, 0.55, materials.mepHvacSilver);

  if (fl.zone === 'basement') {
    // 2. TUYẾN ỐNG NGANG DƯỚI TRẦN CÁC TẦNG HẦM (B1-B4)
    // Tuyến PCCC vòng kín đỏ chạy dọc 2 hành lang Bắc (gy=34.5) & Nam (gy=11.0)
    addPipe(10.0, 34.5, ceilY, 62.0, 34.5, ceilY, 0.10, materials.mepFireRed);
    addPipe(10.0, 11.0, ceilY, 62.0, 11.0, ceilY, 0.10, materials.mepFireRed);
    addPipe(28.3, 11.0, ceilY, 28.3, 34.5, ceilY, 0.09, materials.mepFireRed);
    addPipe(56.0, 11.0, ceilY, 56.0, 34.5, ceilY, 0.09, materials.mepFireRed);

    // Tuyến Ống gió hút khói EAF (bạc cam) & cấp khí tươi SAF (xanh cyan) từ TG1, TG2, TG5 kèm miệng gió & quạt biến tần (TAHK-1.01)
    addDuct(4.0, 36.5, ceilY - 0.15, 64.0, 36.5, ceilY - 0.15, 0.85, 0.40, materials.mepSmokeExhaust);
    addDuct(4.0, 8.5, ceilY - 0.15, 58.0, 8.5, ceilY - 0.15, 0.80, 0.38, materials.mepFreshAirCyan);
    // Ống gió nhánh phân phối ngang bãi đỗ xe hầm + miệng gió SAG/EAG
    [14.0, 32.0, 48.0, 58.0].forEach((bx) => {
      addDuct(bx, 11.0, ceilY - 0.18, bx, 34.0, ceilY - 0.18, 0.42, 0.24, materials.mepHvacSilver);
    });
    // Cụm quạt cấp khí tươi SAF & quạt hút khói EAF đặt trong phòng quạt TG1, TG2, TG5
    [[4.2, 41.0, materials.mepSmokeExhaust], [4.2, 3.4, materials.mepFreshAirCyan], [64.4, 41.0, materials.mepFreshAirCyan]].forEach(([fx, fy, fMat]) => {
      const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.2, 10), fMat);
      fan.rotation.z = Math.PI / 2;
      fan.position.set(toWorldX(fx), fl.y + 1.4, toWorldZ(fy));
      mGroup.add(fan);
    });

    // Máng cáp điện vàng chạy dọc trần kết nối vào trục đứng CTĐ+ĐN
    addDuct(25.0, 35.5, ceilY + 0.08, 56.0, 35.5, ceilY + 0.08, 0.45, 0.10, materials.mepElecAmber);
    addDuct(43.3, 21.6, ceilY + 0.08, 43.3, 35.5, ceilY + 0.08, 0.45, 0.10, materials.mepElecAmber);

    if (fl.id === 'B1') {
      // Hầm 1: Busway 1000A nối từ Trạm Biến Áp Khô (gx=55) & Máy Phát G1-G2 (gx=31) vào P. Hạ Thế LV (gx=44)
      addDuct(55.0, 38.5, ceilY - 0.35, 44.0, 38.5, ceilY - 0.35, 0.42, 0.24, materials.mepElecAmber);
      addDuct(31.0, 38.5, ceilY - 0.35, 44.0, 38.5, ceilY - 0.35, 0.42, 0.24, materials.mepElecAmber);
      // Ống PCCC chính từ P. Bơm PCCC (gx=16, gy=40) nối thẳng vào trục đứng
      addPipe(16.0, 40.0, ceilY - 0.2, 28.3, 34.5, ceilY, 0.13, materials.mepFireRed);
    }
    if (fl.id === 'B2') {
      // Hầm 2: Tuyến Cấp nước từ Bể nước thô 350m³ -> P. Bơm (gx=56.8) -> Bể tinh 100m³ -> Trục đứng CTN
      addPipe(44.0, 36.0, ceilY - 0.2, 56.8, 36.0, ceilY - 0.2, 0.11, materials.mepWaterBlue);
      addPipe(56.8, 36.0, ceilY - 0.2, 62.0, 36.0, ceilY - 0.2, 0.10, materials.mepWaterBlue);
      addPipe(56.8, 36.0, ceilY - 0.1, 43.8, 24.4, ceilY - 0.1, 0.11, materials.mepWaterBlue);
    }
    if (fl.id === 'B2' || fl.id === 'B3') {
      // Hầm 2-3: Tuyến thoát nước thải gom từ trục CTN (gx=44.2, gy=24.8) chạy dọc về Bể XLNT 260m³ phía Nam (gy=4.5)
      addPipe(44.2, 24.8, ceilY - 0.25, 44.2, 4.5, ceilY - 0.25, 0.12, materials.mepDrainGreen);
      addPipe(12.0, 4.5, ceilY - 0.25, 48.0, 4.5, ceilY - 0.25, 0.12, materials.mepDrainGreen);
    }
  } else if (fl.id === 'TUM') {
    // 3. TẦNG TUM (N-101 & ĐH-1.01): Bể nước mái 80m³ + 20m³, cụm dàn nóng VRV/VRF (OU) & quạt tăng áp/hút khói mái
    const tank80 = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.4, 4.8), materials.mepWaterBlue);
    tank80.position.set(toWorldX(42.0), fl.y + 1.4, toWorldZ(27.5));
    const tank20 = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.2, 3.2), materials.mepWaterBlue);
    tank20.position.set(toWorldX(42.0), fl.y + 1.3, toWorldZ(21.8));
    mGroup.add(tank80, tank20);
    addPipe(43.8, 24.4, fl.y + 0.5, 42.0, 27.5, fl.y + 2.2, 0.11, materials.mepWaterBlue);

    // Dãy 6 cụm dàn nóng điều hòa trung tâm VRV (OU) & quạt tăng áp cầu thang trên mái
    for (let i = 0; i < 6; i++) {
      const ou = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.65, 0.9), materials.mepHvacSilver);
      ou.position.set(toWorldX(22.0 + i * 2.4), fl.y + 0.9, toWorldZ(13.5));
      mGroup.add(ou);
    }
    const roofFan = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.3, 10), materials.mepSmokeExhaust);
    roofFan.rotation.z = Math.PI / 2;
    roofFan.position.set(toWorldX(41.2), fl.y + 1.2, toWorldZ(24.4));
    mGroup.add(roofFan);
  } else {
    // 4. CÁC TẦNG NỔI (T1-T22 — ĐH-1.01): Tuyến PCCC đỏ, Máng cáp vàng, Ống gió tươi HRV xanh cyan & Ống gió hồi/hút khói bạc
    const minGX = isUpperTowerFloor(fl) ? 18.0 : 10.5;
    addPipe(minGX, 17.5, ceilY, 58.0, 17.5, ceilY, 0.065, materials.mepFireRed);
    addDuct(minGX, 18.2, ceilY, 56.0, 18.2, ceilY, 0.30, 0.08, materials.mepElecAmber);
    // Tuyến ống gió cấp tươi HRV (xanh cyan) + ống gió hồi/thải (bạc) chạy dọc hành lang & rẽ nhánh tới các dàn lạnh âm trần (IU)
    addDuct(minGX + 1.5, 16.5, ceilY - 0.08, 56.0, 16.5, ceilY - 0.08, 0.46, 0.24, materials.mepFreshAirCyan);
    addDuct(minGX + 1.5, 15.6, ceilY - 0.08, 56.0, 15.6, ceilY - 0.08, 0.42, 0.22, materials.mepHvacSilver);
    // 3 bộ thiết bị cấp gió tươi thu hồi nhiệt HRV-01..03 & dàn lạnh nối ống gió (ĐH-1.01)
    [minGX + 5.0, 32.0, 50.0].forEach((hx) => {
      const hrv = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.32, 1.1), materials.mepFreshAirCyan);
      hrv.position.set(toWorldX(hx), ceilY - 0.1, toWorldZ(13.5));
      mGroup.add(hrv);
      addDuct(hx, 16.5, ceilY - 0.08, hx, 10.0, ceilY - 0.08, 0.26, 0.18, materials.mepFreshAirCyan);
    });
    // Nhánh cấp & thoát nước + hút mùi vệ sinh nối từ trục CTN vào khu WC3
    addPipe(43.8, 24.4, ceilY - 0.15, 40.5, 27.5, ceilY - 0.15, 0.06, materials.mepWaterBlue);
    addPipe(44.2, 24.8, fl.y + 0.12, 40.5, 27.5, fl.y + 0.12, 0.075, materials.mepDrainGreen);
    addDuct(41.2, 24.4, ceilY - 0.12, 41.2, 28.5, ceilY - 0.12, 0.32, 0.20, materials.mepHvacSilver);
  }

  targetGroup.add(mGroup);
  return mGroup;
}

function buildBasements() {
  const bw = B.width;
  const bd = B.depth;
  const bcx = (B.minX + B.maxX) / 2;
  const bcz = (B.minZ + B.maxZ) / 2;
  const R = DIMENSIONS.ramp;

  function createBasementSlabWithRampHole(hasHole) {
    const shape = new THREE.Shape();
    shape.moveTo(B.minX, -B.minZ);
    shape.lineTo(B.maxX, -B.minZ);
    shape.lineTo(B.maxX, -B.maxZ);
    shape.lineTo(B.minX, -B.maxZ);
    shape.closePath();

    if (hasHole) {
      // Lỗ mở đường dốc DD1 giữa trục X2-X3 từ trục Y3 (-12.40) tới Y2-5.7m (+5.30)
      const hole = new THREE.Path();
      hole.moveTo(R.minX, -R.innerEndZ);
      hole.lineTo(R.maxX, -R.innerEndZ);
      hole.lineTo(R.maxX, -R.innerStartZ);
      hole.lineTo(R.minX, -R.innerStartZ);
      hole.closePath();
      shape.holes.push(hole);
    }
    return shape;
  }

  // Basement slabs B4 -> B1
  const basementFloors = FLOORS.filter((f) => f.zone === 'basement');
  basementFloors.forEach((fl, idx) => {
    const fGroup = new THREE.Group();
    fGroup.name = `Floor_${fl.id}`;
    basementGroup.add(fGroup);
    floorStructureGroups[idx] = fGroup;
    floorFacadeGroups[idx] = new THREE.Group(); // empty placeholder for basement facade

    const slabThickness = fl.id === 'B4' ? 0.9 : 0.35;
    const hasRampCutout = fl.id !== 'B4';
    const slabShape = createBasementSlabWithRampHole(hasRampCutout);
    const slab = extrudeHorizontalSlab(slabShape, slabThickness, fl.y - slabThickness, materials.concreteBasement);
    slab.castShadow = false;
    fGroup.add(slab);

    // Bãi đỗ Ô TÔ (B2-B4) & Khu đỗ XE MÁY (B2) chi tiết đúng bản vẽ A-2B.01..A-2B.03
    buildBasementParking(fl, fGroup);

    // Columns across full X0-X9 x Y0-Y5 grid (cột nằm đúng lưới trục X2, X3 ngoài lòng dốc 8.15m)
    const colGeo = new THREE.BoxGeometry(0.75, fl.height, 0.75);
    GRID_X.forEach((gx) => {
      GRID_Y.forEach((gy) => {
        const cx = toWorldX(gx.pos);
        const cz = toWorldZ(gy.pos);
        if (cx > R.minX + 0.1 && cx < R.maxX - 0.1 && cz > R.entryStartZ - 0.5 && cz < R.innerEndZ + 0.5) return;
        const col = new THREE.Mesh(colGeo, materials.column);
        col.position.set(cx, fl.y + fl.height / 2, cz);
        fGroup.add(col);
      });
    });

    // Dựng chi tiết hệ bể (PCCC, Nước thô, Nước tinh, XLNT), trạm biến áp, máy phát, bơm & lõi thang máy hầm
    buildBasementCoreAndTechnical(fl, fGroup);

    // Mạng lưới đường ống MEP & PCCC tầng hầm (Đ-1.04, N-101, FA-01)
    floorMepGroups[idx] = buildFloorMEP(fl, fGroup);

    // Đường dốc 2 làn DD1 chuẩn theo KT & KC cho từng tầng hầm
    if (fl.id === 'B1') {
      // 1. Đoạn thẳng Tầng 1 (-0.45m tại Y3+2.73m) -> Y2-3.5m (-3.35m) giữa trục X2-X3
      const entryStraight = createDetailedRampSegment(
        R.entryTurnY,
        PROJECT_INFO.sidewalkElevation,
        R.entryStartZ,
        R.entryStraightEndZ,
        true
      );
      fGroup.add(entryStraight);

      // 2. Đoạn cong 90° sang Tây (R1000 / R8200) từ -3.35m xuống sàn Hầm B1 (-5.00m) vào khoang X1-X2
      const entryCurve = createB1CurvedRampSegment(R.entryTurnY, fl.y);
      fGroup.add(entryCurve);

      // 3. Trạm kiểm soát xe / barie cuối đường cong trong khoang X1-X2
      const boothMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.4 });
      const barrierRed = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 });
      const barrierWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
      const ctrlX = R.minX - R.entryCurveInnerR - 3.6;
      const ctrlZ = R.entryStraightEndZ + (R.entryCurveInnerR + R.entryCurveOuterR) / 2;

      const island = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 0.85), materials.concreteSlab);
      island.position.set(ctrlX, fl.y + 0.11, ctrlZ);
      const booth = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.1, 0.75), boothMat);
      booth.position.set(ctrlX, fl.y + 1.15, ctrlZ);
      fGroup.add(island, booth);

      [-1, 1].forEach((side) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.05, 0.32), barrierRed);
        post.position.set(ctrlX - 0.8, fl.y + 0.55, ctrlZ + side * 0.45);
        fGroup.add(post);

        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 2.2), side === 1 ? barrierRed : barrierWhite);
        arm.position.set(ctrlX - 0.8, fl.y + 0.92, ctrlZ + side * 1.55);
        if (side === -1) arm.rotation.x = 0.45;
        fGroup.add(arm);
      });
    } else {
      // Các nhịp dốc dưới hầm B4->B3, B3->B2, B2->B1 chồng thẳng hàng trong khoang X2-X3 (Y3 -> Y2-5.7m, i=17.7%)
      const innerRamp = createDetailedRampSegment(
        fl.y,
        fl.y + fl.height,
        R.innerStartZ,
        R.innerEndZ,
        false
      );
      fGroup.add(innerRamp);

      // Thanh dầm khung cửa sập chống cháy EI60 tại trục Y3 (đỉnh dốc) và chân dốc (A-7.03)
      const eiBeam = new THREE.Mesh(new THREE.BoxGeometry(R.width + 0.4, 0.35, 0.3), materials.mullionDark);
      eiBeam.position.set((R.minX + R.maxX) / 2, fl.y + fl.height - 0.2, R.innerStartZ);
      fGroup.add(eiBeam);
    }
  });

  // Hố pít thang máy sâu xuống -17.0m ngay dưới cụm giếng thang máy TMPC + P1..P9 (trục X3-X5, Y2-Y3)
  const pitMinX = toWorldX(25.2);
  const pitMaxX = toWorldX(37.8);
  const pitMinZ = toWorldZ(30.2);
  const pitMaxZ = toWorldZ(19.0);
  const pitW = pitMaxX - pitMinX;
  const pitD = pitMaxZ - pitMinZ;
  const pitH = 2.4;
  const pitMesh = new THREE.Mesh(new THREE.BoxGeometry(pitW, pitH, pitD), materials.coreConcrete);
  pitMesh.position.set(
    (pitMinX + pitMaxX) / 2,
    -14.6 - pitH / 2,
    (pitMinZ + pitMaxZ) / 2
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

  // Tiện ích dựng tường xây kiến trúc các tầng nổi theo chính xác A-2B.05..A-2B.12
  function addUpperWall(grp, baseY, h, gx1, gy1, gx2, gy2, t = 0.2) {
    const x1 = toWorldX(gx1), z1 = toWorldZ(gy1);
    const x2 = toWorldX(gx2), z2 = toWorldZ(gy2);
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 0.1) return;
    const wMesh = new THREE.Mesh(new THREE.BoxGeometry(len, h, t), materials.masonryWall);
    wMesh.position.set((x1 + x2) / 2, baseY + h / 2, (z1 + z2) / 2);
    wMesh.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
    wMesh.castShadow = true;
    wMesh.receiveShadow = true;
    grp.add(wMesh);
    // Đăng ký va chạm cho đoạn tường xây (tự động chừa các ô cửa đã khoét trong addWallWithArchDoor)
    const halfT = t / 2;
    registerColliderBox(
      Math.min(x1, x2) - halfT, Math.max(x1, x2) + halfT,
      Math.min(z1, z2) - halfT, Math.max(z1, z2) + halfT,
      baseY, baseY + h
    );
  }

  function addUpperRoom(grp, baseY, h, gx1, gx2, gy1, gy2, doorSide = 'S', t = 0.18) {
    const mx = (gx1 + gx2) / 2, my = (gy1 + gy2) / 2;
    if (doorSide === 'N') {
      addUpperWall(grp, baseY, h, gx1, gy2, mx - 0.7, gy2, t);
      addUpperWall(grp, baseY, h, mx + 0.7, gy2, gx2, gy2, t);
    } else addUpperWall(grp, baseY, h, gx1, gy2, gx2, gy2, t);
    if (doorSide === 'S') {
      addUpperWall(grp, baseY, h, gx1, gy1, mx - 0.7, gy1, t);
      addUpperWall(grp, baseY, h, mx + 0.7, gy1, gx2, gy1, t);
    } else addUpperWall(grp, baseY, h, gx1, gy1, gx2, gy1, t);
    if (doorSide === 'W') {
      addUpperWall(grp, baseY, h, gx1, gy1, gx1, my - 0.6, t);
      addUpperWall(grp, baseY, h, gx1, my + 0.6, gx1, gy2, t);
    } else addUpperWall(grp, baseY, h, gx1, gy1, gx1, gy2, t);
    if (doorSide === 'E') {
      addUpperWall(grp, baseY, h, gx2, gy1, gx2, my - 0.6, t);
      addUpperWall(grp, baseY, h, gx2, my + 0.6, gx2, gy2, t);
    } else addUpperWall(grp, baseY, h, gx2, gy1, gx2, gy2, t);
  }

  // Tiện ích dựng cửa đi kiến trúc (cửa kính thủy lực 2 cánh, cửa thép EI60 1-2 cánh, cửa gỗ phòng KS) kèm khung bao & tay nắm
  function addArchDoor(grp, baseY, gx, gy, width, doorH, rotY = 0, type = 'glass2') {
    const cx = toWorldX(gx), cz = toWorldZ(gy);
    const dGrp = new THREE.Group();
    dGrp.position.set(cx, baseY, cz);
    dGrp.rotation.y = rotY;

    const frameT = 0.07;
    const frameD = 0.16;
    // Khung bao 3 mặt (trái, phải, trên)
    const fL = new THREE.Mesh(new THREE.BoxGeometry(frameT, doorH, frameD), materials.mullionDark);
    fL.position.set(-width / 2 + frameT / 2, doorH / 2, 0);
    const fR = fL.clone();
    fR.position.x = width / 2 - frameT / 2;
    const fT = new THREE.Mesh(new THREE.BoxGeometry(width, frameT, frameD), materials.mullionDark);
    fT.position.set(0, doorH - frameT / 2, 0);
    dGrp.add(fL, fR, fT);

    const leafMat = type === 'glass2'
      ? materials.partitionGlass
      : type === 'wood'
        ? materials.brassGoldDark
        : materials.fireDoorEI60;
    const leafW = width - frameT * 2;

    if (type === 'glass2' || type === 'fire2') {
      // Cửa 2 cánh đối xứng có bản lề pivot 2 bên để tự động mở quay khi nhân vật đến gần
      const wHalf = leafW / 2 - 0.02;
      const pivots = [];
      [-1, 1].forEach((side) => {
        const pivot = new THREE.Group();
        pivot.userData.isInteractiveDoor = true;
        pivot.position.set(side * (leafW / 2), 0, 0);
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(wHalf, doorH - frameT, 0.05), leafMat);
        leaf.position.set(-side * (wHalf / 2), (doorH - frameT) / 2, 0);
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.55, 6), materials.liftDoorInox);
        handle.position.set(-side * (wHalf - 0.09), 1.08, 0.05);
        pivot.add(leaf, handle);
        dGrp.add(pivot);
        pivots.push({ node: pivot, openAngle: -side * 1.42, current: 0 });
      });
      interactiveDoors.push({ type: 'swing', pivots, x: cx, y: baseY, z: cz, radius: 2.5 });
    } else {
      // Cửa 1 cánh có bản lề pivot bên trái để tự động mở quay khi nhân vật đến gần
      const pivot = new THREE.Group();
      pivot.userData.isInteractiveDoor = true;
      pivot.position.set(-leafW / 2, 0, 0);
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.02, doorH - frameT, 0.06), leafMat);
      leaf.position.set((leafW - 0.02) / 2, (doorH - frameT) / 2, 0);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.09), materials.liftDoorInox);
      handle.position.set(leafW - 0.14, 1.02, 0.04);
      pivot.add(leaf, handle);
      dGrp.add(pivot);
      interactiveDoors.push({ type: 'swing', pivots: [{ node: pivot, openAngle: 1.42, current: 0 }], x: cx, y: baseY, z: cz, radius: 2.3 });
    }
    grp.add(dGrp);
  }

  // Tiện ích dựng đoạn tường xây có chừa ô cửa + lanh tô phía trên + gắn cửa thực tế
  function addWallWithArchDoor(grp, baseY, wallH, gx1, gy1, gx2, gy2, doorPosRatio, doorW, doorType = 'glass2', t = 0.2) {
    const horiz = Math.abs(gy2 - gy1) < 0.01;
    const doorH = Math.min(2.25, wallH - 0.28);
    const lintelH = Math.max(0.2, wallH - doorH);
    const dx = gx2 - gx1, dy = gy2 - gy1;
    const len = Math.hypot(dx, dy);
    const dCx = gx1 + dx * doorPosRatio;
    const dCy = gy1 + dy * doorPosRatio;
    const halfRatio = (doorW / 2) / len;
    const rA = Math.max(0, doorPosRatio - halfRatio);
    const rB = Math.min(1, doorPosRatio + halfRatio);

    if (rA > 0.01) addUpperWall(grp, baseY, wallH, gx1, gy1, gx1 + dx * rA, gy1 + dy * rA, t);
    if (rB < 0.99) addUpperWall(grp, baseY, wallH, gx1 + dx * rB, gy1 + dy * rB, gx2, gy2, t);
    // Lanh tô tường phía trên ô cửa
    addUpperWall(grp, baseY + doorH, lintelH, gx1 + dx * rA, gy1 + dy * rA, gx1 + dx * rB, gy1 + dy * rB, t);
    // Lắp bộ cửa hoàn chỉnh
    const rotY = horiz ? 0 : Math.PI / 2;
    addArchDoor(grp, baseY, dCx, dCy, doorW, doorH, rotY, doorType);
  }

  // Tiện ích dựng vách kính ngăn nội thất (sảnh thang, khu văn phòng, TMDV)
  function addGlassPartition(grp, baseY, h, gx1, gy1, gx2, gy2) {
    const x1 = toWorldX(gx1), z1 = toWorldZ(gy1);
    const x2 = toWorldX(gx2), z2 = toWorldZ(gy2);
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 0.2) return;
    const gMesh = new THREE.Mesh(new THREE.BoxGeometry(len, h - 0.15, 0.08), materials.partitionGlass);
    gMesh.position.set((x1 + x2) / 2, baseY + h / 2, (z1 + z2) / 2);
    gMesh.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
    const topTrack = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.12), materials.mullionDark);
    topTrack.position.set((x1 + x2) / 2, baseY + h - 0.08, (z1 + z2) / 2);
    topTrack.rotation.y = gMesh.rotation.y;
    grp.add(gMesh, topTrack);
  }

  function buildFloorMasonryWalls(sGroup, fl) {
    const wh = Math.max(2.4, fl.height - 0.35);
    const by = fl.y + 0.28;

    if (fl.id === 'T1') {
      // A-2B.05 Tầng 1: Phòng Rác SH (13.7m²), Rác NH (15.0m²), P. Trực PCCC (7.9m²), WC2 chi tiết
      // (Toàn bộ Sảnh chính, Sảnh chờ X3-X5 & Sảnh thang máy dựng chi tiết trong buildDetailedLobbyT1 theo hồ sơ A&M Studio)
      addUpperRoom(sGroup, by, wh, 11.2, 16.0, 26.2, 30.8, 'W', 0.22); // P. Rác SH
      addUpperRoom(sGroup, by, wh, 8.2, 11.2, 20.4, 26.2, 'W', 0.22);  // P. Rác NH
      addUpperRoom(sGroup, by, wh, 25.0, 28.8, 27.6, 30.8, 'E', 0.22); // P. Trực PCCC
      addUpperRoom(sGroup, by, wh, 43.0, 49.5, 22.8, 29.8, 'S', 0.20); // Cụm WC2 + PT CCBĐ
      buildDetailedRestroom(sGroup, by, 43.2, 49.3, 23.0, 29.6, false);
    } else if (fl.id === 'T21' || fl.id === 'T22') {
      // A-2B.12 Khối Khách sạn (T21-T22): 20 phòng khách sạn KS1-KS20 quanh hành lang chữ U + cửa gỗ từng phòng + WC + vách kính sảnh thang
      // Tường hành lang Nam dọc trục Y2 (gy = 16.4) với cửa gỗ vào từng phòng KS4-KS12
      const southRooms = 9;
      const sSpan = (51.4 - 16.4) / southRooms;
      for (let i = 0; i < southRooms; i++) {
        const rStart = 16.4 + i * sSpan;
        const rEnd = rStart + sSpan;
        addWallWithArchDoor(sGroup, by, wh, rStart, 16.4, rEnd, 16.4, 0.26, 0.95, 'wood', 0.18);
        if (i > 0) {
          addUpperWall(sGroup, by, wh, rStart, 6.5, rStart, 16.4, 0.18);
          addUpperWall(sGroup, by, wh, rStart - sSpan * 0.48, 13.6, rStart, 13.6, 0.14);
          addUpperWall(sGroup, by, wh, rStart - sSpan * 0.48, 13.6, rStart - sSpan * 0.48, 16.4, 0.14);
          buildDetailedRestroom(sGroup, by, rStart - sSpan * 0.48, rStart, 13.6, 16.4, true);
        }
      }
      // Cửa kính 2 cánh ngăn sảnh thang máy với hành lang khách sạn
      addWallWithArchDoor(sGroup, by, wh, 30.8, 19.0, 34.2, 19.0, 0.5, 1.9, 'glass2', 0.16);
      // 3 phòng dãy Tây (KS1-KS3) có cửa mở ra hành lang Tây lõi
      addWallWithArchDoor(sGroup, by, wh, 22.6, 18.9, 22.6, 22.6, 0.5, 0.95, 'wood', 0.18);
      addWallWithArchDoor(sGroup, by, wh, 22.6, 22.6, 22.6, 26.2, 0.5, 0.95, 'wood', 0.18);
      addWallWithArchDoor(sGroup, by, wh, 22.6, 26.2, 22.6, 29.8, 0.5, 0.95, 'wood', 0.18);
      addUpperWall(sGroup, by, wh, 16.4, 22.6, 22.6, 22.6, 0.18);
      addUpperWall(sGroup, by, wh, 16.4, 26.2, 22.6, 26.2, 0.18);
      // 4 phòng dãy Đông (KS14-KS17) có cửa mở ra hành lang Đông
      addWallWithArchDoor(sGroup, by, wh, 52.0, 18.9, 52.0, 22.5, 0.5, 0.95, 'wood', 0.18);
      addWallWithArchDoor(sGroup, by, wh, 52.0, 22.5, 52.0, 26.2, 0.5, 0.95, 'wood', 0.18);
      addWallWithArchDoor(sGroup, by, wh, 52.0, 26.2, 52.0, 29.8, 0.5, 0.95, 'wood', 0.18);
      addUpperWall(sGroup, by, wh, 52.0, 22.5, 61.0, 22.5, 0.18);
      addUpperWall(sGroup, by, wh, 52.0, 26.2, 61.0, 26.2, 0.18);
      // 3 phòng phía Bắc lõi (KS18-KS20) có cửa mở ra hành lang Bắc
      addWallWithArchDoor(sGroup, by, wh, 38.0, 25.0, 42.2, 25.0, 0.5, 0.95, 'wood', 0.18);
      addWallWithArchDoor(sGroup, by, wh, 42.2, 25.0, 46.2, 25.0, 0.5, 0.95, 'wood', 0.18);
      addWallWithArchDoor(sGroup, by, wh, 46.2, 25.0, 50.0, 25.0, 0.5, 0.95, 'wood', 0.18);
      addUpperWall(sGroup, by, wh, 42.2, 25.0, 42.2, 29.8, 0.18);
      addUpperWall(sGroup, by, wh, 46.2, 25.0, 46.2, 29.8, 0.18);
    } else if (fl.id !== 'TUM') {
      // A-2B.06, A-2B.09, A-2B.11 Các tầng Văn phòng (T2-T20):
      // 1. HÀNH LANG CHỮ L RỘNG 2100MM BAO QUANH PHÍA NAM & ĐÔNG LÕI THANG (gy=16.8 & gx=47.0) + CÁC CỬA KÍNH 2 CÁNH
      addUpperWall(sGroup, by, wh, 25.0, 16.8, 47.0, 16.8, 0.20); // Tường ngoài hành lang Nam chạy thẳng từ TH1 tới cột X6
      // Đầu Tây hành lang Nam (gx=25.0): cửa kính 2 cánh mở ra Văn phòng Tây
      addWallWithArchDoor(sGroup, by, wh, 25.0, 16.8, 25.0, 18.9, 0.5, 1.75, 'glass2', 0.18);
      // Đầu Đông hành lang Nam (gx=47.0): cửa kính 2 cánh mở ra Văn phòng Đông
      addWallWithArchDoor(sGroup, by, wh, 47.0, 16.8, 47.0, 18.9, 0.5, 1.75, 'glass2', 0.18);
      // Tường hành lang Đông (gx=47.0, gy=18.9..24.8): có cửa kính 2 cánh lớn mở sang Văn phòng Đông (ngay đối diện TH2)
      addWallWithArchDoor(sGroup, by, wh, 47.0, 18.9, 47.0, 24.8, 0.55, 1.9, 'glass2', 0.18);

      // 2. MẶT TRONG HÀNH LANG NAM (dọc trục Y2, gy=18.9): Cửa kính 2 cánh sảnh thang + cửa TH1 + 3 cửa hộp kỹ thuật CTĐ+ĐN, ĐH, CTN
      addWallWithArchDoor(sGroup, by, wh, 25.0, 19.0, 28.6, 19.0, 0.62, 1.0, 'fire1', 0.20);  // Cửa buồng đệm TH1 (4.2m²)
      addWallWithArchDoor(sGroup, by, wh, 30.8, 19.0, 34.2, 19.0, 0.5, 2.0, 'glass2', 0.18);  // Cửa kính 2 cánh chính vào Sảnh thang CLT
      addWallWithArchDoor(sGroup, by, wh, 37.6, 19.0, 41.8, 19.0, 0.5, 1.4, 'fire2', 0.20);   // Cửa 2 cánh hộp kỹ thuật CTĐ+ĐN
      addWallWithArchDoor(sGroup, by, wh, 41.8, 19.0, 43.2, 19.0, 0.5, 0.85, 'fire1', 0.18);  // Cửa 1 cánh hộp ĐH
      addWallWithArchDoor(sGroup, by, wh, 43.2, 19.0, 45.2, 19.0, 0.5, 0.95, 'fire1', 0.20);  // Cửa 1 cánh hộp CTN
      // Vách ngăn chia 3 hộp kỹ thuật CTĐ+ĐN / ĐH / CTN & mặt Đông buồng đệm TH2 (3.4m²) có cửa EI60
      addUpperWall(sGroup, by, wh, 41.8, 19.0, 41.8, 21.4, 0.15);
      addUpperWall(sGroup, by, wh, 43.2, 19.0, 43.2, 21.4, 0.15);
      addUpperWall(sGroup, by, wh, 37.6, 21.4, 45.2, 21.4, 0.20);
      addWallWithArchDoor(sGroup, by, wh, 45.2, 21.4, 45.2, 23.8, 0.5, 1.05, 'fire1', 0.20);  // Cửa buồng đệm TH2 ra hành lang Đông

      // 3. HÀNH LANG NHỎ PHÍA BẮC TH2 (gy=23.8..25.0) DẪN VÀO KHO, WC NAM, WC NỮ & PHÒNG SERVER (A-2B.09)
      addUpperWall(sGroup, by, wh, 37.6, 23.8, 45.2, 23.8, 0.20); // Tường Bắc buồng thang TH2
      addWallWithArchDoor(sGroup, by, wh, 37.6, 25.0, 39.6, 25.0, 0.5, 0.85, 'fire1', 0.18);  // Cửa phòng KHO
      addWallWithArchDoor(sGroup, by, wh, 39.6, 25.0, 41.8, 25.0, 0.5, 0.90, 'wood', 0.18);   // Cửa vào WC Nam
      addWallWithArchDoor(sGroup, by, wh, 41.8, 25.0, 44.6, 25.0, 0.5, 0.90, 'wood', 0.18);   // Cửa vào WC Nữ
      addWallWithArchDoor(sGroup, by, wh, 44.6, 25.0, 47.0, 25.0, 0.5, 0.95, 'fire1', 0.18);  // Cửa vào Phòng SERVER
      // Tường bao Tây, Bắc, Đông cụm WC3 & P. Server + cửa ra Ban công kỹ thuật
      addUpperWall(sGroup, by, wh, 37.6, 25.0, 37.6, 30.2, 0.20);
      addUpperWall(sGroup, by, wh, 41.8, 25.0, 41.8, 30.2, 0.15);
      addUpperWall(sGroup, by, wh, 44.6, 25.0, 44.6, 30.2, 0.15);
      addUpperWall(sGroup, by, wh, 47.0, 25.0, 47.0, 30.2, 0.20);
      addWallWithArchDoor(sGroup, by, wh, 44.6, 29.0, 47.0, 29.0, 0.5, 0.90, 'glass2', 0.18); // Cửa kính ra Ban công kỹ thuật
      buildDetailedRestroom(sGroup, by, 38.0, 44.5, 25.1, 30.1, false);
    }
  }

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
    const slabH = isT1 ? 0.35 : 0.28;
    if (isT1) {
      // Tầng 1: khoét vùng khoang đường dốc X2-X3 (Y2-Y3) trên sàn cốt 0.000 và nâng lên cốt +1.550 (A-2B.05 / KC-3.04)
      const rs = DIMENSIONS.ramp.t1RaisedSlab;
      const t1Shape = createFloorFootprintShape(false, 0, false);
      const rampSlot = new THREE.Path();
      rampSlot.moveTo(rs.minX, -rs.maxZ);
      rampSlot.lineTo(rs.maxX, -rs.maxZ);
      rampSlot.lineTo(rs.maxX, -rs.minZ);
      rampSlot.lineTo(rs.minX, -rs.minZ);
      rampSlot.closePath();
      t1Shape.holes.push(rampSlot);
      sGroup.add(extrudeHorizontalSlab(t1Shape, slabH, fl.y, materials.concreteSlab));

      // Tấm sàn nâng cốt +1.550 dày 200mm che phía trên đường dốc DD1 + vách đứng chuyển cốt 3 mặt (Tây, Đông, Nam)
      const rw = rs.maxX - rs.minX;
      const rd = rs.maxZ - rs.minZ;
      const rcx = (rs.minX + rs.maxX) / 2;
      const rcz = (rs.minZ + rs.maxZ) / 2;
      const raisedDeck = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.24, rd), materials.concreteSlab);
      raisedDeck.position.set(rcx, rs.elevation + 0.12, rcz);
      raisedDeck.castShadow = true;
      raisedDeck.receiveShadow = true;
      const stepW = new THREE.Mesh(new THREE.BoxGeometry(0.24, rs.elevation, rd), materials.concreteSlab);
      stepW.position.set(rs.minX + 0.12, rs.elevation / 2, rcz);
      const stepE = new THREE.Mesh(new THREE.BoxGeometry(0.24, rs.elevation, rd), materials.concreteSlab);
      stepE.position.set(rs.maxX - 0.12, rs.elevation / 2, rcz);
      const stepS = new THREE.Mesh(new THREE.BoxGeometry(rw, rs.elevation, 0.24), materials.concreteSlab);
      stepS.position.set(rcx, rs.elevation / 2, rs.maxZ - 0.12);
      sGroup.add(raisedDeck, stepW, stepE, stepS);
    } else {
      const slabShape = isTum ? tumShape : isT12 ? floor12Shape : isUpper ? upperShape : lowerShape;
      const slab = extrudeHorizontalSlab(slabShape, slabH, fl.y, materials.concreteSlab);
      sGroup.add(slab);
    }

    // 1b. Tầng 12 Setback Terrace Roof & Parapet (+45.5m) attached to T13 so slicing at T12 still opens the Floor 12 void
    if (isT13) {
      buildSetbackTerraceT12(sGroup, fGroup, fl.y);
    }

    // 2. Cụm Lõi Thang Máy chi tiết (TMPC + P1-P4 + Sảnh + P5-P9 + Cửa inox + Cabin + Phòng máy Tum theo A-5.02..A-5.04)
    buildDetailedElevatorCore(sGroup, fl, isTum);

    // 2b. Hệ thống đường ống MEP & PCCC từng tầng (Điện, Nước, PCCC, Thông gió + Bể mái 80m³/20m³)
    floorMepGroups[idx] = buildFloorMEP(fl, sGroup);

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
          registerColliderBox(cx - 0.34, cx + 0.34, cz - 0.34, cz + 0.34, fl.y, fl.y + fl.height);
        });
      });
    }

    // 4. Special Floor 12 Void Details (Reinforced Perimeter Beams + Glass Balustrade)
    if (isT12) {
      buildFloor12Details(sGroup);
    }

    // 4b. Hệ tường xây ngăn chia chức năng từng tầng nổi (A-2B.05..A-2B.12) & Cầu thang bộ chi tiết TH1, TH2 (A-5.13, A-5.16)
    if (!isTum) {
      buildFloorMasonryWalls(sGroup, fl);
      if (isT1) {
        buildDetailedLobbyT1(sGroup, fGroup, fl);
      }
      BASEMENT_SYSTEMS.staircases.forEach((st) => {
        if (st.floors === 'ALL_TO_TUM') {
          buildDetailedStaircase(sGroup, st, fl.y + 0.28, fl.height, false);
        }
      });
    }

    // 5. Interior illuminated ceiling/room bands (đặt tên để tự ẩn ở tầng trên cùng đang cắt, tránh che khuất lõi thang, WC & tường xây)
    if (!isTum) {
      const innerShape = createFloorFootprintShape(isUpper, 1.6, isT12);
      const innerH = fl.height - 0.7;
      const matInt = (idx % 3 === 0) ? materials.interiorCool : materials.interiorWarm;
      const innerBlock = extrudeHorizontalSlab(innerShape, innerH * 0.45, fl.y + fl.height * 0.52, matInt);
      innerBlock.name = 'InteriorBand';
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
  // Đăng ký va chạm lan can kính Ô trống Tầng 12 (ngăn đi xuyên qua lan can rơi xuống thông tầng)
  registerColliderBox(v.minX, v.maxX, v.minZ, v.minZ + 0.25, y, y + 2.5);
  registerColliderBox(v.minX, v.maxX, v.maxZ - 0.25, v.maxZ, y, y + 2.5);
  registerColliderBox(v.maxX - 0.25, v.maxX, v.minZ, v.maxZ, y, y + 2.5);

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

  // Front straight glass storefront (Y1) — tách 2 bên chừa đúng ô lắp Hệ Cửa Quay CX1 (8.55m) tại khoang X3-X4
  const entranceCx = toWorldX(29.7); // Chính giữa khoang trục X3 (25.0) - X4 (34.4) theo SH_MB_01.01
  const doorTotalW = 8.55;
  const fStart = T.minX + inset;
  const fEnd = T.maxX - T.chamfer;
  const doorLeftX = entranceCx - doorTotalW / 2;
  const doorRightX = entranceCx + doorTotalW / 2;
  if (doorLeftX - fStart > 0.2) {
    const leftGlass = new THREE.Mesh(new THREE.BoxGeometry(doorLeftX - fStart, h, 0.12), materials.glassRetail);
    leftGlass.position.set((fStart + doorLeftX) / 2, yMid, T.maxZ - inset);
    fGroup.add(leftGlass);
    registerColliderBox(fStart, doorLeftX, T.maxZ - inset - 0.14, T.maxZ - inset + 0.14, fl.y, fl.y + h);
  }
  if (fEnd - doorRightX > 0.2) {
    const rightGlass = new THREE.Mesh(new THREE.BoxGeometry(fEnd - doorRightX, h, 0.12), materials.glassRetail);
    rightGlass.position.set((doorRightX + fEnd) / 2, yMid, T.maxZ - inset);
    fGroup.add(rightGlass);
    registerColliderBox(doorRightX, fEnd, T.maxZ - inset - 0.14, T.maxZ - inset + 0.14, fl.y, fl.y + h);
  }
  // Dải kính mỏng phía trên cửa quay (từ 4.38m lên 4.80m)
  const aboveDoorH = Math.max(0.1, h - 4.38);
  const aboveDoorGlass = new THREE.Mesh(new THREE.BoxGeometry(doorTotalW, aboveDoorH, 0.12), materials.glassRetail);
  aboveDoorGlass.position.set(entranceCx, fl.y + 4.38 + aboveDoorH / 2, T.maxZ - inset);
  fGroup.add(aboveDoorGlass);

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

  // Rear & West podium walls (mặt Bắc phẳng, chừa cửa chui đường dốc DD1 khoang X2-X3 dưới sàn nâng +1.55m)
  const R = DIMENSIONS.ramp;
  const rearZ = T.minZ + inset;
  const rearLeftMinX = T.minX + inset;
  const rearLeftW = R.minX - rearLeftMinX;
  const rearLeftWall = new THREE.Mesh(new THREE.BoxGeometry(rearLeftW, h, 0.15), materials.spandrel);
  rearLeftWall.position.set(rearLeftMinX + rearLeftW / 2, yMid, rearZ);

  const rearRightMaxX = T.maxX - inset;
  const rearRightW = rearRightMaxX - R.maxX;
  const rearRightWall = new THREE.Mesh(new THREE.BoxGeometry(rearRightW, h, 0.15), materials.spandrel);
  rearRightWall.position.set(R.maxX + rearRightW / 2, yMid, rearZ);

  const portalTopH = h - R.t1RaisedSlab.elevation;
  const rearAboveRamp = new THREE.Mesh(new THREE.BoxGeometry(R.width, portalTopH, 0.18), materials.spandrel);
  rearAboveRamp.position.set((R.minX + R.maxX) / 2, R.t1RaisedSlab.elevation + portalTopH / 2, rearZ);

  const westGlass = new THREE.Mesh(new THREE.BoxGeometry(0.15, h, T.depth - 1.4), materials.spandrel);
  westGlass.position.set(T.minX + inset, yMid, 0);
  fGroup.add(rearLeftWall, rearRightWall, rearAboveRamp, westGlass);
  // Đăng ký va chạm 3 mặt bao Tầng 1 (Đông, Tây, và 2 mảng Bắc hai bên đường dốc DD1)
  registerColliderBox(T.maxX - inset - 0.15, T.maxX - inset + 0.15, T.minZ + inset, T.maxZ - T.chamfer, fl.y, fl.y + h);
  registerColliderBox(T.minX + inset - 0.15, T.minX + inset + 0.15, T.minZ + inset, T.maxZ - inset, fl.y, fl.y + h);
  registerColliderBox(rearLeftMinX, R.minX, rearZ - 0.15, rearZ + 0.15, fl.y, fl.y + h);
  registerColliderBox(R.maxX, rearRightMaxX, rearZ - 0.15, rearZ + 0.15, fl.y, fl.y + h);

  // Dark aluminum vertical mullions along front & east podium (chừa khoảng lắp hệ cửa quay sảnh chính CX1 tại khoang X3-X4 rộng 8.55m)
  const mulGeo = new THREE.BoxGeometry(0.14, h, 0.24);
  for (let x = T.minX + 1.5; x < T.maxX - T.chamfer; x += 2.4) {
    if (Math.abs(x - entranceCx) < doorTotalW / 2 + 0.35) continue;
    const m = new THREE.Mesh(mulGeo, materials.mullionDark);
    m.position.set(x, yMid, T.maxZ - inset + 0.05);
    fGroup.add(m);
  }

  // --- CỤM CỬA QUAY SẢNH CHÍNH TẦNG 1 CX1 (8550mm x 4030mm, CỬA XOAY Ø2900 + X TOWER) ---
  buildMainLobbyEntranceDoor(fGroup, entranceCx, fl.y, T.maxZ - inset + 0.10);
}

// Dựng chính xác Hệ Cửa Quay Sảnh Chính CX1 theo SH_CT_06.01 & SH_MĐ_01.02 (A&M Studio):
// - Tổng rộng 8.55m x cao 4.03m, đặt chính giữa khoang X3–X4 (mặt tiền trục Y1)
// - Chính giữa: Cửa xoay tự động 4 cánh Ø2900mm (vách kính cong 2 bên + 4 cánh kính xoay + hộp che motor tròn cao 300mm)
// - Hai bên: 2 cửa đi mở quay bản lề sàn 1250x3000 + 2 ô kính cố định 1250x3000 + dải ô kính cố định phía trên cao 830mm
// - Mặt ngoài tích hợp chữ nổi "X TOWER" màu vàng đồng ánh kim
function buildMainLobbyEntranceDoor(fGroup, cx, baseY, zPos) {
  const dGroup = new THREE.Group();
  dGroup.name = 'Main_Lobby_Entrance_X_TOWER';
  dGroup.position.set(cx, baseY + 0.35, zPos);

  const totalW = 8.55;
  const revW = 2.95;    // Khoang giữa cho cửa xoay D=2900
  const sidePairW = 2.80; // Mỗi bên 2 ô 1250 + khung 100
  const doorH = 3.00;   // Cao thông thủy cửa đi (cửa xoay 2.70m + hộp motor 0.30m)
  const transH = 0.83;  // Ô kính cố định phía trên
  const totalH = 4.03;
  const fD = 0.20;      // Khung nhôm 100x200 màu đen

  // 1. Khung ngang đỉnh, ngang giữa (3.00m) & đế sàn khung nhôm đen 100x200
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(totalW, 0.12, fD), materials.lobbyBlackFrame);
  topBeam.position.set(0, totalH - 0.06, 0);
  const midBeam = new THREE.Mesh(new THREE.BoxGeometry(totalW, 0.10, fD), materials.lobbyBlackFrame);
  midBeam.position.set(0, doorH + 0.05, 0);
  const botBeam = new THREE.Mesh(new THREE.BoxGeometry(totalW, 0.06, fD), materials.lobbyBlackFrame);
  botBeam.position.set(0, 0.03, 0);
  dGroup.add(topBeam, midBeam, botBeam);

  // 6 Trụ đứng khung nhôm đen 100x200 chia đúng các nhịp: 1250 | 1250 | 2950 | 1250 | 1250
  [-4.225, -2.875, -1.525, 1.525, 2.875, 4.225].forEach((px) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.10, totalH, fD), materials.lobbyBlackFrame);
    post.position.set(px, totalH / 2, 0);
    dGroup.add(post);
  });

  // 2. CỬA XOAY TỰ ĐỘNG 4 CÁNH Ø2900mm (SH_CT_06.01)
  const revR = 1.45;
  const revClearH = 2.70;
  const motorH = 0.30;
  // Hộp che motor hình trụ tròn màu đen trên đỉnh cửa xoay (D=2.90m, H=0.30m)
  const motorDrum = new THREE.Mesh(new THREE.CylinderGeometry(revR + 0.04, revR + 0.04, motorH, 28), materials.lobbyBlackFrame);
  motorDrum.position.set(0, revClearH + motorH / 2, 0);
  // Nẹp chân cửa xoay tròn màu đen
  const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(revR + 0.03, revR + 0.03, 0.08, 28, 1, true), materials.lobbyBlackFrame);
  baseRing.position.set(0, 0.04, 0);
  // 2 Vách kính cong bán nguyệt hai bên (Đông & Tây của hình trụ cửa xoay, để hở lối đi trước & sau)
  const curvedWallMat = materials.lobbyDoorGlass;
  const curvedArc = Math.PI * 0.56;
  const leftDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(revR, revR, revClearH, 16, 1, true, Math.PI * 0.5 - curvedArc / 2, curvedArc),
    curvedWallMat
  );
  leftDrum.position.set(0, revClearH / 2, 0);
  const rightDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(revR, revR, revClearH, 16, 1, true, -Math.PI * 0.5 - curvedArc / 2, curvedArc),
    curvedWallMat
  );
  rightDrum.position.set(0, revClearH / 2, 0);
  // Trục tâm + 4 cánh kính xoay chữ thập (nhóm rotor tự động xoay khi nhân vật bước đến gần!)
  const revRotor = new THREE.Group();
  revRotor.userData.isInteractiveDoor = true;
  const centerShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, revClearH, 12), materials.lobbyBlackFrame);
  centerShaft.position.set(0, revClearH / 2, 0);
  revRotor.add(centerShaft);
  for (let w = 0; w < 2; w++) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(revR * 1.92, revClearH - 0.14, 0.04), materials.lobbyDoorGlass);
    wing.position.set(0, revClearH / 2, 0);
    wing.rotation.y = Math.PI / 4 + w * (Math.PI / 2);
    const wingFrameTop = new THREE.Mesh(new THREE.BoxGeometry(revR * 1.94, 0.06, 0.06), materials.lobbyBlackFrame);
    wingFrameTop.position.set(0, revClearH - 0.04, 0);
    wingFrameTop.rotation.y = wing.rotation.y;
    const wingFrameBot = new THREE.Mesh(new THREE.BoxGeometry(revR * 1.94, 0.10, 0.06), materials.lobbyBlackFrame);
    wingFrameBot.position.set(0, 0.06, 0);
    wingFrameBot.rotation.y = wing.rotation.y;
    revRotor.add(wing, wingFrameTop, wingFrameBot);
  }
  dGroup.add(motorDrum, baseRing, leftDrum, rightDrum, revRotor);
  interactiveDoors.push({ type: 'revolve', node: revRotor, x: cx, y: baseY + 0.35, z: zPos, radius: 4.2, speed: 0 });

  // 3. Kính 2 bên (2 cửa đi mở quay bản lề sàn 1250x3000 tự mở khi đến gần + 2 vách kính cố định 1250x3000) & Dải kính cố định trên cao 830mm
  [-3.55, -2.20, 2.20, 3.55].forEach((sx, idx) => {
    if (idx === 0 || idx === 3) {
      // Cửa đi mở quay bản lề sàn có bản lề pivot phía ngoài
      const hingeX = idx === 0 ? sx - 0.61 : sx + 0.61;
      const dir = idx === 0 ? 1 : -1;
      const pivot = new THREE.Group();
      pivot.userData.isInteractiveDoor = true;
      pivot.position.set(hingeX, 0, 0);
      const pane = new THREE.Mesh(new THREE.BoxGeometry(1.22, doorH - 0.10, 0.04), materials.lobbyDoorGlass);
      pane.position.set(dir * 0.61, doorH / 2, 0);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.30, 8), materials.brassGold);
      handle.position.set(dir * 1.05, 1.25, 0.08);
      pivot.add(pane, handle);
      dGroup.add(pivot);
      interactiveDoors.push({
        type: 'swing',
        pivots: [{ node: pivot, openAngle: -dir * 1.45, current: 0 }],
        x: cx + sx, y: baseY + 0.35, z: zPos, radius: 2.8,
      });
    } else {
      const pane = new THREE.Mesh(new THREE.BoxGeometry(1.22, doorH - 0.10, 0.04), materials.lobbyDoorGlass);
      pane.position.set(sx, doorH / 2, 0);
      dGroup.add(pane);
      // 2 ô kính cố định FIX hai bên cửa xoay không đi xuyên qua được
      registerColliderBox(cx + sx - 0.61, cx + sx + 0.61, zPos - 0.14, zPos + 0.14, baseY, baseY + doorH);
    }
  });
  // Dải kính cố định trên cùng (cao 830mm)
  const topGlass = new THREE.Mesh(new THREE.BoxGeometry(totalW - 0.14, transH - 0.08, 0.04), materials.lobbyDoorGlass);
  topGlass.position.set(0, doorH + 0.10 + transH / 2, 0);
  dGroup.add(topGlass);

  // 4. Bảng tên nổi "X TOWER" vàng đồng sang trọng gắn trên dải kính đỉnh cửa quay (mặt ngoài)
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 1024;
  signCanvas.height = 256;
  const ctx = signCanvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 1024, 256);
  grad.addColorStop(0, '#b58d35');
  grad.addColorStop(0.5, '#e6c975');
  grad.addColorStop(1, '#9d7724');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 256);
  ctx.font = 'bold 136px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#3d2b06';
  ctx.fillText('X TOWER', 518, 136);
  ctx.fillStyle = '#fff6d1';
  ctx.strokeStyle = '#63470f';
  ctx.lineWidth = 5;
  ctx.fillText('X TOWER', 512, 130);
  ctx.strokeText('X TOWER', 512, 130);
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.anisotropy = 4;
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(2.85, 0.68, 0.08),
    materials.brassGold
  );
  signBoard.position.set(0, doorH + 0.10 + transH / 2, 0.08);
  const signFace = new THREE.Mesh(
    new THREE.PlaneGeometry(2.70, 0.62),
    new THREE.MeshStandardMaterial({
      map: signTex,
      roughness: 0.25,
      metalness: 0.65,
      emissive: 0xd4af37,
      emissiveIntensity: 0.22,
    })
  );
  signFace.position.set(0, doorH + 0.10 + transH / 2, 0.13);
  dGroup.add(signBoard, signFace);

  fGroup.add(dGroup);
}

// ============================================================================
// 5C. CHI TIẾT NỘI THẤT SẢNH TẦNG 1 — CHUẨN HỒ SƠ A&M STUDIO
// (261216_85NNKT_04_Chi tiet sanh t1.pdf: SH_MB_01.01..05.01, SH_MĐ_01..02, SH_CT_02..06)
// ============================================================================
function buildDetailedLobbyT1(sGroup, fGroup, fl) {
  const lobbyGroup = new THREE.Group();
  lobbyGroup.name = 'Lobby_T1_Interior_AMStudio';
  const fy = fl.y + 0.36; // Mặt sàn hoàn thiện tầng 1 (+0.000 thực tế trên tấm sàn 0.35m)
  const clearH = fl.height - 0.38; // ~4.42m thông thủy dưới sàn T2

  // Helper đặt hộp nhanh theo tọa độ lưới (gx1..gx2, gy1..gy2, yBottom, height)
  function addBoxGrid(parent, gx1, gy1, gx2, gy2, yBot, h, mat, cast = false) {
    const x1 = toWorldX(gx1), x2 = toWorldX(gx2);
    const z1 = toWorldZ(gy1), z2 = toWorldZ(gy2);
    const w = Math.abs(x2 - x1), d = Math.abs(z2 - z1);
    if (w < 0.01 || d < 0.01 || h < 0.01) return null;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set((x1 + x2) / 2, yBot + h / 2, (z1 + z2) / 2);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  // --------------------------------------------------------------------------
  // 1. SÀN HOÀN THIỆN (SH_MB_03.01): Gạch Porcelain ghi xám S1 + Chân cửa đồng S2 + Thảm sảnh chờ
  // --------------------------------------------------------------------------
  // S1: Khu Sảnh chính & Sảnh chờ (X3=25.0..X5=42.8, Y1=6.1..Y2=18.9) + Sảnh thang máy (31.0..34.4, Y2=18.9..Y3=30.5)
  addBoxGrid(lobbyGroup, 25.0, 6.2, 42.8, 18.9, fy, 0.03, materials.lobbyFloorS1);
  addBoxGrid(lobbyGroup, 31.1, 18.9, 34.4, 30.2, fy, 0.03, materials.lobbyFloorS1);
  // S2: Dải gạch nhám giả rỉ sắt màu đồng (600x1200) ngay chân 2 dãy cửa thang máy L1-L4 & L5-L8
  addBoxGrid(lobbyGroup, 31.15, 19.6, 31.75, 28.8, fy + 0.03, 0.015, materials.lobbyFloorS2);
  addBoxGrid(lobbyGroup, 33.75, 19.6, 34.35, 28.8, fy + 0.03, 0.015, materials.lobbyFloorS2);
  // Thảm lông ngắn màu be ấm trải dưới cụm Sofa + Bàn tròn + Ghế Armchair khu Sảnh chờ (X4-X5)
  addBoxGrid(lobbyGroup, 34.8, 9.2, 41.2, 16.4, fy + 0.03, 0.02, materials.lobbyRug);

  // --------------------------------------------------------------------------
  // 2. VÁCH QUẦY LỄ TÂN, LOGO "X TOWER" & HỘP ĐÈN NHÔM ĐỤC LỖ (SH_PC_01.02, SH_MĐ_01.01)
  // Dọc tường trục X3 (gx = 25.25), từ Y1 (6.5) đến Y2 (18.7), nhìn về hướng Đông (+X)
  // --------------------------------------------------------------------------
  const wallX = toWorldX(25.25);
  const lobbyCenterZ = toWorldZ(12.6); // Tâm giữa Y1 (6.1) và Y2 (18.9)
  // Tường nền ốp đá Travertine toàn chiều dài sảnh trục X3 + đăng ký va chạm
  addBoxGrid(lobbyGroup, 25.0, 6.4, 25.25, 18.9, fy, clearH, materials.lobbyTravertine);
  registerColliderGrid(24.95, 6.4, 25.48, 18.9, fy, fy + clearH);
  // Len chân tường hợp kim màu đồng xước cao 100mm chạy dọc trục X3
  addBoxGrid(lobbyGroup, 25.24, 6.4, 25.30, 18.9, fy, 0.10, materials.lobbyBronzeInox);

  // Tạo CanvasTexture cho 2 cánh Nhôm đục lỗ màu vàng đồng có hắt sáng chấm sao phía sau (SH_PC_01.02)
  const perfCanvas = document.createElement('canvas');
  perfCanvas.width = 256;
  perfCanvas.height = 512;
  const pctx = perfCanvas.getContext('2d');
  const pGrad = pctx.createLinearGradient(0, 0, 256, 0);
  pGrad.addColorStop(0, '#5a452d');
  pGrad.addColorStop(0.55, '#8c6d42');
  pGrad.addColorStop(1, '#3d2f1e');
  pctx.fillStyle = pGrad;
  pctx.fillRect(0, 0, 256, 512);
  for (let row = 8; row < 504; row += 10) {
    for (let col = 8; col < 248; col += 10) {
      const distFactor = 1.0 - Math.abs(col - 128) / 145;
      const r = Math.max(1.0, 2.8 * distFactor);
      const alpha = Math.max(0.18, 0.92 * distFactor);
      pctx.fillStyle = `rgba(255, 232, 168, ${alpha.toFixed(2)})`;
      pctx.beginPath();
      pctx.arc(col, row, r, 0, Math.PI * 2);
      pctx.fill();
    }
  }
  const perfTex = new THREE.CanvasTexture(perfCanvas);
  const perfMat = new THREE.MeshStandardMaterial({
    map: perfTex,
    roughness: 0.35,
    metalness: 0.72,
    emissive: 0xd9a04a,
    emissiveMap: perfTex,
    emissiveIntensity: 0.65,
  });

  // 2 mảng cánh nhôm đục lỗ hắt sáng (tổng rộng ~9.32m theo SH_MĐ_01.01: 600+1675+4770+1675+600)
  const perfPanel = new THREE.Mesh(new THREE.BoxGeometry(0.10, clearH - 0.12, 9.30), perfMat);
  perfPanel.position.set(wallX + 0.06, fy + 0.06 + (clearH - 0.12) / 2, lobbyCenterZ);
  lobbyGroup.add(perfPanel);

  // Vách hình thang cân Laminate vân đá vàng nhạt chính giữa (đáy dưới 4.77m, đỉnh trên 2.62m)
  const trapShape = new THREE.Shape();
  trapShape.moveTo(-2.385, 0);
  trapShape.lineTo(2.385, 0);
  trapShape.lineTo(1.31, clearH - 0.06);
  trapShape.lineTo(-1.31, clearH - 0.06);
  trapShape.closePath();
  const trapGeo = new THREE.ExtrudeGeometry(trapShape, { depth: 0.14, bevelEnabled: false });
  // Xoay để mặt hình thang quay hướng +X (vào trong sảnh)
  trapGeo.rotateY(Math.PI / 2);
  const trapMesh = new THREE.Mesh(trapGeo, materials.lobbyTravertine);
  trapMesh.position.set(wallX + 0.08, fy + 0.03, lobbyCenterZ);
  lobbyGroup.add(trapMesh);

  // 2 Dải LED hắt sáng khe xiên 3500K chạy dọc 2 cạnh vát của hình thang (điểm nhấn SH_PC_01.02)
  const slopeDx = 2.385 - 1.31; // 1.075m
  const slopeDy = clearH - 0.06;
  const slopeLen = Math.hypot(slopeDx, slopeDy);
  const slopeAng = Math.atan2(slopeDx, slopeDy);
  [-1, 1].forEach((side) => {
    const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.06, slopeLen, 0.06), materials.lobbyWarmLed);
    ledStrip.position.set(wallX + 0.21, fy + 0.03 + slopeDy / 2, lobbyCenterZ + side * (2.385 + 1.31) / 2);
    ledStrip.rotation.x = side * slopeAng;
    lobbyGroup.add(ledStrip);
  });

  // Logo chữ nổi "X TOWER" chính giữa vách hình thang (nhìn từ phía Đông)
  const logoCanvas = document.createElement('canvas');
  logoCanvas.width = 512;
  logoCanvas.height = 512;
  const lctx = logoCanvas.getContext('2d');
  lctx.clearRect(0, 0, 512, 512);
  lctx.textAlign = 'center';
  lctx.textBaseline = 'middle';
  // Chữ X biểu tượng lớn
  lctx.font = 'bold 210px "Segoe UI", Arial, sans-serif';
  lctx.fillStyle = '#3c2a12';
  lctx.fillText('X', 260, 215);
  lctx.fillStyle = '#e8c468';
  lctx.fillText('X', 256, 210);
  // Chữ TOWER phía dưới
  lctx.font = '600 66px "Segoe UI", Arial, sans-serif';
  lctx.fillStyle = '#3c2a12';
  lctx.fillText('T O W E R', 258, 348);
  lctx.fillStyle = '#f2d684';
  lctx.fillText('T O W E R', 256, 345);
  const logoTex = new THREE.CanvasTexture(logoCanvas);
  const logoPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 1.75),
    new THREE.MeshStandardMaterial({
      map: logoTex,
      transparent: true,
      roughness: 0.25,
      metalness: 0.72,
      emissive: 0xffd27d,
      emissiveIntensity: 0.35,
    })
  );
  logoPlane.rotation.y = Math.PI / 2;
  logoPlane.position.set(wallX + 0.24, fy + clearH * 0.56, lobbyCenterZ);
  lobbyGroup.add(logoPlane);

  // --------------------------------------------------------------------------
  // 3. QUẦY LỄ TÂN (R — SH_CT_04.01 & SH_CT_04.02): Dài 4.80m x Sâu 0.95m x Cao 1.10m
  // --------------------------------------------------------------------------
  const deskX = toWorldX(27.25); // Cách vách Logo ~1.5m cho nhân viên ngồi làm việc
  // Chân đế lùi 0.25m cao 0.10m + Đèn LED hắt sáng chân quầy 3500K
  const deskPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.10, 4.30), materials.lobbyWoodDark);
  deskPlinth.position.set(deskX - 0.10, fy + 0.05, lobbyCenterZ);
  const deskBaseLed = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 4.45), materials.lobbyWarmLed);
  deskBaseLed.position.set(deskX + 0.24, fy + 0.07, lobbyCenterZ);
  // Thân quầy chính chữ U hoàn thiện Laminate vân đá vàng nhạt (4.80m x 0.95m x 1.00m)
  const deskFront = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.00, 4.80), materials.lobbyTravertine);
  deskFront.position.set(deskX + 0.33, fy + 0.60, lobbyCenterZ);
  const deskSideN = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.00, 0.25), materials.lobbyTravertine);
  deskSideN.position.set(deskX, fy + 0.60, lobbyCenterZ - 2.275);
  const deskSideS = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.00, 0.25), materials.lobbyTravertine);
  deskSideS.position.set(deskX, fy + 0.60, lobbyCenterZ + 2.275);
  // Mặt bàn làm việc bên trong (cao 0.75m) & 3 hộc ngăn kéo
  const deskWorktop = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.05, 4.30), materials.lobbyTravertine);
  deskWorktop.position.set(deskX - 0.10, fy + 0.74, lobbyCenterZ);
  [-1.75, 0, 1.75].forEach((dz) => {
    const drawer = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.64, 0.50), materials.lobbyTravertine);
    drawer.position.set(deskX - 0.12, fy + 0.40, lobbyCenterZ + dz);
    lobbyGroup.add(drawer);
  });
  // Chữ "RECEPTION" gắn góc phải mặt trước quầy
  const recCanvas = document.createElement('canvas');
  recCanvas.width = 512;
  recCanvas.height = 96;
  const rctx = recCanvas.getContext('2d');
  rctx.clearRect(0, 0, 512, 96);
  rctx.font = 'bold 54px "Segoe UI", Arial, sans-serif';
  rctx.fillStyle = '#4a3518';
  rctx.textAlign = 'center';
  rctx.textBaseline = 'middle';
  rctx.fillText('RECEPTION', 256, 48);
  const recPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.18),
    new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(recCanvas), transparent: true, roughness: 0.4 })
  );
  recPlane.rotation.y = Math.PI / 2;
  recPlane.position.set(deskX + 0.48, fy + 0.90, lobbyCenterZ - 1.55);
  // 2 Màn hình máy tính lễ tân & 2 ghế lễ tân (G3) phía sau quầy
  [-0.95, 0.95].forEach((dz) => {
    const mon = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 0.54), materials.lobbyBlackFrame);
    mon.position.set(deskX + 0.06, fy + 0.98, lobbyCenterZ + dz);
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.12, 0.12), materials.lobbyBlackFrame);
    stand.position.set(deskX + 0.06, fy + 0.80, lobbyCenterZ + dz);
    // Ghế lễ tân G3
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 0.48), materials.lobbyBlackFrame);
    seat.position.set(deskX - 0.68, fy + 0.46, lobbyCenterZ + dz);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.46), materials.lobbyBlackFrame);
    back.position.set(deskX - 0.88, fy + 0.72, lobbyCenterZ + dz);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.24, 0.42, 8), materials.lobbyBlackFrame);
    leg.position.set(deskX - 0.68, fy + 0.21, lobbyCenterZ + dz);
    lobbyGroup.add(mon, stand, seat, back, leg);
  });
  lobbyGroup.add(deskPlinth, deskBaseLed, deskFront, deskSideN, deskSideS, deskWorktop, recPlane);
  // Đăng ký va chạm Quầy Lễ Tân (4.80m x 0.95m)
  registerColliderBox(deskX - 0.48, deskX + 0.48, lobbyCenterZ - 2.40, lobbyCenterZ + 2.40, fy, fy + 1.2);

  // --------------------------------------------------------------------------
  // 4. MẶT ĐỨNG TRỤC Y2: TƯỜNG ỐP ĐÁ TRAVERTINE + VÁCH LAM NHÔM 30x120 BƯỚC 150 (SH_MĐ_01.02)
  // --------------------------------------------------------------------------
  const y2WallZ = toWorldZ(18.85);
  const corrH = 3.25; // Cao độ trần sảnh thang máy (+3.600 tỉ lệ theo tầng 1 4.8m)
  // Phần tường dưới ốp gạch Travertine màu vàng nhạt — KHOÉT RỖNG HOÀN TOÀN 3 Ô CỬA WD1/WD2 (27.4, 37.8, 40.8) để khi cửa mở ra nhìn xuyên vào trong!
  const y2WallSegments = [
    [25.25, 26.90], [27.90, 31.10],
    [34.40, 37.30], [38.30, 40.30], [41.30, 42.75],
  ];
  y2WallSegments.forEach(([sx1, sx2]) => {
    addBoxGrid(lobbyGroup, sx1, 18.72, sx2, 18.95, fy, corrH, materials.lobbyTravertine);
    addBoxGrid(lobbyGroup, sx1, 18.68, sx2, 18.73, fy, 0.10, materials.lobbyBronzeInox);
  });
  // Lanh tô tường ốp đá Travertine phía trên 3 ô cửa (từ 2.25m lên corrH)
  [27.4, 37.8, 40.8].forEach((dgx) => {
    addBoxGrid(lobbyGroup, dgx - 0.52, 18.72, dgx + 0.52, 18.95, fy + 2.25, corrH - 2.25, materials.lobbyTravertine);
  });
  // Va chạm tường trục Y2 (chừa cửa vào Sảnh Thang Máy 31.1..34.4 & 3 ô cửa phòng WD1/WD2)
  registerColliderGrid(25.25, 18.68, 26.85, 19.00, fy, fy + corrH);
  registerColliderGrid(27.95, 18.68, 31.10, 19.00, fy, fy + corrH);
  registerColliderGrid(34.40, 18.68, 37.25, 19.00, fy, fy + corrH);
  registerColliderGrid(38.35, 18.68, 40.25, 19.00, fy, fy + corrH);
  registerColliderGrid(41.35, 18.68, 42.75, 19.00, fy, fy + corrH);
  // Các cửa phòng sơn hoàn thiện giả kim loại màu đồng xước (WD1, WD2 theo SH_MĐ_01.02) — tự động mở quay khi nhân vật đến gần!
  [27.4, 37.8, 40.8].forEach((dgx) => {
    const dx = toWorldX(dgx), dz = toWorldZ(18.70);
    const pivot = new THREE.Group();
    pivot.userData.isInteractiveDoor = true;
    pivot.position.set(dx - 0.50, fy, dz);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.00, 2.25, 0.07), materials.lobbyBronzeInox);
    leaf.position.set(0.50, 1.125, 0);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.08), materials.brassGold);
    handle.position.set(0.86, 1.04, 0.05);
    pivot.add(leaf, handle);
    lobbyGroup.add(pivot);
    interactiveDoors.push({
      type: 'swing',
      pivots: [{ node: pivot, openAngle: 1.45, current: 0 }],
      x: dx, y: fy, z: dz, radius: 2.5,
    });
  });

  // Dải LED hắt sáng khe trần dọc trên đỉnh mảng tường Travertine (giữa tường và hệ lam nhôm)
  addBoxGrid(lobbyGroup, 25.30, 18.58, 42.70, 18.76, fy + corrH - 0.04, 0.07, materials.lobbyWarmLed);

  // HỆ VÁCH LAM NHÔM 30x120 BƯỚC 150 MÀU VÀNG ĐỒNG (SH_CT_03.01..02) chạy ngang suốt X3..X5 phía trên cao
  const finH = clearH - corrH - 0.06;
  const finGeo = new THREE.BoxGeometry(0.032, finH, 0.13);
  const finStartX = toWorldX(25.4);
  const finEndX = toWorldX(42.6);
  for (let fx = finStartX; fx <= finEndX; fx += 0.18) {
    const fin = new THREE.Mesh(finGeo, materials.lobbyAluFin);
    fin.position.set(fx, fy + corrH + 0.04 + finH / 2, y2WallZ + 0.16);
    lobbyGroup.add(fin);
  }
  // Nền hậu tối sau hàng lam nhôm tạo chiều sâu sắc nét như phối cảnh SH_PC_01.01
  addBoxGrid(lobbyGroup, 25.30, 18.84, 42.70, 18.96, fy + corrH, finH + 0.06, materials.lobbyBlackFrame);

  // --------------------------------------------------------------------------
  // 5. SẢNH THANG MÁY TẦNG 1 L1–L4 & L5–L8 (SH_PC_02.01, SH_MĐ_02.01)
  // Ốp đá Travertine KHOÉT RỖNG 8 Ô CỬA THANG MÁY + Cửa trượt Inox đồng xước tự mở + LÒNG CABIN NỘI THẤT SÁNG ĐÈN!
  // --------------------------------------------------------------------------
  const liftCentersGY = [20.2, 22.45, 24.75, 27.0];
  // Các trụ tường ốp đá Travertine xen kẽ giữa 4 ô cửa thang máy (khoét rỗng hoàn toàn các ô cửa lgy ± 0.56!)
  const pierSpans = [
    [18.95, 19.62], [20.78, 21.87], [23.03, 24.17], [25.33, 26.42], [27.58, 29.80],
  ];
  pierSpans.forEach(([py1, py2]) => {
    addBoxGrid(lobbyGroup, 30.98, py1, 31.14, py2, fy, corrH, materials.lobbyTravertine);
    addBoxGrid(lobbyGroup, 34.36, py1, 34.52, py2, fy, corrH, materials.lobbyTravertine);
  });

  // 4 cửa thang máy Tây (L1-L4) & 4 cửa thang máy Đông (L5-L8): 2 cánh trượt TỰ MỞ lộ ngay CABIN NỘI THẤT SANG TRỌNG!
  liftCentersGY.forEach((lgy) => {
    const lz = toWorldZ(lgy);
    [
      { gx: 31.16, dir: 1, cabGx1: 29.05, cabGx2: 31.08 },  // Dãy Tây (quay mặt +X)
      { gx: 34.34, dir: -1, cabGx1: 34.42, cabGx2: 36.25 }, // Dãy Đông (quay mặt -X)
    ].forEach(({ gx, dir, cabGx1, cabGx2 }) => {
      const lx = toWorldX(gx);
      // Phần bảng trán Inox đồng xước phía trên cửa thang (2.20m -> 3.25m)
      addBoxGrid(lobbyGroup, gx - 0.04, lgy - 0.62, gx + 0.04, lgy + 0.62, fy + 2.20, corrH - 2.20, materials.lobbyBronzeInox);
      // 2 cánh cửa trượt inox đồng xước (mỗi cánh rộng 0.56m, cao 2.20m)
      const leafL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.20, 0.56), materials.lobbyBronzeInox);
      leafL.userData.isInteractiveDoor = true;
      leafL.position.set(lx, fy + 1.10, lz - 0.28);
      const leafR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.20, 0.56), materials.lobbyBronzeInox);
      leafR.userData.isInteractiveDoor = true;
      leafR.position.set(lx, fy + 1.10, lz + 0.28);
      lobbyGroup.add(leafL, leafR);
      interactiveDoors.push({
        type: 'slideZ',
        leftNode: leafL,
        rightNode: leafR,
        baseZLeft: lz - 0.28,
        baseZRight: lz + 0.28,
        slideDist: 0.50,
        current: 0,
        x: lx + dir * 0.4, y: fy, z: lz, radius: 2.3,
      });

      // Dựng LÒNG CABIN THANG MÁY NỘI THẤT phía sau cửa (sàn đá đen, 3 vách ấm, gương hậu, tay vịn & trần đèn LED sáng!)
      const cGy1 = lgy - 0.82, cGy2 = lgy + 0.82;
      const backGx = dir > 0 ? cabGx1 : cabGx2;
      // Sàn đá đen cabin
      addBoxGrid(lobbyGroup, cabGx1, cGy1, cabGx2, cGy2, fy, 0.05, materials.lobbyBlackMarble);
      // 2 Vách bên cabin ốp Laminate vàng ấm
      addBoxGrid(lobbyGroup, cabGx1, cGy1, cabGx2, cGy1 + 0.06, fy + 0.05, 2.22, materials.lobbyTravertine);
      addBoxGrid(lobbyGroup, cabGx1, cGy2 - 0.06, cabGx2, cGy2, fy + 0.05, 2.22, materials.lobbyTravertine);
      // Vách hậu cabin + tấm gương hậu inox sáng + tay vịn ngang
      addBoxGrid(lobbyGroup, backGx - 0.04, cGy1, backGx + 0.04, cGy2, fy + 0.05, 2.22, materials.lobbyBronzeInox);
      addBoxGrid(lobbyGroup, backGx + dir * 0.06, lgy - 0.52, backGx + dir * 0.09, lgy + 0.52, fy + 0.88, 1.15, materials.liftDoorInox);
      addBoxGrid(lobbyGroup, backGx + dir * 0.11, lgy - 0.65, backGx + dir * 0.15, lgy + 0.65, fy + 0.86, 0.05, materials.brassGold);
      // Trần đèn LED ánh sáng vàng ấm 3500K chiếu sáng rực rỡ bên trong cabin
      addBoxGrid(lobbyGroup, cabGx1 + 0.12, cGy1 + 0.12, cabGx2 - 0.12, cGy2 - 0.12, fy + 2.22, 0.06, materials.lobbyWarmLed);
    });
  });
  // 2 Dải đèn LED khe trần ánh sáng vàng 3500K chạy dọc 2 mép hành lang thang máy (đúng SH_PC_02.01!)
  addBoxGrid(lobbyGroup, 31.16, 19.0, 31.26, 29.8, fy + corrH - 0.06, 0.06, materials.lobbyWarmLed);
  addBoxGrid(lobbyGroup, 34.24, 19.0, 34.34, 29.8, fy + corrH - 0.06, 0.06, materials.lobbyWarmLed);
  // Vách kính khung đen cuối sảnh thang máy phía Bắc (SH_PC_02.01) + va chạm
  addBoxGrid(lobbyGroup, 31.15, 29.85, 34.35, 29.95, fy, corrH, materials.lobbyDoorGlass);
  registerColliderGrid(31.10, 29.75, 34.40, 30.05, fy, fy + corrH);
  addBoxGrid(lobbyGroup, 31.15, 29.82, 34.35, 29.98, fy + corrH - 0.08, 0.08, materials.lobbyBlackFrame);
  addBoxGrid(lobbyGroup, 32.70, 29.82, 32.80, 29.98, fy, corrH, materials.lobbyBlackFrame);

  // --------------------------------------------------------------------------
  // 6. 6 TRỤ KIỂM SOÁT AN NINH — CỔNG FLAP BARRIER (S — SH_MB_01.01)
  // Đặt ngay trước lối vào sảnh thang máy (gy ≈ 16.4)
  // --------------------------------------------------------------------------
  const flapPositions = [29.8, 30.85, 31.9, 32.95, 34.0, 35.05];
  flapPositions.forEach((fgx, i) => {
    const fx = toWorldX(fgx);
    const fz = toWorldZ(16.5);
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.02, 1.25), materials.liftDoorInox);
    pillar.position.set(fx, fy + 0.51, fz);
    const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 1.27), materials.lobbyBlackFrame);
    topCap.position.set(fx, fy + 1.03, fz);
    const ledReader = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.02, 0.14), materials.exitSignGreen);
    ledReader.position.set(fx, fy + 1.06, fz + 0.42);
    lobbyGroup.add(pillar, topCap, ledReader);
    // Đăng ký va chạm thân trụ inox Flap Barrier (chừa khe ở giữa để đi qua khi cánh kính tự thu vào!)
    registerColliderBox(fx - 0.12, fx + 0.12, fz - 0.62, fz + 0.62, fy, fy + 1.1);
    // Cánh kính chắn giữa các trụ (trừ trụ cuối) — tự động thu gọn vào trụ khi nhân vật bước tới!
    if (i < flapPositions.length - 1) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.72, 0.03), materials.lobbyDoorGlass);
      wing.userData.isInteractiveDoor = true;
      wing.position.set(fx + 0.525, fy + 0.58, fz);
      lobbyGroup.add(wing);
      interactiveDoors.push({
        type: 'flap',
        node: wing,
        current: 0,
        x: fx + 0.525, y: fy, z: fz, radius: 2.8,
      });
    }
  });

  // --------------------------------------------------------------------------
  // 7. NỘI THẤT KHU SẢNH CHỜ (X4–X5, Y1–Y2 — SH_MB_01.01, SH_CT_05.01..05.03, SH_PC_01.01)
  // --------------------------------------------------------------------------
  const loungeCenterZ = toWorldZ(12.6);

  // Helper dựng 1 Ghế Sofa (SF — 3.205m x 1.075m x 0.96m, nỉ trắng kem + gối cam đất & vàng kem)
  function addLobbySofa(gx, gy, facingDirX) {
    const sg = new THREE.Group();
    sg.position.set(toWorldX(gx), fy + 0.05, toWorldZ(gy));
    sg.rotation.y = facingDirX > 0 ? Math.PI / 2 : -Math.PI / 2;
    // Chân đế inox
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.00, 0.12, 0.90), materials.liftDoorInox);
    base.position.set(0, 0.06, 0);
    // Đệm ngồi nỉ trắng kem (chia 2 khối liền mượt)
    const seat = new THREE.Mesh(new THREE.BoxGeometry(3.16, 0.30, 1.04), materials.lobbySofaFabric);
    seat.position.set(0, 0.27, 0);
    // Tựa lưng nỉ trắng kem
    const back = new THREE.Mesh(new THREE.BoxGeometry(3.16, 0.48, 0.24), materials.lobbySofaFabric);
    back.position.set(0, 0.62, -0.40);
    // Tay vịn 2 đầu
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 1.02), materials.lobbySofaFabric);
    armL.position.set(-1.47, 0.56, 0);
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 1.02), materials.lobbySofaFabric);
    armR.position.set(1.47, 0.56, 0);
    // Gối tựa màu cam đất & vàng kem theo đúng SH_CT_05.01
    [-0.85, 0.05, 0.95].forEach((px, idx) => {
      const pMat = idx === 1 ? materials.lobbyPillowCream : materials.lobbyPillowOrange;
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, 0.14), pMat);
      pil.position.set(px, 0.64, -0.20);
      pil.rotation.x = -0.18;
      sg.add(pil);
    });
    sg.add(base, seat, back, armL, armR);
    lobbyGroup.add(sg);
  }

  // Helper dựng 1 Ghế Armchair / Ghế bành (G2 — 0.68m x 0.755m x 0.715m, bọc da nâu + chân gỗ nâu)
  function addLobbyArmchair(gx, gy, rotY) {
    const ag = new THREE.Group();
    ag.position.set(toWorldX(gx), fy + 0.05, toWorldZ(gy));
    ag.rotation.y = rotY;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.16, 0.64), materials.lobbyArmchairBrown);
    seat.position.set(0, 0.36, 0);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.38, 0.14), materials.lobbyArmchairBrown);
    back.position.set(0, 0.56, -0.26);
    back.rotation.x = -0.15;
    // 4 chân gỗ nâu
    [[-0.24, -0.24], [0.24, -0.24], [-0.24, 0.24], [0.24, 0.24]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.30, 6), materials.lobbyWoodDark);
      leg.position.set(lx, 0.15, lz);
      ag.add(leg);
    });
    ag.add(seat, back);
    lobbyGroup.add(ag);
  }

  // Helper dựng 1 Bàn tròn mặt đá đen vân mây (B1 — Ø1.315m x cao 0.27m, SH_CT_05.02)
  function addRoundTable(gx, gy, diameter = 1.315, height = 0.27, withPlant = true) {
    const tg = new THREE.Group();
    tg.position.set(toWorldX(gx), fy + 0.05, toWorldZ(gy));
    const top = new THREE.Mesh(new THREE.CylinderGeometry(diameter / 2, diameter / 2, 0.04, 22), materials.lobbyBlackMarble);
    top.position.y = height - 0.02;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(diameter * 0.28, diameter * 0.32, height - 0.04, 16), materials.lobbyBlackFrame);
    base.position.y = (height - 0.04) / 2;
    tg.add(top, base);
    if (withPlant) {
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.10, 0.10, 12), materials.lobbyPlanterDark);
      bowl.position.y = height + 0.05;
      const leaves = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), materials.lobbyFoliage);
      leaves.position.y = height + 0.22;
      tg.add(bowl, leaves);
    }
    lobbyGroup.add(tg);
  }

  // Helper dựng 1 Băng ghế gỗ sồi sáng chữ U (G1 — 2.00m x 0.50m x 0.43m, SH_CT_05.02)
  function addOakBench(gx, gy, rotY = 0) {
    const bg = new THREE.Group();
    bg.position.set(toWorldX(gx), fy + 0.03, toWorldZ(gy));
    bg.rotation.y = rotY;
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.00, 0.07, 0.50), materials.lobbyOakLight);
    top.position.y = 0.395;
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.40, 0.50), materials.lobbyOakLight);
    legL.position.set(-0.965, 0.20, 0);
    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.40, 0.50), materials.lobbyOakLight);
    legR.position.set(0.965, 0.20, 0);
    bg.add(top, legL, legR);
    lobbyGroup.add(bg);
  }

  // Helper dựng 1 Chậu cây nội thất trụ đen cao (CX — SH_PC_01.01 & SH_PC_01.02)
  function addLobbyPlanter(gx, gy, scale = 1.0) {
    const pg = new THREE.Group();
    pg.position.set(toWorldX(gx), fy + 0.03, toWorldZ(gy));
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * scale, 0.26 * scale, 0.62 * scale, 14), materials.lobbyPlanterDark);
    pot.position.y = 0.31 * scale;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.035 * scale, 0.05 * scale, 0.95 * scale, 8), materials.lobbyWoodDark);
    trunk.position.y = 0.90 * scale;
    const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42 * scale, 1), materials.lobbyFoliage);
    crown1.position.set(0, 1.38 * scale, 0);
    const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.30 * scale, 1), materials.lobbyFoliage);
    crown2.position.set(0.22 * scale, 1.18 * scale, 0.14 * scale);
    pg.add(pot, trunk, crown1, crown2);
    lobbyGroup.add(pg);
  }

  // Bố trí chuẩn xác theo Mặt bằng bố trí nội thất SH_MB_01.01:
  // - 1 Tủ thấp trang trí / Kệ sách (T1 — 2.38m x 0.40m x 0.71m) gỗ nâu đậm + kính trà ở tâm khu Sảnh chờ
  const shelfX = toWorldX(38.0);
  const shelfGroup = new THREE.Group();
  shelfGroup.position.set(shelfX, fy + 0.05, loungeCenterZ);
  [0.08, 0.42, 0.70].forEach((sy) => {
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.03, 2.38), materials.lobbyWoodDark);
    board.position.y = sy;
    shelfGroup.add(board);
  });
  [-0.95, -0.30, 0.30, 0.95].forEach((sz) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.64, 0.03), materials.lobbyWoodDark);
    post.position.set(0, 0.39, sz);
    shelfGroup.add(post);
  });
  const teaDivider = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.60, 2.15), materials.lobbyTeaGlass);
  teaDivider.position.set(0, 0.39, 0);
  // Đèn bàn ấm áp đặt trên đỉnh kệ sách T1 (như ảnh SH_PC_01.01)
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.22, 10), materials.brassGold);
  lampBase.position.set(0, 0.82, 0);
  const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.22, 12), materials.lobbyWarmLed);
  lampShade.position.set(0, 0.98, 0);
  shelfGroup.add(teaDivider, lampBase, lampShade);
  lobbyGroup.add(shelfGroup);

  // - 2 Ghế Sofa (SF) đặt đối lưng 2 bên Kệ sách T1 (một quay về Tây/Sảnh chính, một quay về Đông/Kính)
  addLobbySofa(37.1, 12.6, -1); // Sofa Tây (quay về X4)
  addLobbySofa(38.9, 12.6, 1);  // Sofa Đông (quay về X5)
  registerColliderGrid(36.55, 11.0, 39.45, 14.2, fy, fy + 1.0); // Va chạm cụm Sofa + Kệ sách T1

  // - 2 Bàn tròn lớn (B1 — Ø1.315m) trước 2 Sofa + 2 bàn phụ nhỏ
  addRoundTable(35.4, 12.6, 1.315, 0.27, true);
  addRoundTable(40.6, 12.6, 1.315, 0.27, true);
  addRoundTable(35.4, 14.5, 0.52, 0.46, false);
  addRoundTable(40.6, 14.5, 0.52, 0.46, false);

  // - 4 Ghế Armchair bọc da nâu (G2) xếp đối diện 2 cụm Sofa
  addLobbyArmchair(35.4, 10.6, 0.4);
  addLobbyArmchair(35.4, 15.2, Math.PI - 0.4);
  addLobbyArmchair(40.6, 10.6, -0.4);
  addLobbyArmchair(40.6, 15.2, Math.PI + 0.4);

  // - 2 Băng ghế gỗ sồi sáng (G1 — 2.00m x 0.50m x 0.43m) dọc theo mặt kính mặt tiền Nam (Y1)
  addOakBench(36.2, 7.6, 0);
  addOakBench(39.8, 7.6, 0);

  // - 3 Chậu cây trang trí trụ đen (CX): 2 chậu 2 bên Quầy lễ tân + 1 chậu góc Khu Sảnh chờ
  addLobbyPlanter(26.5, 9.0, 1.15);  // Bên phải Quầy lễ tân (gần cửa Y1)
  addLobbyPlanter(26.5, 16.2, 1.15); // Bên trái Quầy lễ tân (gần sảnh thang)
  addLobbyPlanter(41.8, 17.6, 1.05); // Góc Đông Bắc Khu Sảnh chờ (SH_MB_01.01)

  // --------------------------------------------------------------------------
  // 8. VÁCH KÍNH NGĂN TMDV 2 (DỌC X5 — VK2, SH_PC_01.01) & RÃNH ĐÈN TRẦN GIẬT CẤP (SH_MB_05.01)
  // --------------------------------------------------------------------------
  const x5GlassX = toWorldX(42.75);
  const vGlassLen = 12.4;
  const vGlassZ = toWorldZ(12.5);
  const vGlass = new THREE.Mesh(new THREE.BoxGeometry(0.05, clearH, vGlassLen), materials.lobbyDoorGlass);
  vGlass.position.set(x5GlassX, fy + clearH / 2, vGlassZ);
  lobbyGroup.add(vGlass);
  // Đăng ký va chạm vách kính ngăn TMDV 2 dọc trục X5
  registerColliderBox(x5GlassX - 0.12, x5GlassX + 0.12, toWorldZ(18.8), toWorldZ(6.3), fy, fy + clearH);
  // Các đố đứng khung nhôm đen mảnh dọc vách kính X5 (như phối cảnh SH_PC_01.01)
  for (let gy = 6.5; gy <= 18.7; gy += 2.0) {
    const mull = new THREE.Mesh(new THREE.BoxGeometry(0.10, clearH, 0.08), materials.lobbyBlackFrame);
    mull.position.set(x5GlassX, fy + clearH / 2, toWorldZ(gy));
    lobbyGroup.add(mull);
  }

  // Hệ rãnh đèn trần khe đen C2 + đèn downlight LED ấm chạy dọc trần sảnh (SH_MB_05.01 & SH_PC_01.02)
  [27.2, 30.8, 35.4, 39.2].forEach((cgx) => {
    // Rãnh khe đen âm trần
    addBoxGrid(lobbyGroup, cgx - 0.10, 6.8, cgx + 0.10, 18.2, fy + clearH - 0.12, 0.08, materials.lobbyBlackFrame);
    // Các cụm đèn downlight đôi sáng ấm dọc khe
    for (let gy = 8.0; gy <= 17.0; gy += 2.25) {
      addBoxGrid(lobbyGroup, cgx - 0.06, gy - 0.18, cgx + 0.06, gy + 0.18, fy + clearH - 0.14, 0.03, materials.lobbyWarmLed);
    }
  });

  // 1 Đèn PointLight ấm duy nhất trong lòng sảnh (giữ nhẹ GPU nhưng thắp sáng rực rỡ Quầy Lễ Tân & Sofa)
  const lobbyGlow = new THREE.PointLight(0xffe4b5, 3.2, 22, 1.4);
  lobbyGlow.position.set(toWorldX(32.5), fy + 3.4, lobbyCenterZ);
  lobbyGroup.add(lobbyGlow);

  sGroup.add(lobbyGroup);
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
  // Đăng ký va chạm 4 mặt dựng kính bao ngoài cho các tầng nổi T2-T22 (ngăn nhân vật đi xuyên kính ra ngoài)
  registerColliderBox(activeMinX, T.maxX, T.maxZ - 0.25, T.maxZ + 0.15, fl.y, fl.y + h);
  registerColliderBox(activeMinX, T.maxX, activeMinZ - 0.15, activeMinZ + 0.25, fl.y, fl.y + h);
  registerColliderBox(activeMinX - 0.15, activeMinX + 0.25, activeMinZ, T.maxZ, fl.y, fl.y + h);
  registerColliderBox(T.maxX - 0.25, T.maxX + 0.15, activeMinZ, T.maxZ, fl.y, fl.y + h);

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

  // Vertical fins & mullions along front — neo cố định theo hệ lưới gốc T.minX để thẳng tắp 100% từ T2 lên Tum!
  const finGeo = new THREE.BoxGeometry(0.24, h, 0.58);
  const mulGeo = new THREE.BoxGeometry(0.08, glassH, 0.18);
  for (let i = 0; ; i++) {
    const x = T.minX + 0.4 + i * 1.2;
    if (x > frontEnd - 0.2) break;
    if (x < frontStart + 0.2) continue;
    if (i % 2 === 0) {
      const fin = new THREE.Mesh(finGeo, materials.finStone);
      fin.position.set(x, yMid, T.maxZ + 0.18);
      fin.castShadow = true;
      fGroup.add(fin);
    } else {
      const mul = new THREE.Mesh(mulGeo, materials.mullionDark);
      mul.position.set(x, glassY, T.maxZ - 0.02);
      fGroup.add(mul);
    }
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
  for (let i = 0; ; i++) {
    const z = T.minZ + 0.4 + i * 1.2;
    if (z > eastEnd - 0.2) break;
    if (z < eastStart + 0.2) continue;
    if (i % 2 === 0) {
      const fin = new THREE.Mesh(eastFinGeo, materials.finStone);
      fin.position.set(T.maxX + 0.18, yMid, z);
      fin.castShadow = true;
      fGroup.add(fin);
    }
  }

  // --- C. REAR FACADE (Y3, North -Z theo chính xác A-3.02 trục X8-X1) & WEST FACADE (X1/X2, -X) ---
  function addNorthGlassSegment(xStart, xEnd, zPos) {
    if (xEnd - xStart < 0.3) return;
    const segLen = xEnd - xStart;
    const segCx = (xStart + xEnd) / 2;
    const g = new THREE.Mesh(new THREE.BoxGeometry(segLen, glassH, 0.12), materials.glassDay);
    g.position.set(segCx, glassY, zPos + 0.1);
    const s = new THREE.Mesh(new THREE.BoxGeometry(segLen, spandrelH, 0.22), materials.spandrel);
    s.position.set(segCx, fl.y + spandrelH / 2, zPos + 0.08);
    fGroup.add(g, s);
    for (let i = 0; ; i++) {
      const x = T.minX + 0.4 + i * 2.4;
      if (x > xEnd - 0.3) break;
      if (x < xStart + 0.3) continue;
      const fin = new THREE.Mesh(finGeo, materials.finStone);
      fin.position.set(x, yMid, zPos - 0.14);
      fGroup.add(fin);
    }
  }

  // Mặt Bắc (-Z) theo CHÍNH XÁC A-3.02 (Mặt đứng trục X8-X1) & A-6.37 / A-6.38 KEY PLAN 1-2:
  const xX3 = toWorldX(25.0);       // -9.6 (trục X3)
  const xLobbyW = T.rearCoreMinX;   // -3.4 (điểm 14-15: mép Tây sảnh thang, hết cánh Tây 23.55m của T2-T12)
  const xX4 = toWorldX(34.4);       // -0.2 (trục X4: mép Đông sảnh thang)
  const xEastWing = T.rearCoreMaxX; // +10.6 (điểm 12-13: hết khoang WC3/ban công, bắt đầu cánh Đông 17.65m)
  const coreZ = T.upperMinZ;        // -12.4 (trục Y3: mặt ngoài lõi thang & WC3)
  const isHotel = fl.id === 'T21' || fl.id === 'T22';

  // 1. Cánh Đông (xEastWing -> T.maxX): Vách kính hộp Low-E (1) + lam đứng (7)
  addNorthGlassSegment(xEastWing, T.maxX, activeMinZ);

  // 2. Cánh Tây & Khoang lưng lõi thang (activeMinX -> xLobbyW):
  if (!isUpper) {
    // T2-T12 (KEY PLAN 1): Cánh Tây liên tục dài 23.55m (X1 -> điểm 15) tại minZ (-15.0) + 2 hồi kính sâu 2.6m (15-14 & 12-13)
    addNorthGlassSegment(activeMinX, xLobbyW, activeMinZ);
    [xLobbyW, xEastWing].forEach((sideX) => {
      const retD = coreZ - activeMinZ; // 2.6m
      const retCz = (activeMinZ + coreZ) / 2;
      const rg = new THREE.Mesh(new THREE.BoxGeometry(0.12, glassH, retD), materials.glassDay);
      rg.position.set(sideX, glassY, retCz);
      const rs = new THREE.Mesh(new THREE.BoxGeometry(0.22, spandrelH, retD), materials.spandrel);
      rs.position.set(sideX, fl.y + spandrelH / 2, retCz);
      fGroup.add(rg, rs);
    });
  } else {
    // T13-Tum (KEY PLAN 2 & A-3.02): Cánh Tây (X2 -> X3, 9.75m) là vách kính; khoang lưng lõi thang (X3 -> xLobbyW, 6.2m) là MẢNG TƯỜNG SƠN NGOẠI THẤT ĐẶC LỚN (6)!
    addNorthGlassSegment(activeMinX, xX3, coreZ);
    const solidCoreW = xLobbyW - xX3;
    const solidWall = new THREE.Mesh(new THREE.BoxGeometry(solidCoreW, h - 0.04, 0.24), materials.finStone);
    solidWall.position.set((xX3 + xLobbyW) / 2, yMid, coreZ + 0.12);
    const solidBand = new THREE.Mesh(new THREE.BoxGeometry(solidCoreW + 0.04, 0.14, 0.28), materials.spandrel);
    solidBand.position.set((xX3 + xLobbyW) / 2, fl.y + 0.07, coreZ + 0.10);
    fGroup.add(solidWall, solidBand);
  }

  // 3. Cột cửa sổ 3 ô lấy sáng Sảnh thang máy (xLobbyW -> xX4, rộng 3.2m, tại coreZ = trục Y3) xuyên suốt từ T2 đến Tum (A-3.02)
  const lobbyW = xX4 - xLobbyW;
  const lobbyCx = (xLobbyW + xX4) / 2;
  const lobbyDarkBand = new THREE.Mesh(new THREE.BoxGeometry(lobbyW, h * 0.34, 0.24), materials.spandrel);
  lobbyDarkBand.position.set(lobbyCx, fl.y + h * 0.17, coreZ + 0.11);
  const lobbyWin = new THREE.Mesh(new THREE.BoxGeometry(lobbyW - 0.24, h * 0.58, 0.14), materials.glassDay);
  lobbyWin.position.set(lobbyCx, fl.y + h * 0.64, coreZ + 0.12);
  // 2 đố đứng chia đúng 3 ô cửa sổ sảnh thang như trên A-3.02
  [-lobbyW / 6, lobbyW / 6].forEach((ox) => {
    const dm = new THREE.Mesh(new THREE.BoxGeometry(0.08, h * 0.60, 0.18), materials.mullionDark);
    dm.position.set(lobbyCx + ox, fl.y + h * 0.64, coreZ + 0.11);
    fGroup.add(dm);
  });
  fGroup.add(lobbyDarkBand, lobbyWin);

  // 4. Khoang WC3 + Ban công kỹ thuật (xX4 -> xEastWing, rộng 10.8m, tại coreZ = trục Y3):
  if (isHotel) {
    // ĐÚNG A-3.02: Riêng Tầng 21-22 (Khối khách sạn KS18-KS20) chuyển thành VÁCH KÍNH HỘP + LAM ĐỨNG!
    addNorthGlassSegment(xX4, xEastWing, coreZ);
  } else {
    // T2-T20 & Tum: Mảng tường sơn ngoại thất đặc sáng (6) xen 2 cột cửa sổ WC đứng + dải ban công kỹ thuật lan can kính (5) sát xEastWing
    const bayW = xEastWing - xX4;
    const bayWall = new THREE.Mesh(new THREE.BoxGeometry(bayW, h - 0.04, 0.24), materials.finStone);
    bayWall.position.set((xX4 + xEastWing) / 2, yMid, coreZ + 0.12);
    fGroup.add(bayWall);

    // 2 cột cửa sổ dọc khu WC3 (chia đều trong phần tường đặc, có ô spandrel tối giữa các tầng đúng A-3.02)
    [xX4 + bayW * 0.34, xX4 + bayW * 0.60].forEach((wx) => {
      const wcWin = new THREE.Mesh(new THREE.BoxGeometry(1.45, h * 0.56, 0.28), materials.glassDay);
      wcWin.position.set(wx, fl.y + h * 0.60, coreZ + 0.11);
      const wcSpan = new THREE.Mesh(new THREE.BoxGeometry(1.45, h * 0.30, 0.27), materials.spandrel);
      wcSpan.position.set(wx, fl.y + h * 0.15, coreZ + 0.11);
      fGroup.add(wcWin, wcSpan);
    });

    // Dải ô ban công kỹ thuật + lan can kính cường lực (5) sát mép Đông (xEastWing - 1.1m) chạy dọc T2-T20
    const balX = xEastWing - 1.15;
    const balGlass = new THREE.Mesh(new THREE.BoxGeometry(2.0, h * 0.62, 0.28), materials.glassDay);
    balGlass.position.set(balX, fl.y + h * 0.58, coreZ + 0.12);
    const balRail = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.08, 0.08), materials.glassRail);
    balRail.position.set(balX, fl.y + 0.64, coreZ - 0.06);
    fGroup.add(balGlass, balRail);
  }

  // Mặt Tây (-X): đặt tại -28.2 (T2-T12) hoặc giật lùi 8.4m vào -19.8 (T13-T22)
  const westCz = (activeMinZ + T.maxZ) / 2;
  const westGlass = new THREE.Mesh(new THREE.BoxGeometry(0.12, glassH, activeDepth), materials.glassDay);
  westGlass.position.set(activeMinX + 0.1, glassY, westCz);
  const westSpandrel = new THREE.Mesh(new THREE.BoxGeometry(0.22, spandrelH, activeDepth), materials.spandrel);
  westSpandrel.position.set(activeMinX + 0.08, fl.y + spandrelH / 2, westCz);
  fGroup.add(westGlass, westSpandrel);

  for (let i = 0; ; i++) {
    const z = T.minZ + 0.4 + i * 2.4;
    if (z > T.maxZ - 0.3) break;
    if (z < activeMinZ + 0.3) continue;
    const fin = new THREE.Mesh(eastFinGeo, materials.finStone);
    fin.position.set(activeMinX - 0.14, yMid, z);
    fGroup.add(fin);
  }

  // --- D. ICONIC 45° SAWTOOTH / ZIGZAG GLASS CORNER (VK3) ---
  buildZigzagCornerFloor(fGroup, fl.y, h, floorIdx);
}

function buildZigzagCornerFloor(fGroup, yBottom, h, floorIdx) {
  // Vách kính góc Đông Nam VK3 chính xác theo A-6.37 (KEY PLAN 1 & Mặt cắt 2-2) & A-2B.09:
  // Đúng 4 bậc răng cưa lõm vuông góc 90°, mỗi cạnh dài 2.50m (chia 2 tấm kính 1.3m + 1.2m, spandrel cao 0.60m)
  const steps = T.zigzagSteps || 4;
  const step = T.chamfer / steps; // 2.50m
  const spandrelH = 0.60;
  const glassH = Math.max(0.4, h - spandrelH);
  const glassY = yBottom + spandrelH + glassH / 2;
  const yMid = yBottom + h / 2;

  const glassGeo = new THREE.BoxGeometry(step, glassH, 0.12);
  const spandrelGeo = new THREE.BoxGeometry(step, spandrelH, 0.22);
  const cornerPostGeo = new THREE.BoxGeometry(0.18, h, 0.18);
  const midMulGeo = new THREE.BoxGeometry(0.08, glassH, 0.16);
  const finGeoNS = new THREE.BoxGeometry(0.22, h, 0.48);
  const finGeoEW = new THREE.BoxGeometry(0.48, h, 0.22);

  // Bắt đầu từ điểm 2 = (T.maxX - 10.0, T.maxZ) đi theo 4 bậc lên điểm 10 = (T.maxX, T.maxZ - 10.0)
  let cx = T.maxX - T.chamfer;
  let cz = T.maxZ;

  // Trụ góc tại điểm 2
  const pStart = new THREE.Mesh(cornerPostGeo, materials.mullionDark);
  pStart.position.set(cx, yMid, cz);
  fGroup.add(pStart);

  for (let i = 0; i < steps; i++) {
    // Cạnh 1 (2->3, 4->5, 6->7, 8->9): chạy lên Bắc (-Z) dài 2.50m, mặt kính quay sang Đông (+X)
    const eastMidZ = cz - step / 2;
    const gE = new THREE.Mesh(glassGeo, materials.glassZigzag);
    gE.rotation.y = Math.PI / 2;
    gE.position.set(cx, glassY, eastMidZ);
    const sE = new THREE.Mesh(spandrelGeo, materials.spandrel);
    sE.rotation.y = Math.PI / 2;
    sE.position.set(cx, yBottom + spandrelH / 2, eastMidZ);
    // Đố chia kính 1300mm + 1200mm (A-6.37)
    const mE = new THREE.Mesh(midMulGeo, materials.mullionDark);
    mE.rotation.y = Math.PI / 2;
    mE.position.set(cx + 0.04, glassY, cz - 1.3);
    const fE = new THREE.Mesh(finGeoEW, materials.finStone);
    fE.position.set(cx + 0.14, yMid, cz - 1.3);
    fGroup.add(gE, sE, mE, fE);

    cz -= step; // Đỉnh góc trong (điểm 3, 5, 7, 9)
    const pIn = new THREE.Mesh(cornerPostGeo, materials.mullionDark);
    pIn.position.set(cx, yMid, cz);
    fGroup.add(pIn);

    // Cạnh 2 (3->4, 5->6, 7->8, 9->10): chạy sang Đông (+X) dài 2.50m, mặt kính quay sang Nam (+Z)
    const southMidX = cx + step / 2;
    const gS = new THREE.Mesh(glassGeo, materials.glassZigzag);
    gS.position.set(southMidX, glassY, cz);
    const sS = new THREE.Mesh(spandrelGeo, materials.spandrel);
    sS.position.set(southMidX, yBottom + spandrelH / 2, cz);
    // Đố chia kính 1200mm + 1300mm (A-6.37)
    const mS = new THREE.Mesh(midMulGeo, materials.mullionDark);
    mS.position.set(cx + 1.2, glassY, cz + 0.04);
    const fS = new THREE.Mesh(finGeoNS, materials.finStone);
    fS.position.set(cx + 1.2, yMid, cz + 0.14);
    fGroup.add(gS, sS, mS, fS);

    cx += step; // Đỉnh góc ngoài (điểm 4, 6, 8, 10)
    const pOut = new THREE.Mesh(cornerPostGeo, materials.mullionDark);
    pOut.position.set(cx, yMid, cz);
    fGroup.add(pOut);
  }
}

function buildRoofAndTum(sGroup, fGroup, fl) {
  // Tầng Tum (+84.7m -> +89.2m, cao 4.5m) & Mái kỹ thuật (+89.2m -> +90.5m, cao 1.3m) theo chính xác A-3.01..A-3.04 & A-4.02
  const roofY = fl.y + fl.height; // +89.2m

  // 1. Vành kiến trúc Tầng Tum chạy theo đúng biên khối trên T13-T22 (X2-X8 x Y1-Y3) lên tới +89.2m (khớp A-3.01..A-3.04)
  buildStandardFloorFacade(fGroup, fl, FLOORS.length - 1, true);

  // Sàn mái chính tại +89.2m
  const mainRoofSlab = extrudeHorizontalSlab(createFloorFootprintShape(true, 0, false), 0.35, roofY - 0.35, materials.concreteSlab);
  sGroup.add(mainRoofSlab);

  // 2. Khối mái kỹ thuật lõi thang (KTTM) nhô thêm 1.3m (+89.2m -> +90.5m) ở khoang X3-X6 x Y2-Y3 (theo A-3.02, A-3.04 & A-4.02)
  const kttmMinX = toWorldX(25.0); // X3
  const kttmMaxX = toWorldX(47.2); // X6
  const kttmMinZ = toWorldZ(30.9); // Y3
  const kttmMaxZ = toWorldZ(18.9); // Y2
  const kttmW = kttmMaxX - kttmMinX;
  const kttmD = kttmMaxZ - kttmMinZ;
  const kttmH = 1.3;
  const kttmBox = new THREE.Mesh(new THREE.BoxGeometry(kttmW, kttmH, kttmD), materials.finStone);
  kttmBox.position.set((kttmMinX + kttmMaxX) / 2, roofY + kttmH / 2, (kttmMinZ + kttmMaxZ) / 2);
  kttmBox.castShadow = true;
  fGroup.add(kttmBox);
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
// 10. BUILD SITE, RAMP PORTAL, STREETS (NGỤY NHƯ KON TUM & LÊ VĂN THIÊM) & INFRASTRUCTURE
// ============================================================================
let groundCoverMesh = null;

function buildSiteAndStreets() {
  const groundY = PROJECT_INFO.sidewalkElevation; // -0.45m
  const R = DIMENSIONS.ramp;
  const rampCx = (R.minX + R.maxX) / 2;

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

  // Removable ground/paving cover above basement footprint WITH cutout over NORTH DD1 car ramp entrance (X2-X3, Y3..Y3+2.73m)!
  const coverShape = new THREE.Shape();
  coverShape.moveTo(B.minX - 0.4, -(B.minZ - 0.4));
  coverShape.lineTo(B.maxX + 0.4, -(B.minZ - 0.4));
  coverShape.lineTo(B.maxX + 0.4, -(B.maxZ + 0.4));
  coverShape.lineTo(B.minX - 0.4, -(B.maxZ + 0.4));
  coverShape.closePath();

  const portalNorthZ = R.entryStartZ;      // -15.13 (đỉnh dốc ngoài trời phía Bắc)
  const portalSouthZ = R.innerStartZ;      // -12.40 (trục Y3, chui vào gầm sàn nâng +1.55m Tầng 1)
  const rampCutout = new THREE.Path();
  rampCutout.moveTo(R.minX, -portalSouthZ);
  rampCutout.lineTo(R.maxX, -portalSouthZ);
  rampCutout.lineTo(R.maxX, -portalNorthZ);
  rampCutout.lineTo(R.minX, -portalNorthZ);
  rampCutout.closePath();
  coverShape.holes.push(rampCutout);

  const coverMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.86 });
  groundCoverMesh = extrudeHorizontalSlab(coverShape, 0.25, groundY - 0.24, coverMat);
  groundCoverMesh.castShadow = false;
  siteGroup.add(groundCoverMesh);

  // --- A. MIỆNG ĐƯỜNG DỐC DD1 MẶT BẮC (TRỤC X2-X3) & ĐƯỜNG NỘI BỘ VÒNG QUANH TÂY - BẮC (A-2B.05 / KC-3.04) ---
  const rampPortalGroup = new THREE.Group();
  rampPortalGroup.name = 'Ramp_Entrance_Portal';
  siteGroup.add(rampPortalGroup);

  const portalLenZ = portalSouthZ - portalNorthZ; // ~2.73m ngoài trời từ đỉnh dốc tới trục Y3
  const portalMidZ = (portalNorthZ + portalSouthZ) / 2;

  // Tường chắn bê tông D1p-17 hai bên miệng dốc phía Bắc (dọc trục X2 & X3)
  const pH = 1.05;
  const pT = 0.26;
  const wallWest = new THREE.Mesh(new THREE.BoxGeometry(pT, pH, portalLenZ + 1.2), materials.finStone);
  wallWest.position.set(R.minX - pT / 2, groundY + pH / 2, portalMidZ + 0.4);
  const wallEast = new THREE.Mesh(new THREE.BoxGeometry(pT, pH, portalLenZ + 1.2), materials.finStone);
  wallEast.position.set(R.maxX + pT / 2, groundY + pH / 2, portalMidZ + 0.4);
  [wallWest, wallEast].forEach((w) => {
    w.castShadow = true;
    w.receiveShadow = true;
    rampPortalGroup.add(w);
  });

  // Nắp chụp kim loại tối màu trên đầu tường chắn 2 bên
  const capW = new THREE.Mesh(new THREE.BoxGeometry(pT + 0.08, 0.07, portalLenZ + 1.28), materials.mullionDark);
  capW.position.set(R.minX - pT / 2, groundY + pH + 0.035, portalMidZ + 0.4);
  const capE = new THREE.Mesh(new THREE.BoxGeometry(pT + 0.08, 0.07, portalLenZ + 1.28), materials.mullionDark);
  capE.position.set(R.maxX + pT / 2, groundY + pH + 0.035, portalMidZ + 0.4);
  rampPortalGroup.add(capW, capE);

  // Rãnh thu nước ngang đầu dốc CT-2 (tại Y3 + 2.73m)
  const drainGrate = new THREE.Mesh(new THREE.BoxGeometry(R.width, 0.05, 0.42), materials.mullionDark);
  drainGrate.position.set(rampCx, groundY + 0.01, portalNorthZ);
  rampPortalGroup.add(drainGrate);

  // Thanh giới hạn chiều cao 2.2m (Clearance Bar vàng-đen) đặt ngang đầu dốc phía Bắc trước khi chui gầm sàn +1.55m
  const gantryZ = portalNorthZ - 0.35;
  const gantryH = 2.75;
  const gColL = new THREE.Mesh(new THREE.BoxGeometry(0.18, gantryH, 0.18), materials.canopyMetal);
  gColL.position.set(R.minX - 0.12, groundY + gantryH / 2, gantryZ);
  const gColR = new THREE.Mesh(new THREE.BoxGeometry(0.18, gantryH, 0.18), materials.canopyMetal);
  gColR.position.set(R.maxX + 0.12, groundY + gantryH / 2, gantryZ);
  const gTop = new THREE.Mesh(new THREE.BoxGeometry(R.width + 0.5, 0.32, 0.2), materials.canopyMetal);
  gTop.position.set(rampCx, groundY + gantryH, gantryZ);
  rampPortalGroup.add(gColL, gColR, gTop);

  const yellowBarMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const blackBarMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 });
  for (let i = 0; i < 12; i++) {
    const segW = (R.width - 0.4) / 12;
    const seg = new THREE.Mesh(
      new THREE.BoxGeometry(segW, 0.18, 0.08),
      i % 2 === 0 ? yellowBarMat : blackBarMat
    );
    seg.position.set(R.minX + 0.2 + segW * (i + 0.5), groundY + 2.28, gantryZ);
    rampPortalGroup.add(seg);
  }

  // Đường xe cơ giới nội bộ phẳng trên nắp hầm: chạy dọc cạnh Tây (X0-X1, rộng 6.4m) từ Lê Văn Thiêm lên mặt Bắc (Y3-Y5) vào cửa hầm DD1!
  const internalRoadMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88 });
  const westRoadX = (B.minX + T.minX) / 2; // Giữa X0 và cạnh Tây khối tháp (~ -31.4)
  const westRoadW = 5.6;
  const westRoadLen = (B.maxZ + 2.0) - (B.minZ + 1.5);
  const westRoad = new THREE.Mesh(new THREE.BoxGeometry(westRoadW, 0.05, westRoadLen), internalRoadMat);
  westRoad.position.set(westRoadX, groundY + 0.025, (B.maxZ + 2.0 + B.minZ + 1.5) / 2);
  westRoad.receiveShadow = true;

  // Đường nội bộ phía Bắc (Y3-Y5) chạy dọc sau nhà nối vào cửa hầm DD1 (X2-X3) và sân PCCC phía Đông
  const northRoadZ = (B.minZ + portalNorthZ) / 2; // ~ -20.3
  const northRoadD = 7.4;
  const northRoadW = B.width - 4.0;
  const northRoad = new THREE.Mesh(new THREE.BoxGeometry(northRoadW, 0.05, northRoadD), internalRoadMat);
  northRoad.position.set((B.minX + B.maxX) / 2, groundY + 0.025, northRoadZ);
  northRoad.receiveShadow = true;

  // Đoạn dẫn từ đường nội bộ phía Bắc rẽ thẳng vào miệng dốc DD1 (X2-X3)
  const apronD = 3.2;
  const apron = new THREE.Mesh(new THREE.BoxGeometry(R.width, 0.055, apronD), materials.rampAsphalt);
  apron.position.set(rampCx, groundY + 0.03, portalNorthZ - apronD / 2);
  apron.receiveShadow = true;
  const apronLine = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, apronD - 0.5), yellowBarMat);
  apronLine.position.set(rampCx, groundY + 0.06, portalNorthZ - apronD / 2);
  rampPortalGroup.add(westRoad, northRoad, apron, apronLine);

  // --- B. HẠ TẦNG ĐƯỜNG PHỐ NGÃ TƯ LÊ VĂN THIÊM & NGỤY NHƯ KON TUM ---
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.92 });
  const roadSouthZ = B.maxZ + 11; // 29.5m (width 18m -> edges 20.5 .. 38.5)
  const roadEastX = B.maxX + 12;  // 45.3m (width 20m -> edges 35.3 .. 55.3)

  const roadSouth = new THREE.Mesh(new THREE.BoxGeometry(360, 0.08, 18), roadMat);
  roadSouth.position.set(0, groundY - 0.04, roadSouthZ);
  roadSouth.receiveShadow = true;
  siteGroup.add(roadSouth);

  const roadEast = new THREE.Mesh(new THREE.BoxGeometry(20, 0.08, 360), roadMat);
  roadEast.position.set(roadEastX, groundY - 0.04, 0);
  roadEast.receiveShadow = true;
  siteGroup.add(roadEast);

  // Vỉa hè lát đá có bó vỉa dọc 2 bên đường đối diện và quanh công trình
  const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.7 });
  const swSouthFar = new THREE.Mesh(new THREE.BoxGeometry(360, 0.16, 4.5), sidewalkMat);
  swSouthFar.position.set(0, groundY + 0.02, roadSouthZ + 11.25);
  const swEastFar = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.16, 360), sidewalkMat);
  swEastFar.position.set(roadEastX + 12.25, groundY + 0.02, 0);
  siteGroup.add(swSouthFar, swEastFar);

  // Bó vỉa đá granite dọc mép đường phía tòa nhà (bỏ trống đoạn lối vào ram dốc & sảnh)
  const curbSouthRight = new THREE.Mesh(new THREE.BoxGeometry(62, 0.16, 0.35), curbMat);
  curbSouthRight.position.set(4, groundY + 0.04, roadSouthZ - 9.0);
  const curbEast = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.16, 46), curbMat);
  curbEast.position.set(roadEastX - 10.0, groundY + 0.04, -2.5);
  siteGroup.add(curbSouthRight, curbEast);

  // Sảnh đón trả khách (Drop-off bay) lát đá ấm trước mái sảnh Canopy mặt Lê Văn Thiêm
  const dropOffMat = new THREE.MeshStandardMaterial({ color: 0xb8b2a6, roughness: 0.78 });
  const dropOffBay = new THREE.Mesh(new THREE.BoxGeometry(34, 0.06, 5.2), dropOffMat);
  dropOffBay.position.set(-2, groundY + 0.03, 17.5);
  dropOffBay.receiveShadow = true;
  siteGroup.add(dropOffBay);

  // Hàng trụ Bollard ngăn cách vỉa hè & sảnh đón khách
  const bollardGeo = new THREE.CylinderGeometry(0.08, 0.09, 0.72, 8);
  for (let x = -18; x <= 14; x += 2.6) {
    const bol = new THREE.Mesh(bollardGeo, materials.mullionDark);
    bol.position.set(x, groundY + 0.36, 15.0);
    siteGroup.add(bol);
  }

  // Dashed road lane markings
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
  for (let x = -140; x <= 140; x += 10) {
    if (x > roadEastX - 16 && x < roadEastX + 16) continue;
    const dash = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.02, 0.25), dashMat);
    dash.position.set(x, groundY + 0.02, roadSouthZ);
    siteGroup.add(dash);
  }
  for (let z = -140; z <= 140; z += 10) {
    if (z > roadSouthZ - 15 && z < roadSouthZ + 15) continue;
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.02, 4.5), dashMat);
    dash.position.set(roadEastX, groundY + 0.02, z);
    siteGroup.add(dash);
  }

  // Vạch qua đường cho người đi bộ (Zebra Crosswalks) tại 4 nhánh ngã tư + vạch dừng xe
  for (let i = -7; i <= 7; i += 2) {
    // 2 nhánh Tây & Đông trên đường Lê Văn Thiêm
    const cwW = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.025, 0.9), dashMat);
    cwW.position.set(roadEastX - 12.8, groundY + 0.02, roadSouthZ + i);
    const cwE = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.025, 0.9), dashMat);
    cwE.position.set(roadEastX + 12.8, groundY + 0.02, roadSouthZ + i);
    siteGroup.add(cwW, cwE);
  }
  for (let i = -8; i <= 8; i += 2) {
    // 2 nhánh Bắc & Nam trên đường Ngụy Như Kon Tum
    const cwN = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.025, 3.4), dashMat);
    cwN.position.set(roadEastX + i, groundY + 0.02, roadSouthZ - 11.8);
    const cwS = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.025, 3.4), dashMat);
    cwS.position.set(roadEastX + i, groundY + 0.02, roadSouthZ + 11.8);
    siteGroup.add(cwN, cwS);
  }

  // 4 Trụ đèn tín hiệu giao thông tại ngã tư
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.7 });
  const redLed = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const greenLed = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  const tlCorners = [
    [roadEastX - 10.6, roadSouthZ - 9.6, 0, true],
    [roadEastX + 10.6, roadSouthZ + 9.6, Math.PI, true],
    [roadEastX + 10.6, roadSouthZ - 9.6, -Math.PI / 2, false],
    [roadEastX - 10.6, roadSouthZ + 9.6, Math.PI / 2, false],
  ];
  tlCorners.forEach(([tx, tz, rotY, isGreen]) => {
    const tl = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 6.2, 8), poleMat);
    post.position.y = 3.1;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 4.2, 8), poleMat);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(2.1, 6.0, 0);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.05, 0.32), blackBarMat);
    box.position.set(3.2, 5.7, 0);
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), isGreen ? greenLed : redLed);
    light.position.set(3.2, isGreen ? 5.42 : 5.95, 0.16);
    tl.add(post, arm, box, light);
    tl.position.set(tx, groundY, tz);
    tl.rotation.y = rotY;
    siteGroup.add(tl);
  });

  // Cột đèn chiếu sáng đường phố (Street Lamps) dọc 2 tuyến đường
  function addStreetLamp(lx, lz, rotY) {
    const lamp = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 7.6, 8), poleMat);
    post.position.y = 3.8;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 0.1), poleMat);
    arm.position.set(0.85, 7.55, 0);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.12, 0.28), materials.streetLampGlow);
    head.position.set(1.65, 7.46, 0);
    lamp.add(post, arm, head);
    lamp.position.set(lx, groundY, lz);
    lamp.rotation.y = rotY;
    siteGroup.add(lamp);
  }
  [-44, -22, 0, 22].forEach((x) => {
    addStreetLamp(x, roadSouthZ - 9.4, -Math.PI / 2);
    addStreetLamp(x + 8, roadSouthZ + 9.4, Math.PI / 2);
  });
  [-32, -12, 8, 52].forEach((z) => {
    addStreetLamp(roadEastX - 10.4, z, 0);
    addStreetLamp(roadEastX + 10.4, z + 6, Math.PI);
  });

  // --- C. CẢNH QUAN BỒN HOA, THẢM CỎ & CÂY XANH ĐÔ THỊ ---
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x3f7d4c, roughness: 0.92 });
  const planterSpecs = [
    [-23.5, 16.2, 6.8, 2.2],
    [22.5, 16.2, 10.5, 2.2],
    [31.8, -8.5, 2.6, 16.0],
    [-4.0, -18.5, 36.0, 5.2],
  ];
  planterSpecs.forEach(([px, pz, pw, pd]) => {
    const border = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.4, 0.42, pd + 0.4), curbMat);
    border.position.set(px, groundY + 0.21, pz);
    const grass = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.46, pd), grassMat);
    grass.position.set(px, groundY + 0.23, pz);
    siteGroup.add(border, grass);
  });

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f6f4e, roughness: 0.8 });
  const leafLightMat = new THREE.MeshStandardMaterial({ color: 0x3d8b5f, roughness: 0.82 });
  const treeCoords = [
    [-25, 19.6], [-15, 19.6], [15, 19.6], [26, 19.6],
    [34.2, 11], [34.2, -1], [34.2, -13], [34.2, -23],
    [-20, -18.5], [-6, -18.5], [8, -18.5], [22, -18.5],
    [-22, roadSouthZ + 11.2], [6, roadSouthZ + 11.2], [28, roadSouthZ + 11.2],
    [roadEastX + 12.2, -18], [roadEastX + 12.2, 4], [roadEastX + 12.2, 46],
  ];
  treeCoords.forEach(([tx, tz], i) => {
    const tree = new THREE.Group();
    const pit = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 1.5), curbMat);
    pit.position.y = 0.06;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 2.9, 7), trunkMat);
    trunk.position.y = 1.45;
    const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.9, 1), i % 2 === 0 ? leafMat : leafLightMat);
    crown1.position.y = 3.8;
    crown1.castShadow = true;
    const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.3, 1), leafLightMat);
    crown2.position.set(0.5, 4.7, -0.3);
    tree.add(pit, trunk, crown1, crown2);
    tree.position.set(tx, groundY, tz);
    siteGroup.add(tree);
  });

  // --- D. XE Ô TÔ MÔ PHỎNG TỶ LỆ (TRÊN ĐƯỜNG PHỐ & ĐANG CHẠY TRÊN RAM DỐC) ---
  function addStylizedCar(cx, cy, cz, rotY, slopePitch, bodyColor) {
    const pMat = new THREE.MeshPhysicalMaterial({ color: bodyColor, roughness: 0.22, metalness: 0.45, clearcoat: 1.0, clearcoatRoughness: 0.12 });
    const car = createRealisticCarMesh(pMat);
    car.position.set(cx, cy, cz);
    car.rotation.order = 'YXZ';
    car.rotation.y = rotY;
    car.rotation.x = slopePitch;
    siteGroup.add(car);
  }

  // 2 xe đang di chuyển trên ram dốc DD1 (trục X2-X3, đi từ Bắc -Z xuống Nam +Z vào gầm sàn +1.55m)
  const entryLen = R.entryStraightEndZ - R.entryStartZ;
  const entrySlope = Math.atan2(PROJECT_INFO.sidewalkElevation - R.entryTurnY, entryLen);
  const carDownZ = R.entryStartZ + 3.2; // gần miệng hầm phía Bắc
  const carDownY = PROJECT_INFO.sidewalkElevation - (3.2 / entryLen) * (PROJECT_INFO.sidewalkElevation - R.entryTurnY);
  const carUpZ = R.entryStartZ + 1.5;
  const carUpY = PROJECT_INFO.sidewalkElevation - (1.5 / entryLen) * (PROJECT_INFO.sidewalkElevation - R.entryTurnY);
  addStylizedCar(rampCx - R.width * 0.24, carDownY + 0.05, carDownZ, 0, entrySlope, 0xe2e8f0);          // Xe trắng (làn Tây X2) đang xuống hầm (+Z)
  addStylizedCar(rampCx + R.width * 0.24, carUpY + 0.05, carUpZ, Math.PI, -entrySlope, 0x38bdf8);       // Xe xanh (làn Đông X3) đang lên từ hầm (-Z)

  // Xe lưu thông trên đường Lê Văn Thiêm, Ngụy Như Kon Tum & sảnh Drop-off
  addStylizedCar(-4, groundY + 0.05, 17.5, Math.PI / 2, 0, 0x1e293b);      // Xe đón khách ở Drop-off
  addStylizedCar(-26, groundY + 0.02, roadSouthZ - 4.2, -Math.PI / 2, 0, 0xf8fafc);
  addStylizedCar(14, groundY + 0.02, roadSouthZ + 4.2, Math.PI / 2, 0, 0x64748b);
  addStylizedCar(roadEastX - 4.5, groundY + 0.02, -16, 0, 0, 0x94a3b8);
  addStylizedCar(roadEastX + 4.5, groundY + 0.02, 4, Math.PI, 0, 0x334155);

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
    [82, 30, -18, 28, 60, 34],
    [80, 18, 56, 32, 36, 26],
    [-18, 14, 60, 44, 28, 22],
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
    materials.rampLed.emissiveIntensity = 0.55;
    materials.streetLampGlow.emissiveIntensity = 0.15;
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
    materials.rampLed.emissiveIntensity = 2.1;
    materials.streetLampGlow.emissiveIntensity = 2.8;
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
  const isFullOuterView = clamped === FLOORS.length && showFacade && !document.getElementById('toggle-basement-cutaway').checked;
  basementGroup.visible = !isFullOuterView;

  for (let i = 0; i < FLOORS.length; i++) {
    const visible = i < clamped;
    if (floorStructureGroups[i]) {
      // Tối ưu GPU mạnh: khi đang xem Toàn bộ công trình có vỏ kính ngoài, ẩn kết cấu nội thất các tầng giữa bị che kín -> 60fps mượt mà!
      const hiddenByOuterShell = isFullOuterView && i >= 4 && i < FLOORS.length - 1 && FLOORS[i].id !== 'T1' && FLOORS[i].id !== 'T12';
      floorStructureGroups[i].visible = visible && !hiddenByOuterShell;

      // Chỉ hiện biển chỉ dẫn phòng của ĐÚNG TẦNG HẦM ĐANG XEM (clamped <= 4 && i === clamped - 1); ẩn sạch khi xem tầng khác!
      const showLabelsOnThisFloor = clamped <= 4 && i === clamped - 1;
      floorStructureGroups[i].traverse((obj) => {
        if (obj.userData && obj.userData.isFloorLabel) {
          obj.visible = showLabelsOnThisFloor;
        }
      });
    }
    if (floorMepGroups[i]) {
      floorMepGroups[i].visible = visible && showMep;
    }
    if (floorFacadeGroups[i]) {
      floorFacadeGroups[i].visible = visible && showFacade;
      const band = floorFacadeGroups[i].getObjectByName('InteriorBand');
      if (band) band.visible = !(clamped < FLOORS.length && i === clamped - 1);
    }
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

  // Khi cắt ở bất kỳ tầng hầm nào (B4..B1): tự động mở nắp hầm & ẩn cây xanh, đường phố, hạ tầng và mái Canopy cho cực dễ nhìn!
  const inBasementSlice = clamped <= 4;
  if (inBasementSlice) {
    setBasementCutaway(true);
  } else {
    syncEnvironmentForBasementView(document.getElementById('toggle-basement-cutaway').checked, false);
  }
  renderer.shadowMap.needsUpdate = true;
}

function syncEnvironmentForBasementView(cutawayEnabled, forceHideSite = false) {
  const hideEnv = forceHideSite || cutawayEnabled;
  const siteToggle = document.getElementById('toggle-site');
  const canopyToggle = document.getElementById('toggle-canopy');
  siteGroup.visible = hideEnv ? false : (siteToggle ? siteToggle.checked : true);
  canopyGroup.visible = hideEnv ? false : (canopyToggle ? canopyToggle.checked : true);
}

function setBasementCutaway(enabled) {
  if (groundCoverMesh) {
    groundCoverMesh.visible = !enabled;
  }
  document.getElementById('toggle-basement-cutaway').checked = enabled;
  const sliderVal = parseInt(document.getElementById('floor-slider').value, 10);
  syncEnvironmentForBasementView(enabled, sliderVal <= 4);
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
  showFacade = !preset.hideFacade;
  const fToggle = document.getElementById('toggle-facade');
  if (fToggle) fToggle.checked = showFacade;
  if (preset.hideFacade) {
    showMep = true;
    const mToggle = document.getElementById('toggle-mep');
    if (mToggle) mToggle.checked = true;
  }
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

  // Nút lật nhanh từng tầng (- / +) giúp xem từng mặt bằng cực dễ trên điện thoại & máy tính
  const stepDownBtn = document.getElementById('step-down-btn');
  const stepUpBtn = document.getElementById('step-up-btn');
  if (stepDownBtn) {
    stepDownBtn.addEventListener('click', () => {
      const next = Math.max(1, parseInt(slider.value, 10) - 1);
      slider.value = next;
      applyFloorSlice(next);
    });
  }
  if (stepUpBtn) {
    stepUpBtn.addEventListener('click', () => {
      const next = Math.min(FLOORS.length, parseInt(slider.value, 10) + 1);
      slider.value = next;
      applyFloorSlice(next);
    });
  }

  // Layer toggles
  document.getElementById('toggle-facade').addEventListener('change', (e) => {
    showFacade = e.target.checked;
    applyFloorSlice(parseInt(slider.value, 10));
  });

  const mepToggle = document.getElementById('toggle-mep');
  if (mepToggle) {
    mepToggle.addEventListener('change', (e) => {
      showMep = e.target.checked;
      applyFloorSlice(parseInt(slider.value, 10));
    });
  }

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
  // Chạm / nhấn vào vùng màn hình 3D -> tự động tắt gọn bảng điều khiển
  renderer.domElement.addEventListener('pointerdown', () => {
    if (!panel.classList.contains('collapsed')) {
      panel.classList.add('collapsed');
      openFab.classList.add('visible');
    }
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

  // Quick "Nhân vật hoạt hình đi bộ" button in Camera Presets grid
  const quickWalkBtn = document.getElementById('quick-walk-btn');
  if (quickWalkBtn) {
    quickWalkBtn.addEventListener('click', () => {
      setCameraMode('walk');
      teleportWalker('street');
      // Thu gọn bảng điều khiển để màn hình rộng thoáng đi dạo ngay
      const panel = document.getElementById('control-panel');
      const openBtn = document.getElementById('open-panel-btn');
      if (panel && !panel.classList.contains('collapsed')) {
        panel.classList.add('collapsed');
        if (openBtn) openBtn.style.display = 'inline-flex';
      }
    });
  }

  // Walk HUD controls (D-Pad, Floor Up/Down, POV 1st/3rd, Sprint, Teleports, Exit)
  document.querySelectorAll('#walk-dpad .walk-key').forEach((btn) => {
    const dir = btn.dataset.walk;
    const startW = (ev) => {
      ev.preventDefault();
      btn.classList.add('pressed');
      walkPadState[dir] = true;
      markSceneDirty(1.0);
    };
    const stopW = () => {
      btn.classList.remove('pressed');
      walkPadState[dir] = false;
    };
    btn.addEventListener('pointerdown', startW);
    btn.addEventListener('pointerup', stopW);
    btn.addEventListener('pointerleave', stopW);
    btn.addEventListener('pointercancel', stopW);
  });

  const walkDownBtn = document.getElementById('walk-floor-down');
  if (walkDownBtn) walkDownBtn.addEventListener('click', () => changeWalkerFloor(-1));
  const walkUpBtn = document.getElementById('walk-floor-up');
  if (walkUpBtn) walkUpBtn.addEventListener('click', () => changeWalkerFloor(1));

  const walkPovBtn = document.getElementById('walk-pov-btn');
  if (walkPovBtn) walkPovBtn.addEventListener('click', () => toggleWalkerPOV());

  const walkSprintBtn = document.getElementById('walk-sprint-btn');
  if (walkSprintBtn) {
    walkSprintBtn.addEventListener('click', () => {
      walkerSprint = !walkerSprint;
      walkSprintBtn.classList.toggle('active', walkerSprint);
    });
  }

  const walkExitBtn = document.getElementById('walk-exit-btn');
  if (walkExitBtn) walkExitBtn.addEventListener('click', () => setCameraMode('orbit'));

  document.querySelectorAll('#walk-hud .walk-tp').forEach((btn) => {
    btn.addEventListener('click', () => teleportWalker(btn.dataset.tp));
  });

  // Keyboard navigation (WASD / Arrow keys / Q / E / Space / Shift / 1-2-3-4 / V)
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const code = e.code;
    if (code === 'Digit1') { setCameraMode('orbit'); return; }
    if (code === 'Digit2') { setCameraMode('walk'); return; }
    if (code === 'Digit3') { setCameraMode('fly'); return; }
    if (code === 'Digit4') { setCameraMode('tour'); return; }

    if (cameraMode === 'walk') {
      if (code === 'KeyV' && !e.repeat) { toggleWalkerPOV(); return; }
      if (code === 'KeyE' && !e.repeat) { changeWalkerFloor(1); return; }
      if (code === 'KeyQ' && !e.repeat) { changeWalkerFloor(-1); return; }
    }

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
// 12B. ADVANCED 360° CAMERA SYSTEM + CARTOON WALKER CHARACTER (3RD & 1ST PERSON)
// ============================================================================
let cameraMode = 'orbit'; // 'orbit' | 'walk' | 'fly' | 'tour'
let cameraMoveSpeed = 32; // m/s
let tourAngle = Math.PI * 0.25;
const keyState = {};
const padState = {};
const walkPadState = {};

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _moveDelta = new THREE.Vector3();

// --- NHÂN VẬT HOẠT HÌNH 3D ĐI BỘ THAM QUAN MỌI GÓC TÒA NHÀ ---
let walkerFloorIdx = FLOORS.findIndex((f) => f.id === 'T1');
if (walkerFloorIdx < 0) walkerFloorIdx = 4;
let walkerFirstPerson = true; // Mặc định vào thẳng góc nhìn từ mắt nhân vật (1st-person)
let walkerSprint = false;
let walkerCycle = 0;
let walkerHeading = Math.PI; // Mặc định quay mặt về phía Bắc (-Z, nhìn vào Cửa Sảnh X TOWER)
let fpYaw = Math.PI;         // Góc quay đầu ngang (1st-person)
let fpPitch = 0.04;          // Góc ngước/cúi đầu (1st-person, rad)
let fpDragging = false;
let fpLastX = 0;
let fpLastY = 0;
const walkerPos = new THREE.Vector3(toWorldX(29.7), 0.36, 17.8);

// Kéo chuột / vuốt màn hình trực tiếp để quay đầu nhìn 360° tại chỗ khi ở góc nhìn Mắt nhân vật (1st-person)
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (cameraMode === 'walk' && walkerFirstPerson && e.button === 0) {
    fpDragging = true;
    fpLastX = e.clientX;
    fpLastY = e.clientY;
    markSceneDirty(1.0);
  }
});
window.addEventListener('pointermove', (e) => {
  if (!fpDragging || cameraMode !== 'walk' || !walkerFirstPerson) return;
  const dx = e.clientX - fpLastX;
  const dy = e.clientY - fpLastY;
  fpLastX = e.clientX;
  fpLastY = e.clientY;
  fpYaw -= dx * 0.0045;
  fpPitch = Math.max(-1.25, Math.min(1.25, fpPitch - dy * 0.0038));
  walkerHeading = fpYaw;
  syncCameraToWalker(false);
});
window.addEventListener('pointerup', () => { fpDragging = false; });
window.addEventListener('pointercancel', () => { fpDragging = false; });

const walkerParts = {};
const walkerRoot = createCartoonWalker();
walkerRoot.visible = false;
scene.add(walkerRoot);

function createCartoonWalker() {
  const root = new THREE.Group();
  root.name = 'Cartoon_Walker_Character';

  const matSkin = new THREE.MeshStandardMaterial({ color: 0xffd1b3, roughness: 0.65, metalness: 0.02 });
  const matHair = new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.75 });
  const matJacket = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.55, metalness: 0.08 });
  const matShirt = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
  const matPants = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
  const matShoe = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 });
  const matSole = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.55 });
  const matPack = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5, metalness: 0.1 });
  const matHelmet = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.3, metalness: 0.15 });
  const matEye = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  const matEyeShine = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const matCheek = new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.55 });
  const matRing = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45, side: THREE.DoubleSide });

  // Vòng sáng định vị dưới chân nhân vật
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.44, 24), matRing);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  root.add(ring);

  // Thân chính nhún theo nhịp bước chân
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  walkerParts.bodyGroup = bodyGroup;

  // 2 Chân (khớp hông tại y = 0.68)
  function makeLeg(sideX) {
    const pivot = new THREE.Group();
    pivot.position.set(sideX, 0.68, 0);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.56, 10), matPants);
    leg.position.y = -0.28;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.28), matShoe);
    shoe.position.set(0, -0.60, 0.05);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.04, 0.29), matSole);
    sole.position.set(0, -0.65, 0.05);
    pivot.add(leg, shoe, sole);
    bodyGroup.add(pivot);
    return pivot;
  }
  walkerParts.leftLeg = makeLeg(-0.12);
  walkerParts.rightLeg = makeLeg(0.12);

  // Thân áo khoác hoạt hình + cổ áo + balo kiến trúc màu cam vàng
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.52, 12), matJacket);
  torso.position.y = 0.94;
  const shirtFront = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.44, 0.06), matShirt);
  shirtFront.position.set(0, 0.95, 0.18);
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.15), matPack);
  backpack.position.set(0, 0.96, -0.22);
  const packPocket = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, 0.05), matJacket);
  packPocket.position.set(0, 0.87, -0.30);
  bodyGroup.add(torso, shirtFront, backpack, packPocket);

  // 2 Cánh tay (khớp vai tại y = 1.14)
  function makeArm(sideX) {
    const pivot = new THREE.Group();
    pivot.position.set(sideX, 1.14, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.40, 10), matJacket);
    sleeve.position.y = -0.20;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), matSkin);
    hand.position.y = -0.43;
    pivot.add(sleeve, hand);
    bodyGroup.add(pivot);
    return pivot;
  }
  walkerParts.leftArm = makeArm(-0.25);
  walkerParts.rightArm = makeArm(0.25);

  // Đầu hoạt hình tròn đáng yêu + mắt to long lanh + mũ bảo hộ/nón kiến trúc vàng nổi bật
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.24, 0);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.08, 8), matSkin);
  neck.position.y = 0.02;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 14), matSkin);
  head.position.y = 0.22;
  // Tóc sau gáy & hai bên
  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.225, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), matHair);
  hairBack.position.set(0, 0.24, -0.02);
  hairBack.rotation.x = -0.25;
  // Mũ bảo hộ kiến trúc sư màu vàng tươi (dễ thương & hợp chủ đề công trình 85 NNKT!)
  const helmetDome = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), matHelmet);
  helmetDome.position.y = 0.27;
  const helmetBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.27, 0.03, 18), matHelmet);
  helmetBrim.position.set(0, 0.28, 0.04);
  const helmetRidge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.34), matHelmet);
  helmetRidge.position.set(0, 0.48, 0);
  // Cặp mắt hoạt hình to tròn + đốm sáng + má hồng
  [-0.08, 0.08].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), matEye);
    eye.position.set(ex, 0.22, 0.195);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), matEyeShine);
    shine.position.set(ex + 0.01, 0.232, 0.22);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), matCheek);
    cheek.scale.set(1.2, 0.7, 0.5);
    cheek.position.set(ex * 1.45, 0.17, 0.185);
    headGroup.add(eye, shine, cheek);
  });
  headGroup.add(neck, head, hairBack, helmetDome, helmetBrim, helmetRidge);
  bodyGroup.add(headGroup);
  walkerParts.headGroup = headGroup;

  return root;
}

function getWalkerFloorSurfaceY(idx) {
  const fl = FLOORS[idx];
  if (!fl) return 0.36;
  if (fl.id === 'T1') return fl.y + 0.36;
  if (fl.id === 'TUM') return fl.y + 4.55; // Đi dạo trên sân thượng mái Tum (+89.25m)
  return fl.y + (fl.zone === 'basement' ? 0.25 : 0.30);
}

function updateWalkerHudLabel() {
  const fl = FLOORS[walkerFloorIdx];
  const el = document.getElementById('walk-floor-label');
  if (el && fl) {
    const yStr = fl.y >= 0 ? `+${fl.y.toFixed(1)}m` : `${fl.y.toFixed(1)}m`;
    el.textContent = `🧍 ${fl.label} (${yStr})`;
  }
}

function syncCameraToWalker(snapOffset = false) {
  walkerRoot.position.copy(walkerPos);
  walkerRoot.rotation.y = walkerHeading;
  walkerRoot.visible = (cameraMode === 'walk') && !walkerFirstPerson;

  const bob = (walkerFirstPerson && (keyState.KeyW || keyState.KeyS || keyState.KeyA || keyState.KeyD || keyState.ArrowUp || keyState.ArrowDown || keyState.ArrowLeft || keyState.ArrowRight || walkPadState.forward || walkPadState.backward || walkPadState.left || walkPadState.right))
    ? Math.sin(walkerCycle * 2) * 0.032 : 0;
  const targetY = walkerPos.y + (walkerFirstPerson ? (1.62 + bob) : 1.38);
  const newTarget = new THREE.Vector3(walkerPos.x, targetY, walkerPos.z);

  if (walkerFirstPerson) {
    if (snapOffset) {
      fpYaw = walkerHeading;
      fpPitch = 0.04;
    }
    const cosP = Math.cos(fpPitch);
    const lookX = Math.sin(fpYaw) * cosP;
    const lookY = Math.sin(fpPitch);
    const lookZ = Math.cos(fpYaw) * cosP;
    camera.position.set(walkerPos.x, targetY, walkerPos.z);
    controls.target.set(walkerPos.x + lookX * 5.0, targetY + lookY * 5.0, walkerPos.z + lookZ * 5.0);
    camera.lookAt(controls.target);
  } else if (snapOffset) {
    const dirX = Math.sin(walkerHeading);
    const dirZ = Math.cos(walkerHeading);
    camera.position.set(walkerPos.x - dirX * 4.8, targetY + 1.45, walkerPos.z - dirZ * 4.8);
    controls.target.copy(newTarget);
  } else {
    const offset = camera.position.clone().sub(controls.target);
    controls.target.copy(newTarget);
    camera.position.copy(newTarget).add(offset);
  }
  markSceneDirty(1.0);
}

function toggleWalkerPOV() {
  walkerFirstPerson = !walkerFirstPerson;
  const povBtn = document.getElementById('walk-pov-btn');
  if (povBtn) {
    povBtn.textContent = walkerFirstPerson ? '👁️ Mắt nhân vật' : '👁️ Sau lưng';
    povBtn.classList.toggle('active', walkerFirstPerson);
  }
  controls.enabled = !(cameraMode === 'walk' && walkerFirstPerson);
  controls.minDistance = walkerFirstPerson ? 0.2 : 1.4;
  controls.maxDistance = walkerFirstPerson ? 0.8 : 45;
  syncCameraToWalker(true);
}

function changeWalkerFloor(delta) {
  const nextIdx = Math.max(0, Math.min(FLOORS.length - 1, walkerFloorIdx + delta));
  if (nextIdx === walkerFloorIdx) return;
  walkerFloorIdx = nextIdx;
  const fl = FLOORS[walkerFloorIdx];
  walkerPos.y = getWalkerFloorSurfaceY(walkerFloorIdx);

  // Tự động điều chỉnh chế độ hầm/cắt tầng để nhân vật luôn nhìn rõ tầng đang đứng
  if (fl.zone === 'basement') {
    applyFloorSlice(walkerFloorIdx + 1);
    const bToggle = document.getElementById('toggle-basement-cutaway');
    if (bToggle && !bToggle.checked) {
      bToggle.checked = true;
      setBasementCutaway(true);
    }
  } else {
    applyFloorSlice(FLOORS.length);
    const bToggle = document.getElementById('toggle-basement-cutaway');
    if (bToggle && bToggle.checked) {
      bToggle.checked = false;
      setBasementCutaway(false);
    }
  }

  updateWalkerHudLabel();
  syncCameraToWalker(false);
}

function teleportWalker(spot) {
  if (cameraMode !== 'walk') setCameraMode('walk');
  if (spot === 'street') {
    walkerFloorIdx = FLOORS.findIndex((f) => f.id === 'T1');
    walkerPos.set(toWorldX(29.7), 0.0, 21.5); // Sân đón trước cửa xoay X TOWER
    walkerHeading = Math.PI; // Nhìn thẳng vào cửa xoay & tòa nhà
    applyFloorSlice(FLOORS.length);
    setBasementCutaway(false);
  } else if (spot === 'lobby') {
    walkerFloorIdx = FLOORS.findIndex((f) => f.id === 'T1');
    walkerPos.set(toWorldX(34.5), getWalkerFloorSurfaceY(walkerFloorIdx), toWorldZ(9.5)); // Giữa Sảnh T1 nhìn Quầy Lễ Tân & Sofa
    walkerHeading = -Math.PI * 0.65;
    applyFloorSlice(FLOORS.length);
    setBasementCutaway(false);
  } else if (spot === 'elev') {
    walkerFloorIdx = FLOORS.findIndex((f) => f.id === 'T1');
    walkerPos.set(toWorldX(32.7), getWalkerFloorSurfaceY(walkerFloorIdx), toWorldZ(17.8)); // Trước cửa vào Sảnh Thang Máy L1-L8
    walkerHeading = Math.PI;
    applyFloorSlice(FLOORS.length);
    setBasementCutaway(false);
  } else if (spot === 'stairs') {
    walkerFloorIdx = FLOORS.findIndex((f) => f.id === 'T1');
    walkerPos.set(toWorldX(26.75), getWalkerFloorSurfaceY(walkerFloorIdx), toWorldZ(17.9)); // Ngay trước cửa vào Cầu thang bộ TH1
    walkerHeading = Math.PI;
    applyFloorSlice(FLOORS.length);
    setBasementCutaway(false);
  } else if (spot === 'ramp') {
    walkerFloorIdx = FLOORS.findIndex((f) => f.id === 'T1');
    walkerPos.set(toWorldX(20.6), -0.35, DIMENSIONS.ramp.entryStartZ - 1.2); // Ngay đầu đường dốc DD1 mặt Bắc, nhìn thẳng xuống hầm
    walkerHeading = 0; // Quay về phía Nam (+Z) để đi thẳng xuống đường dốc DD1!
    applyFloorSlice(FLOORS.length);
    setBasementCutaway(false);
  } else if (spot === 'b1') {
    walkerFloorIdx = FLOORS.findIndex((f) => f.id === 'B1');
    walkerPos.set(toWorldX(32.7), getWalkerFloorSurfaceY(walkerFloorIdx), toWorldZ(14.5)); // Hầm B1 gần lõi thang & đường dốc
    walkerHeading = Math.PI * 0.75;
    applyFloorSlice(walkerFloorIdx + 1);
    setBasementCutaway(true);
  } else if (spot === 't12') {
    walkerFloorIdx = FLOORS.findIndex((f) => f.id === 'T12');
    walkerPos.set(toWorldX(26.5), getWalkerFloorSurfaceY(walkerFloorIdx), toWorldZ(14.0)); // Cạnh lan can kính Ô trống sàn Tầng 12
    walkerHeading = -Math.PI * 0.72;
    applyFloorSlice(walkerFloorIdx + 1);
    setBasementCutaway(false);
  } else if (spot === 'roof') {
    walkerFloorIdx = FLOORS.findIndex((f) => f.id === 'TUM');
    walkerPos.set(toWorldX(48.0), 84.95, toWorldZ(14.0)); // Sân thượng tầng mái nhìn toàn cảnh
    walkerHeading = -Math.PI * 0.6;
    applyFloorSlice(FLOORS.length);
    setBasementCutaway(false);
  }
  const bToggle = document.getElementById('toggle-basement-cutaway');
  if (bToggle) bToggle.checked = (spot === 'b1');
  updateWalkerHudLabel();
  syncCameraToWalker(true);
}

// Giải quyết va chạm vật lý 2D (nhân vật bán kính 0.34m trượt mượt dọc tường/kính/cột, không bao giờ đi xuyên!)
function resolveWalkerCollision(nextX, nextZ, y) {
  let x = Math.max(-72, Math.min(72, nextX));
  let z = Math.max(-55, Math.min(62, nextZ));
  const R = 0.34;
  const bodyMinY = y + 0.15;
  const bodyMaxY = y + 1.60;

  // Lặp 2 vòng để xử lý góc tường chữ L trơn tru không bị kẹt
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < walkerColliders.length; i++) {
      const c = walkerColliders[i];
      if (bodyMaxY <= c.minY || bodyMinY >= c.maxY) continue;
      if (x + R <= c.minX || x - R >= c.maxX || z + R <= c.minZ || z - R >= c.maxZ) continue;
      const penLeft = (x + R) - c.minX;
      const penRight = c.maxX - (x - R);
      const penTop = (z + R) - c.minZ;
      const penBot = c.maxZ - (z - R);
      const minPen = Math.min(penLeft, penRight, penTop, penBot);
      if (minPen === penLeft) x = c.minX - R;
      else if (minPen === penRight) x = c.maxX + R;
      else if (minPen === penTop) z = c.minZ - R;
      else z = c.maxZ + R;
    }
  }

  // Chặn mặt vát kính răng cưa 45° góc Đông Nam cho các tầng nổi (T1–T22)
  const fl = FLOORS[walkerFloorIdx];
  if (fl && fl.zone !== 'basement' && fl.id !== 'TUM') {
    const insideOuter = x > T.minX - 0.5 && x < T.maxX + 0.5 && z > T.minZ - 0.5 && z < T.maxZ + 0.5;
    if (insideOuter) {
      const limitSum = T.maxX + T.maxZ - T.chamfer - 0.65;
      if (x + z > limitSum && walkerPos.x + walkerPos.z <= limitSum + 0.3) {
        const excess = (x + z - limitSum) / 2;
        x -= excess;
        z -= excess;
      }
    }
  }
  return { x, z };
}

// Tính cao độ mượt khi nhân vật đi bộ dọc ĐƯỜNG DỐC HẦM DD1 hoặc leo CẦU THANG BỘ TH1–TH4
function updateWalkerSlopeAndStairs(dt) {
  const x = walkerPos.x;
  const z = walkerPos.z;
  const curY = walkerPos.y;
  const R = DIMENSIONS.ramp;

  let targetY = null;

  // 1. KIỂM TRA ĐƯỜNG DỐC 2 LÀN DD1 (T1 -> B1 thẳng + cong 90°, và B1 -> B2 -> B3 -> B4)
  // 1a. Đoạn thẳng T1 -> B1 (khoang X2-X3, z từ -15.13 đến +3.10)
  if (x >= R.minX - 0.2 && x <= R.maxX + 0.2 && z >= R.entryStartZ - 0.5 && z <= R.entryStraightEndZ + 0.5) {
    const t = Math.max(0, Math.min(1, (z - R.entryStartZ) / (R.entryStraightEndZ - R.entryStartZ)));
    const entryY = -0.35 + t * (R.entryTurnY - (-0.35)); // -0.35m -> -3.35m
    if (Math.abs(curY - entryY) < 1.9) {
      targetY = entryY;
    }
  }
  // 1b. Đoạn cua cong 90° Hầm B1 (tâm cột X2 tại R.minX - 1.0, z = +3.10, từ -3.35m xuống -4.75m)
  if (targetY === null && curY < -1.5 && curY > -6.5) {
    const pivotX = R.minX - R.entryCurveInnerR;
    const pivotZ = R.entryStraightEndZ;
    const dx = x - pivotX;
    const dz = z - pivotZ;
    const dist = Math.hypot(dx, dz);
    if (dx >= -0.4 && dz >= -0.4 && dist >= R.entryCurveInnerR - 0.2 && dist <= R.entryCurveInnerR + R.width + 0.5) {
      const theta = Math.max(0, Math.min(Math.PI / 2, Math.atan2(dz, dx)));
      const curveY = R.entryTurnY + (theta / (Math.PI / 2)) * (-4.75 - R.entryTurnY);
      if (Math.abs(curY - curveY) < 1.9) {
        targetY = curveY;
      }
    }
  }
  // 1c. Các nhịp dốc thẳng giữa các tầng hầm B1->B2, B2->B3, B3->B4 (z từ -12.40 đến +5.30)
  if (targetY === null && curY < -3.0 && x >= R.minX - 0.2 && x <= R.maxX + 0.2 && z >= R.innerStartZ - 0.5 && z <= R.innerEndZ + 0.5) {
    const t = Math.max(0, Math.min(1, (z - R.innerStartZ) / (R.innerEndZ - R.innerStartZ)));
    const innerRamps = [
      { topY: -4.75, botY: -7.95 },   // B1 -> B2
      { topY: -7.95, botY: -11.15 },  // B2 -> B3
      { topY: -11.15, botY: -14.35 }, // B3 -> B4
    ];
    let bestDiff = 1.65;
    for (let i = 0; i < innerRamps.length; i++) {
      const ry = innerRamps[i].topY + t * (innerRamps[i].botY - innerRamps[i].topY);
      const diff = Math.abs(curY - ry);
      if (diff < bestDiff) {
        bestDiff = diff;
        targetY = ry;
      }
    }
  }

  // 2. KIỂM TRA LEO CẦU THANG BỘ (TH1, TH2, TH3, TH4)
  if (targetY === null) {
    for (let s = 0; s < BASEMENT_SYSTEMS.staircases.length; s++) {
      const st = BASEMENT_SYSTEMS.staircases[s];
      const sx1 = toWorldX(st.gx1), sx2 = toWorldX(st.gx2);
      const sz1 = toWorldZ(st.gy2), sz2 = toWorldZ(st.gy1);
      if (x >= sx1 + 0.15 && x <= sx2 - 0.15 && z >= sz1 + 0.15 && z <= sz2 - 0.15) {
        // Xác định vế 1 / chiếu nghỉ / vế 2 trong hệ tọa độ cục bộ buồng thang
        let u, v;
        if (st.axis === 'EW') {
          // Cửa vào phía Đông (sx2), chiếu nghỉ phía Tây (sx1)
          v = Math.max(0, Math.min(1, (sx2 - x) / (sx2 - sx1)));
          u = (z - (sz1 + sz2) / 2) / ((sz2 - sz1) / 2); // <0: vế lên, >=0: vế tiếp lên tầng trên
        } else {
          // Cửa vào phía Nam (sz2), chiếu nghỉ phía Bắc (sz1)
          v = Math.max(0, Math.min(1, (sz2 - z) / (sz2 - sz1)));
          u = (x - (sx1 + sx2) / 2) / ((sx2 - sx1) / 2);
        }
        // Tìm tầng cầu thang gần nhất với curY
        let bestDiff = 2.0;
        for (let fi = 0; fi < FLOORS.length - 1; fi++) {
          const fl = FLOORS[fi];
          if (st.floors === 'BASEMENT_TO_T1' && fl.y >= 0.0) continue;
          const fBase = getWalkerFloorSurfaceY(fi);
          const fTop = getWalkerFloorSurfaceY(fi + 1);
          const fMid = (fBase + fTop) * 0.5;
          let stY;
          if (v >= 0.80) {
            stY = fMid;
          } else if (u < 0) {
            const p = Math.max(0, Math.min(1, (v - 0.14) / 0.66));
            stY = fBase + p * (fMid - fBase);
          } else {
            const p = Math.max(0, Math.min(1, (0.80 - v) / 0.66));
            stY = fMid + p * (fTop - fMid);
          }
          const diff = Math.abs(curY - stY);
          if (diff < bestDiff) {
            bestDiff = diff;
            targetY = stY;
          }
        }
        break;
      }
    }
  }

  // 3. CẬP NHẬT CAO ĐỘ & ĐỒNG BỘ TẦNG TỰ ĐỘNG
  if (targetY !== null) {
    walkerPos.y += (targetY - walkerPos.y) * Math.min(1, dt * 14);
    // Tìm tầng gần nhất với cao độ hiện tại để cập nhật nhãn tầng & tự mở cắt tầng hầm nếu xuống hầm
    let nearestIdx = walkerFloorIdx;
    let bestF = 999;
    for (let i = 0; i < FLOORS.length; i++) {
      const d = Math.abs(walkerPos.y - getWalkerFloorSurfaceY(i));
      if (d < bestF) {
        bestF = d;
        nearestIdx = i;
      }
    }
    if (nearestIdx !== walkerFloorIdx) {
      walkerFloorIdx = nearestIdx;
      updateWalkerHudLabel();
      const fl = FLOORS[walkerFloorIdx];
      if (fl.zone === 'basement') {
        applyFloorSlice(walkerFloorIdx + 1);
        const bToggle = document.getElementById('toggle-basement-cutaway');
        if (bToggle && !bToggle.checked) {
          bToggle.checked = true;
          setBasementCutaway(true);
        }
      } else if (fl.id === 'T1') {
        applyFloorSlice(FLOORS.length);
        const bToggle = document.getElementById('toggle-basement-cutaway');
        if (bToggle && bToggle.checked) {
          bToggle.checked = false;
          setBasementCutaway(false);
        }
      }
    }
  } else if (FLOORS[walkerFloorIdx]?.id === 'T1') {
    // Trên mặt bằng Tầng 1 bình thường: vỉa hè ngoài (0.0m) <-> sàn sảnh trong (+0.36m)
    const insideTower = x > T.minX && x < T.maxX && z > T.minZ && z < T.maxZ;
    walkerPos.y += ((insideTower ? 0.36 : 0.0) - walkerPos.y) * Math.min(1, dt * 10);
  }
}

function updateCartoonWalker(dt) {
  if (cameraMode !== 'walk') return false;

  const fwd = (keyState.KeyW || keyState.ArrowUp || walkPadState.forward ? 1 : 0) -
              (keyState.KeyS || keyState.ArrowDown || walkPadState.backward ? 1 : 0);
  const strafe = (keyState.KeyD || keyState.ArrowRight || walkPadState.right ? 1 : 0) -
                 (keyState.KeyA || keyState.ArrowLeft || walkPadState.left ? 1 : 0);

  const isWalking = (fwd !== 0 || strafe !== 0);

  if (isWalking) {
    const speed = (walkerSprint || keyState.ShiftLeft || keyState.ShiftRight) ? 5.8 : 2.4;
    camera.getWorldDirection(_forward);
    _forward.y = 0;
    if (_forward.lengthSq() < 0.0001) _forward.set(0, 0, -1);
    _forward.normalize();
    _right.crossVectors(_forward, _up).normalize();

    _moveDelta.set(0, 0, 0);
    if (fwd !== 0) _moveDelta.addScaledVector(_forward, fwd);
    if (strafe !== 0) _moveDelta.addScaledVector(_right, strafe);
    _moveDelta.normalize();

    // Tính vị trí mới có kiểm tra va chạm tường, kính, cột, lõi thang & nội thất (trượt mượt dọc tường)
    const rawX = walkerPos.x + _moveDelta.x * speed * dt;
    const rawZ = walkerPos.z + _moveDelta.z * speed * dt;
    const resolved = resolveWalkerCollision(rawX, rawZ, walkerPos.y);
    walkerPos.x = resolved.x;
    walkerPos.z = resolved.z;

    // Tự động điều chỉnh cao độ theo ĐƯỜNG DỐC 2 LÀN DD1 & CẦU THANG BỘ TH1–TH4 (đi bộ leo cầu thang & xuống dốc hầm!)
    updateWalkerSlopeAndStairs(dt);

    // Xoay mượt thân nhân vật hướng theo bước đi (ở chế độ Sau lưng; còn Mắt nhân vật thì giữ hướng nhìn fpYaw)
    if (!walkerFirstPerson) {
      const targetHeading = Math.atan2(_moveDelta.x, _moveDelta.z);
      let diff = targetHeading - walkerHeading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      walkerHeading += diff * Math.min(1, dt * 12);
    }

    // Hoạt ảnh vung chân, vung tay & nhún thân vui mắt
    walkerCycle += dt * (speed * 2.6);
    const swing = Math.sin(walkerCycle) * 0.65;
    if (walkerParts.leftLeg) walkerParts.leftLeg.rotation.x = swing;
    if (walkerParts.rightLeg) walkerParts.rightLeg.rotation.x = -swing;
    if (walkerParts.leftArm) walkerParts.leftArm.rotation.x = -swing * 0.85;
    if (walkerParts.rightArm) walkerParts.rightArm.rotation.x = swing * 0.85;
    if (walkerParts.bodyGroup) walkerParts.bodyGroup.position.y = Math.abs(Math.sin(walkerCycle)) * 0.06;

    syncCameraToWalker(false);
    return true;
  } else {
    // Trở về tư thế đứng thẳng thư giãn
    const relax = Math.min(1, dt * 10);
    if (walkerParts.leftLeg) walkerParts.leftLeg.rotation.x *= (1 - relax);
    if (walkerParts.rightLeg) walkerParts.rightLeg.rotation.x *= (1 - relax);
    if (walkerParts.leftArm) walkerParts.leftArm.rotation.x *= (1 - relax);
    if (walkerParts.rightArm) walkerParts.rightArm.rotation.x *= (1 - relax);
    if (walkerParts.bodyGroup) walkerParts.bodyGroup.position.y *= (1 - relax);
    return false;
  }
}

function setCameraMode(mode) {
  cameraMode = mode;
  document.querySelectorAll('#camera-mode-tabs .mode-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });

  const walkHud = document.getElementById('walk-hud');
  if (walkHud) {
    walkHud.classList.toggle('active', mode === 'walk');
    walkHud.setAttribute('aria-hidden', mode === 'walk' ? 'false' : 'true');
  }

  const labelEl = document.getElementById('cam-mode-label');
  if (mode === 'orbit') {
    if (labelEl) labelEl.textContent = 'Xoay 360°';
    walkerRoot.visible = false;
    controls.enabled = true;
    controls.enablePan = true;
    controls.minDistance = 2.5;
    controls.maxDistance = 360;
  } else if (mode === 'walk') {
    if (labelEl) labelEl.textContent = walkerFirstPerson ? 'Góc nhìn mắt nhân vật' : 'Nhân vật đi bộ';
    controls.enabled = !walkerFirstPerson;
    controls.enablePan = false;
    controls.minDistance = walkerFirstPerson ? 0.2 : 1.4;
    controls.maxDistance = walkerFirstPerson ? 0.8 : 45;
    targetCamPos = null;
    targetCtrlTarget = null;
    const povBtn = document.getElementById('walk-pov-btn');
    if (povBtn) {
      povBtn.textContent = walkerFirstPerson ? '👁️ Mắt nhân vật' : '👁️ Sau lưng';
      povBtn.classList.toggle('active', walkerFirstPerson);
    }
    updateWalkerHudLabel();
    syncCameraToWalker(true);
  } else if (mode === 'fly') {
    if (labelEl) labelEl.textContent = 'Bay tự do';
    walkerRoot.visible = false;
    controls.enabled = true;
    camera.getWorldDirection(_forward);
    controls.target.copy(camera.position).addScaledVector(_forward, 3.5);
    controls.enablePan = true;
    controls.minDistance = 1.0;
    controls.maxDistance = 360;
    targetCamPos = null;
    targetCtrlTarget = null;
  } else if (mode === 'tour') {
    if (labelEl) labelEl.textContent = 'Tour 360°';
    walkerRoot.visible = false;
    controls.enabled = true;
    controls.enablePan = true;
    controls.maxDistance = 360;
    targetCamPos = null;
    targetCtrlTarget = null;
    tourAngle = Math.atan2(camera.position.z, camera.position.x);
  }
  markSceneDirty(1.0);
}

function updateFreeCameraMovement(dt) {
  if (cameraMode === 'walk') return;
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

// Tối ưu hóa mạnh tay: Gộp toàn bộ Mesh tĩnh dùng chung vật liệu trong mỗi nhóm thành 1 Draw Call duy nhất!
// Giảm >95% số lượng Draw Calls (từ ~7.000 xuống ~180), giúp web chạy siêu mượt 60fps trên cả điện thoại & máy tính!
function optimizeGroupByMerging(rootGroup, skipSet = new Set()) {
  if (!rootGroup) return;
  rootGroup.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(rootGroup.matrixWorld).invert();
  const byMat = new Map();
  const toRemove = [];

  function collect(node) {
    if (skipSet.has(node)) return;
    if (node.name === 'InteriorBand' || (node.userData && (node.userData.isFloorLabel || node.userData.isInteractiveDoor))) return;
    if (node.isMesh && node.geometry && node.material && !Array.isArray(node.material)) {
      let g = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone();
      const relMat = new THREE.Matrix4().multiplyMatrices(invRoot, node.matrixWorld);
      g.applyMatrix4(relMat);
      // Chuẩn hóa chỉ giữ position & normal (và uv nếu material có map texture)
      const needsUv = Boolean(node.material.map);
      if (!g.attributes.normal) g.computeVertexNormals();
      for (const attr of Object.keys(g.attributes)) {
        if (attr !== 'position' && attr !== 'normal' && !(needsUv && attr === 'uv')) {
          g.deleteAttribute(attr);
        }
      }
      if (needsUv && !g.attributes.uv) {
        g.dispose();
        return; // Giữ nguyên mesh có texture đặc biệt nếu thiếu UV
      }
      if (!byMat.has(node.material)) byMat.set(node.material, { geos: [], cast: false, recv: false });
      const bucket = byMat.get(node.material);
      bucket.geos.push(g);
      if (node.castShadow) bucket.cast = true;
      if (node.receiveShadow) bucket.recv = true;
      toRemove.push(node);
      return;
    }
    for (let i = 0; i < node.children.length; i++) {
      collect(node.children[i]);
    }
  }

  for (let i = 0; i < rootGroup.children.length; i++) {
    collect(rootGroup.children[i]);
  }

  if (toRemove.length < 4) {
    byMat.forEach((b) => b.geos.forEach((g) => g.dispose()));
    return;
  }

  // Xóa các mesh lẻ đã thu gom
  toRemove.forEach((m) => {
    if (m.parent) m.parent.remove(m);
  });

  // Gộp từng nhóm cùng vật liệu thành 1 Mesh duy nhất
  byMat.forEach((bucket, mat) => {
    try {
      const merged = mergeGeometries(bucket.geos, false);
      if (merged) {
        const mesh = new THREE.Mesh(merged, mat);
        mesh.castShadow = bucket.cast;
        mesh.receiveShadow = bucket.recv;
        rootGroup.add(mesh);
      }
    } catch (_) {
      // Fallback an toàn
    } finally {
      bucket.geos.forEach((g) => g.dispose());
    }
  });
}

// ============================================================================
// 13. INITIALIZE & ANIMATION LOOP
// ============================================================================
buildBasements();
buildTowerAndFacades();
buildCanopy();
buildNightLightingPA2();
buildSiteAndStreets();

// Chạy gộp Mesh tối ưu GPU cho toàn bộ các tầng, mái Canopy & hạ tầng cảnh quan
// (giảm >96% Draw Calls toàn scene, giữ nguyên nhóm MEP, nhãn phòng & InteriorBand độc lập)
const mepSkipSet = new Set(floorMepGroups.filter(Boolean));
floorMepGroups.forEach((mg) => optimizeGroupByMerging(mg));
floorStructureGroups.forEach((sg) => optimizeGroupByMerging(sg, mepSkipSet));
floorFacadeGroups.forEach((fg) => optimizeGroupByMerging(fg));
optimizeGroupByMerging(canopyGroup);
optimizeGroupByMerging(siteGroup);

setupUIEvents();
setLightingMode('day');
applyFloorSlice(FLOORS.length);
renderer.shadowMap.needsUpdate = true;

// Render On-Demand thông minh: mượt 60fps khi xoay/bay/tương tác, tự nghỉ khi đứng yên giúp nhẹ máy & mát pin
let idleRenderTimer = 1.5; // Render 1.5s đầu tiên để ổn định damping
function markSceneDirty(duration = 0.85) {
  idleRenderTimer = Math.max(idleRenderTimer, duration);
}
controls.addEventListener('change', () => markSceneDirty(0.6));
['pointerdown', 'pointermove', 'wheel', 'touchstart', 'touchmove', 'keydown', 'click', 'input', 'change', 'resize'].forEach((ev) => {
  window.addEventListener(ev, () => markSceneDirty(0.9), { passive: true });
});

// Hide loading screen
requestAnimationFrame(() => {
  const overlay = document.getElementById('loading-overlay');
  if (overlay) overlay.classList.add('hidden');
});

const clock = new THREE.Clock();
const dmxColor = new THREE.Color();

// Cập nhật toàn bộ cửa tự động mở/xoay/trượt khi nhân vật hoạt hình bước đến gần
function updateInteractiveDoors(dt) {
  let anyDoorMoving = false;
  const isWalk = (cameraMode === 'walk');
  const wx = walkerPos.x, wy = walkerPos.y, wz = walkerPos.z;
  const lerpFactor = Math.min(1, dt * 6.5);

  for (let i = 0; i < interactiveDoors.length; i++) {
    const d = interactiveDoors[i];
    let near = false;
    if (isWalk && Math.abs(d.y - wy) < 2.2) {
      const dx = d.x - wx;
      const dz = d.z - wz;
      if (dx * dx + dz * dz < d.radius * d.radius) near = true;
    }

    if (d.type === 'revolve') {
      const targetSpeed = near ? 1.55 : 0;
      d.speed += (targetSpeed - d.speed) * Math.min(1, dt * 4.5);
      if (d.speed > 0.01) {
        d.node.rotation.y += d.speed * dt;
        anyDoorMoving = true;
      }
    } else if (d.type === 'swing') {
      for (let p = 0; p < d.pivots.length; p++) {
        const pv = d.pivots[p];
        const target = near ? pv.openAngle : 0;
        const diff = target - pv.current;
        if (Math.abs(diff) > 0.005) {
          pv.current += diff * lerpFactor;
          pv.node.rotation.y = pv.current;
          anyDoorMoving = true;
        }
      }
    } else if (d.type === 'slideZ') {
      const target = near ? d.slideDist : 0;
      const diff = target - d.current;
      if (Math.abs(diff) > 0.004) {
        d.current += diff * lerpFactor;
        d.leftNode.position.z = d.baseZLeft - d.current;
        d.rightNode.position.z = d.baseZRight + d.current;
        anyDoorMoving = true;
      }
    } else if (d.type === 'flap') {
      const target = near ? 1 : 0;
      const diff = target - d.current;
      if (Math.abs(diff) > 0.005) {
        d.current += diff * Math.min(1, dt * 8.5);
        d.node.scale.x = Math.max(0.05, 1 - d.current * 0.95);
        d.node.visible = d.current < 0.92;
        anyDoorMoving = true;
      }
    }
  }
  return anyDoorMoving;
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.1);
  const elapsed = clock.elapsedTime;

  let isMoving = false;

  // Smooth camera transition
  if (targetCamPos && targetCtrlTarget) {
    camera.position.lerp(targetCamPos, 0.08);
    controls.target.lerp(targetCtrlTarget, 0.08);
    isMoving = true;
    if (camera.position.distanceTo(targetCamPos) < 0.25) {
      targetCamPos = null;
      targetCtrlTarget = null;
    }
  }

  // Free WASD / Arrow / D-Pad movement, Cartoon Walker, Interactive Auto-Doors & 360° Cinematic Tour
  const prevCamX = camera.position.x, prevCamY = camera.position.y, prevCamZ = camera.position.z;
  const walkerMoving = updateCartoonWalker(dt);
  const doorsMoving = updateInteractiveDoors(dt);
  updateFreeCameraMovement(dt);
  updateCinematicTour(dt);
  if (
    walkerMoving ||
    doorsMoving ||
    cameraMode === 'tour' ||
    controls.autoRotate ||
    currentLightingMode === 'night_dmx' ||
    Math.abs(camera.position.x - prevCamX) + Math.abs(camera.position.y - prevCamY) + Math.abs(camera.position.z - prevCamZ) > 0.0001
  ) {
    isMoving = true;
  }

  // Animated DMX512 wave in PA2 Dynamic Night Mode
  if (currentLightingMode === 'night_dmx') {
    dmxStripMaterials.forEach((mat, i) => {
      const hue = (0.58 + 0.18 * Math.sin(elapsed * 0.55 + i * 0.35)) % 1.0;
      const sat = 0.78;
      const light = 0.56 + 0.1 * Math.sin(elapsed * 1.4 + i * 0.5);
      dmxColor.setHSL(hue < 0 ? hue + 1 : hue, sat, light);
      mat.emissive.copy(dmxColor);
    });
  }

  if (isMoving) {
    idleRenderTimer = Math.max(idleRenderTimer, 0.45);
  }

  if (idleRenderTimer > 0) {
    idleRenderTimer -= dt;
    if (controls.enabled) controls.update();
    updateCameraTelemetry();
    renderer.render(scene, camera);
  }
}

animate();
