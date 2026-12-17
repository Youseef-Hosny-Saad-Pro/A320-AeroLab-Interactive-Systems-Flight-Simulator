import test from 'node:test';
import assert from 'node:assert/strict';
import {
  casToTasKt,
  computeAtmosphere,
  computeDynamicPressurePa,
  tasToCasKt,
} from './isa';

test('ISA sea-level standard matches 101325 Pa, 15 C, 1.225 kg/m3', () => {
  const sl = computeAtmosphere(0, 0);
  assert.ok(Math.abs(sl.pressurePa - 101325) < 1);
  assert.ok(Math.abs(sl.temperatureC - 15) < 1e-6);
  assert.ok(Math.abs(sl.densityKgM3 - 1.225) < 0.001);
  assert.ok(Math.abs(sl.speedOfSoundMps - 340.294) < 0.05);
});

test('ISA FL350 tropopause conditions and +15C hot-day density drop', () => {
  const fl350 = computeAtmosphere(35000, 0);
  assert.ok(fl350.temperatureC < -50 && fl350.temperatureC > -57);
  assert.ok(fl350.pressureHpa < 250 && fl350.pressureHpa > 230);

  const hotSl = computeAtmosphere(0, 15);
  const stdSl = computeAtmosphere(0, 0);
  assert.ok(hotSl.densityKgM3 < stdSl.densityKgM3);
});

test('CAS <-> TAS conversion is invertible and TAS > CAS at altitude', () => {
  const fl350 = computeAtmosphere(35000, 0);
  const cas = tasToCasKt(450, fl350);
  assert.ok(cas < 270 && cas > 240);

  const tasRecovered = casToTasKt(cas, fl350);
  assert.ok(Math.abs(tasRecovered - 450) < 1e-4);

  const q = computeDynamicPressurePa(450, fl350.densityKgM3);
  assert.ok(q > 9000 && q < 12000);
});
