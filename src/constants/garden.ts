import { GardenCatalogItem } from '../types';

export interface GardenLevelTier {
  level: number;
  title: string;
  emoji: string;
  minXp: number;
}

export const GARDEN_LEVEL_MILESTONES: GardenLevelTier[] = [
  { level: 1, title: 'Seed', emoji: '🌱', minXp: 0 },
  { level: 5, title: 'Sprout', emoji: '🍀', minXp: 400 },
  { level: 10, title: 'Bud', emoji: '🌷', minXp: 1200 },
  { level: 15, title: 'Bloom', emoji: '🌸', minXp: 2400 },
  { level: 20, title: 'Blossom', emoji: '🌺', minXp: 3800 },
  { level: 30, title: 'Garden Keeper', emoji: '🌿', minXp: 6500 },
  { level: 40, title: 'Forest Spirit', emoji: '🦋', minXp: 10000 },
  { level: 50, title: 'Garden Legend', emoji: '🦌', minXp: 15000 },
];

export function computeGardenLevel(xp: number): {
  level: number;
  title: string;
  emoji: string;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPercent: number;
} {
  // Each level requires 150 + level*30 XP roughly, or clean 200 XP step scaling
  let level = 1;
  let remaining = Math.max(0, Math.floor(xp));
  let step = 120;
  while (remaining >= step && level < 99) {
    remaining -= step;
    level += 1;
    step = 120 + (level - 1) * 30;
  }

  let tier = GARDEN_LEVEL_MILESTONES[0];
  for (const m of GARDEN_LEVEL_MILESTONES) {
    if (level >= m.level) tier = m;
  }

  return {
    level,
    title: tier.title,
    emoji: tier.emoji,
    currentLevelXp: remaining,
    nextLevelXp: step,
    progressPercent: Math.min(100, Math.round((remaining / step) * 100)),
  };
}

export const GARDEN_CATALOG: GardenCatalogItem[] = [
  {
    id: 'daisy',
    name: 'Daisy',
    emoji: '🌼',
    cost: 10,
    description: 'Bright meadow petals for calm mornings.',
    category: 'flower',
  },
  {
    id: 'pink_tulip',
    name: 'Pink tulip',
    emoji: '🌷',
    cost: 12,
    description: 'A little more every day.',
    category: 'flower',
  },
  {
    id: 'lucky_clover',
    name: 'Lucky clover',
    emoji: '🍀',
    cost: 10,
    description: 'Three leaves, steady rhythm.',
    category: 'flower',
  },
  {
    id: 'cherry_blossom',
    name: 'Sakura branch',
    emoji: '🌸',
    cost: 18,
    description: 'Soft rose blossoms along your path.',
    category: 'flower',
  },
  {
    id: 'sunflower',
    name: 'Sunflower',
    emoji: '🌻',
    cost: 20,
    description: 'Faces the morning light.',
    category: 'flower',
  },
  {
    id: 'bunny',
    name: 'Bunny',
    emoji: '🐇',
    cost: 25,
    description: 'Quiet garden companion.',
    category: 'companion',
  },
  {
    id: 'duckling',
    name: 'Duckling',
    emoji: '🐥',
    cost: 25,
    description: 'Follows along on steady days.',
    category: 'companion',
  },
  {
    id: 'butterfly',
    name: 'Monarch',
    emoji: '🦋',
    cost: 30,
    description: 'Flutters lightly across the garden.',
    category: 'companion',
  },
];
