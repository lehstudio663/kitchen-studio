/**
 * The single place millimetres become scene units. Everything in the 3D view goes through here:
 * one scene unit is one metre. Nothing else in the 3D code divides by 1000.
 */
export const MM_PER_UNIT = 1000;

export const mm = (v: number): number => v / MM_PER_UNIT;
