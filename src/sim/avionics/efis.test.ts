import test from 'node:test';
import assert from 'node:assert/strict';
import { SimulationKernel } from '../SimulationKernel';
import { computeEfisTelemetry, computeFmaState } from './efis';

test('EFIS flags displays unpowered in Cold & Dark and energizes after power-up + ADIRU align', () => {
  const kernel = new SimulationKernel('cold-dark-apron');
  const coldEfis = computeEfisTelemetry(kernel.getState());
  assert.equal(coldEfis.airspeedValid, false);
  assert.equal(coldEfis.attitudeValid, false);
  assert.equal(coldEfis.navValid, false);

  kernel.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'bat1', value: true });
  kernel.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'extPwr', value: true });
  kernel.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'adiru1', value: true });
  kernel.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'adiru2', value: true });

  const poweredEfis = computeEfisTelemetry(kernel.getState());
  assert.equal(poweredEfis.airspeedValid, true);
  assert.equal(poweredEfis.attitudeValid, true);
  assert.equal(poweredEfis.navValid, true);
  assert.equal(poweredEfis.radioAltFt, 0);
});

test('FMA resolves THR CLB / OP CLB / HDG / AP1 / 1FD1 / A/THR in flight with FCU controls', () => {
  const kernel = new SimulationKernel('cruise-fl350');
  kernel.dispatch({ type: 'STEP_SIM', dtSec: 0.1 });

  // Verify cruise baseline engages AP1 + 1FD1 + A/THR
  const fmaCruise = computeFmaState(kernel.getState());
  assert.equal(fmaCruise.vertMode, 'ALT CRZ');
  assert.ok(fmaCruise.engagedFlags.includes('AP1'));
  assert.ok(fmaCruise.engagedFlags.includes('1FD1'));
  assert.ok(fmaCruise.engagedFlags.includes('A/THR'));

  // Select higher altitude and open climb + heading select
  kernel.dispatch({
    type: 'COCKPIT_FCU_CONTROL',
    patch: { selectedAltFt: 39000, altManaged: false, hdgManaged: false, selectedHdgDeg: 140, machMode: false },
  });
  const fmaClimb = computeFmaState(kernel.getState());
  assert.equal(fmaClimb.thrMode, 'THR CLB');
  assert.equal(fmaClimb.vertMode, 'OP CLB');
  assert.equal(fmaClimb.latMode, 'HDG');
});

test('V-speed schedule reflects flap configuration V_FE and weight-based Green Dot', () => {
  const kernel = new SimulationKernel('approach-conf2');
  const efisConf2 = computeEfisTelemetry(kernel.getState());
  assert.equal(efisConf2.vfeKt, 200);
  assert.ok(efisConf2.greenDotKt > 195 && efisConf2.greenDotKt < 235);
  assert.ok(efisConf2.vlsKt < efisConf2.fSpeedKt);
  assert.equal(efisConf2.fma.apprCap, 'CAT 1');

  // Sidestick roll input drives exterior aileron deflection when Normal law is active
  kernel.dispatch({ type: 'COCKPIT_SIDESTICK', pitch: 0.5, roll: 0.5 });
  const afterStick = kernel.getState();
  assert.ok(afterStick.surfaces.aileronLeftDeg !== 0);
  assert.ok(afterStick.surfaces.elevatorDeg !== 0);
});

test('Phase 0.5: QNH baro offset shifts indicated altitude without changing radio altimeter, plus spatial ILS & ND waypoints', async () => {
  const { computeNdWaypoints } = await import('./efis');
  const kernel = new SimulationKernel('approach-conf2');
  kernel.dispatch({ type: 'COCKPIT_FCU_CONTROL', patch: { baroStd: false, baroHpa: 1013, lsOn: true } });
  const stdEfis = computeEfisTelemetry(kernel.getState());

  kernel.dispatch({ type: 'COCKPIT_FCU_CONTROL', patch: { baroHpa: 1023 } });
  const highQnhEfis = computeEfisTelemetry(kernel.getState());

  assert.ok(
    Math.abs((highQnhEfis.altitudeFt - stdEfis.altitudeFt) - 273) < 2,
    'Baro QNH +10 hPa raises indicated altitude by ~273 ft',
  );
  assert.equal(highQnhEfis.radioAltFt, stdEfis.radioAltFt, 'Radio altimeter remains pure AGL');
  assert.ok(Math.abs(stdEfis.ilsLocDots) < 1.0, 'Approach preset starts near RWY 27L localizer centerline');
  assert.ok(Math.abs(stdEfis.ilsGsDots) < 2.5, 'Approach preset has valid spatial glideslope angle');

  const wps = computeNdWaypoints(kernel.getState());
  const lfbo = wps.find((w) => w.id === 'LFBO')!;
  assert.ok(lfbo.distNm > 5 && lfbo.distNm < 10, `Expected LFBO ~7.4 NM away on approach, got ${lfbo.distNm}`);
});

