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
  // Khối tháp nổi (chính xác theo A-3.01..A-3.04 & A-4.02..A-4.03):
  // - Khối dưới (T1-T12, +0.0m -> +45.5m): X1-X8, mặt Bắc nhô 2.8m quá trục Y3 (-15.2)
  // - Khối trên (T13-T22 & Tum, +45.5m -> +89.2m): giật lùi cạnh Tây 8.4m (X1->X2) và cạnh Bắc 2.8m về đúng trục Y3 (-12.4)
  tower: {
    minX: toWorldX(7.8) - 1.4,       // -28.2 (T1-T12)
    maxX: toWorldX(61.4) + 1.4,      // +28.2
    minZ: toWorldZ(30.9) - 2.6,      // -15.0 (T1-T12: 2 cánh mặt Bắc nhô 2600mm quá trục Y3 theo A-6.37 KEY PLAN 1)
    maxZ: toWorldZ(6.1) + 1.4,       // +13.8
    width: 56.4,
    depth: 28.8,
    chamfer: 10.0,                   // Góc vát răng cưa Đông Nam 10.0m x 10.0m (4 bậc x 2.5m theo chính xác A-6.37 VK3)
    zigzagSteps: 4,                  // Đúng 4 bậc răng cưa (8 cạnh vuông góc 2500mm = 1300 + 1200)
    zigzagStepSize: 2.5,             // Mỗi bậc 2.50m x 2.50m (A-6.37 KEY PLAN 1)
    setbackFloor: 13,                // Tầng bắt đầu thu hẹp góc Tây Bắc & mặt Bắc (+45.5m)
    upperMinX: toWorldX(16.2) - 1.4, // -19.8 (giật lùi cạnh Tây 8.4m từ -28.2: X1->X2)
    upperMinZ: toWorldZ(30.9),       // -12.4 (mép Bắc T13-T22 phẳng tại trục Y3, giật lùi 2600mm theo A-6.38 KEY PLAN 2)
    rearCoreMinX: toWorldX(31.2),    // -3.4 (điểm 14-15 trên KEY PLAN 1: hết cánh Tây 23.55m)
    rearCoreMaxX: toWorldX(45.2),    // +10.6 (điểm 12-13 trên KEY PLAN 1: đầu cánh Đông 17.65m)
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
      minZ: toWorldZ(30.9) - 2.6,     // -15.00 (mép Bắc khối tháp T1-T12)
      maxZ: toWorldZ(18.9),           // -0.40  (trục Y2)
      elevation: 1.55,                // +1.550m đảm bảo thông thủy > 2.5m
    },
  },
};

// Hệ bể kết cấu ngầm, phòng kỹ thuật (Trạm biến áp, Máy phát, Bơm) & Lõi thang máy hầm
// Trích xuất chính xác từ KT (A-2B.01..04) & KC (KC-8.01, KC-8.04, KC-8.07, KC-8.10)
export const BASEMENT_SYSTEMS = {
  // Các bể kết cấu BTCT chống thấm (tọa độ theo hệ lưới GX, GY mét)
  tanks: [
    {
      id: 'fire_tank_main',
      floor: 'B2',
      label: 'BỂ PCCC 270m³',
      color: 0xef4444,
      gx1: 7.8, gx2: 32.6, gy1: 38.9, gy2: 43.1,
      height: 3.1,
    },
    {
      id: 'fire_tank_ext',
      floor: 'B2',
      label: '',
      color: 0xef4444,
      gx1: 27.9, gx2: 32.6, gy1: 33.2, gy2: 38.9,
      height: 3.1,
    },
    {
      id: 'raw_water_tank',
      floor: 'B2',
      label: 'BỂ NƯỚC THÔ 350m³',
      color: 0x0284c7,
      gx1: 32.6, gx2: 54.6, gy1: 33.2, gy2: 43.1,
      height: 3.1,
    },
    {
      id: 'clean_water_tank',
      floor: 'B2',
      label: 'BỂ NƯỚC TINH 100m³',
      color: 0x38bdf8,
      gx1: 59.0, gx2: 67.0, gy1: 33.2, gy2: 42.8,
      height: 3.1,
    },
    {
      id: 'wwtp_tank',
      floor: 'B3',
      label: 'BỂ XLNT 260m³/NG.Đ',
      color: 0x10b981,
      gx1: 8.3, gx2: 49.2, gy1: 0.9, gy2: 5.85,
      height: 3.85, // Đáy từ sàn B3 (-11.4m) xuyên lên cốt -7.45m Hầm 2 (KC-8.10)
    },
  ],

  // Các phòng kỹ thuật & Trạm biến áp theo từng tầng hầm (A-2B.01..04)
  techRooms: [
    // Tầng Hầm 1 (-5.0m): Trạm biến áp, Máy phát, Hạ thế, Bơm PCCC, Điều khiển
    { floor: 'B1', label: 'P. BƠM PCCC', type: 'pump', color: 0xf97316, gx1: 8.0, gx2: 24.8, gy1: 38.9, gy2: 43.1, h: 4.5 },
    { floor: 'B1', label: 'P. MÁY PHÁT (G1-G2)', type: 'generator', color: 0xeab308, gx1: 25.2, gx2: 36.2, gy1: 36.2, gy2: 43.1, h: 4.5 },
    { floor: 'B1', label: 'BỒN DẦU NGÀY', type: 'oil', color: 0xd97706, gx1: 25.2, gx2: 33.5, gy1: 33.6, gy2: 36.0, h: 3.2 },
    { floor: 'B1', label: 'P. HẠ THẾ (LV)', type: 'lv', color: 0x6366f1, gx1: 36.8, gx2: 51.4, gy1: 36.2, gy2: 43.1, h: 4.5 },
    { floor: 'B1', label: 'TRẠM BIẾN ÁP KHÔ', type: 'transformer', color: 0xf59e0b, gx1: 52.0, gx2: 58.6, gy1: 35.8, gy2: 43.1, h: 4.5 },
    { floor: 'B1', label: 'P. TRUNG THẾ (MV)', type: 'mv', color: 0xa855f7, gx1: 58.8, gx2: 61.5, gy1: 35.8, gy2: 43.1, h: 4.5 },
    { floor: 'B1', label: 'P. ĐIỀU KHIỂN / SERVER', type: 'server', color: 0x14b8a6, gx1: 11.4, gx2: 16.0, gy1: 18.9, gy2: 30.5, h: 4.2 },

    // Tầng Hầm 2 (-8.2m): Phòng Bơm cấp nước & Phòng KT XLNT
    { floor: 'B2', label: 'P. BƠM CẤP NƯỚC', type: 'pump', color: 0x0ea5e9, gx1: 54.8, gx2: 58.8, gy1: 33.2, gy2: 43.1, h: 3.0 },
    { floor: 'B2', label: 'P. KT XLNT', type: 'wwtp_room', color: 0x059669, gx1: 49.4, gx2: 53.5, gy1: 0.9, gy2: 5.85, h: 3.0 },

    // Tầng Hầm 3 (-11.4m): Phòng KT XLNT
    { floor: 'B3', label: 'P. KT XLNT', type: 'wwtp_room', color: 0x059669, gx1: 49.4, gx2: 53.5, gy1: 0.9, gy2: 5.85, h: 3.0 },

    // Phòng quạt cấp / quạt thải xuyên 4 tầng hầm (TG1, TG2, TG5)
    { floor: 'ALL', label: 'TG2 P. QUẠT THẢI', type: 'fan', color: 0x64748b, gx1: 0.9, gx2: 7.5, gy1: 38.9, gy2: 43.1, h: 2.9 },
    { floor: 'ALL', label: 'TG1 P. QUẠT CẤP', type: 'fan', color: 0x64748b, gx1: 0.9, gx2: 7.5, gy1: 0.9, gy2: 5.9, h: 2.9 },
    { floor: 'ALL', label: 'TG5 P. QUẠT CẤP', type: 'fan', color: 0x64748b, gx1: 61.8, gx2: 67.0, gy1: 39.2, gy2: 43.1, h: 2.9 },
  ],

  // Hệ lõi thang máy & cầu thang bộ dưới 4 tầng hầm (A-2B.01..04)
  cores: {
    // Cụm lõi thang chính CLT (trục X3-X5, Y2-Y3): TMPC + P1..P4 + P5..P9 + TH2
    fireLift: { label: 'TM PCCC', gx1: 25.4, gx2: 28.4, gy1: 25.2, gy2: 29.8 },
    westBank: { label: 'THANG P1–P4', count: 4, gx1: 28.6, gx2: 31.4, gy1: 19.4, gy2: 28.6 },
    eastBank: { label: 'THANG P5–P9', count: 5, gx1: 34.6, gx2: 37.4, gy1: 19.4, gy2: 29.8 },
    stairTH2: { label: 'THANG BỘ TH2', gx1: 38.2, gx2: 43.6, gy1: 19.4, gy2: 25.0 },
    stairTH3: { label: 'THANG BỘ TH3', gx1: 8.2, gx2: 11.2, gy1: 20.0, gy2: 25.8 },
    stairTH4: { label: 'THANG BỘ TH4', gx1: 62.2, gx2: 66.8, gy1: 31.0, gy2: 37.6 },
    serviceLift: { label: 'TM HÀNG PB', gx1: 56.6, gx2: 60.8, gy1: 24.8, gy2: 28.8 },
  },

  // Thông số chi tiết 4 cầu thang bộ từ A-5.13 (TH1), A-5.16 (TH2), A-5.19 (TH3), A-5.20 (TH4)
  staircases: [
    {
      id: 'TH1',
      label: 'THANG BỘ TH1',
      axis: 'NS', // 2 vế chạy song song theo phương Bắc-Nam
      gx1: 25.0, gx2: 28.5, gy1: 19.1, gy2: 25.4,
      flightWidth: 1.45,
      wellGap: 0.20,
      treadDepth: 0.28,
      floors: 'ALL_TO_TUM', // Hầm B4 -> Tầng Tum
    },
    {
      id: 'TH2',
      label: 'THANG BỘ TH2',
      axis: 'EW', // 2 vế chạy song song theo phương Đông-Tây
      gx1: 37.6, gx2: 44.0, gy1: 19.3, gy2: 22.8,
      flightWidth: 1.425,
      wellGap: 0.20,
      treadDepth: 0.28,
      floors: 'ALL_TO_TUM', // Hầm B4 -> Tầng Tum
    },
    {
      id: 'TH3',
      label: 'THANG BỘ TH3',
      axis: 'NS', // 2 vế chạy Bắc-Nam sát trục X1
      gx1: 7.9, gx2: 11.05, gy1: 19.5, gy2: 26.8,
      flightWidth: 1.275,
      wellGap: 0.20,
      treadDepth: 0.28,
      floors: 'BASEMENT_TO_T1', // Hầm B4 -> Tầng 1
    },
    {
      id: 'TH4',
      label: 'THANG BỘ TH4',
      axis: 'NS', // 2 vế chạy Bắc-Nam sát trục X9 (góc Đông Bắc)
      gx1: 63.5, gx2: 66.95, gy1: 31.1, gy2: 38.8,
      flightWidth: 1.275,
      wellGap: 0.20,
      treadDepth: 0.28,
      floors: 'BASEMENT_TO_T1', // Hầm B4 -> Tầng 1
    },
  ],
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
  lobbyDoor: {
    label: 'Cửa sảnh X Tower',
    pos: [-4.5, 2.8, 25.5],
    target: [-4.5, 2.2, 12.8],
    sliceIndex: FLOORS.length,
    showBasement: false,
    lighting: 'day',
  },
  lobbyInterior: {
    label: 'Nội thất Sảnh T1',
    pos: [5.2, 1.9, 9.8],
    target: [-6.8, 1.8, 4.2],
    sliceIndex: FLOORS.length,
    showBasement: false,
    lighting: 'day',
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
  coreView: {
    label: 'Lõi thang & WC',
    pos: [14, 48, 30],
    target: [2, 20, -6],
    sliceIndex: 10, // Cắt ngang tầng văn phòng điển hình (T6) để thấy rõ lõi thang, cầu thang, WC & vách kính
    showBasement: false,
    lighting: 'day',
  },
  mepView: {
    label: 'Đường ống MEP & PCCC',
    pos: [58, 38, 62],
    target: [4, 24, -4],
    sliceIndex: FLOORS.length,
    showBasement: true,
    hideFacade: true, // Tắt mặt dựng kính để nhìn xuyên suốt toàn bộ hệ thống ống MEP từ hầm lên mái!
    lighting: 'day',
  },
  hotelT21: {
    label: 'Tầng 21 (Khách sạn)',
    pos: [12, 108, 42],
    target: [2, 76.5, 0],
    sliceIndex: 25, // Cắt đúng Tầng 21 để thấy rõ 20 phòng KS + WC từng phòng + lõi thang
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
