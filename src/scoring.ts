import type { Voxel, Vector3, VibeVector, DirectorPlan, ScoreResult, AxisComparison } from './types.js';
import { positionKey } from './grid.js';

export function calculateStructureScore(
  playerVoxels: readonly Voxel[],
  targetVoxels: readonly Voxel[],
): number {
  const playerSet = new Set(playerVoxels.map(v => positionKey(v.pos)));
  const targetSet = new Set(targetVoxels.map(v => positionKey(v.pos)));

  let intersection = 0;
  for (const key of playerSet) {
    if (targetSet.has(key)) intersection++;
  }

  const union = new Set([...playerSet, ...targetSet]).size;
  return union === 0 ? 0 : Math.round((intersection / union) * 100);
}

function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const cleaned = hex.replace('#', '');
  const r = parseInt(cleaned.substring(0, 2), 16) / 255;
  const g = parseInt(cleaned.substring(2, 4), 16) / 255;
  const b = parseInt(cleaned.substring(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;

  if (max === min) {
    return { h: 0, s: 0, l };
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

  let h: number;
  if (max === r) {
    h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  } else if (max === g) {
    h = ((b - r) / d + 2) / 6;
  } else {
    h = ((r - g) / d + 4) / 6;
  }

  return { h: h * 360, s, l };
}

function analyseWarmth(voxels: readonly Voxel[]): number {
  if (voxels.length === 0) return 2;

  let warmCount = 0;
  let total = 0;

  for (const v of voxels) {
    const { h, s } = hexToHsl(v.color);
    if (s < 0.1) {
      warmCount += 0.5;
    } else if (h <= 60 || h >= 330) {
      warmCount += 1;
    }
    total += 1;
  }

  return Math.round((warmCount / total) * 4);
}

function analyseDensity(voxels: readonly Voxel[], gridSize: Vector3): number {
  const totalCells = gridSize[0] * gridSize[1] * gridSize[2];
  if (totalCells === 0) return 0;
  const ratio = voxels.length / totalCells;
  return Math.round(Math.sqrt(ratio) * 4);
}

function analyseFocus(voxels: readonly Voxel[], gridSize: Vector3): number {
  if (voxels.length === 0) return 2;

  let cx = 0, cy = 0, cz = 0;
  for (const v of voxels) {
    cx += v.pos[0];
    cy += v.pos[1];
    cz += v.pos[2];
  }
  cx /= voxels.length;
  cy /= voxels.length;
  cz /= voxels.length;

  let totalDist = 0;
  for (const v of voxels) {
    const dx = v.pos[0] - cx;
    const dy = v.pos[1] - cy;
    const dz = v.pos[2] - cz;
    totalDist += Math.sqrt(dx * dx + dy * dy + dz * dz);
  }
  const avgDist = totalDist / voxels.length;

  const maxAvgDist = (Math.sqrt(3) * Math.max(...gridSize)) / 2;
  if (maxAvgDist === 0) return 4;

  const normDist = Math.min(1, avgDist / maxAvgDist);
  return Math.round((1 - normDist) * 4);
}

function analyseRandomness(voxels: readonly Voxel[]): number {
  if (voxels.length <= 1) return 2;

  const posSet = new Set(voxels.map(v => positionKey(v.pos)));
  const offsets: Vector3[] = [
    [1, 0, 0], [-1, 0, 0],
    [0, 1, 0], [0, -1, 0],
    [0, 0, 1], [0, 0, -1],
  ];

  let connected = 0;
  for (const v of voxels) {
    for (const off of offsets) {
      const nk = positionKey([
        v.pos[0] + off[0],
        v.pos[1] + off[1],
        v.pos[2] + off[2],
      ]);
      if (posSet.has(nk)) {
        connected++;
        break;
      }
    }
  }

  const connectedRatio = connected / voxels.length;
  return Math.round((1 - connectedRatio) * 4);
}

function analyseSaturation(voxels: readonly Voxel[]): number {
  if (voxels.length === 0) return 0;

  let totalSat = 0;
  for (const v of voxels) {
    totalSat += hexToHsl(v.color).s;
  }

  return Math.round((totalSat / voxels.length) * 4);
}

function analyseVerticality(voxels: readonly Voxel[]): number {
  if (voxels.length <= 1) return 2;

  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;

  for (const v of voxels) {
    if (v.pos[0] < minX) minX = v.pos[0];
    if (v.pos[0] > maxX) maxX = v.pos[0];
    if (v.pos[1] < minY) minY = v.pos[1];
    if (v.pos[1] > maxY) maxY = v.pos[1];
    if (v.pos[2] < minZ) minZ = v.pos[2];
    if (v.pos[2] > maxZ) maxZ = v.pos[2];
  }

  const ySpan = maxY - minY + 1;
  const xSpan = maxX - minX + 1;
  const zSpan = maxZ - minZ + 1;
  const avgHorizontalSpan = (xSpan + zSpan) / 2;

  if (avgHorizontalSpan === 0) return 2;

  const ratio = ySpan / avgHorizontalSpan;
  return Math.min(4, Math.round(ratio * 2));
}

export function deriveVibeVector(voxels: readonly Voxel[], gridSize: Vector3): VibeVector {
  return {
    warmth: analyseWarmth(voxels),
    density: analyseDensity(voxels, gridSize),
    focus: analyseFocus(voxels, gridSize),
    randomness: analyseRandomness(voxels),
    saturation: analyseSaturation(voxels),
    verticality: analyseVerticality(voxels),
  };
}

export function computeVibeScore(player: VibeVector, target: VibeVector): number {
  const axes: (keyof VibeVector)[] = [
    'warmth', 'density', 'focus', 'randomness', 'saturation', 'verticality',
  ];

  let totalDelta = 0;
  for (const axis of axes) {
    totalDelta += Math.abs(player[axis] - target[axis]);
  }

  return Math.round((1 - totalDelta / 24) * 100);
}

export function calculateScores(
  playerVoxels: readonly Voxel[],
  plan: DirectorPlan,
): ScoreResult {
  const structureScore = calculateStructureScore(playerVoxels, plan.voxels);

  const playerVibeVector = deriveVibeVector(playerVoxels, plan.grid_size);
  const vibeScore = computeVibeScore(playerVibeVector, plan.vibe_vector);

  const axes: (keyof VibeVector)[] = [
    'warmth', 'density', 'focus', 'randomness', 'saturation', 'verticality',
  ];

  const axisComparisons: AxisComparison[] = axes.map(axis => ({
    axis,
    target: plan.vibe_vector[axis],
    actual: playerVibeVector[axis],
    delta: playerVibeVector[axis] - plan.vibe_vector[axis],
  }));

  return {
    structureScore,
    vibeScore,
    totalScore: Math.round(structureScore * 0.6 + vibeScore * 0.4),
    playerVibeVector,
    axisComparisons,
  };
}
