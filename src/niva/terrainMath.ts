/**
 * Pure deterministic terrain height function for the Carpathian/Caucasus hillside showcase.
 * Guarantees a completely flat, level contact plateau under the vehicle's 4 tires
 * so every wheel sits flush on Y = 0 with zero floating or clipping.
 */
export function groundHeightAt(x: number, z: number): number {
  // Elliptical flat pad around the car (car is ~1.7m x 3.8m)
  const normR = Math.hypot(x / 3.0, z / 3.6);
  if (normR <= 1.0) {
    return 0;
  }

  // Smoothly blend from flat plateau into rolling hills
  const blend = Math.min(1, (normR - 1.0) / 1.4);
  const smoothBlend = blend * blend * (3 - 2 * blend);

  // Rolling hillside ridges (rises gently behind/right, dips slightly toward distant valley on left)
  const ridge1 = Math.sin(x * 0.085 + 0.6) * Math.cos(z * 0.07 - 0.4) * 2.1;
  const ridge2 = Math.sin(x * 0.19 - z * 0.14) * 0.65;
  const valleyDrop = Math.max(0, (x - 4) * 0.06) * -0.45 + Math.max(0, (-z - 5) * 0.09) * 0.55;
  const distantRise = Math.max(0, normR - 2.2) * 0.85;

  const rawHeight = ridge1 + ridge2 + valleyDrop + distantRise;
  return rawHeight * smoothBlend;
}

/**
 * Checks whether a point (x, z) is safely outside the vehicle parking pad
 * so scattered rocks/foliage never intersect the car or tires.
 */
export function isOutsideVehiclePad(x: number, z: number): boolean {
  return Math.hypot(x / 3.4, z / 4.0) > 1.0;
}
