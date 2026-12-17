import type { AircraftState } from '../../core/types/aircraft';
import { getTrainingModule } from './curriculum';
import type {
  InstructorBrief,
  InstructorMode,
  InstructorQueryTopic,
  LessonStepDef,
  MistakeRecord,
  TrainingSessionState,
} from './trainingTypes';

function summarizeLiveCondition(state: AircraftState): string {
  const { electrical, apu, pneumatic, propulsion, flightControls, avionics } =
    state.systems;
  const { kinematics, atmosphere, flightDynamics } = state;
  const { aero } = flightDynamics;

  if (aero.inStall) {
    return `Aerodynamic STALL active (α = ${kinematics.alphaDeg.toFixed(1)}° > α_stall ${aero.stallAlphaDeg.toFixed(1)}°, ${flightControls.activeLaw} Law). Lift has rolled off to C_L ${aero.cl.toFixed(2)}.`;
  }
  if (aero.alphaProtActive) {
    return `Normal Law α_prot active (α = ${kinematics.alphaDeg.toFixed(1)}°, margin ${aero.stallMarginDeg.toFixed(1)}°). ELAC pitch law limits AoA below stall.`;
  }
  if (electrical.ratDeployed) {
    return `Emergency Electrical config: RAT deployed & EMER GEN supplying AC_ESS (${Math.round(electrical.buses.AC_ESS.voltageV)}V). Main AC1/AC2 shed.`;
  }
  if (!electrical.buses.AC1.energized && !electrical.buses.AC_ESS.energized) {
    return `Aircraft electrical buses unpowered (${electrical.bat1On || electrical.bat2On ? 'DC BAT standby only' : 'Cold & Dark'}).`;
  }
  if (kinematics.onGround) {
    const runningCount = propulsion.engines.filter((e) => e.phase === 'RUNNING').length;
    return `On ground · CAS ${Math.round(kinematics.casKt)} kt · Engines running ${runningCount}/2 · APU ${apu.phase} · Bleed L ${Math.round(pneumatic.leftDuctPsi)} psi · Law ${flightControls.activeLaw}.`;
  }
  return `In flight at ${Math.round(atmosphere.altitudeFt).toLocaleString()} ft · ${Math.round(kinematics.casKt)} kt (M${kinematics.mach.toFixed(2)}) · L/D ${aero.liftToDrag.toFixed(1)} · ${flightControls.activeLaw} Law · ${avionics.ap1Engaged ? 'AP1 ENGAGED' : 'MANUAL'}.`;
}

function answerDiagnosticTopic(
  topic: InstructorQueryTopic,
  state: AircraftState,
  currentStep: LessonStepDef | null,
  recentMistakes: MistakeRecord[],
): { title: string; answer: string } {
  const { electrical, apu, fuel, pneumatic, hydraulic, propulsion, flightControls, avionics, faults } =
    state.systems;
  const { kinematics, flightDynamics, massBalance } = state;

  switch (topic) {
    case 'why-blocked': {
      if (recentMistakes.length > 0) {
        const latest = recentMistakes[recentMistakes.length - 1];
        return {
          title: `Latest Mistake Flag: ${latest.title}`,
          answer: `${latest.hint} (Logged at T=${Math.round(latest.simTimeSec)}s during step "${latest.stepId}").`,
        };
      }
      const unmetEngines = propulsion.engines.filter((e) => e.masterOn && e.phase !== 'RUNNING');
      if (unmetEngines.length > 0) {
        const idx = unmetEngines[0].id - 1;
        if (!pneumatic.starterAirAvailable[idx]) {
          return {
            title: `Engine ${unmetEngines[0].id} Start Blocked: No Bleed Air`,
            answer: `Duct pressure is ${Math.round(idx === 0 ? pneumatic.leftDuctPsi : pneumatic.rightDuctPsi)} psi (< 24 psi). Start APU to AVAIL and turn APU Bleed ON (or connect Ground Air).`,
          };
        }
        const manPsi = idx === 0 ? fuel.leftManifoldPsi : fuel.rightManifoldPsi;
        if (manPsi < 12) {
          return {
            title: `Engine ${unmetEngines[0].id} Start Blocked: No Fuel Pressure`,
            answer: `Fuel manifold pressure is ${Math.round(manPsi)} psi. Enable Left/Right Wing Boost Pumps on the Fuel panel.`,
          };
        }
      }
      if (apu.masterSwitch && apu.startSwitch && !apu.avail && fuel.apuFeedPsi < 10) {
        return {
          title: 'APU Start Blocked: Left Fuel Manifold Unpressurized',
          answer: 'Left wing pump 1/2 must be ON to supply fuel pressure (currently < 10 psi) for APU combustion light-off.',
        };
      }
      if (currentStep) {
        return {
          title: `Step Guidance: ${currentStep.title}`,
          answer: currentStep.guidance.operational,
        };
      }
      return {
        title: 'No Active Blocker Detected',
        answer: summarizeLiveCondition(state),
      };
    }
    case 'electrical-chain': {
      const ac1 = electrical.buses.AC1;
      const acEss = electrical.buses.AC_ESS;
      const dcBat = electrical.buses.DC_BAT;
      return {
        title: 'Live Electrical Bus Topology',
        answer: `AC1: ${ac1.energized ? `ON (${ac1.source}, ${Math.round(ac1.voltageV)}V)` : 'OFF'} · AC_ESS: ${acEss.energized ? `ON (${acEss.source})` : 'OFF'} · DC_BAT: ${dcBat.energized ? `${electrical.batVoltageV.toFixed(1)}V` : 'OFF'} · BTC: ${electrical.busTieClosed ? 'CLOSED' : 'OPEN'}. ${electrical.ratDeployed ? 'RAT & EMER GEN active.' : ''}`,
      };
    }
    case 'flight-law-aero': {
      const { aero } = flightDynamics;
      return {
        title: `FBW ${flightControls.activeLaw} Law & Live Aerodynamics`,
        answer: `Active Law: ${flightControls.activeLaw} (ELAC1:${flightControls.elac1Healthy ? 'OK' : 'OFF'}, ADIRU:${avionics.adiruAlignedCount}/3). C_L=${aero.cl.toFixed(2)}, C_D=${aero.cd.toFixed(3)}, L/D=${aero.liftToDrag.toFixed(1)}, α=${kinematics.alphaDeg.toFixed(1)}° (stall ${aero.stallAlphaDeg.toFixed(1)}°), CG=${massBalance.cgPercentMac.toFixed(1)}% MAC, n_z=${aero.loadFactorNz.toFixed(2)}g.`,
      };
    }
    case 'system-faults': {
      const activeFaults = (Object.keys(faults) as Array<keyof typeof faults>).filter(
        (k) => faults[k],
      );
      if (activeFaults.length === 0 && avionics.alerts.length === 0) {
        return {
          title: 'Systems Nominal — Zero Injected Faults',
          answer: `All 9 subsystems operating within tolerances. Hydraulic G/B/Y: ${Math.round(hydraulic.greenPsi)}/${Math.round(hydraulic.bluePsi)}/${Math.round(hydraulic.yellowPsi)} psi.`,
        };
      }
      const alertSummary = avionics.alerts
        .slice(0, 3)
        .map((a) => `${a.level}: ${a.message}`)
        .join(' | ');
      return {
        title: `Active Faults (${activeFaults.length}) & ECAM Alerts (${avionics.alerts.length})`,
        answer: `${activeFaults.length > 0 ? `Faults: ${activeFaults.join(', ')}. ` : ''}${alertSummary || 'Inspect ECAM SD pages for affected buses/pumps.'}`,
      };
    }
    case 'current-step':
    default: {
      if (!currentStep) {
        return {
          title: 'Free-Flight & Experimentation Mode',
          answer:
            'Select any Module A–H on the left to start a guided, state-verified lesson, or ask about electrical buses, flight laws, or blockers anytime.',
        };
      }
      return {
        title: currentStep.title,
        answer: currentStep.guidance.systems,
      };
    }
  }
}

export function buildInstructorBrief(
  state: AircraftState,
  session: TrainingSessionState,
): InstructorBrief {
  const mod = session.activeModuleId ? getTrainingModule(session.activeModuleId) : undefined;
  const modProgress = mod ? session.modules[mod.id] : undefined;
  const stepIndex = mod
    ? Math.min(session.activeStepIndex, Math.max(0, mod.steps.length - 1))
    : 0;
  const currentStep = mod ? mod.steps[stepIndex] ?? null : null;
  const isCompleted = modProgress?.status === 'completed';
  const liveObservation = summarizeLiveCondition(state);
  const recentMistakes = modProgress?.mistakes ?? [];

  if (!mod || !currentStep) {
    const fallbackLayers: Record<InstructorMode, string> = {
      operational:
        'Select any curriculum module (A–H) to receive live step-by-step procedural verification synchronized with Cockpit, 3D Aircraft, Systems Lab, and Flight Dynamics.',
      systems:
        'Every switch, hydraulic pump, fuel valve, electrical bus, and ADIRU feeds a unified single-truth AircraftState evaluated identically across displays and 3D actuators.',
      engineering:
        'Compare theoretical relationships (Bernoulli q̄, parabolic C_D, Brayton spool dynamics, quaternion attitude integration) against real-time telemetry as you manipulate parameters.',
      investigation:
        'Try picking Module D (Four Forces & CG Static Margin) or Module H (Dual GEN + Direct Law Stall) to predict and test physical limits firsthand.',
    };
    const diag = answerDiagnosticTopic(
      session.selectedTopic,
      state,
      null,
      [],
    );
    return {
      headline: 'Offline Aerospace Instructor · Ready',
      activeModeText: fallbackLayers[session.instructorMode],
      layers: fallbackLayers,
      liveObservation,
      nextActionLabel: 'Select Module A–H to begin guided training',
      diagnosticTopicTitle: diag.title,
      diagnosticAnswer: diag.answer,
    };
  }

  const layers: Record<InstructorMode, string> = isCompleted
    ? {
        operational: `Module ${mod.letter} complete (Best Score: ${modProgress?.bestScore ?? 100}%). Review your assessment metrics or proceed to the next module.`,
        systems:
          'All target subsystem chains and cockpit indications for this module verified cleanly against AircraftState.',
        engineering:
          'All physical invariants and stability/performance relationships observed within nominal operational bounds.',
        investigation:
          'Experiment further in Free-Flight or advance to the next module in the curriculum sequence.',
      }
    : currentStep.guidance;

  const diag = answerDiagnosticTopic(
    session.selectedTopic,
    state,
    currentStep,
    recentMistakes,
  );

  return {
    headline: isCompleted
      ? `Module ${mod.letter} Completed · Score ${modProgress?.lastScore ?? 100}%`
      : `Module ${mod.letter} · Step ${stepIndex + 1}/${mod.steps.length}: ${currentStep.title}`,
    activeModeText: layers[session.instructorMode],
    layers,
    liveObservation,
    nextActionLabel: isCompleted
      ? 'Module complete — advance or replay'
      : currentStep.instruction,
    diagnosticTopicTitle: diag.title,
    diagnosticAnswer: diag.answer,
  };
}
