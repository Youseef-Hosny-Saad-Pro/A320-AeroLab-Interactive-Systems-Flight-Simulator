import type { WorkspaceId } from '../../core/types/aircraft';
import { PHASE_ROADMAP_ITEMS } from '../../data/reference/equations';

interface WorkspacesDirectoryProps {
  activeWorkspace: WorkspaceId | 'directory';
  onSelectWorkspace: (ws: WorkspaceId) => void;
}

export function WorkspacesDirectory({
  activeWorkspace,
  onSelectWorkspace,
}: WorkspacesDirectoryProps) {
  const activeItem =
    activeWorkspace === 'directory'
      ? undefined
      : PHASE_ROADMAP_ITEMS.find((item) => item.workspaceId === activeWorkspace);

  return (
    <div className="mx-auto max-w-[1320px] space-y-6 p-6">
      {activeItem && (
        <section className="rounded-xl border border-slate-800 bg-[#121b29] p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs text-slate-400">
                Scheduled Module · {activeItem.phase} · Depends on {activeItem.dependsOn}
              </div>
              <h2 className="mt-1 font-display text-xl font-semibold text-white">
                {activeItem.title}
              </h2>
              <p className="mt-2 max-w-3xl text-sm text-slate-300">
                {activeItem.summary}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectWorkspace('cockpit')}
              className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-500 whitespace-nowrap shrink-0"
            >
              Return to Cockpit
            </button>
          </div>
        </section>
      )}

      <section className="rounded-xl border border-slate-800 bg-[#121b29] p-6">
        <div className="border-b border-slate-800 pb-4">
          <h2 className="font-display text-lg font-semibold text-white">
            A320 AeroLab — 10-Section Workspace Architecture
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Phases 1–6 deliver the complete 3D Aircraft Airframe, 9-Subsystem Simulation Lab, Interactive Cockpit &amp; EFIS/ECAM Avionics Suite, 6-DoF Flight Dynamics Lab, Guided Training &amp; Offline Instructor, and Engineering / Propulsion / Structures Laboratories.
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <button
            type="button"
            onClick={() => onSelectWorkspace('flight-training')}
            className="rounded-lg border border-emerald-500/50 bg-[#0b111a] p-4 text-left transition-colors hover:border-emerald-400"
          >
            <div className="text-xs text-emerald-400">Phase 5 Active · Modules A–H</div>
            <div className="mt-1 font-display text-base font-semibold text-white">
              Flight Training &amp; Offline Instructor
            </div>
            <p className="mt-1.5 text-xs text-slate-400">
              Guided cockpit &amp; engineering lessons with live state evaluation, mistake detection, and 4-layer offline explanations.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onSelectWorkspace('training-progress')}
            className="rounded-lg border border-emerald-500/50 bg-[#0b111a] p-4 text-left transition-colors hover:border-emerald-400"
          >
            <div className="text-xs text-emerald-400">Phase 5 Active · Offline Ledger</div>
            <div className="mt-1 font-display text-base font-semibold text-white">
              Training Progress &amp; Mastery Ledger
            </div>
            <p className="mt-1.5 text-xs text-slate-400">
              Local persistence of Module A–H mastery scores, verified steps, mistake logs, and JSON export.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onSelectWorkspace('cockpit')}
            className="rounded-lg border border-emerald-500/50 bg-[#0b111a] p-4 text-left transition-colors hover:border-emerald-400"
          >
            <div className="text-xs text-emerald-400">Phase 3 Active · Flight Deck</div>
            <div className="mt-1 font-display text-base font-semibold text-white">
              Cockpit & Avionics (EFIS / ECAM)
            </div>
            <p className="mt-1.5 text-xs text-slate-400">
              Interactive 3D Flight Deck, Glareshield FCU, PFD with 5-column FMA, ND, E/WD, and ECAM System Display.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onSelectWorkspace('airframe')}
            className="rounded-lg border border-sky-500/50 bg-[#0b111a] p-4 text-left transition-colors hover:border-sky-400"
          >
            <div className="text-xs text-sky-400">Phase 1 Active · 3D Airframe</div>
            <div className="mt-1 font-display text-base font-semibold text-white">
              3D Aircraft & Surface Rig
            </div>
            <p className="mt-1.5 text-xs text-slate-400">
              Composite A320-214 model with articulated flaps, slats, gear, X-Ray spars, and camera presets.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onSelectWorkspace('aircraft-performance')}
            className="rounded-lg border border-sky-500/50 bg-[#0b111a] p-4 text-left transition-colors hover:border-sky-400"
          >
            <div className="text-xs text-sky-400">Phase 1 Active · ISA & Mass</div>
            <div className="mt-1 font-display text-base font-semibold text-white">
              Aircraft Performance (ISA & CG)
            </div>
            <p className="mt-1.5 text-xs text-slate-400">
              Interactive ISA 1976 atmosphere solver, compressible CAS/TAS/Mach, and CG %MAC envelope.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onSelectWorkspace('technical-reference')}
            className="rounded-lg border border-sky-500/50 bg-[#0b111a] p-4 text-left transition-colors hover:border-sky-400"
          >
            <div className="text-xs text-sky-400">Phase 1 Active · Reference</div>
            <div className="mt-1 font-display text-base font-semibold text-white">
              Technical Reference Library
            </div>
            <p className="mt-1.5 text-xs text-slate-400">
              Provenance-tagged A320-214 specifications and governing physics equations.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onSelectWorkspace('aircraft-systems')}
            className="rounded-lg border border-emerald-500/50 bg-[#0b111a] p-4 text-left transition-colors hover:border-emerald-400"
          >
            <div className="text-xs text-emerald-400">Phase 2 Active · 9 Subsystems</div>
            <div className="mt-1 font-display text-base font-semibold text-white">
              Aircraft Systems Lab
            </div>
            <p className="mt-1.5 text-xs text-slate-400">
              Electrical AC/DC, APU, Fuel, Bleed, CFM56, Hydraulics/PTU, FBW Laws, ECS & Fault Injection.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onSelectWorkspace('aerodynamics-lab')}
            className="rounded-lg border border-emerald-500/50 bg-[#0b111a] p-4 text-left transition-colors hover:border-emerald-400"
          >
            <div className="text-xs text-emerald-400">Phase 4 Active · 6-DoF &amp; Aero</div>
            <div className="mt-1 font-display text-base font-semibold text-white">
              Flight Dynamics &amp; Aerodynamics Lab
            </div>
            <p className="mt-1.5 text-xs text-slate-400">
              6-DoF quaternion rigid-body physics, Airbus FBW laws, drag polar &amp; lift curve plots, and 4-force equilibrium.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onSelectWorkspace('engineering-lab')}
            className="rounded-lg border border-emerald-500/50 bg-[#0b111a] p-4 text-left transition-colors hover:border-emerald-400"
          >
            <div className="text-xs text-emerald-400">Phase 6 Active · 22 Experiments</div>
            <div className="mt-1 font-display text-base font-semibold text-white">
              Engineering Experimentation Workbench
            </div>
            <p className="mt-1.5 text-xs text-slate-400">
              Controlled parametric sweeps across 22 aerospace experiments with dual-axis SVG plots, live sim sync, and CSV export.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onSelectWorkspace('propulsion-lab')}
            className="rounded-lg border border-emerald-500/50 bg-[#0b111a] p-4 text-left transition-colors hover:border-emerald-400"
          >
            <div className="text-xs text-emerald-400">Phase 6 Active · CFM56 Brayton</div>
            <div className="mt-1 font-display text-base font-semibold text-white">
              Propulsion &amp; Thermodynamics Lab
            </div>
            <p className="mt-1.5 text-xs text-slate-400">
              CFM56-5B4/3 Brayton T-s cycle stations (0–5 &amp; 19), bypass vs core thrust split, TSFC altitude lapse, and bleed penalty.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onSelectWorkspace('aircraft-structure')}
            className="rounded-lg border border-emerald-500/50 bg-[#0b111a] p-4 text-left transition-colors hover:border-emerald-400"
          >
            <div className="text-xs text-emerald-400">Phase 6 Active · Wing &amp; Cabin Loads</div>
            <div className="mt-1 font-display text-base font-semibold text-white">
              Aircraft Structures &amp; Load Paths
            </div>
            <p className="mt-1.5 text-xs text-slate-400">
              Spanwise shear V(y), bending moment M(y) with wing-fuel inertial relief, spar deflection, and fuselage ΔP hoop stress.
            </p>
          </button>

          {PHASE_ROADMAP_ITEMS.filter(
            (item) =>
              item.workspaceId !== 'cockpit' &&
              item.workspaceId !== 'aircraft-systems' &&
              item.workspaceId !== 'aerodynamics-lab' &&
              item.workspaceId !== 'flight-training' &&
              item.workspaceId !== 'training-progress' &&
              item.workspaceId !== 'engineering-lab' &&
              item.workspaceId !== 'propulsion-lab' &&
              item.workspaceId !== 'aircraft-structure',
          ).map((item) => (
            <button
              key={item.workspaceId}
              type="button"
              onClick={() => onSelectWorkspace(item.workspaceId as WorkspaceId)}
              className="rounded-lg border border-slate-800 bg-[#0b111a] p-4 text-left transition-colors hover:border-slate-600"
            >
              <div className="text-xs text-slate-400">
                {item.phase} · {item.dependsOn}
              </div>
              <div className="mt-1 font-display text-base font-semibold text-slate-100">
                {item.title}
              </div>
              <p className="mt-1.5 text-xs text-slate-400">{item.summary}</p>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
