import test from 'node:test';
import assert from 'node:assert/strict';
import { SimulationKernel } from './SimulationKernel';
import { COCKPIT_CONTROL_KNOWLEDGE } from './cockpitKnowledge';

test('Overhead exterior lights, anti-ice pneumatic/EGT coupling, and Master Warn/Caut work seamlessly', () => {
  const kernel = new SimulationKernel('cruise-fl350');
  for (let i = 0; i < 20; i++) kernel.dispatch({ type: 'STEP_SIM', dtSec: 0.1 });

  const base = kernel.getState();
  const baseLeftPsi = base.systems.pneumatic.leftDuctPsi;

  // Toggle exterior lights
  kernel.dispatch({ type: 'SYS_LIGHT_SWITCH', target: 'landing', value: true });
  kernel.dispatch({ type: 'SYS_LIGHT_SWITCH', target: 'taxi', value: true });
  assert.equal(kernel.getState().systems.exteriorLights.landing, true);
  assert.equal(kernel.getState().systems.exteriorLights.taxi, true);

  // Engage Wing & Engine 1 Anti-Ice -> reduces bleed duct psi & raises ENG 1 EGT above symmetric ENG 2
  kernel.dispatch({ type: 'SYS_ANTI_ICE_SWITCH', target: 'wing', value: true });
  kernel.dispatch({ type: 'SYS_ANTI_ICE_SWITCH', target: 'eng1', value: true });
  for (let i = 0; i < 40; i++) kernel.dispatch({ type: 'STEP_SIM', dtSec: 0.1 });

  const iced = kernel.getState();
  assert.ok(iced.systems.pneumatic.leftDuctPsi < baseLeftPsi - 1.5);
  assert.ok(
    iced.systems.propulsion.engines[0].egtC >
      iced.systems.propulsion.engines[1].egtC + 5,
  );
  assert.ok(iced.systems.avionics.alerts.some((a) => a.id === 'MEMO_ANTI_ICE'));

  // Trigger ENG1_FLAMEOUT -> Master Warning latches, and COCKPIT_MASTER_ACK silences it
  kernel.dispatch({ type: 'SYS_TOGGLE_FAULT', fault: 'ENG1_FLAMEOUT', active: true });
  assert.equal(kernel.getState().systems.avionics.masterWarningLatched, true);
  kernel.dispatch({ type: 'COCKPIT_MASTER_ACK', level: 'WARNING' });
  assert.equal(kernel.getState().systems.avionics.masterWarningLatched, false);
});

test('Pedestal rudder trim offsets rudder surface and updates cleanly', () => {
  const kernel = new SimulationKernel('cold-dark-apron');
  kernel.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'bat1', value: true });
  kernel.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'bat2', value: true });
  kernel.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'extPwr', value: true });

  kernel.dispatch({ type: 'COCKPIT_SIDESTICK', rudderTrimDeg: -4.0 });
  assert.equal(kernel.getState().systems.flightControls.rudderTrimDeg, -4.0);
  assert.equal(kernel.getState().surfaces.rudderDeg, -4.0);

  kernel.dispatch({ type: 'COCKPIT_SIDESTICK', rudderTrimDeg: 0 });
  assert.equal(kernel.getState().systems.flightControls.rudderTrimDeg, 0);
  assert.equal(kernel.getState().surfaces.rudderDeg, 0);
});

test('Every 3D cockpit control has complete 3-level educational explanations', () => {
  const entries = Object.entries(COCKPIT_CONTROL_KNOWLEDGE);
  assert.ok(entries.length >= 45);
  for (const [id, info] of entries) {
    assert.ok(info.title.length > 2, `${id} missing title`);
    assert.ok(info.operational.length > 12, `${id} missing operational level`);
    assert.ok(info.system.length > 12, `${id} missing system level`);
    assert.ok(info.engineering.length > 12, `${id} missing engineering level`);
  }
});
