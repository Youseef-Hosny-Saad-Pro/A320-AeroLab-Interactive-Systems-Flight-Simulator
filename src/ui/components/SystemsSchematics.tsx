import type { AircraftState, ElectricalBusInfo } from '../../core/types/aircraft';

function busFill(bus: ElectricalBusInfo): string {
  if (!bus.energized) return '#1e293b';
  if (bus.source === 'EMER_GEN' || bus.source === 'BAT') return '#92400e';
  return '#064e3b';
}

function busStroke(bus: ElectricalBusInfo): string {
  if (!bus.energized) return '#475569';
  if (bus.source === 'EMER_GEN' || bus.source === 'BAT') return '#f59e0b';
  return '#10b981';
}

export function MasterDependencyDiagram({ state }: { state: AircraftState }) {
  const s = state.systems;
  const elecOn = s.electrical.buses.AC1.energized || s.electrical.buses.AC2.energized || s.electrical.buses.AC_ESS.energized;
  const apuOn = s.apu.avail;
  const fuelOn = s.fuel.leftManifoldPsi >= 20 || s.fuel.rightManifoldPsi >= 20;
  const bleedOn = s.pneumatic.leftDuctPsi >= 24 || s.pneumatic.rightDuctPsi >= 24;
  const engOn = s.propulsion.engines.some((e) => e.phase === 'RUNNING');
  const hydOn = s.hydraulic.availGreen + s.hydraulic.availBlue + s.hydraulic.availYellow > 0;
  const ecsOn = s.ecs.pack1Active || s.ecs.pack2Active;
  const fbwNorm = s.flightControls.activeLaw === 'NORMAL';
  const avOn = s.avionics.pfdCaptPowered;

  const nodes = [
    { id: 'ELEC', label: 'Electrical', sub: elecOn ? s.electrical.buses.AC_ESS.source : 'UNPOWERED', active: elecOn, x: 40, y: 24 },
    { id: 'FUEL', label: 'Fuel', sub: `${Math.round(state.massBalance.totalFuelKg)} kg`, active: fuelOn, x: 40, y: 120 },
    { id: 'APU', label: 'APU', sub: s.apu.phase, active: apuOn, x: 240, y: 24 },
    { id: 'PNEU', label: 'Pneumatic', sub: `${Math.round(Math.max(s.pneumatic.leftDuctPsi, s.pneumatic.rightDuctPsi))} psi`, active: bleedOn, x: 240, y: 120 },
    { id: 'PROP', label: 'CFM56 ×2', sub: `N1 ${state.surfaces.n1Percent[0].toFixed(0)}/${state.surfaces.n1Percent[1].toFixed(0)}%`, active: engOn, x: 440, y: 72 },
    { id: 'HYD', label: 'Hydraulics', sub: `G${Math.round(s.hydraulic.greenPsi)} B${Math.round(s.hydraulic.bluePsi)} Y${Math.round(s.hydraulic.yellowPsi)}`, active: hydOn, x: 640, y: 24 },
    { id: 'ECS', label: 'ECS / Press', sub: `ΔP ${s.ecs.diffPsi.toFixed(1)} psi`, active: ecsOn, x: 640, y: 120 },
    { id: 'FCTL', label: 'FBW / Gear', sub: s.flightControls.activeLaw, active: fbwNorm, x: 440, y: 196 },
    { id: 'AVIONICS', label: 'ECAM / ADIRU', sub: `${s.avionics.adiruAlignedCount}/3 ADIRU`, active: avOn, x: 240, y: 196 },
  ];

  const links: Array<[number, number, number, number, boolean]> = [
    [190, 54, 240, 54, elecOn],     // ELEC -> APU
    [190, 150, 240, 150, fuelOn],   // FUEL -> PNEU / ENG
    [315, 84, 315, 120, apuOn],     // APU -> PNEU
    [390, 150, 440, 108, bleedOn],  // PNEU -> PROP
    [190, 144, 440, 102, fuelOn],   // FUEL -> PROP
    [590, 96, 640, 54, engOn],      // PROP -> HYD
    [390, 150, 640, 150, bleedOn],  // PNEU -> ECS
    [515, 72, 115, 24, engOn],      // PROP GEN -> ELEC
    [640, 64, 590, 220, hydOn],     // HYD -> FCTL
    [115, 84, 240, 220, elecOn],    // ELEC -> AVIONICS
    [390, 226, 440, 226, avOn],     // AVIONICS -> FCTL
  ];

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0b111a] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span className="font-semibold text-slate-200">
          Inter-System Causal Power & Bleed Graph
        </span>
        <span>Green = Active / Normal · Slate = Standby / Unpowered</span>
      </div>
      <svg
        viewBox="0 0 820 272"
        className="h-auto w-full select-none"
        role="img"
        aria-label="A320 9-System Dependency Schematic"
      >
        {links.map(([x1, y1, x2, y2, on], idx) =>
          idx === 4 ? (
            <polyline
              key={idx}
              points="190,136 218,104 440,104"
              fill="none"
              stroke={on ? '#10b981' : '#334155'}
              strokeWidth={on ? 2.2 : 1.4}
              strokeDasharray={on ? undefined : '4 4'}
            />
          ) : (
            <line
              key={idx}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={on ? '#10b981' : '#334155'}
              strokeWidth={on ? 2.2 : 1.4}
              strokeDasharray={on ? undefined : '4 4'}
            />
          ),
        )}
        {nodes.map((n) => (
          <g key={n.id} transform={`translate(${n.x}, ${n.y})`}>
            <rect
              width={150}
              height={60}
              rx={8}
              fill={n.active ? '#0f2922' : '#121b29'}
              stroke={n.active ? '#10b981' : '#334155'}
              strokeWidth={1.5}
            />
            <text x={12} y={24} fill="#f8fafc" fontSize={13} fontWeight={600}>
              {n.label}
            </text>
            <text
              x={12}
              y={44}
              fill={n.active ? '#6ee7b7' : '#94a3b8'}
              fontSize={11}
              fontFamily="monospace"
            >
              {n.sub}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function ElectricalBusSchematic({ state }: { state: AircraftState }) {
  const elec = state.systems.electrical;
  const buses = elec.buses;

  const busNodes: Array<{
    bus: ElectricalBusInfo;
    x: number;
    y: number;
    w: number;
  }> = [
    { bus: buses.AC1, x: 40, y: 120, w: 170 },
    { bus: buses.AC_ESS, x: 260, y: 120, w: 180 },
    { bus: buses.AC_ESS_SHED, x: 470, y: 120, w: 150 },
    { bus: buses.AC2, x: 645, y: 120, w: 155 },
    { bus: buses.DC1, x: 40, y: 230, w: 170 },
    { bus: buses.DC_ESS, x: 260, y: 230, w: 180 },
    { bus: buses.DC_BAT, x: 470, y: 230, w: 150 },
    { bus: buses.DC2, x: 645, y: 230, w: 155 },
  ];

  const gen1Ok = state.systems.propulsion.engines[0].n2Pct >= 52 && elec.gen1On && !state.systems.faults.GEN1_FAIL;
  const gen2Ok = state.systems.propulsion.engines[1].n2Pct >= 52 && elec.gen2On && !state.systems.faults.GEN2_FAIL;
  const apuOk = state.systems.apu.avail && elec.apuGenOn;
  const extOk = elec.extPwrConnected && elec.extPwrOn && state.kinematics.onGround;

  const sources = [
    { label: 'GEN 1', sub: gen1Ok ? `${elec.gen1LoadPct.toFixed(0)}% LOAD` : state.systems.faults.GEN1_FAIL ? 'FAULT' : 'OFF', on: gen1Ok, x: 40 },
    { label: 'APU GEN', sub: apuOk ? `${elec.apuGenLoadPct.toFixed(0)}% LOAD` : 'OFF', on: apuOk, x: 225 },
    { label: 'EXT PWR', sub: extOk ? 'ON 115V' : elec.extPwrConnected ? 'AVAIL' : 'DISC', on: extOk, x: 390 },
    { label: 'EMER GEN', sub: elec.emerGenActive ? 'RAT ACTIVE' : 'STBY', on: elec.emerGenActive, x: 540 },
    { label: 'GEN 2', sub: gen2Ok ? `${elec.gen2LoadPct.toFixed(0)}% LOAD` : state.systems.faults.GEN2_FAIL ? 'FAULT' : 'OFF', on: gen2Ok, x: 680 },
  ];

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0b111a] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span className="font-semibold text-slate-200">
          AC / DC Bus Architecture · Bus Tie {elec.busTieClosed ? 'CLOSED' : 'OPEN'}
        </span>
        <span className="font-mono tabular-nums">
          BAT {elec.batVoltageV.toFixed(1)}V · SoC {((elec.bat1SocPct + elec.bat2SocPct) * 0.5).toFixed(0)}%
        </span>
      </div>
      <svg viewBox="0 0 840 310" className="h-auto w-full select-none" role="img" aria-label="Electrical AC/DC Bus Schematic">
        {/* Sources Row */}
        {sources.map((src) => (
          <g key={src.label} transform={`translate(${src.x}, 18)`}>
            <rect
              width={120}
              height={54}
              rx={7}
              fill={src.on ? '#064e3b' : '#121b29'}
              stroke={src.on ? '#10b981' : '#475569'}
              strokeWidth={1.5}
            />
            <text x={12} y={23} fill="#f8fafc" fontSize={12} fontWeight={600}>
              {src.label}
            </text>
            <text x={12} y={42} fill={src.on ? '#6ee7b7' : '#94a3b8'} fontSize={11} fontFamily="monospace">
              {src.sub}
            </text>
          </g>
        ))}

        {/* AC Bus Tie Contactor line */}
        <line
          x1={210}
          y1={150}
          x2={645}
          y2={150}
          stroke={elec.busTieClosed ? '#10b981' : '#334155'}
          strokeWidth={2}
          strokeDasharray={elec.busTieClosed ? undefined : '5 5'}
        />

        {/* Source Feed Lines */}
        <line x1={100} y1={72} x2={100} y2={120} stroke={buses.AC1.energized ? '#10b981' : '#334155'} strokeWidth={2} />
        <line x1={740} y1={72} x2={740} y2={120} stroke={buses.AC2.energized ? '#10b981' : '#334155'} strokeWidth={2} />
        <line x1={285} y1={72} x2={285} y2={150} stroke={apuOk ? '#10b981' : '#334155'} strokeWidth={2} />
        <line x1={450} y1={72} x2={450} y2={150} stroke={extOk ? '#10b981' : '#334155'} strokeWidth={2} />
        <line x1={600} y1={72} x2={350} y2={120} stroke={elec.emerGenActive ? '#f59e0b' : '#334155'} strokeWidth={1.6} />

        {/* TR Links AC -> DC */}
        <line x1={125} y1={182} x2={125} y2={230} stroke={buses.DC1.energized ? '#10b981' : '#334155'} strokeWidth={2} />
        <line x1={350} y1={182} x2={350} y2={230} stroke={buses.DC_ESS.energized ? '#10b981' : '#334155'} strokeWidth={2} />
        <line x1={722} y1={182} x2={722} y2={230} stroke={buses.DC2.energized ? '#10b981' : '#334155'} strokeWidth={2} />

        {/* Buses */}
        {busNodes.map(({ bus, x, y, w }) => (
          <g key={bus.id} transform={`translate(${x}, ${y})`}>
            <rect
              width={w}
              height={62}
              rx={7}
              fill={busFill(bus)}
              stroke={busStroke(bus)}
              strokeWidth={1.5}
            />
            <text x={10} y={21} fill="#f8fafc" fontSize={12} fontWeight={600}>
              {bus.id.replaceAll('_', ' ')}
            </text>
            <text x={10} y={39} fill="#e2e8f0" fontSize={11} fontFamily="monospace">
              {bus.energized ? `${bus.voltageV}V · ${bus.frequencyHz}Hz` : 'OFF (0V)'}
            </text>
            <text x={10} y={54} fill="#94a3b8" fontSize={10} fontFamily="monospace">
              SRC: {bus.source}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
