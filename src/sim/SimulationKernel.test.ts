import test from 'node:test';
import assert from 'node:assert/strict';
import { SimulationKernel } from './SimulationKernel';

test('SimulationKernel initializes A320-214 baseline cleanly', () => {
  const kernel = new SimulationKernel('cold-dark-apron');
  const s = kernel.getState();

  assert.equal(s.variantId, 'a320-214-cfm56');
  assert.equal(s.scenarioId, 'cold-dark-apron');
  assert.equal(s.kinematics.onGround, true);
  assert.equal(s.surfaces.gearExtension, 1);
  assert.equal(s.massBalance.withinMassLimits, true);
  assert.equal(s.massBalance.withinCgEnvelope, true);
});

test('SimulationKernel processes STEP_SIM and flap actuator motion deterministically', () => {
  const kernel = new SimulationKernel('cold-dark-apron');
  kernel.dispatch({ type: 'SET_SURFACE_PREVIEW', flapConfig: 'FULL' });

  for (let i = 0; i < 40; i++) {
    kernel.dispatch({ type: 'STEP_SIM', dtSec: 0.1 });
  }
  const mid = kernel.getState();
  assert.ok(mid.surfaces.flapDeg > 15 && mid.surfaces.flapDeg < 22);

  for (let i = 0; i < 60; i++) {
    kernel.dispatch({ type: 'STEP_SIM', dtSec: 0.1 });
  }
  const after = kernel.getState();
  assert.equal(after.clock.tickCount, 100);
  assert.ok(Math.abs(after.surfaces.flapDeg - 40) < 1e-4);
  assert.ok(Math.abs(after.surfaces.slatDeg - 27) < 1e-4);
});

test('SimulationKernel switches scenarios and enforces MTOW limit flags', () => {
  const kernel = new SimulationKernel('cold-dark-apron');
  kernel.dispatch({ type: 'LOAD_SCENARIO', scenarioId: 'cruise-fl350' });
  const cruise = kernel.getState();
  assert.equal(cruise.kinematics.onGround, false);
  assert.equal(cruise.surfaces.gearExtension, 0);
  assert.ok(cruise.kinematics.mach > 0.75 && cruise.kinematics.mach < 0.80);

  kernel.dispatch({
    type: 'SET_MASS_LOAD',
    payloadKg: 21000,
    fuelWingLeftKg: 6200,
    fuelCenterKg: 6500,
    fuelWingRightKg: 6200,
  });
  const overloaded = kernel.getState();
  assert.ok(overloaded.massBalance.totalMassKg > 77000);
  assert.equal(overloaded.massBalance.withinMassLimits, false);
});
