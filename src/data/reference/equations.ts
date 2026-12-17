import type { ProvenanceTag } from '../../core/types/aircraft';

export interface GoverningEquation {
  id: string;
  subject: string;
  title: string;
  formula: string;
  variables: string;
  a320Application: string;
  provenance: ProvenanceTag;
}

export const GOVERNING_EQUATIONS: GoverningEquation[] = [
  {
    id: 'eq-isa-pressure',
    subject: 'Atmosphere & Fluid Mechanics',
    title: 'ISA Tropospheric Pressure & Density',
    formula: 'P(h) = P₀ · (1 + L·h / T₀)^(-g₀ / (L·R)),   ρ = P / (R · T)',
    variables: 'P₀ = 101,325 Pa, T₀ = 288.15 K, L = -0.0065 K/m, R = 287.05 J/(kg·K)',
    a320Application:
      'Governs engine thrust lapse, dynamic pressure q̄, cabin differential pressure ΔP, and aerodynamic lift ceiling up to 36,089 ft.',
    provenance: 'PUBLIC',
  },
  {
    id: 'eq-dynamic-pressure',
    subject: 'Aerodynamics',
    title: 'Dynamic Pressure & Lift Equation',
    formula: 'q̄ = ½ · ρ · V_TAS²,   L = q̄ · S · C_L(α, δ_f)',
    variables: 'S = 122.4 m² (A320-214), V_TAS in m/s, ρ in kg/m³',
    a320Application:
      'Determines minimum flying speed, stall margin, and required angle of attack across sea level vs. FL350 cruise.',
    provenance: 'PUBLIC',
  },
  {
    id: 'eq-drag-polar',
    subject: 'Aerodynamics',
    title: 'Parabolic Drag Polar',
    formula: 'C_D = C_D0(δ_f, gear) + C_L² / (π · AR · e)',
    variables: 'AR = b²/S = 9.50, e ≈ 0.80–0.84 (Oswald efficiency)',
    a320Application:
      'Balances parasitic drag at high speed against induced drag at low speed, defining max L/D (~16–18) and best endurance/range speeds.',
    provenance: 'APPROX',
  },
  {
    id: 'eq-mach-cas',
    subject: 'Avionics & Compressibility',
    title: 'Saint-Venant Impact Pressure (CAS ↔ TAS)',
    formula: 'q_c = P · [(1 + 0.2·M²)^(7/2) − 1],   M = V_TAS / √(γ·R·T)',
    variables: 'γ = 1.4, q_c measured by ADIRU pitot-static probes',
    a320Application:
      'Explains why 250 kt CAS at sea level equals ~250 kt TAS, while 254 kt CAS at FL350 corresponds to ~449 kt TAS (Mach 0.78).',
    provenance: 'PUBLIC',
  },
  {
    id: 'eq-cg-mac',
    subject: 'Flight Mechanics & Mass',
    title: 'Center of Gravity in %MAC',
    formula: '%MAC = ((x_CG − x_LEMAC) / MAC) × 100%',
    variables: 'MAC = 4.19 m (estimated), Operational envelope 17%–41% MAC',
    a320Application:
      'Controls static longitudinal stability margin (C_mα) and required trim deflection on the Trimmable Horizontal Stabilizer (THS).',
    provenance: 'APPROX',
  },
  {
    id: 'eq-quat-kinematics',
    subject: 'Flight Dynamics',
    title: 'Quaternion Attitude Propagation',
    formula: 'q̇ = ½ · q ⊗ [0, p, q_rate, r]ᵀ',
    variables: 'p, q_rate, r = body angular rates (rad/s)',
    a320Application:
      'Avoids Euler gimbal-lock singularities in the 6-DoF rigid-body integrator during steep climbs, banks, or upset recovery.',
    provenance: 'PUBLIC',
  },
];

export interface PhaseReadinessInfo {
  workspaceId: string;
  title: string;
  phase: string;
  summary: string;
  dependsOn: string;
}

export const PHASE_ROADMAP_ITEMS: PhaseReadinessInfo[] = [
  {
    workspaceId: 'flight-training',
    title: 'Flight Training (Modules A–H)',
    phase: 'Phase 5',
    summary: 'Step-by-step interactive cockpit & engineering lessons with offline 4-level instructor.',
    dependsOn: 'Phases 2–4 (Systems, Cockpit, 6-DoF Dynamics)',
  },
  {
    workspaceId: 'cockpit',
    title: 'Interactive 3D Cockpit & EFIS/ECAM',
    phase: 'Phase 3',
    summary: 'Raycasted overhead, glareshield FCU, pedestal thrust/flap detents, PFD/ND/ECAM displays.',
    dependsOn: 'Phase 2A/2B Aircraft Systems',
  },
  {
    workspaceId: 'aircraft-systems',
    title: 'Aircraft Systems (9 Coupled Subsystems)',
    phase: 'Phase 2A & 2B',
    summary: 'Electrical, APU, Fuel, Pneumatic, Propulsion, Hydraulic (G/B/Y + PTU), FBW, Gear, ECS.',
    dependsOn: 'Phase 1 SimulationKernel & AircraftState',
  },
  {
    workspaceId: 'engineering-lab',
    title: 'Engineering Experimentation Workbench',
    phase: 'Phase 6',
    summary: 'Controlled sweeps across 22 experiments with live CSV capture & polar plotting.',
    dependsOn: 'Phase 4 Flight Dynamics & Phase 5 Instructor',
  },
  {
    workspaceId: 'aerodynamics-lab',
    title: 'Flight Dynamics & Aerodynamics Lab',
    phase: 'Phase 4',
    summary: '6-DoF quaternion rigid-body dynamics, Airbus FBW normal/direct laws, CL/CD polars & CG static margin.',
    dependsOn: 'Phase 4 AeroModel & FlightDynamics Integrator',
  },
  {
    workspaceId: 'propulsion-lab',
    title: 'Propulsion Lab (CFM56-5B4/3)',
    phase: 'Phase 2A / 6',
    summary: '2-spool N1/N2 start & spool dynamics, Brayton T-s stations, bleed/EGT penalty.',
    dependsOn: 'Phase 2A Propulsion & Pneumatic Solvers',
  },
  {
    workspaceId: 'aircraft-structure',
    title: 'Aircraft Structure & Load Paths',
    phase: 'Phase 6',
    summary: 'Wing box spars/ribs, spanwise shear V(y), bending moment M(y), fuel wing-relief & ΔP hoop stress.',
    dependsOn: 'Phase 4 Load Factor nz & Mass Distribution',
  },
  {
    workspaceId: 'training-progress',
    title: 'Training Progress & Mastery Ledger',
    phase: 'Phase 5',
    summary: 'Local persistence of completed modules, logged lab datasets, and competency metrics.',
    dependsOn: 'Phase 5 TrainingEngine & Persistence',
  },
];
