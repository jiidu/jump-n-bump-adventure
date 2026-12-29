/** Kinds of light a tile can give, chosen with its `light` property in Tiled. */
export const LIGHT_KINDS = ['mushroom', 'crystal', 'waterfall', 'ice'] as const;
export type LightKind = (typeof LIGHT_KINDS)[number];

export function isLightKind(value: unknown): value is LightKind {
  return LIGHT_KINDS.includes(value as LightKind);
}
