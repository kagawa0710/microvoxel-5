import { describe, it, expect } from 'vitest';
import { calculateStructureScore, calculateScores, deriveVibeVector, computeVibeScore } from '../src/scoring.js';
import type { Voxel, DirectorPlan, VibeVector, Vector3 } from '../src/types.js';

const mkVoxel = (x: number, y: number, z: number, color = '#FF0000', type: Voxel['type'] = 'standard'): Voxel => ({
  pos: [x, y, z],
  color,
  type,
});

const GRID_5: Vector3 = [5, 5, 5];

describe('calculateStructureScore', () => {
  it('returns 100 for identical sets', () => {
    const voxels = [mkVoxel(0, 0, 0), mkVoxel(1, 1, 1)];
    expect(calculateStructureScore(voxels, voxels)).toBe(100);
  });

  it('returns 0 for completely disjoint sets', () => {
    const a = [mkVoxel(0, 0, 0)];
    const b = [mkVoxel(4, 4, 4)];
    expect(calculateStructureScore(a, b)).toBe(0);
  });

  it('returns 0 for two empty sets', () => {
    expect(calculateStructureScore([], [])).toBe(0);
  });

  it('computes partial overlap correctly', () => {
    const player = [mkVoxel(0, 0, 0), mkVoxel(1, 1, 1)];
    const target = [mkVoxel(0, 0, 0), mkVoxel(2, 2, 2)];
    expect(calculateStructureScore(player, target)).toBe(33);
  });
});

describe('calculateScores', () => {
  it('returns a ScoreResult with playerVibeVector and axisComparisons', () => {
    const plan: DirectorPlan = {
      grid_size: [5, 5, 5],
      voxels: [mkVoxel(0, 0, 0)],
      vibe_vector: { warmth: 2, density: 2, focus: 2, randomness: 2, saturation: 2, verticality: 2 },
      vibe_prompt: 'test',
    };
    const result = calculateScores([mkVoxel(0, 0, 0)], plan);
    expect(result.structureScore).toBe(100);
    expect(result).toHaveProperty('vibeScore');
    expect(result).toHaveProperty('totalScore');
    expect(result).toHaveProperty('playerVibeVector');
    expect(result).toHaveProperty('axisComparisons');
    expect(result.axisComparisons).toHaveLength(6);
    expect(result.axisComparisons[0]).toHaveProperty('axis');
    expect(result.axisComparisons[0]).toHaveProperty('target');
    expect(result.axisComparisons[0]).toHaveProperty('actual');
    expect(result.axisComparisons[0]).toHaveProperty('delta');
  });

  it('produces deterministic results', () => {
    const plan: DirectorPlan = {
      grid_size: [5, 5, 5],
      voxels: [mkVoxel(0, 0, 0), mkVoxel(1, 0, 0)],
      vibe_vector: { warmth: 4, density: 1, focus: 3, randomness: 1, saturation: 4, verticality: 2 },
      vibe_prompt: 'test',
    };
    const voxels = [mkVoxel(0, 0, 0), mkVoxel(1, 0, 0)];
    const a = calculateScores(voxels, plan);
    const b = calculateScores(voxels, plan);
    expect(a).toEqual(b);
  });
});

describe('deriveVibeVector', () => {
  it('returns defined defaults for empty voxels', () => {
    const v = deriveVibeVector([], GRID_5);
    expect(v.warmth).toBe(2);
    expect(v.density).toBe(0);
    expect(v.focus).toBe(2);
    expect(v.randomness).toBe(2);
    expect(v.saturation).toBe(0);
    expect(v.verticality).toBe(2);
  });

  it('all-red voxels produce high warmth', () => {
    const reds = [mkVoxel(0, 0, 0, '#FF0000'), mkVoxel(1, 0, 0, '#FF3300'), mkVoxel(2, 0, 0, '#FF6600')];
    const v = deriveVibeVector(reds, GRID_5);
    expect(v.warmth).toBe(4);
  });

  it('all-blue voxels produce low warmth', () => {
    const blues = [mkVoxel(0, 0, 0, '#0000FF'), mkVoxel(1, 0, 0, '#0033FF'), mkVoxel(2, 0, 0, '#0066FF')];
    const v = deriveVibeVector(blues, GRID_5);
    expect(v.warmth).toBe(0);
  });

  it('full grid yields density 4, empty yields 0', () => {
    const grid: Vector3 = [2, 2, 2];
    const full: Voxel[] = [];
    for (let x = 0; x < 2; x++)
      for (let y = 0; y < 2; y++)
        for (let z = 0; z < 2; z++)
          full.push(mkVoxel(x, y, z));

    expect(deriveVibeVector(full, grid).density).toBe(4);
    expect(deriveVibeVector([], grid).density).toBe(0);
  });

  it('single cluster has higher focus than scattered', () => {
    const cluster = [mkVoxel(2, 2, 2), mkVoxel(2, 2, 3), mkVoxel(2, 3, 2)];
    const scattered = [mkVoxel(0, 0, 0), mkVoxel(4, 4, 4), mkVoxel(0, 4, 0)];
    const grid: Vector3 = [5, 5, 5];

    const focusCluster = deriveVibeVector(cluster, grid).focus;
    const focusScattered = deriveVibeVector(scattered, grid).focus;
    expect(focusCluster).toBeGreaterThan(focusScattered);
  });

  it('connected chain has lower randomness than isolated voxels', () => {
    const chain = [mkVoxel(0, 0, 0), mkVoxel(1, 0, 0), mkVoxel(2, 0, 0), mkVoxel(3, 0, 0)];
    const isolated = [mkVoxel(0, 0, 0), mkVoxel(2, 2, 2), mkVoxel(4, 4, 4), mkVoxel(0, 4, 0)];

    const randomChain = deriveVibeVector(chain, GRID_5).randomness;
    const randomIsolated = deriveVibeVector(isolated, GRID_5).randomness;
    expect(randomChain).toBeLessThan(randomIsolated);
  });

  it('vivid colours have higher saturation than grey', () => {
    const vivid = [mkVoxel(0, 0, 0, '#FF0000'), mkVoxel(1, 0, 0, '#00FF00'), mkVoxel(2, 0, 0, '#0000FF')];
    const grey = [mkVoxel(0, 0, 0, '#808080'), mkVoxel(1, 0, 0, '#A0A0A0'), mkVoxel(2, 0, 0, '#C0C0C0')];

    const satVivid = deriveVibeVector(vivid, GRID_5).saturation;
    const satGrey = deriveVibeVector(grey, GRID_5).saturation;
    expect(satVivid).toBeGreaterThan(satGrey);
  });

  it('tall column has higher verticality than flat plane', () => {
    const column = [mkVoxel(2, 0, 2), mkVoxel(2, 1, 2), mkVoxel(2, 2, 2), mkVoxel(2, 3, 2), mkVoxel(2, 4, 2)];
    const flat = [
      mkVoxel(0, 0, 0), mkVoxel(1, 0, 0), mkVoxel(2, 0, 0), mkVoxel(3, 0, 0), mkVoxel(4, 0, 0),
      mkVoxel(0, 0, 1), mkVoxel(1, 0, 1), mkVoxel(2, 0, 1), mkVoxel(3, 0, 1), mkVoxel(4, 0, 1),
    ];

    const vertColumn = deriveVibeVector(column, GRID_5).verticality;
    const vertFlat = deriveVibeVector(flat, GRID_5).verticality;
    expect(vertColumn).toBeGreaterThan(vertFlat);
  });
});

describe('computeVibeScore', () => {
  it('returns 100 for identical vectors', () => {
    const v: VibeVector = { warmth: 3, density: 2, focus: 1, randomness: 4, saturation: 0, verticality: 3 };
    expect(computeVibeScore(v, v)).toBe(100);
  });

  it('returns 0 for maximally different vectors', () => {
    const a: VibeVector = { warmth: 0, density: 0, focus: 0, randomness: 0, saturation: 0, verticality: 0 };
    const b: VibeVector = { warmth: 4, density: 4, focus: 4, randomness: 4, saturation: 4, verticality: 4 };
    expect(computeVibeScore(a, b)).toBe(0);
  });

  it('computes expected partial match', () => {
    const a: VibeVector = { warmth: 2, density: 2, focus: 2, randomness: 2, saturation: 2, verticality: 2 };
    const b: VibeVector = { warmth: 3, density: 3, focus: 3, randomness: 3, saturation: 3, verticality: 3 };
    // totalDelta = 6, score = round((1 - 6/24) * 100) = round(75) = 75
    expect(computeVibeScore(a, b)).toBe(75);
  });

  it('computes asymmetric partial match', () => {
    const a: VibeVector = { warmth: 0, density: 4, focus: 2, randomness: 1, saturation: 3, verticality: 4 };
    const b: VibeVector = { warmth: 4, density: 0, focus: 2, randomness: 3, saturation: 1, verticality: 0 };
    // deltas: 4+4+0+2+2+4 = 16, score = round((1 - 16/24) * 100) = round(33.33) = 33
    expect(computeVibeScore(a, b)).toBe(33);
  });
});
