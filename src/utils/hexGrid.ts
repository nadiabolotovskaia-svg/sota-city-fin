import {
  CITY_CONFIG,
  ChannelProfile,
  DEMO_PROFILE_SEEDS,
  FOUNDER_PROFILE_SEED,
} from '../config/cityConfig';

export interface HexCell {
  id: number;
  q: number;
  r: number;
  x: number;
  y: number;
  isCoreVIP: boolean;
  verts: Float32Array;
  clusterVerts: Float32Array;
}

export interface CameraState {
  x: number;
  y: number;
  scale: number;
}

export interface OwnerCluster {
  profile: ChannelProfile;
  cells: HexCell[];
  clusterCellVerts: Float32Array[];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  centerX: number;
  centerY: number;
  coordSet: Set<string>;
}

const SQRT3 = Math.sqrt(3);

// Precompute unit pointy-top hex offsets once at module load
const UNIT_COS = new Float64Array(6);
const UNIT_SIN = new Float64Array(6);
for (let i = 0; i < 6; i++) {
  const angle = (Math.PI / 180) * (60 * i - 30);
  UNIT_COS[i] = Math.cos(angle);
  UNIT_SIN[i] = Math.sin(angle);
}

// Pointy-top hex axial directions
export const HEX_DIRS: ReadonlyArray<[number, number]> = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];

// Edge i (vertex i -> (i+1)%6 for pointy-top hex) matches axial neighbor direction:
export const EDGE_TO_DIR: ReadonlyArray<[number, number]> = [
  [1, 0],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [0, -1],
  [1, -1],
];

const EDGE_NORMAL_COS = new Float64Array(6);
const EDGE_NORMAL_SIN = new Float64Array(6);
for (let i = 0; i < 6; i++) {
  const theta = (Math.PI / 180) * (60 * i);
  EDGE_NORMAL_COS[i] = Math.cos(theta);
  EDGE_NORMAL_SIN[i] = Math.sin(theta);
}

export function coordKey(q: number, r: number): string {
  return `${q},${r}`;
}

export function axialToPixel(q: number, r: number, radius: number): { x: number; y: number } {
  const x = radius * SQRT3 * (q + r / 2);
  const y = radius * 1.5 * r;
  return { x, y };
}

export function pixelToAxial(wx: number, wy: number, radius: number): { q: number; r: number } {
  const qf = ((SQRT3 / 3) * wx - (1 / 3) * wy) / radius;
  const rf = ((2 / 3) * wy) / radius;
  return axialRound(qf, rf);
}

function axialRound(qf: number, rf: number): { q: number; r: number } {
  const sf = -qf - rf;
  let q = Math.round(qf);
  let r = Math.round(rf);
  const s = Math.round(sf);

  const qDiff = Math.abs(q - qf);
  const rDiff = Math.abs(r - rf);
  const sDiff = Math.abs(s - sf);

  if (qDiff > rDiff && qDiff > sDiff) {
    q = -r - s;
  } else if (rDiff > sDiff) {
    r = -q - s;
  }
  return { q, r };
}

export function getHexVertices(cx: number, cy: number, radius: number): Array<[number, number]> {
  const verts: Array<[number, number]> = [];
  for (let i = 0; i < 6; i++) {
    verts.push([cx + radius * UNIT_COS[i], cy + radius * UNIT_SIN[i]]);
  }
  return verts;
}

function buildHexVerts(cx: number, cy: number, radius: number): Float32Array {
  const arr = new Float32Array(12);
  for (let i = 0; i < 6; i++) {
    arr[i * 2] = cx + radius * UNIT_COS[i];
    arr[i * 2 + 1] = cy + radius * UNIT_SIN[i];
  }
  return arr;
}

export interface SpiralGridData {
  cells: HexCell[];
  coordToId: Map<string, number>;
  buckets: Map<string, number[]>;
  bucketSize: number;
  cityBoundRadius: number;
}

export function generateSpiralGrid(
  totalCells = CITY_CONFIG.TOTAL_CELLS,
  radius = CITY_CONFIG.HEX_RADIUS
): SpiralGridData {
  const cells: HexCell[] = [];
  const coordToId = new Map<string, number>();
  const buckets = new Map<string, number[]>();
  const bucketSize = radius * 6;
  const drawRadius = radius * 0.97;
  let maxDist = 0;

  const hexBound = totalCells <= 10267 ? 58 : Math.ceil(Math.sqrt(totalCells / 3)) + 2;
  const maxRange = hexBound + 2;

  const candidates: Array<{ q: number; r: number; x: number; y: number; dist: number }> = [];
  for (let q = -maxRange; q <= maxRange; q++) {
    for (let r = -maxRange; r <= maxRange; r++) {
      const s = -q - r;
      if (Math.max(Math.abs(q), Math.abs(r), Math.abs(s)) > hexBound) continue;
      const { x, y } = axialToPixel(q, r, radius);
      candidates.push({ q, r, x, y, dist: Math.hypot(x, y) });
    }
  }

  candidates.sort((a, b) => {
    const diff = a.dist - b.dist;
    if (Math.abs(diff) > 1e-6) return diff;
    return Math.atan2(a.y, a.x) - Math.atan2(b.y, b.x);
  });

  const count = Math.min(totalCells, candidates.length);
  for (let id = 0; id < count; id++) {
    const { q, r, x, y, dist } = candidates[id];
    if (dist > maxDist) maxDist = dist;

    const verts = buildHexVerts(x, y, drawRadius);
    cells.push({
      id,
      q,
      r,
      x,
      y,
      isCoreVIP: id >= 1 && id <= CITY_CONFIG.CORE_VIP_MAX_ID,
      verts,
      clusterVerts: verts,
    });
    coordToId.set(coordKey(q, r), id);

    const bx = Math.floor(x / bucketSize);
    const by = Math.floor(y / bucketSize);
    const bKey = `${bx},${by}`;
    const list = buckets.get(bKey);
    if (list) {
      list.push(id);
    } else {
      buckets.set(bKey, [id]);
    }
  }

  return {
    cells,
    coordToId,
    buckets,
    bucketSize,
    cityBoundRadius: maxDist + radius,
  };
}

export function getVisibleCellIds(
  grid: SpiralGridData,
  viewportWidth: number,
  viewportHeight: number,
  camera: CameraState,
  hexRadius = CITY_CONFIG.HEX_RADIUS
): number[] {
  const halfW = viewportWidth / (2 * camera.scale);
  const halfH = viewportHeight / (2 * camera.scale);
  const pad = hexRadius * 2.2;

  const minX = camera.x - halfW - pad;
  const maxX = camera.x + halfW + pad;
  const minY = camera.y - halfH - pad;
  const maxY = camera.y + halfH + pad;

  const minBx = Math.floor(minX / grid.bucketSize);
  const maxBx = Math.floor(maxX / grid.bucketSize);
  const minBy = Math.floor(minY / grid.bucketSize);
  const maxBy = Math.floor(maxY / grid.bucketSize);

  const visible: number[] = [];
  for (let bx = minBx; bx <= maxBx; bx++) {
    for (let by = minBy; by <= maxBy; by++) {
      const list = grid.buckets.get(`${bx},${by}`);
      if (!list) continue;
      for (let i = 0; i < list.length; i++) {
        const id = list[i];
        const cell = grid.cells[id];
        if (cell.x >= minX && cell.x <= maxX && cell.y >= minY && cell.y <= maxY) {
          visible.push(id);
        }
      }
    }
  }
  return visible;
}

export function buildInitialProfiles(grid: SpiralGridData): ChannelProfile[] {
  const allSeeds = [FOUNDER_PROFILE_SEED, ...DEMO_PROFILE_SEEDS];
  return allSeeds.map((seed) => {
    const cellIds = seed.axialCoords
      .map(([q, r]) => grid.coordToId.get(coordKey(q, r)))
      .filter((id): id is number => id !== undefined);
    const { axialCoords: _unused, ...rest } = seed;
    return {
      ...rest,
      cellIds,
    };
  });
}

export function groupOwnerClusters(
  profiles: ChannelProfile[],
  grid: SpiralGridData,
  hexRadius = CITY_CONFIG.HEX_RADIUS
): {
  cellToProfile: Map<number, ChannelProfile>;
  clusters: OwnerCluster[];
} {
  const cellToProfile = new Map<number, ChannelProfile>();
  const clusters: OwnerCluster[] = [];

  const outerScale = 0.97;

  for (const profile of profiles) {
    const cells: HexCell[] = [];
    const coordSet = new Set<string>();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let sumX = 0;
    let sumY = 0;

    for (const id of profile.cellIds) {
      const cell = grid.cells[id];
      if (!cell) continue;
      cellToProfile.set(id, profile);
      cells.push(cell);
      coordSet.add(coordKey(cell.q, cell.r));
      if (cell.x - hexRadius < minX) minX = cell.x - hexRadius;
      if (cell.y - hexRadius < minY) minY = cell.y - hexRadius;
      if (cell.x + hexRadius > maxX) maxX = cell.x + hexRadius;
      if (cell.y + hexRadius > maxY) maxY = cell.y + hexRadius;
      sumX += cell.x;
      sumY += cell.y;
    }

    if (cells.length > 0) {
      const clusterCellVerts: Float32Array[] =
        cells.length === 1
          ? [cells[0].verts]
          : cells.map((cell) => {
              const arr = new Float32Array(12);
              const sharedEdge = [false, false, false, false, false, false];
              for (let e = 0; e < 6; e++) {
                const [dq, dr] = EDGE_TO_DIR[e];
                sharedEdge[e] = coordSet.has(coordKey(cell.q + dq, cell.r + dr));
              }
              for (let v = 0; v < 6; v++) {
                const e1 = (v + 5) % 6;
                const e2 = v;
                const d1 = sharedEdge[e1] ? 1.0 : outerScale;
                const d2 = sharedEdge[e2] ? 1.0 : outerScale;
                const vx =
                  cell.x +
                  (d1 * EDGE_NORMAL_SIN[e2] - d2 * EDGE_NORMAL_SIN[e1]) * hexRadius;
                const vy =
                  cell.y +
                  (d2 * EDGE_NORMAL_COS[e1] - d1 * EDGE_NORMAL_COS[e2]) * hexRadius;
                arr[v * 2] = vx;
                arr[v * 2 + 1] = vy;
              }
              return arr;
            });

      clusters.push({
        profile,
        cells,
        clusterCellVerts,
        minX,
        minY,
        maxX,
        maxY,
        centerX: sumX / cells.length,
        centerY: sumY / cells.length,
        coordSet,
      });
    }
  }

  return { cellToProfile, clusters };
}
