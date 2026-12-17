import type { AircraftState, ScenarioId, WorkspaceId } from '../../core/types/aircraft';

export type ModuleLetter = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H';

export type InstructorMode =
  | 'operational'
  | 'systems'
  | 'engineering'
  | 'investigation';

export type InstructorQueryTopic =
  | 'current-step'
  | 'why-blocked'
  | 'electrical-chain'
  | 'flight-law-aero'
  | 'system-faults';

export interface LessonStepGuidance {
  operational: string;
  systems: string;
  engineering: string;
  investigation: string;
}

export interface LessonStepDef {
  id: string;
  title: string;
  instruction: string;
  targetWorkspace: WorkspaceId;
  completionText: string;
  evaluate: (state: AircraftState) => boolean;
  guidance: LessonStepGuidance;
}

export interface MistakeDetector {
  code: string;
  title: string;
  hint: string;
  penaltyPts: number;
  detect: (state: AircraftState) => boolean;
}

export interface TrainingModuleDef {
  id: string;
  letter: ModuleLetter;
  title: string;
  category: 'Operations' | 'Systems' | 'Aerodynamics' | 'Engineering';
  estimatedMin: number;
  prerequisiteIds: string[];
  initialScenario: ScenarioId;
  recommendedWorkspace: WorkspaceId;
  objective: string;
  assessmentCriteria: string[];
  steps: LessonStepDef[];
  mistakeDetectors: MistakeDetector[];
}

export interface MistakeRecord {
  id: string;
  code: string;
  title: string;
  hint: string;
  penaltyPts: number;
  simTimeSec: number;
  stepId: string;
}

export interface ModuleProgressRecord {
  moduleId: string;
  status: 'not-started' | 'in-progress' | 'completed';
  completedStepIds: string[];
  bestScore: number;
  lastScore: number;
  mistakes: MistakeRecord[];
  attempts: number;
  lastUpdatedIso: string;
}

export interface TrainingSessionState {
  activeModuleId: string | null;
  activeStepIndex: number;
  instructorMode: InstructorMode;
  selectedTopic: InstructorQueryTopic;
  companionExpanded: boolean;
  modules: Record<string, ModuleProgressRecord>;
}

export interface InstructorBrief {
  headline: string;
  activeModeText: string;
  layers: Record<InstructorMode, string>;
  liveObservation: string;
  nextActionLabel: string;
  diagnosticTopicTitle: string;
  diagnosticAnswer: string;
}
