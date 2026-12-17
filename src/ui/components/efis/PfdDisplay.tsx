import type { AircraftState } from '../../../core/types/aircraft';
import { computeEfisTelemetry } from '../../../sim/avionics/efis';

interface PfdDisplayProps {
  state: AircraftState;
}

export function PfdDisplay({ state }: PfdDisplayProps) {
  const { avionics, flightControls } = state.systems;
  const fcu = avionics.fcu;
  const efis = computeEfisTelemetry(state);

  if (!avionics.pfdCaptPowered) {
    return (
      <div
        className="flex h-[292px] flex-col items-center justify-center rounded-lg border border-slate-700 bg-[#05080d] p-4 font-mono"
        data-testid="pfd-display"
        data-powered="false"
      >
        <div className="text-xs font-semibold tracking-wider text-slate-500">
          CAPT PFD · DU 1
        </div>
        <div className="mt-2 text-sm text-amber-400">DISPLAY UNPOWERED (AC ESS OFF)</div>
      </div>
    );
  }

  const fma = efis.fma;
  const thrColor =
    fma.thrTone === 'green'
      ? 'text-emerald-400'
      : fma.thrTone === 'cyan'
        ? 'text-sky-400'
        : fma.thrTone === 'amber'
          ? 'text-amber-400'
          : 'text-white';

  const pitchOffsetPx = efis.pitchDeg * 3.2;
  const fdDeltaPitchPx = (efis.fdPitchDeg - efis.pitchDeg) * 3.2;
  const fdDeltaRollPx = efis.fdRollDeg * 1.4;
  const normalLaw = flightControls.activeLaw === 'NORMAL';

  return (
    <div
      className="flex h-[292px] flex-col justify-between rounded-lg border border-slate-700 bg-[#060a10] p-2 font-mono select-none"
      data-testid="pfd-display"
      data-powered="true"
      data-vert-mode={fma.vertMode}
    >
      {/* 5-Column Airbus FMA */}
      <div className="grid grid-cols-5 gap-1 border-b border-slate-800 pb-1 text-center text-[10px] leading-tight">
        <div className="border-r border-slate-800 px-0.5">
          <div className={`font-bold whitespace-nowrap ${thrColor}`}>{fma.thrMode || '—'}</div>
          <div className="text-[9px] text-slate-500">THR</div>
        </div>
        <div className="border-r border-slate-800 px-0.5">
          <div className="font-bold text-emerald-400 whitespace-nowrap">{fma.vertMode || '—'}</div>
          <div className="text-[9px] text-sky-400">{fma.vertSub}</div>
        </div>
        <div className="border-r border-slate-800 px-0.5">
          <div className="font-bold text-emerald-400 whitespace-nowrap">{fma.latMode || '—'}</div>
          <div className="text-[9px] text-sky-400">{fma.latSub}</div>
        </div>
        <div className="border-r border-slate-800 px-0.5">
          <div className="font-bold text-white whitespace-nowrap">{fma.apprCap || '—'}</div>
          <div className="text-[9px] text-slate-500">APPR</div>
        </div>
        <div className="px-0.5">
          <div className="font-bold text-white text-[9px] leading-tight">
            {fma.engagedFlags.length > 0 ? fma.engagedFlags.join(' ') : 'MANUAL'}
          </div>
          <div className="text-[8.5px] text-slate-500 whitespace-nowrap">AP / FD</div>
        </div>
      </div>

      {/* Main PFD Center: Airspeed Tape | Attitude Sphere | Altitude & V/S */}
      <div className="my-1.5 grid flex-1 grid-cols-[62px_1fr_76px] gap-2">
        {/* Airspeed Tape */}
        <div className="relative flex flex-col justify-between overflow-hidden rounded border border-slate-800 bg-[#121a26] px-1 py-1.5">
          {!efis.airspeedValid ? (
            <div className="my-auto text-center text-xs font-bold text-red-400">
              SPD
              <div className="mt-1 text-[9px] text-amber-400">NO ADR</div>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between text-[9px] text-sky-400">
                <span>MAX</span>
                <span className="tabular-nums">{Math.round(efis.vMaxKt)}</span>
              </div>
              <div className="space-y-0.5 text-[9px] text-emerald-400 tabular-nums">
                <div className="flex justify-between">
                  <span>GD</span>
                  <span>{Math.round(efis.greenDotKt)}</span>
                </div>
                {state.surfaces.flapConfig !== '0' && (
                  <div className="flex justify-between text-amber-300">
                    <span>VFE</span>
                    <span>{efis.vfeKt}</span>
                  </div>
                )}
              </div>
              <div className="rounded border border-amber-400/80 bg-[#070c12] px-1 py-0.5 text-center text-sm font-bold text-emerald-300 tabular-nums">
                {Math.round(efis.casKt)}
              </div>
              <div className="flex items-center justify-between text-[9px] text-amber-400 tabular-nums">
                <span>VLS</span>
                <span>{Math.round(efis.vlsKt)}</span>
              </div>
              <div className="border-t border-slate-700 pt-1 text-center text-[10px] text-emerald-400 tabular-nums">
                M {efis.mach.toFixed(2)}
              </div>
            </>
          )}
        </div>

        {/* Attitude Sphere SVG */}
        <div className="relative overflow-hidden rounded border border-slate-800 bg-[#090f17]">
          {!efis.attitudeValid ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <span className="border border-red-500 px-2 py-0.5 text-sm font-bold text-red-400">
                ATT
              </span>
              <span className="mt-1 text-[10px] text-amber-400">ALIGN ADIRU</span>
            </div>
          ) : (
            <svg viewBox="0 0 200 180" className="h-full w-full">
              <defs>
                <clipPath id="pfd-adi-clip">
                  <rect x="8" y="6" width="184" height="156" rx="18" />
                </clipPath>
              </defs>
              <g clipPath="url(#pfd-adi-clip)">
                <g
                  transform={`translate(100, 84) rotate(${-efis.rollDeg}) translate(0, ${pitchOffsetPx})`}
                >
                  {/* Sky & Ground */}
                  <rect x="-150" y="-180" width="300" height="180" fill="#1769a8" />
                  <rect x="-150" y="0" width="300" height="180" fill="#6f4722" />
                  {/* Horizon line */}
                  <line x1="-120" y1="0" x2="120" y2="0" stroke="#ffffff" strokeWidth="1.8" />
                  {/* Pitch Ladder (-10, +10, +20) */}
                  {[-10, 10, 20].map((deg) => {
                    const y = -deg * 3.2;
                    return (
                      <g key={deg}>
                        <line
                          x1="-22"
                          y1={y}
                          x2="22"
                          y2={y}
                          stroke="#ffffff"
                          strokeWidth="1.2"
                        />
                        <text
                          x="26"
                          y={y + 3}
                          fill="#ffffff"
                          fontSize="8"
                          fontFamily="monospace"
                        >
                          {Math.abs(deg)}
                        </text>
                      </g>
                    );
                  })}
                  {/* Bank limit / pitch protection ticks */}
                  <text
                    x="-46"
                    y="-32"
                    fill={normalLaw ? '#22c55e' : '#f59e0b'}
                    fontSize="10"
                    fontWeight="bold"
                  >
                    {normalLaw ? '=' : 'X'}
                  </text>
                  <text
                    x="40"
                    y="-32"
                    fill={normalLaw ? '#22c55e' : '#f59e0b'}
                    fontSize="10"
                    fontWeight="bold"
                  >
                    {normalLaw ? '=' : 'X'}
                  </text>
                </g>
              </g>

              {/* Flight Director Crossbars */}
              {fcu.fdOn && (
                <g stroke="#22c55e" strokeWidth="2">
                  <line
                    x1={100 + fdDeltaRollPx}
                    y1="44"
                    x2={100 + fdDeltaRollPx}
                    y2="124"
                  />
                  <line
                    x1="60"
                    y1={84 - fdDeltaPitchPx}
                    x2="140"
                    y2={84 - fdDeltaPitchPx}
                  />
                </g>
              )}

              {/* Fixed Aircraft Reference Symbol */}
              <path
                d="M 62 84 H 82 V 91 M 138 84 H 118 V 91 M 97 84 H 103"
                fill="none"
                stroke="#facc15"
                strokeWidth="2.8"
              />

              {/* Envelope Protection / Stall Annunciation */}
              {efis.inStall ? (
                <g>
                  <rect x="72" y="14" width="56" height="15" rx="2" fill="#991b1b" />
                  <text
                    x="100"
                    y="25"
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="10"
                    fontWeight="bold"
                  >
                    STALL
                  </text>
                </g>
              ) : efis.alphaProtActive ? (
                <g>
                  <rect x="70" y="14" width="60" height="15" rx="2" fill="#78350f" />
                  <text
                    x="100"
                    y="25"
                    textAnchor="middle"
                    fill="#fbbf24"
                    fontSize="9.5"
                    fontWeight="bold"
                  >
                    A.PROT
                  </text>
                </g>
              ) : null}

              {/* Radio Altitude Window */}
              {efis.radioAltFt !== null && (
                <g>
                  <rect x="80" y="138" width="40" height="16" rx="2" fill="#060a10" fillOpacity="0.85" />
                  <text
                    x="100"
                    y="150"
                    textAnchor="middle"
                    fill={efis.radioAltFt <= 400 ? '#f59e0b' : '#22c55e'}
                    fontSize="11"
                    fontWeight="bold"
                  >
                    {efis.radioAltFt}
                  </text>
                </g>
              )}

              {/* ILS Glideslope & Localizer Deviation Scales */}
              {fcu.lsOn && (
                <g>
                  <line x1="186" y1="36" x2="186" y2="132" stroke="#64748b" strokeWidth="1" />
                  <polygon
                    points={`186,${84 + efis.ilsGsDots * 16 - 5} 191,${84 + efis.ilsGsDots * 16} 186,${84 + efis.ilsGsDots * 16 + 5} 181,${84 + efis.ilsGsDots * 16}`}
                    fill="#e879f9"
                  />
                  <line x1="56" y1="168" x2="144" y2="168" stroke="#64748b" strokeWidth="1" />
                  <polygon
                    points={`${100 + efis.ilsLocDots * 16},163 ${100 + efis.ilsLocDots * 16 + 5},168 ${100 + efis.ilsLocDots * 16},173 ${100 + efis.ilsLocDots * 16 - 5},168`}
                    fill="#e879f9"
                  />
                </g>
              )}
            </svg>
          )}
        </div>

        {/* Altitude & V/S Tape */}
        <div className="relative flex flex-col justify-between overflow-hidden rounded border border-slate-800 bg-[#121a26] px-1 py-1.5">
          {!efis.airspeedValid ? (
            <div className="my-auto text-center text-xs font-bold text-red-400">ALT</div>
          ) : (
            <>
              <div className="flex items-center justify-between text-[9px] text-sky-400 tabular-nums">
                <span>SEL</span>
                <span>{fcu.selectedAltFt}</span>
              </div>
              <div className="rounded border border-amber-400/80 bg-[#070c12] px-1 py-0.5 text-center text-sm font-bold text-emerald-300 tabular-nums">
                {Math.round(efis.altitudeFt)}
              </div>
              <div className="flex items-center justify-between text-[9px] text-slate-300 tabular-nums">
                <span>V/S</span>
                <span className={efis.vsFpm !== 0 ? 'text-emerald-400' : 'text-slate-400'}>
                  {efis.vsFpm >= 0 ? `+${efis.vsFpm}` : efis.vsFpm}
                </span>
              </div>
              <div className="border-t border-slate-700 pt-1 text-center text-[10px] text-sky-400 tabular-nums">
                {fcu.baroStd ? 'STD' : `QNH ${fcu.baroHpa}`}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Heading Tape */}
      <div className="flex items-center justify-between rounded border border-slate-800 bg-[#121a26] px-2.5 py-1 text-[10px] tabular-nums">
        <span className="text-slate-400">
          {String(((Math.round(efis.headingDeg) - 20 + 360) % 360)).padStart(3, '0')}°
        </span>
        <span className="rounded border border-amber-400/70 bg-[#060a10] px-2 font-bold text-white">
          HDG {efis.attitudeValid ? String(Math.round(efis.headingDeg)).padStart(3, '0') : '---'}°
        </span>
        <span className="text-sky-400">
          SEL {String(fcu.selectedHdgDeg).padStart(3, '0')}°
        </span>
      </div>
    </div>
  );
}
