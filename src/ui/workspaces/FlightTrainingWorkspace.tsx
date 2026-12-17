import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  Circle,
  Compass,
  Play,
  RotateCcw,
} from 'lucide-react';
import type { AircraftState, WorkspaceId } from '../../core/types/aircraft';
import { TRAINING_MODULES, getTrainingModule } from '../../sim/training/curriculum';
import { buildInstructorBrief } from '../../sim/training/instructorEngine';
import type { InstructorMode, InstructorQueryTopic } from '../../sim/training/trainingTypes';
import { trainingStore, useTrainingState } from '../../state/TrainingStore';

interface FlightTrainingWorkspaceProps {
  state: AircraftState;
  onSelectWorkspace: (ws: WorkspaceId) => void;
}

const MODE_LABELS: Array<{ id: InstructorMode; label: string; subtitle: string }> = [
  { id: 'operational', label: 'Operational', subtitle: 'What to do' },
  { id: 'systems', label: 'Systems', subtitle: 'Chain & logic' },
  { id: 'engineering', label: 'Engineering', subtitle: 'Physics & laws' },
  { id: 'investigation', label: 'Investigation', subtitle: 'Predict & test' },
];

const DIAGNOSTIC_TOPICS: Array<{ id: InstructorQueryTopic; label: string }> = [
  { id: 'current-step', label: 'Step Context' },
  { id: 'why-blocked', label: 'Why Blocked?' },
  { id: 'electrical-chain', label: 'Electrical Buses' },
  { id: 'flight-law-aero', label: 'FBW & Aero' },
  { id: 'system-faults', label: 'Faults & ECAM' },
];

const WORKSPACE_LABELS: Record<WorkspaceId, string> = {
  cockpit: 'Open Cockpit',
  airframe: 'Open 3D Aircraft',
  'aircraft-systems': 'Open Systems Lab',
  'aircraft-performance': 'Open ISA & Mass',
  'aerodynamics-lab': 'Open Aero Lab',
  'flight-training': 'Flight Training',
  'training-progress': 'Progress Ledger',
  'technical-reference': 'Reference Library',
  'engineering-lab': 'Engineering Lab',
  'propulsion-lab': 'Propulsion Lab',
  'aircraft-structure': 'Structure Lab',
};

export function FlightTrainingWorkspace({
  state,
  onSelectWorkspace,
}: FlightTrainingWorkspaceProps) {
  const session = useTrainingState();
  const activeModId = session.activeModuleId ?? TRAINING_MODULES[0].id;
  const activeMod = getTrainingModule(activeModId) ?? TRAINING_MODULES[0];
  const progress = session.modules[activeMod.id];
  const brief = buildInstructorBrief(state, session);

  const completedCount = TRAINING_MODULES.filter(
    (m) => session.modules[m.id]?.status === 'completed',
  ).length;

  const isStarted = progress?.status === 'in-progress' || progress?.status === 'completed';

  return (
    <div
      className="mx-auto max-w-[1440px] space-y-4 p-4"
      data-testid="flight-training-workspace"
    >
      {/* Top Curriculum Control Header */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#121b29] px-5 py-3.5">
        <div>
          <div className="text-xs text-slate-400">
            Modules A–H · Deterministic State Evaluation · Completed {completedCount} /{' '}
            {TRAINING_MODULES.length}
          </div>
          <h1 className="font-display text-lg font-semibold text-white">
            Guided Flight Training &amp; Offline Aerospace Instructor
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectWorkspace('training-progress')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0b111a] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Award className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            <span>Progress Ledger</span>
          </button>

          <button
            type="button"
            onClick={() => trainingStore.startModule(activeMod.id, true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-500 whitespace-nowrap shrink-0"
          >
            {isStarted ? (
              <>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Restart Module {activeMod.letter}</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Start Module {activeMod.letter}</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* Module A–H Curriculum Selector */}
      <section
        aria-label="Training Modules A through H"
        className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-8"
      >
        {TRAINING_MODULES.map((mod) => {
          const rec = session.modules[mod.id];
          const selected = mod.id === activeMod.id;
          const completed = rec?.status === 'completed';
          const inProg = rec?.status === 'in-progress';
          return (
            <button
              key={mod.id}
              type="button"
              onClick={() => trainingStore.startModule(mod.id, true)}
              className={`flex flex-col justify-between rounded-xl border p-3 text-left transition-colors ${
                selected
                  ? 'border-sky-500 bg-[#17253a]'
                  : completed
                    ? 'border-emerald-500/40 bg-[#121b29] hover:border-emerald-400'
                    : 'border-slate-800 bg-[#121b29] hover:border-slate-600'
              }`}
            >
              <div className="flex items-center justify-between gap-1 text-xs">
                <span className="font-mono font-semibold text-sky-400">
                  Mod {mod.letter}
                </span>
                {completed ? (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-400 tabular-nums">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {rec.bestScore}%
                  </span>
                ) : inProg ? (
                  <span className="font-mono text-[11px] text-amber-400 tabular-nums">
                    {rec.completedStepIds.length}/{mod.steps.length}
                  </span>
                ) : (
                  <span className="font-mono text-[11px] text-slate-500">
                    {mod.estimatedMin}m
                  </span>
                )}
              </div>
              <div className="mt-1.5 line-clamp-2 text-xs font-medium leading-snug text-slate-100">
                {mod.title}
              </div>
            </button>
          );
        })}
      </section>

      {/* Main 2-Zone Sandbox: Left Lesson Stage + Right 4-Mode Offline Instructor */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.28fr_1fr]">
        {/* Left Zone: Active Module Briefing, Step Verifier & Assessment Criteria */}
        <section className="space-y-4">
          <div className="rounded-xl border border-slate-800 bg-[#121b29] p-5">
            <div className="flex flex-col gap-3 border-b border-slate-800 pb-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1">
                <div className="text-xs text-slate-400">
                  Module {activeMod.letter} · {activeMod.category} · Est. {activeMod.estimatedMin} min
                  {activeMod.prerequisiteIds.length > 0
                    ? ` · Prereq: ${activeMod.prerequisiteIds
                        .map((id) => getTrainingModule(id)?.letter ?? id)
                        .join(', ')}`
                    : ' · Introductory'}
                </div>
                <h2 className="mt-1 font-display text-lg font-semibold text-white">
                  {activeMod.title}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                  {activeMod.objective}
                </p>
              </div>

              <div className="shrink-0 text-left font-mono tabular-nums sm:text-right">
                <div className="text-[11px] text-slate-400">Live Attempt Score</div>
                <div
                  className={`text-xl font-bold ${
                    progress?.status === 'completed'
                      ? 'text-emerald-400'
                      : (progress?.lastScore ?? 100) < 85
                        ? 'text-amber-400'
                        : 'text-sky-400'
                  }`}
                  data-testid="module-live-score"
                >
                  {progress?.lastScore ?? 100}%
                </div>
                <div className="text-[11px] text-slate-400">
                  {progress?.status === 'completed'
                    ? 'COMPLETED'
                    : progress?.status === 'in-progress'
                      ? 'IN PROGRESS'
                      : 'READY'}
                </div>
              </div>
            </div>

            {/* Quick Workspace Navigation */}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onSelectWorkspace(activeMod.recommendedWorkspace)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/60 bg-[#0b111a] px-3 py-1.5 text-xs font-semibold text-sky-300 transition-colors hover:bg-sky-950/60 whitespace-nowrap shrink-0"
              >
                <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{WORKSPACE_LABELS[activeMod.recommendedWorkspace]}</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onSelectWorkspace('cockpit')}
                className="rounded-lg border border-slate-700 bg-[#0b111a] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                Cockpit
              </button>
              <button
                type="button"
                onClick={() => onSelectWorkspace('aircraft-systems')}
                className="rounded-lg border border-slate-700 bg-[#0b111a] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                Systems Lab
              </button>
              <button
                type="button"
                onClick={() => onSelectWorkspace('aerodynamics-lab')}
                className="rounded-lg border border-slate-700 bg-[#0b111a] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                Flight Dynamics
              </button>
              <button
                type="button"
                onClick={() => onSelectWorkspace('airframe')}
                className="rounded-lg border border-slate-700 bg-[#0b111a] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                3D Aircraft
              </button>
            </div>

            {/* Live Step-by-Step Checklist */}
            <div className="mt-4 space-y-2.5" data-testid="lesson-steps-list">
              {activeMod.steps.map((step, idx) => {
                const done = progress?.completedStepIds.includes(step.id) ?? false;
                const active = !done && idx === session.activeStepIndex && progress?.status !== 'completed';
                return (
                  <div
                    key={step.id}
                    className={`rounded-lg border p-3.5 ${
                      done
                        ? 'border-emerald-500/40 bg-emerald-950/20'
                        : active
                          ? 'border-sky-500/60 bg-[#0d1726]'
                          : 'border-slate-800 bg-[#0b111a]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5">
                        {done ? (
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400"
                            aria-hidden="true"
                          />
                        ) : active ? (
                          <Play
                            className="mt-0.5 h-4 w-4 shrink-0 text-sky-400"
                            aria-hidden="true"
                          />
                        ) : (
                          <Circle
                            className="mt-0.5 h-4 w-4 shrink-0 text-slate-500"
                            aria-hidden="true"
                          />
                        )}
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs text-slate-400">
                              Step {idx + 1}
                            </span>
                            <span className="text-sm font-semibold text-white">
                              {step.title}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-slate-300">
                            {done ? step.completionText : step.instruction}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`font-mono text-[11px] font-semibold ${
                            done
                              ? 'text-emerald-400'
                              : active
                                ? 'text-sky-400'
                                : 'text-slate-500'
                          }`}
                        >
                          {done ? 'VERIFIED' : active ? 'ACTIVE' : 'QUEUED'}
                        </span>
                        {!done && (
                          <button
                            type="button"
                            onClick={() => onSelectWorkspace(step.targetWorkspace)}
                            className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
                          >
                            {WORKSPACE_LABELS[step.targetWorkspace]}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Assessment Criteria */}
            <div className="mt-4 border-t border-slate-800 pt-3.5">
              <div className="text-xs font-semibold text-slate-300">
                Module Assessment Criteria
              </div>
              <ul className="mt-2 grid grid-cols-1 gap-1.5 text-xs text-slate-400 md:grid-cols-3">
                {activeMod.assessmentCriteria.map((criterion, idx) => (
                  <li key={criterion} className="rounded-md bg-[#0b111a] px-3 py-2">
                    <span className="font-mono text-sky-400">0{idx + 1}. </span>
                    <span>{criterion}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Right Zone: 4-Mode Offline Aerospace Instructor & Mistake Diagnostics */}
        <aside className="space-y-4">
          <div
            className="rounded-xl border border-slate-800 bg-[#121b29] p-5"
            data-testid="offline-instructor-panel"
          >
            <div className="border-b border-slate-800 pb-3">
              <div className="text-xs text-sky-400">
                4-Layer Offline Knowledge Engine · Zero API Required
              </div>
              <h2 className="mt-0.5 font-display text-base font-semibold text-white">
                {brief.headline}
              </h2>
            </div>

            {/* Live Aircraft State Summary */}
            <div className="mt-3 rounded-lg border border-slate-800 bg-[#0b111a] p-3">
              <div className="text-[11px] font-medium text-slate-400">
                Live Aircraft State Observation
              </div>
              <p className="mt-1 font-mono text-xs leading-relaxed text-slate-200 tabular-nums">
                {brief.liveObservation}
              </p>
            </div>

            {/* 4 Instructor Depth Tabs */}
            <div
              className="mt-4 grid grid-cols-4 gap-1 rounded-lg bg-[#0b111a] p-1"
              role="tablist"
              aria-label="Instructor Explanation Levels"
            >
              {MODE_LABELS.map((mode) => {
                const active = session.instructorMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => trainingStore.setMode(mode.id)}
                    className={`rounded-md px-2 py-1.5 text-center transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <div className="text-xs font-semibold">{mode.label}</div>
                    <div
                      className={`text-[10px] ${
                        active ? 'text-sky-100' : 'text-slate-400'
                      }`}
                    >
                      {mode.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Mode Guidance Body */}
            <div className="mt-3 rounded-lg border border-slate-800 bg-[#0b111a] p-4">
              <div className="text-xs font-semibold text-sky-400">
                {MODE_LABELS.find((m) => m.id === session.instructorMode)?.label} Guidance
              </div>
              <p
                className="mt-1.5 text-sm leading-relaxed text-slate-100"
                data-testid="instructor-active-guidance"
              >
                {brief.activeModeText}
              </p>
            </div>

            {/* Ask Offline Instructor Quick Diagnostic Prompts */}
            <div className="mt-4 border-t border-slate-800 pt-3.5">
              <div className="text-xs font-semibold text-slate-300">
                Inspect Live System Telemetry (Offline Q&amp;A)
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {DIAGNOSTIC_TOPICS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => trainingStore.setTopic(t.id)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      session.selectedTopic === t.id
                        ? 'border-emerald-500 bg-emerald-950/60 text-emerald-300'
                        : 'border-slate-700 bg-[#0b111a] text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="mt-2.5 rounded-lg border border-slate-800 bg-[#0b111a] p-3">
                <div className="text-xs font-semibold text-emerald-400">
                  {brief.diagnosticTopicTitle}
                </div>
                <p
                  className="mt-1 text-xs leading-relaxed text-slate-300 tabular-nums"
                  data-testid="instructor-diagnostic-answer"
                >
                  {brief.diagnosticAnswer}
                </p>
              </div>
            </div>
          </div>

          {/* Mistake History & Envelope Guardrails */}
          <div className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <h3 className="font-display text-sm font-semibold text-white">
                Procedural Mistake Log
              </h3>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {progress?.mistakes.length ?? 0} logged
              </span>
            </div>

            {!progress || progress.mistakes.length === 0 ? (
              <div className="mt-3 flex items-center gap-2 rounded-lg bg-[#0b111a] p-3 text-xs text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>No procedural or envelope violations detected in this attempt.</span>
              </div>
            ) : (
              <ul className="mt-3 space-y-2">
                {progress.mistakes.map((m) => (
                  <li
                    key={m.id}
                    className="rounded-lg border border-amber-500/40 bg-amber-950/25 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 font-semibold text-amber-300">
                      <span className="inline-flex items-center gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {m.title}
                      </span>
                      <span className="font-mono tabular-nums">-{m.penaltyPts} pts</span>
                    </div>
                    <p className="mt-1 text-slate-300">{m.hint}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
