import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NIVA_SPECS,
  PAINT_PRESETS,
  LIGHTING_PRESETS,
  CAMERA_PRESETS,
  getPaintPreset,
  getLightingPreset,
  getCameraPreset,
} from './config';
import { groundHeightAt, isOutsideVehiclePad } from './terrainMath';

test('NIVA_SPECS maintain physically valid VAZ-2121 proportions and ground clearance', () => {
  assert.ok(NIVA_SPECS.length > NIVA_SPECS.wheelbase);
  assert.ok(NIVA_SPECS.width > NIVA_SPECS.trackWidth);
  assert.ok(NIVA_SPECS.wheelRadius > NIVA_SPECS.rimRadius);
  assert.ok(NIVA_SPECS.chassisClearanceY > 0.2 && NIVA_SPECS.chassisClearanceY < NIVA_SPECS.wheelRadius);
  assert.equal(
    Number((NIVA_SPECS.frontAxleZ - NIVA_SPECS.rearAxleZ).toFixed(2)),
    NIVA_SPECS.wheelbase,
  );
});

test('groundHeightAt is strictly level (0) under all four tires', () => {
  const halfTrack = NIVA_SPECS.trackWidth / 2;
  const tirePositions: [number, number][] = [
    [halfTrack, NIVA_SPECS.frontAxleZ],
    [-halfTrack, NIVA_SPECS.frontAxleZ],
    [halfTrack, NIVA_SPECS.rearAxleZ],
    [-halfTrack, NIVA_SPECS.rearAxleZ],
  ];

  for (const [tx, tz] of tirePositions) {
    assert.equal(groundHeightAt(tx, tz), 0, `Tire at (${tx}, ${tz}) must rest at Y=0`);
    assert.equal(isOutsideVehiclePad(tx, tz), false);
  }
});

test('terrain rises or undulates smoothly outside the vehicle pad without abrupt jumps', () => {
  assert.equal(isOutsideVehiclePad(8, 8), true);
  const h1 = groundHeightAt(8, 8);
  const h2 = groundHeightAt(8.1, 8.1);
  assert.ok(Math.abs(h1 - h2) < 0.25, 'Terrain slope should be smooth');
  assert.notEqual(groundHeightAt(15, -18), 0);
});

test('all paint, lighting, and camera presets resolve cleanly', () => {
  assert.equal(PAINT_PRESETS.length >= 5, true);
  for (const p of PAINT_PRESETS) {
    assert.match(p.hex, /^#[0-9A-Fa-f]{6}$/);
    assert.equal(getPaintPreset(p.id).id, p.id);
  }
  for (const l of LIGHTING_PRESETS) {
    assert.match(l.bgHex, /^#[0-9A-Fa-f]{6}$/);
    assert.equal(getLightingPreset(l.id).id, l.id);
  }
  for (const c of CAMERA_PRESETS) {
    assert.equal(c.position.length, 3);
    assert.equal(c.target.length, 3);
    assert.equal(getCameraPreset(c.id).id, c.id);
  }
});
