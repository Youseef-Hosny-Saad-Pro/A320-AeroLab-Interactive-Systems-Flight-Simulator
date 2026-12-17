import { useState } from 'react';
import type { ProvenanceTag, ProvenancedValue } from '../../core/types/aircraft';
import { GOVERNING_EQUATIONS } from '../../data/reference/equations';
import { A320_214_PROFILE } from '../../data/variants/a320_214';

type FilterMode = 'ALL' | ProvenanceTag;

interface SpecRow {
  category: string;
  parameter: string;
  entry: ProvenancedValue<number | string>;
}

const SPEC_ROWS: SpecRow[] = [
  { category: 'Geometry', parameter: 'Overall Length', entry: A320_214_PROFILE.dimensions.lengthM },
  { category: 'Geometry', parameter: 'Wingspan (Wingtip Fences)', entry: A320_214_PROFILE.dimensions.wingspanM },
  { category: 'Geometry', parameter: 'Wing Reference Area (S)', entry: A320_214_PROFILE.dimensions.wingAreaM2 },
  { category: 'Geometry', parameter: 'Mean Aerodynamic Chord (MAC)', entry: A320_214_PROFILE.dimensions.meanAerodynamicChordM },
  { category: 'Geometry', parameter: 'Aspect Ratio (AR)', entry: A320_214_PROFILE.dimensions.aspectRatio },
  { category: 'Geometry', parameter: 'Quarter-Chord Sweep', entry: A320_214_PROFILE.dimensions.wingSweepDeg },
  { category: 'Mass', parameter: 'Operating Empty Weight (OEW)', entry: A320_214_PROFILE.massLimits.oewKg },
  { category: 'Mass', parameter: 'Max Zero Fuel Weight (MZFW)', entry: A320_214_PROFILE.massLimits.mzfwKg },
  { category: 'Mass', parameter: 'Max Takeoff Weight (MTOW)', entry: A320_214_PROFILE.massLimits.mtowKg },
  { category: 'Mass', parameter: 'Max Landing Weight (MLW)', entry: A320_214_PROFILE.massLimits.mlwKg },
  { category: 'Mass', parameter: 'CG Envelope Bounds', entry: { ...A320_214_PROFILE.massLimits.cgMinMacPct, value: '17.0 – 41.0' } },
  { category: 'Propulsion', parameter: 'CFM56-5B4/3 Bypass Ratio', entry: A320_214_PROFILE.propulsion.bypassRatio },
  { category: 'Propulsion', parameter: 'SLS Max Static Thrust (per engine)', entry: A320_214_PROFILE.propulsion.slsMaxThrustKn },
  { category: 'Propulsion', parameter: 'ICAO 100% Fuel Flow (per engine)', entry: A320_214_PROFILE.propulsion.togaFuelFlowKgSec },
  { category: 'Limits', parameter: 'Max Operating Speed (VMO)', entry: A320_214_PROFILE.operatingLimits.vmoKt },
  { category: 'Limits', parameter: 'Max Operating Mach (MMO)', entry: A320_214_PROFILE.operatingLimits.mmoMach },
  { category: 'Limits', parameter: 'Service Ceiling', entry: A320_214_PROFILE.operatingLimits.serviceCeilingFt },
];

export function ReferenceWorkspace() {
  const [filter, setFilter] = useState<FilterMode>('ALL');

  const filteredSpecs =
    filter === 'ALL'
      ? SPEC_ROWS
      : SPEC_ROWS.filter((r) => r.entry.provenance === filter);

  return (
    <div className="mx-auto max-w-[1320px] space-y-8 p-6">
      <section className="rounded-xl border border-slate-800 bg-[#121b29] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">
              Baseline Reference Ledger — {A320_214_PROFILE.designation}
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              {A320_214_PROFILE.engineDesignation} · {A320_214_PROFILE.wingtipType} · Every parameter carries an explicit data provenance tag.
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-1">
            {(['ALL', 'PUBLIC', 'ESTIMATED', 'APPROX'] as FilterMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilter(mode)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  filter === mode
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {mode === 'ALL' ? 'All Provenance' : mode}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Domain</th>
                <th className="py-2.5 pr-4 font-medium">Parameter</th>
                <th className="py-2.5 pr-4 font-medium">Value</th>
                <th className="py-2.5 pr-4 font-medium">Classification</th>
                <th className="py-2.5 font-medium">Reference Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredSpecs.map((row) => (
                <tr key={row.parameter} className="hover:bg-slate-900/40">
                  <td className="py-2.5 pr-4 text-slate-400">{row.category}</td>
                  <td className="py-2.5 pr-4 font-medium text-slate-100">{row.parameter}</td>
                  <td className="py-2.5 pr-4 font-mono tabular-nums text-sky-400">
                    {row.entry.value} {row.entry.unit ?? ''}
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-xs text-amber-300">
                    {row.entry.provenance}
                  </td>
                  <td className="py-2.5 text-xs text-slate-400">{row.entry.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-xl border border-slate-800 bg-[#121b29] p-6">
        <div className="border-b border-slate-800 pb-4">
          <h2 className="font-display text-lg font-semibold text-white">
            Governing Aerospace Equations (Phase 1 Kernel)
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Exact mathematical relations implemented inside the core math and atmosphere modules.
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          {GOVERNING_EQUATIONS.map((eq) => (
            <article
              key={eq.id}
              className="rounded-lg border border-slate-800 bg-[#0b111a] p-4"
            >
              <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                <span>{eq.subject}</span>
                <span className="font-mono text-amber-300">{eq.provenance}</span>
              </div>
              <h3 className="mt-1.5 font-display text-base font-semibold text-white">
                {eq.title}
              </h3>
              <pre className="mt-2.5 overflow-x-auto rounded-md bg-slate-900 p-2.5 font-mono text-xs text-sky-300">
                {eq.formula}
              </pre>
              <p className="mt-2 font-mono text-xs text-slate-400">{eq.variables}</p>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                {eq.a320Application}
              </p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
