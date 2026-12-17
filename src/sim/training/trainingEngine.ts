import type { AircraftState } from '../../core/types/aircraft';
import { TRAINING_MODULES, getTrainingModule } from './curriculum';
import type {
  InstructorMode,
  InstructorQueryTopic,
  MistakeRecord,
  ModuleProgressRecord,
  TrainingSessionState,
} from './trainingTypes';

export const TRAINING_STORAGE_KEY = 'a320_aerolab_training_v1';

export function createInitialTrainingState(): TrainingSessionState {
  const modules: Record<string, ModuleProgressRecord> = {};
  for (const mod of TRAINING_MODULES) {
    modules[mod.id] = {
      moduleId: mod.id,
      status: 'not-started',
      completedStepIds: [],
      bestScore: 0,
      lastScore: 0,
      mistakes: [],
      attempts: 0,
      lastUpdatedIso: '',
    };
  }
  return {
    activeModuleId: TRAINING_MODULES[0].id,
    activeStepIndex: 0,
    instructorMode: 'operational',
    selectedTopic: 'current-step',
    companionExpanded: true,
    modules,
  };
}

export function startTrainingModule(
  session: TrainingSessionState,
  moduleId: string,
): TrainingSessionState {
  const mod = getTrainingModule(moduleId);
  if (!mod) return session;
  const prev = session.modules[moduleId] ?? {
    moduleId,
    status: 'not-started',
    completedStepIds: [],
    bestScore: 0,
    lastScore: 0,
    mistakes: [],
    attempts: 0,
    lastUpdatedIso: '',
  };

  return {
    ...session,
    activeModuleId: moduleId,
    activeStepIndex: 0,
    selectedTopic: 'current-step',
    companionExpanded: true,
    modules: {
      ...session.modules,
      [moduleId]: {
        ...prev,
        status: 'in-progress',
        completedStepIds: [],
        mistakes: [],
        attempts: prev.attempts + 1,
        lastScore: 100,
        lastUpdatedIso: new Date().toISOString(),
      },
    },
  };
}

export function setInstructorMode(
  session: TrainingSessionState,
  mode: InstructorMode,
): TrainingSessionState {
  return { ...session, instructorMode: mode };
}

export function setInstructorTopic(
  session: TrainingSessionState,
  topic: InstructorQueryTopic,
): TrainingSessionState {
  return { ...session, selectedTopic: topic };
}

export function setCompanionExpanded(
  session: TrainingSessionState,
  expanded: boolean,
): TrainingSessionState {
  return { ...session, companionExpanded: expanded };
}

export function stopActiveTrainingModule(
  session: TrainingSessionState,
): TrainingSessionState {
  return { ...session, activeModuleId: null };
}

export function evaluateTrainingState(
  session: TrainingSessionState,
  aircraftState: AircraftState,
): TrainingSessionState {
  if (!session.activeModuleId) return session;
  const mod = getTrainingModule(session.activeModuleId);
  if (!mod) return session;

  const currentProg = session.modules[mod.id];
  if (!currentProg || currentProg.status === 'completed') {
    return session;
  }

  let changed = false;
  let nextCompletedIds = currentProg.completedStepIds;
  let nextStepIndex = Math.min(session.activeStepIndex, mod.steps.length - 1);
  let nextStatus: ModuleProgressRecord['status'] = currentProg.status;
  let nextMistakes = currentProg.mistakes;

  // 1. Evaluate mistake detectors cleanly (deduplicated per code within 12s)
  const simT = aircraftState.clock.simTimeSec;
  const stepId = mod.steps[nextStepIndex]?.id ?? mod.id;
  for (const detector of mod.mistakeDetectors) {
    if (detector.detect(aircraftState)) {
      const lastSame = [...nextMistakes]
        .reverse()
        .find((m) => m.code === detector.code);
      if (!lastSame || Math.abs(simT - lastSame.simTimeSec) > 12) {
        const record: MistakeRecord = {
          id: `${detector.code}-${nextMistakes.length + 1}`,
          code: detector.code,
          title: detector.title,
          hint: detector.hint,
          penaltyPts: detector.penaltyPts,
          simTimeSec: simT,
          stepId,
        };
        nextMistakes = [...nextMistakes, record];
        changed = true;
      }
    }
  }

  // 2. Evaluate sequential steps (advance while current step predicate is satisfied)
  while (nextStepIndex < mod.steps.length) {
    const step = mod.steps[nextStepIndex];
    if (!step.evaluate(aircraftState)) {
      break;
    }
    if (!nextCompletedIds.includes(step.id)) {
      nextCompletedIds = [...nextCompletedIds, step.id];
      changed = true;
    }
    if (nextStepIndex === mod.steps.length - 1) {
      nextStatus = 'completed';
      changed = true;
      break;
    }
    nextStepIndex += 1;
    changed = true;
  }

  if (!changed) {
    return session;
  }

  const totalPenalty = nextMistakes.reduce((sum, m) => sum + m.penaltyPts, 0);
  const computedScore = Math.max(40, Math.min(100, 100 - totalPenalty));
  const bestScore =
    nextStatus === 'completed'
      ? Math.max(currentProg.bestScore, computedScore)
      : currentProg.bestScore;

  return {
    ...session,
    activeStepIndex: nextStepIndex,
    modules: {
      ...session.modules,
      [mod.id]: {
        ...currentProg,
        status: nextStatus,
        completedStepIds: nextCompletedIds,
        mistakes: nextMistakes,
        lastScore: computedScore,
        bestScore,
        lastUpdatedIso: new Date().toISOString(),
      },
    },
  };
}

export function serializeTrainingProgress(session: TrainingSessionState): string {
  return JSON.stringify({
    version: 1,
    activeModuleId: session.activeModuleId,
    activeStepIndex: session.activeStepIndex,
    instructorMode: session.instructorMode,
    modules: session.modules,
  });
}

export function deserializeTrainingProgress(raw: string | null): TrainingSessionState {
  const base = createInitialTrainingState();
  if (!raw) return base;
  try {
    const parsed = JSON.parse(raw) as Partial<TrainingSessionState>;
    if (!parsed || typeof parsed !== 'object' || !parsed.modules) return base;
    const mergedModules: Record<string, ModuleProgressRecord> = { ...base.modules };
    for (const mod of TRAINING_MODULES) {
      const saved = parsed.modules[mod.id];
      if (saved && typeof saved === 'object') {
        mergedModules[mod.id] = {
          moduleId: mod.id,
          status:
            saved.status === 'completed' || saved.status === 'in-progress'
              ? saved.status
              : 'not-started',
          completedStepIds: Array.isArray(saved.completedStepIds)
            ? saved.completedStepIds.filter((x): x is string => typeof x === 'string')
            : [],
          bestScore: typeof saved.bestScore === 'number' ? saved.bestScore : 0,
          lastScore: typeof saved.lastScore === 'number' ? saved.lastScore : 0,
          mistakes: Array.isArray(saved.mistakes) ? saved.mistakes : [],
          attempts: typeof saved.attempts === 'number' ? saved.attempts : 0,
          lastUpdatedIso:
            typeof saved.lastUpdatedIso === 'string' ? saved.lastUpdatedIso : '',
        };
      }
    }
    const validActive =
      typeof parsed.activeModuleId === 'string' && getTrainingModule(parsed.activeModuleId)
        ? parsed.activeModuleId
        : null;
    return {
      ...base,
      activeModuleId: validActive,
      activeStepIndex:
        typeof parsed.activeStepIndex === 'number' && parsed.activeStepIndex >= 0
          ? parsed.activeStepIndex
          : 0,
      instructorMode:
        parsed.instructorMode === 'systems' ||
        parsed.instructorMode === 'engineering' ||
        parsed.instructorMode === 'investigation'
          ? parsed.instructorMode
          : 'operational',
      modules: mergedModules,
    };
  } catch {
    return base;
  }
}
