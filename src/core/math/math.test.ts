import test from 'node:test';
import assert from 'node:assert/strict';
import {
  quatFromEuler,
  quatToEuler,
  rotateVecByQuat,
} from './quat';
import { interp1D, rk4Step } from './integrator';

test('quaternion Euler roundtrip preserves pitch, roll, yaw', () => {
  const roll = (15 * Math.PI) / 180;
  const pitch = (7.5 * Math.PI) / 180;
  const yaw = (-42 * Math.PI) / 180;
  const q = quatFromEuler(roll, pitch, yaw);
  const back = quatToEuler(q);

  assert.ok(Math.abs(back.roll - roll) < 1e-6);
  assert.ok(Math.abs(back.pitch - pitch) < 1e-6);
  assert.ok(Math.abs(back.yaw - yaw) < 1e-6);
});

test('quaternion rotates forward vector 90 deg yaw cleanly', () => {
  const q = quatFromEuler(0, 0, Math.PI / 2);
  const rotated = rotateVecByQuat({ x: 1, y: 0, z: 0 }, q);
  assert.ok(Math.abs(rotated.x) < 1e-6);
  assert.ok(Math.abs(rotated.y - 1) < 1e-6);
  assert.ok(Math.abs(rotated.z) < 1e-6);
});

test('RK4 integrator matches exponential decay analytical solution', () => {
  let y = [10];
  const dt = 0.05;
  for (let i = 0; i < 20; i++) {
    y = rk4Step(y, i * dt, dt, (state) => [-state[0]]);
  }
  const exact = 10 * Math.exp(-1);
  assert.ok(Math.abs(y[0] - exact) < 1e-6);
});

test('interp1D interpolates and clamps endpoints', () => {
  const xs = [0, 10, 20];
  const ys = [0, 1.0, 0.5];
  assert.equal(interp1D(xs, ys, -5), 0);
  assert.equal(interp1D(xs, ys, 5), 0.5);
  assert.equal(interp1D(xs, ys, 15), 0.75);
  assert.equal(interp1D(xs, ys, 25), 0.5);
});
