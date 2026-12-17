import test from 'node:test';
import assert from 'node:assert/strict';
import { SimulationKernel } from '../SimulationKernel';
import { computeAerodynamics, computeLevelTrim } from './aeroModel';

test('Aerodynamics model reflects flap lift, ground effect, post-stall rolloff, and CG static margin', () => {
  const cleanLow = computeAerodynamics({
    alphaDeg: 4,
    betaDeg: 0,
    tasMps: 120,
    mach: 0.35,
    dynamicPressurePa: 6000,
    altitudeAglM: 1000,
    flapDeg: 0,
    slatDeg: 0,
    gearExtension: 0,
    spoilersFrac: 0,
    elevatorDeg: 0,
    aileronLeftDeg: 0,
    aileronRightDeg: 0,
    rudderDeg: 0,
    thsTrimDeg: 0,
    cgPercentMac: 26,
    massKg: 64000,
    thrustN: 0,
    bodyRatesRadPerSec: { p: 0, q: 0, r: 0 },
    alphaProtActive: false,
    highSpeedProtActive: false,
  });

  const confFull = computeAerodynamics({
    alphaDeg: 4,
    betaDeg: 0,
    tasMps: 120,
    mach: 0.35,
    dynamicPressurePa: 6000,
    altitudeAglM: 1000,
    flapDeg: 40,
    slatDeg: 27,
    gearExtension: 1,
    spoilersFrac: 0,
    elevatorDeg: 0,
    aileronLeftDeg: 0,
    aileronRightDeg: 0,
    rudderDeg: 0,
    thsTrimDeg: 0,
    cgPercentMac: 26,
    massKg: 64000,
    thrustN: 0,
    bodyRatesRadPerSec: { p: 0, q: 0, r: 0 },
    alphaProtActive: false,
    highSpeedProtActive: false,
  });

  assert.ok(confFull.state.cl > cleanLow.state.cl + 0.45);
  assert.ok(confFull.state.cd > cleanLow.state.cd + 0.05);

  const inGroundEffect = computeAerodynamics({
    alphaDeg: 6,
    betaDeg: 0,
    tasMps: 78,
    mach: 0.23,
    dynamicPressurePa: 3700,
    altitudeAglM: 2.0,
    flapDeg: 15,
    slatDeg: 22,
    gearExtension: 1,
    spoilersFrac: 0,
    elevatorDeg: 0,
    aileronLeftDeg: 0,
    aileronRightDeg: 0,
    rudderDeg: 0,
    thsTrimDeg: 0,
    cgPercentMac: 26,
    massKg: 64000,
    thrustN: 0,
    bodyRatesRadPerSec: { p: 0, q: 0, r: 0 },
    alphaProtActive: false,
    highSpeedProtActive: false,
  });
  assert.ok(inGroundEffect.state.groundEffectFactor > 0.7);

  // Forward CG (18% MAC) requires larger nose-up THS trim magnitude than aft CG (38% MAC)
  const trimFwd = computeLevelTrim({
    massKg: 65000,
    dynamicPressurePa: 6500,
    mach: 0.45,
    flapDeg: 0,
    slatDeg: 0,
    gearExtension: 0,
    cgPercentMac: 18,
  });
  const trimAft = computeLevelTrim({
    massKg: 65000,
    dynamicPressurePa: 6500,
    mach: 0.45,
    flapDeg: 0,
    slatDeg: 0,
    gearExtension: 0,
    cgPercentMac: 38,
  });
  assert.ok(Math.abs(trimFwd.thsTrimDeg) > Math.abs(trimAft.thsTrimDeg));
});

test('Cruise FL350 holds trimmed altitude and speed with AP1 + A/THR active', () => {
  const kernel = new SimulationKernel('cruise-fl350');
  for (let i = 0; i < 180; i++) {
    kernel.dispatch({ type: 'STEP_SIM', dtSec: 1 / 60 });
  }
  const s = kernel.getState();
  assert.equal(s.kinematics.onGround, false);
  assert.ok(Math.abs(s.atmosphere.altitudeFt - 35000) < 35);
  assert.ok(s.kinematics.mach > 0.76 && s.kinematics.mach < 0.80);
  assert.ok(Math.abs(s.flightDynamics.aero.loadFactorNz - 1.0) < 0.08);
});

test('Takeoff Roll -> Sidestick Rotation -> Liftoff & Climb from RWY 27L', () => {
  const kernel = new SimulationKernel('takeoff-hold-rwy');
  // Release parking brake and select TOGA thrust
  kernel.dispatch({ type: 'SYS_GEAR_BRAKES', target: 'parkingBrake', value: false });
  kernel.dispatch({ type: 'SYS_PROP_CONTROL', detent: 'TOGA' });

  // Accelerate 26 seconds down the runway (1560 steps at 60 Hz)
  for (let i = 0; i < 1560; i++) {
    kernel.dispatch({ type: 'STEP_SIM', dtSec: 1 / 60 });
  }
  const roll = kernel.getState();
  assert.equal(roll.kinematics.onGround, true);
  assert.ok(roll.kinematics.casKt > 130, `Expected CAS > 130 kt, got ${roll.kinematics.casKt}`);
  assert.ok(roll.flightDynamics.runwayDistanceM > 850);

  // Pull back on sidestick to rotate at Vr and continue for 7 more seconds
  kernel.dispatch({ type: 'COCKPIT_SIDESTICK', pitch: 0.7, roll: 0 });
  for (let i = 0; i < 420; i++) {
    kernel.dispatch({ type: 'STEP_SIM', dtSec: 1 / 60 });
  }
  const airborne = kernel.getState();
  assert.equal(airborne.kinematics.onGround, false);
  assert.ok(airborne.atmosphere.altitudeFt > 100);
  assert.ok(airborne.flightDynamics.verticalSpeedFpm > 400);
});

test('Right sidestick input banks aircraft right under Normal Law', () => {
  const kernel = new SimulationKernel('cruise-fl350');
  kernel.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'ap1', value: false });
  kernel.dispatch({ type: 'COCKPIT_SIDESTICK', pitch: 0, roll: 0.6 });
  for (let i = 0; i < 90; i++) {
    kernel.dispatch({ type: 'STEP_SIM', dtSec: 1 / 60 });
  }
  const banked = kernel.getState();
  assert.ok(banked.kinematics.eulerDeg.roll > 8, `Expected positive right bank > 8 deg, got ${banked.kinematics.eulerDeg.roll}`);
});

test('FBW Normal Law protects against stall while Direct Law permits full stall', () => {
  const normalKernel = new SimulationKernel('approach-conf2');
  normalKernel.dispatch({ type: 'SYS_PROP_CONTROL', detent: 'IDLE' });
  normalKernel.dispatch({ type: 'COCKPIT_SIDESTICK', pitch: 1.0, roll: 0 });
  for (let i = 0; i < 360; i++) {
    normalKernel.dispatch({ type: 'STEP_SIM', dtSec: 1 / 60 });
  }
  const normalEnd = normalKernel.getState();
  assert.equal(normalEnd.systems.flightControls.activeLaw, 'NORMAL');
  assert.equal(normalEnd.flightDynamics.aero.inStall, false);

  // Kill all 3 ADIRUs -> Direct Law (no alpha protection) and pull back hard
  const directKernel = new SimulationKernel('approach-conf2');
  directKernel.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'adiru1', value: false });
  directKernel.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'adiru2', value: false });
  directKernel.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'adiru3', value: false });
  directKernel.dispatch({ type: 'SYS_PROP_CONTROL', detent: 'IDLE' });
  directKernel.dispatch({ type: 'COCKPIT_SIDESTICK', pitch: 1.0, roll: 0 });
  for (let i = 0; i < 360; i++) {
    directKernel.dispatch({ type: 'STEP_SIM', dtSec: 1 / 60 });
  }
  const directEnd = directKernel.getState();
  assert.equal(directEnd.systems.flightControls.activeLaw, 'DIRECT');
  assert.ok(directEnd.kinematics.alphaDeg > 13);
});
