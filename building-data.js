// Dữ liệu thiết kế chính xác trích xuất từ hồ sơ 85 Ngụy Như Kon Tum
// Nguồn: CDC (53-59.pdf), Delta Windows (DWS_PATK), A&M Studio (Canopy), CV VACVINA Tầng 12, Báo cáo Chiếu sáng PA2

export const PROJECT_INFO = {
  name: '85 Ngụy Như Kon Tum',
  fullTitle: 'Tòa nhà Văn phòng, Thương mại Dịch vụ & Khách sạn 85 Ngụy Như Kon Tum',
  location: 'Ngã tư Ngụy Như Kon Tum – Lê Văn Thiêm, Thanh Xuân, Hà Nội',
  investor: 'VACVINA',
  designConsultant: 'CDC / A&M Studio / Delta Windows',
  scale: '4 Tầng hầm + 22 Tầng nổi + 1 Tầng Tum',
  maxHeight: 90.5, // m (đỉnh mái/parapet)
  basementDepth: -17.0, // m (đáy hố pít thang máy)
  sidewalkElevation: -0.45, // m
};

// Hệ lưới trục kết cấu thực tế (đơn vị: mét)
export const GRID_X = [
  { id: 'X0', pos: 0.0 },
  { id: 'X1', pos: 7.8 },
  { id: 'X2', pos: 16.2 },
  { id: 'X3', pos: 25.0 },
  { id: 'X4', pos: 34.4 },
  { id: 'X5', pos: 42.8 },
  { id: 'X6', pos: 47.2 },
  { id: 'X7', pos: 51.4 },
  { id: 'X8', pos: 61.4 },
  { id: 'X9', pos: 67.9 },
];

export const GRID_Y = [
  { id: 'Y0', pos: 0.0 },
  { id: 'Y1', pos: 6.1 },
  { id: 'Y2', pos: 18.9 },
  { id: 'Y3', pos: 30.9 },
  { id: 'Y4', pos: 38.9 },
  { id: 'Y5', pos: 44.0 },
];

// Tâm chuyển đổi sang tọa độ Three.js (x: Đông+, z: Nam/Mặt tiền Lê Văn Thiêm+)
export const ORIGIN_GX = (7.8 + 61.4) / 2; // 34.6 m
export const ORIGIN_GY = (6.1 + 30.9) / 2; // 18.5 m

export function toWorldX(gx) {
  return gx - ORIGIN_GX;
}

export function toWorldZ(gy) {
  return -(gy - ORIGIN_GY);
}

// Kích thước bao khối tháp và tầng hầm
export const DIMENSIONS = {
  // Khối tầng hầm: 67.9m x 44.0m
  basement: {
    minX: toWorldX(0.0),
    maxX: toWorldX(67.9),
    minZ: toWorldZ(44.0),
    maxZ: toWorldZ(0.0),
    width: 67.9,
    depth: 44.0,
    pitElevation: -17.0,
  },
  // Khối tháp nổi:
  // - Khối dưới (T1-T12, +0.0m -> +45.5m): lưới X1-X8 (56.4m) x Y1-Y3 (27.6m), mặt Bắc thẳng
  // - Khối trên (T13-T22 & Tum, +45.5m -> +90.5m): giật lùi cạnh Tây 8.4m (X1->X2) và cạnh Bắc 4.0m (Y3) tạo sân thượng T12
  tower: {
    minX: toWorldX(7.8) - 1.4,       // -28.2 (T1-T12)
    maxX: toWorldX(61.4) + 1.4,      // +28.2
    minZ: toWorldZ(30.9) - 1.4,      // -13.8 (T1-T12)
    maxZ: toWorldZ(6.1) + 1.4,       // +13.8
    width: 56.4,
    depth: 27.6,
    chamfer: 14.0,                   // Vát góc 45° hướng Đông Nam (đường chéo ~19.8m cho vách răng cưa VK3)
    setbackFloor: 13,                // Tầng bắt đầu thu hẹp góc Tây Bắc & mặt Bắc (+45.5m)
    upperMinX: toWorldX(16.2) - 1.4, // -19.8 (giật lùi cạnh Tây 8.4m từ -28.2)
    upperMinZ: toWorldZ(30.9) + 2.6, // -9.8  (giật lùi cạnh Bắc 4.0m từ -13.8)
  },
  // Ô trống sàn tầng 12 theo Công văn 15/12/2026: X1-X3 (17.2m) x Y2-Y3 (12.0m) = 206.4 m2
  floor12Void: {
    minX: toWorldX(7.8),   // -26.8
    maxX: toWorldX(25.0),  // -9.6
    minZ: toWorldZ(30.9),  // -12.4
    maxZ: toWorldZ(18.9),  // -0.4
    width: 17.2,
    depth: 12.0,
    area: 206.4,
    elevation: 41.8,
    height: 3.7,
  },
  // Lõi thang máy / thang bộ trung tâm (X4-X5, nằm gọn trong khối trên T13-T22 và sau hốc chữ U mặt Bắc)
  core: {
    minX: toWorldX(34.4),
    maxX: toWorldX(44.2),
    minZ: toWorldZ(27.8), // -9.3 (nằm gọn trong upperMinZ = -9.8)
    maxZ: toWorldZ(18.2), // +0.3
  },
  // Mái sảnh Canopy (A&M Studio)
  canopy: {
    soffitY: 4.3,
    topY: 4.8,
    thickness: 0.5,
    standardCantilever: 3.5,
    entranceCantilever: 5.2,
    entranceMinX: toWorldX(25.0), // X3
    entranceMaxX: toWorldX(42.8), // X5
  },
  // Đường dốc 2 làn DD1 xuống 4 tầng hầm — theo chính xác bản vẽ KT (A-7.01..03, A-2B.05) & KC (KC-7.28..30, KC-3.04)
  // Nằm tại khoang trục X2-X3 (rộng thông thủy 8.15m = 8800 - 400 - 250), đi vào từ mặt BẮC (Y3+2.73m) về phía NAM
  ramp: {
    minX: toWorldX(16.2) + 0.4,       // -18.00 (cách trục X2 400mm về phía Đông)
    maxX: toWorldX(25.0) - 0.25,      // -9.85  (cách trục X3 250mm về phía Tây)
    width: 8.15,                      // 8150mm thông thủy lòng dốc
    entryStartZ: toWorldZ(30.9 + 2.73),   // -15.13 (đỉnh dốc phía Bắc, cách trục Y3 2.73m, cốt -0.50m)
    entryStraightEndZ: toWorldZ(18.9 - 3.5), // +3.10 (hết đoạn thẳng T1->B1 tại Y2-3.5m, cốt -3.35m)
    entryTurnY: -3.35,                // cao độ bắt đầu đoạn cong 90° sang Tây xuống Hầm B1 (-5.00m)
    entryCurveInnerR: 1.0,            // bán kính cong trong R1000 quanh cột trục X2
    entryCurveOuterR: 8.2,            // bán kính cong ngoài R8200 (A-7.02 / KC-7.30)
    innerStartZ: toWorldZ(30.9),      // -12.40 (đỉnh dốc các tầng hầm B1->B2->B3->B4 ngay trục Y3)
    innerEndZ: toWorldZ(18.9 - 5.7),  // +5.30  (chân dốc vượt trục Y2 5.70m, i = 17.7%)
    t1RaisedSlab: {                   // Sàn Tầng 1 nâng cốt +1.550 (KC-3.04 / A-2B.05) trên đỉnh dốc X2-X3
      minX: toWorldX(16.2),           // -18.40 (trục X2)
      maxX: toWorldX(25.0),           // -9.60  (trục X3)
      minZ: toWorldZ(30.9) - 1.4,     // -13.80 (mép Bắc khối tháp)
      maxZ: toWorldZ(18.9),           // -0.40  (trục Y2)
      elevation: 1.55,                // +1.550m đảm bảo thông thủy > 2.5m
    },
  },
};

// Danh sách toàn bộ các tầng (B4 -> Mái) với cao độ thực tế
export const FLOORS = [
  { id: 'B4', label: 'Hầm B4', y: -14.6, height: 3.2, zone: 'basement', func: 'Bãi đỗ xe & Kỹ thuật' },
  { id: 'B3', label: 'Hầm B3', y: -11.4, height: 3.2, zone: 'basement', func: 'Bãi đỗ xe' },
  { id: 'B2', label: 'Hầm B2', y: -8.2, height: 3.2, zone: 'basement', func: 'Bãi đỗ xe & Cơ điện (MEP)' },
  { id: 'B1', label: 'Hầm B1', y: -5.0, height: 5.0, zone: 'basement', func: 'TMDV, Đỗ xe, Trạm biến áp & Máy phát' },
  { id: 'T1', label: 'Tầng 1', y: 0.0, height: 4.8, zone: 'podium', func: 'Sảnh chính, Thương mại dịch vụ (TMDV)' },
  { id: 'T2', label: 'Tầng 2', y: 4.8, height: 3.7, zone: 'office', func: 'Văn phòng cho thuê' },
  { id: 'T3', label: 'Tầng 3', y: 8.5, height: 3.7, zone: 'office', func: 'Văn phòng cho thuê' },
  { id: 'T4', label: 'Tầng 4', y: 12.2, height: 3.7, zone: 'office', func: 'Văn phòng cho thuê' },
  { id: 'T5', label: 'Tầng 5', y: 15.9, height: 3.7, zone: 'office', func: 'Văn phòng cho thuê' },
  { id: 'T6', label: 'Tầng 6', y: 19.6, height: 3.7, zone: 'office', func: 'Văn phòng cho thuê' },
  { id: 'T7', label: 'Tầng 7', y: 23.3, height: 3.7, zone: 'office', func: 'Văn phòng cho thuê' },
  { id: 'T8', label: 'Tầng 8', y: 27.0, height: 3.7, zone: 'office', func: 'Văn phòng cho thuê' },
  { id: 'T9', label: 'Tầng 9', y: 30.7, height: 3.7, zone: 'office', func: 'Văn phòng cho thuê' },
  { id: 'T10', label: 'Tầng 10', y: 34.4, height: 3.7, zone: 'office', func: 'Văn phòng cho thuê' },
  { id: 'T11', label: 'Tầng 11', y: 38.1, height: 3.7, zone: 'office', func: 'Văn phòng cho thuê' },
  {
    id: 'T12',
    label: 'Tầng 12 ★',
    y: 41.8,
    height: 3.7,
    zone: 'office',
    special: true,
    func: 'Văn phòng — ĐỂ TRỐNG Ô SÀN 206.4 m² (Trục X1–X3; Y2–Y3) có dầm biên gia cường',
  },
  { id: 'T13', label: 'Tầng 13', y: 45.5, height: 3.7, zone: 'office', func: 'Văn phòng — Giật lùi góc Tây Bắc (-8.4m Tây, -4.0m Bắc) trên mái T12' },
  { id: 'T14', label: 'Tầng 14', y: 49.2, height: 3.7, zone: 'office', func: 'Văn phòng cho thuê' },
  { id: 'T15', label: 'Tầng 15', y: 52.9, height: 3.7, zone: 'office', func: 'Văn phòng cho thuê' },
  { id: 'T16', label: 'Tầng 16', y: 56.6, height: 3.7, zone: 'office', func: 'Văn phòng cho thuê' },
  { id: 'T17', label: 'Tầng 17', y: 60.3, height: 3.7, zone: 'office', func: 'Văn phòng cho thuê' },
  { id: 'T18', label: 'Tầng 18', y: 64.0, height: 3.7, zone: 'office', func: 'Văn phòng cho thuê' },
  { id: 'T19', label: 'Tầng 19', y: 67.7, height: 3.7, zone: 'office', func: 'Văn phòng cho thuê' },
  { id: 'T20', label: 'Tầng 20', y: 71.4, height: 4.8, zone: 'hotel', func: 'Khách sạn / Nhà hàng / Tiện ích' },
  { id: 'T21', label: 'Tầng 21', y: 76.2, height: 3.7, zone: 'hotel', func: 'Khối phòng Khách sạn' },
  { id: 'T22', label: 'Tầng 22', y: 79.9, height: 4.8, zone: 'hotel', func: 'Khách sạn cao cấp / Penthouse' },
  { id: 'TUM', label: 'Tầng Tum', y: 84.7, height: 4.5, zone: 'roof', func: 'Kỹ thuật thang máy (KTTM) & Mái (+90.5m)' },
];

// Góc nhìn camera cài sẵn (đầy đủ mọi hướng Đông-Tây-Nam-Bắc, mắt người, trên cao, nội thất & hầm)
export const CAMERA_PRESETS = {
  overview: {
    label: 'Phối cảnh Đông Nam',
    pos: [98, 62, 104],
    target: [0, 36, 0],
    sliceIndex: FLOORS.length,
    showBasement: false,
  },
  rearNW: {
    label: 'Phối cảnh Tây Bắc',
    pos: [-96, 66, -86],
    target: [-2, 42, -2],
    sliceIndex: FLOORS.length,
    showBasement: false,
  },
  southElev: {
    label: 'Mặt đứng Lê Văn Thiêm',
    pos: [0, 42, 128],
    target: [0, 40, 0],
    sliceIndex: FLOORS.length,
    showBasement: false,
  },
  eastElev: {
    label: 'Mặt đứng Ngụy Như KT',
    pos: [122, 42, 0],
    target: [0, 40, 0],
    sliceIndex: FLOORS.length,
    showBasement: false,
  },
  topDown: {
    label: 'Nhìn từ trên cao',
    pos: [10, 175, 22],
    target: [0, 20, 0],
    sliceIndex: FLOORS.length,
    showBasement: false,
  },
  pedestrian: {
    label: 'Góc người đi bộ',
    pos: [46, 2.2, 48],
    target: [4, 24, 6],
    sliceIndex: FLOORS.length,
    showBasement: false,
  },
  zigzag: {
    label: 'Góc răng cưa VK3',
    pos: [64, 48, 62],
    target: [18, 42, 6],
    sliceIndex: FLOORS.length,
    showBasement: false,
  },
  canopy: {
    label: 'Mái sảnh Canopy',
    pos: [34, 14, 44],
    target: [6, 5, 13],
    sliceIndex: FLOORS.length,
    showBasement: false,
  },
  floor12: {
    label: 'Sàn tầng 12 (Ô trống)',
    pos: [-48, 64, -36],
    target: [-17, 42.5, -6.5],
    sliceIndex: 16, // Cắt ngay trên Tầng 12 (T12 là index 15, hiện tới 16)
    showBasement: false,
  },
  basement: {
    label: 'Mặt cắt 4 Tầng hầm',
    pos: [-66, 22, 46],
    target: [-14, -7.5, -2],
    sliceIndex: 4, // Hiện trọn vẹn 4 tầng hầm B4 -> B1 + đường dốc DD1
    showBasement: true,
    lighting: 'day',
  },
  ramp: {
    label: 'Đường dốc xuống hầm',
    pos: [-28, 16, -44],
    target: [-14, -1.5, -13],
    sliceIndex: FLOORS.length,
    showBasement: false,
    lighting: 'day',
  },
  nightHero: {
    label: 'Chiếu sáng đêm PA2',
    pos: [86, 46, 88],
    target: [2, 38, 0],
    sliceIndex: FLOORS.length,
    showBasement: false,
    lighting: 'night_dmx',
  },
};
