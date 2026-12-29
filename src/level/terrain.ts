/** Terrain kinds of the original game. */
export const TERRAINS = ['void', 'solid', 'water', 'ice', 'spring'] as const;
export type Terrain = (typeof TERRAINS)[number];

export function isTerrain(value: unknown): value is Terrain {
  return TERRAINS.includes(value as Terrain);
}

/** Terrain that stops movement; springs also launch whoever lands on them. */
export function isBlocking(terrain: Terrain): boolean {
  return terrain === 'solid' || terrain === 'ice' || terrain === 'spring';
}
