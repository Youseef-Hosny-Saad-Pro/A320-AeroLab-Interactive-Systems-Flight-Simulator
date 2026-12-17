import { useSyncExternalStore } from 'react';
import type { AircraftState, ScenarioId } from '../core/types/aircraft';
import { getTrainingModule } from '../sim/training/curriculum';
import {
  TRAINING_STORAGE_KEY,
  createInitialTrainingState,
  deserializeTrainingProgress,
  evaluateTrainingState,
  serializeTrainingProgress,
  setCompanionExpanded,
  setInstructorMode,
  setInstructorTopic,
  startTrainingModule,
  stopActiveTrainingModule,
} from '../sim/training/trainingEngine';
import type {
  InstructorMode,
  InstructorQueryTopic,
  TrainingSessionState,
} from '../sim/training/trainingTypes';
import { simStore } from './SimStore';

function loadStoredSession(): TrainingSessionState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createInitialTrainingState();
  }
  try {
    return deserializeTrainingProgress(window.localStorage.getItem(TRAINING_STORAGE_KEY));
  } catch {
    return createInitialTrainingState();
  }
}

function saveStoredSession(session: TrainingSessionState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(TRAINING_STORAGE_KEY, serializeTrainingProgress(session));
  } catch {
    // Ignore storage quota errors in restricted sandboxes
  }
}

class TrainingStore {
  private session: TrainingSessionState;
  private listeners = new Set<() => void>();

  constructor() {
    this.session = loadStoredSession();
    // Subscribe to AircraftState ticks & actions so active lessons evaluate continuously
    simStore.subscribe(() => {
      this.evaluateAgainstAircraft(simStore.getSnapshot());
    });
  }

  public getSnapshot = (): TrainingSessionState => {
    return this.session;
  };

  public subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private commit(next: TrainingSessionState, persist = true): void {
    if (next === this.session) return;
    this.session = next;
    if (persist) {
      saveStoredSession(this.session);
    }
    for (const listener of this.listeners) {
      listener();
    }
  }

  public evaluateAgainstAircraft(aircraftState: AircraftState): void {
    const next = evaluateTrainingState(this.session, aircraftState);
    if (next !== this.session) {
      this.commit(next, true);
    }
  }

  public startModule(moduleId: string, loadScenario = true): void {
    const mod = getTrainingModule(moduleId);
    if (!mod) return;
    if (loadScenario) {
      simStore.dispatch({
        type: 'LOAD_SCENARIO',
        scenarioId: mod.initialScenario as ScenarioId,
      });
    }
    const started = startTrainingModule(this.session, moduleId);
    const evaluated = evaluateTrainingState(started, simStore.getSnapshot());
    this.commit(evaluated, true);
  }

  public setMode(mode: InstructorMode): void {
    this.commit(setInstructorMode(this.session, mode), true);
  }

  public setTopic(topic: InstructorQueryTopic): void {
    this.commit(setInstructorTopic(this.session, topic), false);
  }

  public setCompanionExpanded(expanded: boolean): void {
    this.commit(setCompanionExpanded(this.session, expanded), false);
  }

  public stopActiveLesson(): void {
    this.commit(stopActiveTrainingModule(this.session), true);
  }

  public resetAllProgress(): void {
    const fresh = createInitialTrainingState();
    this.commit(fresh, true);
  }
}

export const trainingStore = new TrainingStore();

export function useTrainingState(): TrainingSessionState {
  return useSyncExternalStore(trainingStore.subscribe, trainingStore.getSnapshot);
}
