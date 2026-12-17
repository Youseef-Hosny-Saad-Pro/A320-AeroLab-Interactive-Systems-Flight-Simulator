import test from 'node:test';
import assert from 'node:assert/strict';
import { SimulationKernel } from '../SimulationKernel';
import { TRAINING_MODULES } from './curriculum';
import { buildInstructorBrief } from './instructorEngine';
import {
  createInitialTrainingState,
  deserializeTrainingProgress,
  evaluateTrainingState,
  serializeTrainingProgress,
  setInstructorMode,
  setInstructorTopic,
  startTrainingModule,
} from './trainingEngine';

test('Curriculum defines all 8 progressive modules A through H with real predicates', () => {
  assert.equal(TRAINING_MODULES.length, 8);
  assert.deepEqual(
    TRAINING_MODULES.map((m) => m.letter),
    ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'],
  );
  for (const mod of TRAINING_MODULES) {
    assert.ok(mod.steps.length >= 3, `${mod.id} should have at least 3 steps`);
    assert.ok(mod.assessmentCriteria.length >= 3);
  }
});

test('Module C evaluates Cold & Dark -> BAT/EXT PWR -> APU Bleed -> Dual Engine Start sequentially', () => {
  const kernel = new SimulationKernel('cold-dark-apron');
  let session = startTrainingModule(createInitialTrainingState(), 'mod-c-ground-ops');

  // Step 1: Power + ADIRU align
  kernel.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'bat1', value: true });
  kernel.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'bat2', value: true });
  kernel.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'extPwr', value: true });
  kernel.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'adiru1', value: true });
  kernel.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'adiru2', value: true });
  kernel.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'adiru3', value: true });
  kernel.dispatch({ type: 'STEP_SIM', dtSec: 0.1 });

  session = evaluateTrainingState(session, kernel.getState());
  assert.equal(session.modules['mod-c-ground-ops'].completedStepIds.includes('mod-c-1'), true);
  assert.equal(session.activeStepIndex, 1);

  // Step 2: Fuel + APU + Bleed
  kernel.dispatch({ type: 'SYS_FUEL_SWITCH', target: 'pumpLeft1', value: true });
  kernel.dispatch({ type: 'SYS_FUEL_SWITCH', target: 'pumpRight1', value: true });
  kernel.dispatch({ type: 'SYS_APU_SWITCH', target: 'master', value: true });
  kernel.dispatch({ type: 'SYS_APU_SWITCH', target: 'start', value: true });
  for (let i = 0; i < 260; i++) {
    kernel.dispatch({ type: 'STEP_SIM', dtSec: 0.1 });
  }
  kernel.dispatch({ type: 'SYS_APU_SWITCH', target: 'bleed', value: true });
  kernel.dispatch({ type: 'STEP_SIM', dtSec: 0.2 });

  session = evaluateTrainingState(session, kernel.getState());
  assert.equal(session.modules['mod-c-ground-ops'].completedStepIds.includes('mod-c-2'), true);
  assert.equal(session.activeStepIndex, 2);

  // Step 3: Engine 2 & Engine 1 start
  kernel.dispatch({ type: 'SYS_PROP_CONTROL', modeSelector: 'IGN_START' });
  kernel.dispatch({ type: 'SYS_PROP_CONTROL', engineIndex: 1, masterOn: true });
  kernel.dispatch({ type: 'SYS_PROP_CONTROL', engineIndex: 0, masterOn: true });
  for (let i = 0; i < 320; i++) {
    kernel.dispatch({ type: 'STEP_SIM', dtSec: 0.1 });
  }

  session = evaluateTrainingState(session, kernel.getState());
  assert.equal(session.modules['mod-c-ground-ops'].status, 'completed');
  assert.equal(session.modules['mod-c-ground-ops'].bestScore, 100);
});

test('Mistake detector flags NO_STARTER_AIR when engine master ON without bleed air and Offline Instructor diagnoses it', () => {
  const kernel = new SimulationKernel('cold-dark-apron');
  let session = startTrainingModule(createInitialTrainingState(), 'mod-c-ground-ops');

  // Power aircraft without starting APU bleed, then force Engine 1 master ON
  kernel.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'bat1', value: true });
  kernel.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'bat2', value: true });
  kernel.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'extPwr', value: true });
  kernel.dispatch({ type: 'SYS_PROP_CONTROL', engineIndex: 0, masterOn: true });
  kernel.dispatch({ type: 'STEP_SIM', dtSec: 0.1 });

  session = evaluateTrainingState(session, kernel.getState());
  const mistakes = session.modules['mod-c-ground-ops'].mistakes;
  assert.ok(mistakes.some((m) => m.code === 'NO_STARTER_AIR'));
  assert.ok(session.modules['mod-c-ground-ops'].lastScore < 100);

  session = setInstructorTopic(session, 'why-blocked');
  const brief = buildInstructorBrief(kernel.getState(), session);
  assert.match(brief.diagnosticTopicTitle, /NO_STARTER_AIR|Bleed|Mistake/i);
  assert.ok(brief.diagnosticAnswer.length > 20);
});

test('Offline Instructor generates distinct state-aware 4-level guidance across all modes', () => {
  const kernel = new SimulationKernel('cruise-fl350');
  let session = startTrainingModule(createInitialTrainingState(), 'mod-h-advanced');

  // Inject Dual GEN fail so RAT deploys
  kernel.dispatch({ type: 'SYS_TOGGLE_FAULT', fault: 'GEN1_FAIL', active: true });
  kernel.dispatch({ type: 'SYS_TOGGLE_FAULT', fault: 'GEN2_FAIL', active: true });
  kernel.dispatch({ type: 'STEP_SIM', dtSec: 0.2 });

  session = evaluateTrainingState(session, kernel.getState());
  assert.equal(session.modules['mod-h-advanced'].completedStepIds.includes('mod-h-1'), true);

  for (const mode of ['operational', 'systems', 'engineering', 'investigation'] as const) {
    session = setInstructorMode(session, mode);
    const brief = buildInstructorBrief(kernel.getState(), session);
    assert.ok(brief.activeModeText.length > 25);
    assert.match(brief.liveObservation, /RAT|FL350|35,000|α_prot|NORMAL/i);
  }
});

test('Training progress serializes and deserializes cleanly for offline persistence', () => {
  const kernel = new SimulationKernel('cruise-fl350');
  let session = startTrainingModule(createInitialTrainingState(), 'mod-d-fundamentals');
  kernel.dispatch({ type: 'SET_MASS_LOAD', cgShiftPct: 6 });
  kernel.dispatch({ type: 'SET_VIEW_OPTIONS', showAeroVectors: true });
  kernel.dispatch({ type: 'STEP_SIM', dtSec: 0.1 });

  session = evaluateTrainingState(session, kernel.getState());
  assert.equal(session.modules['mod-d-fundamentals'].status, 'completed');

  const json = serializeTrainingProgress(session);
  const restored = deserializeTrainingProgress(json);
  assert.equal(restored.modules['mod-d-fundamentals'].status, 'completed');
  assert.equal(restored.modules['mod-d-fundamentals'].bestScore, 100);
});
