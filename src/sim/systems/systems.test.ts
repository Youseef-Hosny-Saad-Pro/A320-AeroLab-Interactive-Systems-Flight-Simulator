import test from 'node:test';
import assert from 'node:assert/strict';
import { SimulationKernel } from '../SimulationKernel';

function stepForSeconds(kernel: SimulationKernel, seconds: number, dt = 0.1): void {
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    kernel.dispatch({ type: 'STEP_SIM', dtSec: dt });
  }
}

test('Cold & Dark -> BAT -> EXT PWR -> APU -> BLEED -> Engine 2 & 1 full startup chain', () => {
  const kernel = new SimulationKernel('cold-dark-apron');
  const s0 = kernel.getState();
  const initialFuelKg = s0.massBalance.totalFuelKg;

  assert.equal(s0.systems.electrical.buses.AC1.energized, false);
  assert.equal(s0.systems.electrical.buses.DC_BAT.energized, false);
  assert.equal(s0.systems.propulsion.engines[0].phase, 'OFF');
  assert.equal(s0.systems.flightControls.activeLaw, 'MECH_BACKUP');

  // 1. Turn on BAT 1 & BAT 2 + External Power
  kernel.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'bat1', value: true });
  kernel.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'bat2', value: true });
  kernel.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'extPwr', value: true });

  const sElec = kernel.getState();
  assert.equal(sElec.systems.electrical.buses.AC1.energized, true);
  assert.equal(sElec.systems.electrical.buses.AC1.source, 'EXT_PWR');
  assert.equal(sElec.systems.electrical.buses.DC_BAT.energized, true);

  // Align ADIRUs 1/2/3 as part of cockpit overhead preparation
  kernel.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'adiru1', value: true });
  kernel.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'adiru2', value: true });
  kernel.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'adiru3', value: true });

  // 2. Start APU (requires DC_BAT & fuel)
  kernel.dispatch({ type: 'SYS_APU_SWITCH', target: 'master', value: true });
  kernel.dispatch({ type: 'SYS_APU_SWITCH', target: 'start', value: true });
  stepForSeconds(kernel, 8);

  const sApu = kernel.getState();
  assert.equal(sApu.systems.apu.avail, true);
  assert.equal(sApu.systems.apu.phase, 'AVAIL');
  assert.equal(sApu.systems.apu.rpmPct, 100);

  // 3. Turn on APU Bleed & Fuel Pumps, then start ENG 2
  kernel.dispatch({ type: 'SYS_PNEU_SWITCH', target: 'apuBleed', value: true });
  kernel.dispatch({ type: 'SYS_FUEL_SWITCH', target: 'pumpLeft1', value: true });
  kernel.dispatch({ type: 'SYS_FUEL_SWITCH', target: 'pumpRight1', value: true });
  stepForSeconds(kernel, 2);

  const sBleed = kernel.getState();
  assert.ok(sBleed.systems.pneumatic.rightDuctPsi >= 24);
  assert.equal(sBleed.systems.pneumatic.starterAirAvailable[1], true);

  kernel.dispatch({ type: 'SYS_PROP_CONTROL', modeSelector: 'IGN_START' });
  kernel.dispatch({ type: 'SYS_PROP_CONTROL', engineIndex: 1, masterOn: true });
  stepForSeconds(kernel, 10);

  const sEng2 = kernel.getState();
  assert.equal(sEng2.systems.propulsion.engines[1].phase, 'RUNNING');
  assert.ok(sEng2.systems.propulsion.engines[1].n1Pct >= 18.5);
  // ENG 2 GEN should take over AC2 and feed AC1 across bus tie if EXT PWR switched off
  assert.equal(sEng2.systems.electrical.buses.AC2.source, 'GEN2');

  // 4. Start ENG 1 and disconnect EXT PWR + APU BLEED
  kernel.dispatch({ type: 'SYS_PROP_CONTROL', engineIndex: 0, masterOn: true });
  stepForSeconds(kernel, 10);
  kernel.dispatch({ type: 'SYS_PROP_CONTROL', modeSelector: 'NORM' });
  kernel.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'extPwr', value: false });
  kernel.dispatch({ type: 'SYS_PNEU_SWITCH', target: 'apuBleed', value: false });
  stepForSeconds(kernel, 2);

  const sReady = kernel.getState();
  assert.equal(sReady.systems.propulsion.engines[0].phase, 'RUNNING');
  assert.equal(sReady.systems.electrical.buses.AC1.source, 'GEN1');
  assert.equal(sReady.systems.electrical.buses.AC2.source, 'GEN2');
  assert.ok(sReady.systems.hydraulic.greenPsi > 2800);
  assert.ok(sReady.systems.hydraulic.yellowPsi > 2800);
  assert.equal(sReady.systems.flightControls.activeLaw, 'NORMAL');
  assert.ok(sReady.massBalance.totalFuelKg < initialFuelKg);
});

test('Electrical GEN1 failover via BTC & Dual GEN loss triggers RAT + EMER GEN + AC ESS SHED', () => {
  const kernel = new SimulationKernel('cruise-fl350');
  stepForSeconds(kernel, 1);

  assert.equal(kernel.getState().systems.electrical.buses.AC1.source, 'GEN1');

  // Fail GEN 1 -> BTC closes and GEN 2 feeds AC1
  kernel.dispatch({ type: 'SYS_TOGGLE_FAULT', fault: 'GEN1_FAIL', active: true });
  stepForSeconds(kernel, 0.5);
  const sSingle = kernel.getState();
  assert.equal(sSingle.systems.electrical.buses.AC1.energized, true);
  assert.equal(sSingle.systems.electrical.buses.AC1.source, 'GEN2');
  assert.equal(sSingle.systems.electrical.busTieClosed, true);

  // Fail GEN 2 as well in flight -> RAT deploys, pressurizes Blue, EMER GEN powers AC_ESS
  kernel.dispatch({ type: 'SYS_TOGGLE_FAULT', fault: 'GEN2_FAIL', active: true });
  stepForSeconds(kernel, 2.5);
  const sDual = kernel.getState();
  assert.equal(sDual.systems.electrical.ratDeployed, true);
  assert.ok(sDual.systems.hydraulic.bluePsi >= 1450);
  assert.equal(sDual.systems.electrical.emerGenActive, true);
  assert.equal(sDual.systems.electrical.buses.AC_ESS.energized, true);
  assert.equal(sDual.systems.electrical.buses.AC_ESS.source, 'EMER_GEN');
  assert.equal(sDual.systems.electrical.buses.AC1.energized, false);
});

test('Hydraulic PTU transfers Y->G on GREEN_EDP_FAIL, and PTU_FAULT kills Green pressure & flaps', () => {
  const kernel = new SimulationKernel('takeoff-hold-rwy');
  stepForSeconds(kernel, 1);

  assert.ok(kernel.getState().systems.hydraulic.greenPsi > 2800);

  // Inject GREEN EDP FAIL -> PTU Y_TO_G keeps Green alive
  kernel.dispatch({ type: 'SYS_TOGGLE_FAULT', fault: 'GREEN_EDP_FAIL', active: true });
  stepForSeconds(kernel, 2);
  const sPtu = kernel.getState();
  assert.equal(sPtu.systems.hydraulic.ptuActive, 'Y_TO_G');
  assert.ok(sPtu.systems.hydraulic.greenPsi >= 2500);
  assert.equal(sPtu.systems.hydraulic.availGreen, 1);

  // Now inject PTU FAULT -> Green drops to 0 psi, Yellow still powered
  kernel.dispatch({ type: 'SYS_TOGGLE_FAULT', fault: 'PTU_FAULT', active: true });
  stepForSeconds(kernel, 3);
  const sLost = kernel.getState();
  assert.ok(sLost.systems.hydraulic.greenPsi < 500);
  assert.equal(sLost.systems.hydraulic.availGreen, 0);
  assert.equal(sLost.systems.hydraulic.availYellow, 1);
  assert.ok(
    sLost.systems.avionics.alerts.some((a) => a.id === 'HYD_PTU_FAULT' && a.level === 'CAUTION'),
  );
});

test('Flight control law degradation (NORMAL -> ALTERNATE -> DIRECT) & ECS cabin schedule', () => {
  const kernel = new SimulationKernel('cruise-fl350');
  stepForSeconds(kernel, 1);

  assert.equal(kernel.getState().systems.flightControls.activeLaw, 'NORMAL');
  assert.ok(kernel.getState().systems.ecs.diffPsi > 5.0 && kernel.getState().systems.ecs.diffPsi <= 8.6);

  // Turn off ELAC 1 & ELAC 2 -> degrades to ALTERNATE (SECs active)
  kernel.dispatch({ type: 'SYS_FCTL_COMPUTER', computer: 'elac1', value: false });
  kernel.dispatch({ type: 'SYS_FCTL_COMPUTER', computer: 'elac2', value: false });
  assert.equal(kernel.getState().systems.flightControls.activeLaw, 'ALTERNATE');

  // Lose all ADIRUs -> degrades to DIRECT law
  kernel.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'adiru1', value: false });
  kernel.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'adiru2', value: false });
  kernel.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'adiru3', value: false });
  assert.equal(kernel.getState().systems.flightControls.activeLaw, 'DIRECT');

  // Verify ECAM priority sorting: WARNING before CAUTION
  kernel.dispatch({ type: 'SYS_TOGGLE_FAULT', fault: 'PACK1_FAULT', active: true });
  kernel.dispatch({ type: 'SYS_TOGGLE_FAULT', fault: 'ENG1_FLAMEOUT', active: true });
  const alerts = kernel.getState().systems.avionics.alerts;
  assert.equal(alerts[0].level, 'WARNING');
  assert.equal(alerts[0].id, 'ENG1_FAIL');
});

test('Phase 0.5: Bleed & anti-ice thrust lapse/TSFC penalty, crossfeed balancing, and icing accretion', () => {
  // 1. Bleed & anti-ice reduce thrust and raise fuel flow
  const clean = new SimulationKernel('cruise-fl350');
  clean.dispatch({ type: 'SYS_PNEU_SWITCH', target: 'eng1Bleed', value: false });
  clean.dispatch({ type: 'SYS_PNEU_SWITCH', target: 'eng2Bleed', value: false });
  stepForSeconds(clean, 1.0);

  const bled = new SimulationKernel('cruise-fl350');
  bled.dispatch({ type: 'SYS_PNEU_SWITCH', target: 'eng1Bleed', value: true });
  bled.dispatch({ type: 'SYS_PNEU_SWITCH', target: 'eng2Bleed', value: true });
  bled.dispatch({ type: 'SYS_ANTI_ICE_SWITCH', target: 'eng1', value: true });
  bled.dispatch({ type: 'SYS_ANTI_ICE_SWITCH', target: 'wing', value: true });
  stepForSeconds(bled, 1.0);

  assert.ok(
    bled.getState().systems.propulsion.totalThrustKn < clean.getState().systems.propulsion.totalThrustKn,
    'Active bleed + anti-ice reduces net engine thrust',
  );
  assert.ok(
    bled.getState().systems.propulsion.totalFuelFlowKgSec > clean.getState().systems.propulsion.totalFuelFlowKgSec,
    'Active bleed + anti-ice increases fuel flow (TSFC penalty)',
  );

  // 2. Asymmetric wing pump crossfeed burns preferentially from pressurized tank
  const xf = new SimulationKernel('cruise-fl350');
  xf.dispatch({ type: 'SET_MASS_LOAD', fuelCenterKg: 0, fuelWingLeftKg: 5000, fuelWingRightKg: 5000 });
  xf.dispatch({ type: 'SYS_FUEL_SWITCH', target: 'pumpCenter1', value: false });
  xf.dispatch({ type: 'SYS_FUEL_SWITCH', target: 'pumpCenter2', value: false });
  xf.dispatch({ type: 'SYS_FUEL_SWITCH', target: 'pumpRight1', value: false });
  xf.dispatch({ type: 'SYS_FUEL_SWITCH', target: 'pumpRight2', value: false });
  xf.dispatch({ type: 'SYS_FUEL_SWITCH', target: 'crossfeed', value: true });
  stepForSeconds(xf, 6.0);
  assert.ok(
    xf.getState().massBalance.fuelWingLeftKg < xf.getState().massBalance.fuelWingRightKg,
    'Crossfeed draws from pressurized left tank while right pumps are off',
  );

  // 3. Atmospheric icing accumulates inside -22..+2°C band, triggers caution, and clears with WAI ON
  const ice = new SimulationKernel('approach-conf2');
  ice.dispatch({ type: 'SET_ENVIRONMENT', altitudeFt: 10000, deltaIsaC: -8 });
  stepForSeconds(ice, 12.0);
  const icedState = ice.getState();
  assert.ok(icedState.systems.antiIce.icingSeverity > 0.25, 'Wing ice accumulates in cold icing band');
  assert.ok(
    icedState.systems.avionics.alerts.some((a) => a.id === 'ICE_DETECTED'),
    'ECAM raises ICE_DETECTED caution',
  );

  const beforeClear = icedState.systems.antiIce.icingSeverity;
  ice.dispatch({ type: 'SYS_ANTI_ICE_SWITCH', target: 'wing', value: true });
  stepForSeconds(ice, 5.0);
  assert.ok(
    ice.getState().systems.antiIce.icingSeverity < beforeClear,
    'Thermal Wing Anti-Ice clears accumulated ice',
  );
});

