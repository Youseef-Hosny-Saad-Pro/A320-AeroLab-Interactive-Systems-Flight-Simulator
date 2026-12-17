import type { TrainingModuleDef } from './trainingTypes';

export const TRAINING_MODULES: TrainingModuleDef[] = [
  {
    id: 'mod-a-familiarization',
    letter: 'A',
    title: 'Aircraft Familiarization & Airframe Datum',
    category: 'Operations',
    estimatedMin: 4,
    prerequisiteIds: [],
    initialScenario: 'takeoff-hold-rwy',
    recommendedWorkspace: 'airframe',
    objective:
      'Inspect the A320-214 external geometry, enable structural X-Ray and dimensional datum lines, and verify wing high-lift articulation.',
    assessmentCriteria: [
      'Inspect aircraft dimensions (37.57 m length, 34.10 m span) in 3D view',
      'Toggle X-Ray Structure to reveal wing spars, fuel tanks, and CG marker',
      'Deploy flaps to CONF 2 and confirm surface articulation',
    ],
    steps: [
      {
        id: 'mod-a-1',
        title: 'Enable Datum Lines & Body Axes',
        instruction:
          'Open the 3D Aircraft workspace and turn on Datum Lines and Body Axes to visualize the fuselage length and stability axes.',
        targetWorkspace: 'airframe',
        completionText: 'Datum Lines and Body Axes enabled in 3D Viewport.',
        evaluate: (s) => s.viewOptions.showDimensions && s.viewOptions.showBodyAxes,
        guidance: {
          operational:
            'Go to 3D Aircraft and click both "Body Axes" and "Datum Lines" on the bottom inspection dock.',
          systems:
            'The aircraft body frame anchors longitudinal (+X forward), lateral (+Y starboard), and vertical (+Z down) conventions shared by the ADIRU and 6-DoF kernel.',
          engineering:
            'All moments of inertia (Ixx, Iyy, Izz) and aerodynamic moments (L, M, N) are computed in this body-fixed coordinate frame around the CG datum.',
          investigation:
            'Switch camera presets to Planform and Nose & Gear—how far aft of the nose is the main landing gear track relative to the MAC?',
        },
      },
      {
        id: 'mod-a-2',
        title: 'Inspect Internal X-Ray Structure',
        instruction:
          'Activate X-Ray Structure mode to expose the swept front/rear wing spars, fuselage frames, and center/wing fuel tanks.',
        targetWorkspace: 'airframe',
        completionText: 'X-Ray Structure overlay active.',
        evaluate: (s) => s.viewOptions.xrayMode,
        guidance: {
          operational:
            'Click "X-Ray Structure" in the 3D Aircraft bottom dock.',
          systems:
            'The wing box houses Left Wing, Center Wing Box, and Right Wing integral fuel tanks alongside the Green, Blue, and Yellow hydraulic conduits.',
          engineering:
            'Wing fuel provides inertial bending-moment relief along the wing spars during positive load factors (n_z > 1g).',
          investigation:
            'Move the camera to Overview while in X-Ray mode and observe the red CG marker sphere inside the wing-box center section.',
        },
      },
      {
        id: 'mod-a-3',
        title: 'Exercise High-Lift Flaps to CONF 2',
        instruction:
          'Select CONF 2 (Flaps 15° / Slats 22°) to inspect Fowler flap rearward translation and leading-edge slat droop.',
        targetWorkspace: 'airframe',
        completionText: 'Flaps deployed to CONF 2.',
        evaluate: (s) => s.surfaces.flapConfig === '2' && s.surfaces.flapDeg >= 14,
        guidance: {
          operational:
            'Click "2" in the Flaps selector on the 3D Aircraft dock or Cockpit pedestal.',
          systems:
            'Green and Blue hydraulic motors drive the Flap/Slat Power Control Units (PCU) via SFCC torque shafts.',
          engineering:
            'Fowler rearward translation increases effective wing area and camber, raising C_L,max from ~1.45 (clean) to ~2.18 (CONF 2) while shifting C_D0 upward.',
          investigation:
            'Compare Wing & Flaps camera view between CONF 0 and CONF FULL—note how slats seal the leading edge to delay boundary-layer separation.',
        },
      },
    ],
    mistakeDetectors: [
      {
        code: 'VFE_EXCEEDED_TRAIN',
        title: 'Flap Extension Overspeed (VFE)',
        hint: 'Current airspeed exceeds maximum flap placard speed (VFE) for the selected configuration.',
        penaltyPts: 10,
        detect: (s) =>
          s.systems.avionics.alerts.some((a) => a.id === 'OVERSPEED_VFE'),
      },
    ],
  },
  {
    id: 'mod-b-systems',
    letter: 'B',
    title: 'Electrical, APU & Hydraulic Systems Chain',
    category: 'Systems',
    estimatedMin: 6,
    prerequisiteIds: ['mod-a-familiarization'],
    initialScenario: 'cold-dark-apron',
    recommendedWorkspace: 'aircraft-systems',
    objective:
      'Trace the dependency chain from DC Batteries and External Power to APU startup, pneumatic bleed pressurization, and Electric Yellow hydraulic PTU pressurization.',
    assessmentCriteria: [
      'Energize DC BAT & AC ESS buses using Batteries 1+2 and External Power',
      'Start the APU to AVAIL (100% RPM) and open APU Bleed',
      'Pressurize the Blue or Yellow hydraulic loop via Electric Pump and observe PTU transfer',
    ],
    steps: [
      {
        id: 'mod-b-1',
        title: 'Energize Main Electrical Buses (BAT + EXT PWR)',
        instruction:
          'Turn on BAT 1, BAT 2, and EXT PWR so AC1, AC2, AC ESS, and DC buses are energized.',
        targetWorkspace: 'aircraft-systems',
        completionText: 'AC1, AC2, and AC ESS buses energized.',
        evaluate: (s) =>
          s.systems.electrical.bat1On &&
          s.systems.electrical.bat2On &&
          s.systems.electrical.buses.AC1.energized &&
          s.systems.electrical.buses.AC_ESS.energized,
        guidance: {
          operational:
            'In Systems Lab (Electrical tab) or Cockpit Overhead, switch BAT 1 ON, BAT 2 ON, and EXT PWR ON.',
          systems:
            'External 115V/400Hz AC feeds AC1 through EPC, closes the Bus Tie Contactor (BTC) to power AC2, and feeds Transformer Rectifiers (TR1/TR2) for DC1/DC2.',
          engineering:
            'Without AC buses energized, flight control computers, fuel boost pumps, and EFIS display units remain dark or fall back to limited battery emergency buses.',
          investigation:
            'Toggle Bus Tie Auto off while on EXT PWR and verify which downstream AC/DC buses shed load.',
        },
      },
      {
        id: 'mod-b-2',
        title: 'Start APU to AVAIL & Open APU Bleed',
        instruction:
          'Enable Left Wing Fuel Pump 1, switch APU Master + Start ON, wait for APU AVAIL, and turn APU Bleed ON.',
        targetWorkspace: 'aircraft-systems',
        completionText: 'APU running at AVAIL with Bleed duct pressurized.',
        evaluate: (s) =>
          s.systems.apu.avail &&
          s.systems.pneumatic.apuBleedSwitch &&
          s.systems.pneumatic.leftDuctPsi >= 28,
        guidance: {
          operational:
            'Ensure Fuel Left Pump 1 is ON, press APU Master then APU Start, wait for RPM to reach 100% (AVAIL), then switch APU Bleed ON.',
          systems:
            'The APU draws fuel from the left wing manifold and powers its own starter via DC BAT before supplying 115V AC (APU GEN) and 36–40 psi bleed air.',
          engineering:
            'APU compressor bleed air provides high-enthalpy pneumatic mass flow (ṁ·Δh) required by air-turbine engine starters and ECS cooling packs.',
          investigation:
            'Watch APU EGT peak around 620–680°C during ignition light-off before stabilizing near 410°C at AVAIL.',
        },
      },
      {
        id: 'mod-b-3',
        title: 'Pressurize Hydraulic Yellow & Observe PTU Transfer',
        instruction:
          'Switch the Yellow Electric Hydraulic Pump ON with PTU AUTO enabled to pressurize Yellow and transfer pressure to Green (~3,000 psi).',
        targetWorkspace: 'aircraft-systems',
        completionText: 'Yellow & Green hydraulic systems pressurized via PTU.',
        evaluate: (s) =>
          s.systems.hydraulic.yellowPsi >= 2600 &&
          s.systems.hydraulic.greenPsi >= 2200,
        guidance: {
          operational:
            'Open the Hydraulic tab in Systems Lab and switch Yellow Electric Pump ON (ensure PTU AUTO is active).',
          systems:
            'When ΔP between Green and Yellow exceeds 500 psi, the bidirectional Power Transfer Unit (PTU) mechanically transfers shaft power without mixing hydraulic fluid.',
          engineering:
            'Pascal’s law transmits 3,000 psi across servo-jacks without fluid cross-contamination, preserving independent redundancy.',
          investigation:
            'Inject PTU_FAULT while Yellow Elec is ON—observe Green pressure drop to zero while Yellow remains at 3,000 psi.',
        },
      },
    ],
    mistakeDetectors: [
      {
        code: 'APU_NO_FUEL_PRESS',
        title: 'APU Start Attempted Without Left Tank Feed',
        hint: 'Ensure at least Left Wing Fuel Pump 1 is ON so fuel pressure reaches the APU feed manifold.',
        penaltyPts: 8,
        detect: (s) =>
          s.systems.apu.masterSwitch &&
          s.systems.apu.startSwitch &&
          !s.systems.apu.avail &&
          s.systems.fuel.apuFeedPsi < 10,
      },
      {
        code: 'ELEC_BATT_ONLY_HEAVY',
        title: 'Prolonged Battery Discharge Without AC Source',
        hint: 'Connect EXT PWR or APU GEN to avoid draining BAT 1/2 SOC on the ground.',
        penaltyPts: 5,
        detect: (s) =>
          (s.systems.electrical.bat1On || s.systems.electrical.bat2On) &&
          !s.systems.electrical.buses.AC1.energized &&
          s.clock.simTimeSec > 45,
      },
    ],
  },
  {
    id: 'mod-c-ground-ops',
    letter: 'C',
    title: 'Cold & Dark Ground Power-Up to Engine Start',
    category: 'Operations',
    estimatedMin: 7,
    prerequisiteIds: ['mod-b-systems'],
    initialScenario: 'cold-dark-apron',
    recommendedWorkspace: 'cockpit',
    objective:
      'Execute a complete A320 cockpit preflight power-up from Cold & Dark: align all 3 ADIRUs, start Engine 2 and Engine 1 cleanly, and verify flight displays.',
    assessmentCriteria: [
      'Power aircraft on BAT + EXT PWR/APU GEN and energize all 3 ADIRUs',
      'Establish APU bleed air and turn Wing Fuel Pumps ON',
      'Select IGN/START and bring both Engine 2 and Engine 1 to stable IDLE (~20% N1)',
    ],
    steps: [
      {
        id: 'mod-c-1',
        title: 'Power Aircraft & Align ADIRUs 1–3',
        instruction:
          'Energize AC/DC buses (BAT 1+2 + EXT PWR or APU GEN) and verify all 3 ADIRU inertial switches are ON so PFD and ND come alive.',
        targetWorkspace: 'cockpit',
        completionText: 'Cockpit EFIS energized with 3/3 ADIRUs aligned.',
        evaluate: (s) =>
          s.systems.avionics.pfdCaptPowered &&
          s.systems.avionics.adiruAlignedCount === 3,
        guidance: {
          operational:
            'In Cockpit (or use Quick Action "Power External" / Overhead switches), turn BAT 1+2 ON, EXT PWR ON, and verify ADIRU 1–3 ON.',
          systems:
            'ADIRU 1, 2, and 3 provide triple-redundant attitude, heading, Mach/CAS, and baro altitude data over ARINC 429 buses to DMC1 and EFIS DUs.',
          engineering:
            'Three independent Air Data & Inertial Reference Units allow two-out-of-three voting to isolate faulty pitot/static or ring-laser gyro measurements.',
          investigation:
            'Check the PFD attitude sphere and ND rose once aligned—all red ATT/HDG flags clear immediately.',
        },
      },
      {
        id: 'mod-c-2',
        title: 'Prepare APU Bleed & Fuel Boost Pumps',
        instruction:
          'Start the APU, switch APU Bleed ON (duct ≥ 28 psi), and ensure Left + Right wing fuel pumps are ON.',
        targetWorkspace: 'aircraft-systems',
        completionText: 'Pneumatic starter duct and fuel manifolds ready.',
        evaluate: (s) =>
          s.systems.pneumatic.starterAirAvailable[0] &&
          s.systems.pneumatic.starterAirAvailable[1] &&
          s.systems.fuel.leftManifoldPsi >= 18 &&
          s.systems.fuel.rightManifoldPsi >= 18,
        guidance: {
          operational:
            'Enable Left & Right wing fuel pumps, start APU to AVAIL, turn APU Bleed ON, and keep X-Bleed AUTO/OPEN.',
          systems:
            'Crossbleed opens automatically during APU bleed feed so high-pressure air reaches both Engine 2 (right duct) and Engine 1 (left duct) starter valves.',
          engineering:
            'Jet engine starting requires external pneumatic torque to spin the N2 high-pressure compressor above self-sustaining ignition speed (~22% N2) before fuel is introduced.',
          investigation:
            'Observe left/right duct pressures on ECAM SD BLEED page before cranking.',
        },
      },
      {
        id: 'mod-c-3',
        title: 'Start Engine 2 & Engine 1 to IDLE',
        instruction:
          'Set Engine Mode Selector to IGN/START and turn Master 2 ON, then Master 1 ON until both engines stabilize at RUNNING.',
        targetWorkspace: 'cockpit',
        completionText: 'Both CFM56 engines RUNNING cleanly at IDLE.',
        evaluate: (s) =>
          s.systems.propulsion.engines[0].phase === 'RUNNING' &&
          s.systems.propulsion.engines[1].phase === 'RUNNING',
        guidance: {
          operational:
            'Set ENG MODE to IGN/START, switch ENG 2 Master ON first (pressurizing Yellow hydraulics for brakes), then switch ENG 1 Master ON.',
          systems:
            'Starter valve opens -> N2 accelerates to 22% -> dual igniters fire & HP fuel valve opens -> EGT peaks then stabilizes -> starter cuts out at 50% N2 -> GEN 1/2 take over AC buses.',
          engineering:
            'A hot-start or hung-start occurs if fuel enters at insufficient N2 airflow mass rate; FADEC guards fuel scheduling during spool-up.',
          investigation:
            'Notice on ECAM ELEC that GEN 1 and GEN 2 automatically replace APU GEN / EXT PWR once engine frequency reaches 400 Hz.',
        },
      },
    ],
    mistakeDetectors: [
      {
        code: 'NO_STARTER_AIR',
        title: 'Engine Master ON Without Starter Bleed Air',
        hint: 'APU Bleed or external air must supply ≥ 24 psi before setting Engine Master ON.',
        penaltyPts: 15,
        detect: (s) =>
          s.systems.propulsion.engines.some(
            (e, idx) =>
              e.masterOn &&
              e.phase !== 'RUNNING' &&
              !s.systems.pneumatic.starterAirAvailable[idx],
          ),
      },
      {
        code: 'PARK_BRAKE_HIGH_THRUST',
        title: 'High Thrust Applied Against Parking Brake',
        hint: 'Keep thrust at IDLE until pushback or brake release.',
        penaltyPts: 10,
        detect: (s) =>
          s.systems.gearBrakes.parkingBrakeOn &&
          s.systems.propulsion.totalThrustKn > 60,
      },
    ],
  },
  {
    id: 'mod-d-fundamentals',
    letter: 'D',
    title: 'Four Forces, Drag Polar & CG Static Margin',
    category: 'Aerodynamics',
    estimatedMin: 6,
    prerequisiteIds: [],
    initialScenario: 'cruise-fl350',
    recommendedWorkspace: 'aerodynamics-lab',
    objective:
      'Analyze Lift = Weight and Thrust = Drag equilibrium at FL350, explore how CG aft shift alters trim stability, and enable 3D Aero Vectors.',
    assessmentCriteria: [
      'Maintain trimmed 1g equilibrium (|n_z - 1.0| < 0.05) in Flight Dynamics Lab',
      'Shift CG aft (+5% MAC or more) and inspect THS trim change',
      'Observe all 4 force arrows (Lift, Drag, Thrust, Weight) in 3D Aircraft',
    ],
    steps: [
      {
        id: 'mod-d-1',
        title: 'Verify 1g Equilibrium on Drag Polar',
        instruction:
          'Open the Flight Dynamics & Aerodynamics Lab in Cruise FL350 and click "1g Level Trim" to verify Lift ≈ Weight and Thrust ≈ Drag.',
        targetWorkspace: 'aerodynamics-lab',
        completionText: '1g steady level cruise equilibrium verified.',
        evaluate: (s) =>
          !s.kinematics.onGround &&
          Math.abs(s.flightDynamics.aero.loadFactorNz - 1) < 0.06 &&
          Math.abs(s.flightDynamics.verticalSpeedFpm) < 180,
        guidance: {
          operational:
            'Open Flight Dynamics (Aero Lab), select "Cruise FL350", and click "1g Level Trim".',
          systems:
            'AP1 holds pitch/altitude via elevators and THS auto-trim while A/THR regulates N1 to match Mach 0.78 aerodynamic drag.',
          engineering:
            'In steady unaccelerated level flight, L = W = m·g and T = D = q̄·S·(C_D0 + C_L²/(π·AR·e)). At FL350 L/D approaches 16.5.',
          investigation:
            'Increase Payload Mass toward MTOW and watch required α and C_L climb along the Drag Polar.',
        },
      },
      {
        id: 'mod-d-2',
        title: 'Explore CG Shift & Longitudinal Static Stability',
        instruction:
          'Move the CG Trim Shift slider to +5% or higher (aft CG) and observe reduced tail-down trim force and tighter static margin.',
        targetWorkspace: 'aerodynamics-lab',
        completionText: 'Aft CG trim response observed.',
        evaluate: (s) => s.massBalance.cgShiftPct >= 5,
        guidance: {
          operational:
            'Drag the CG Trim Shift slider right until CG shift ≥ +5.0% (CG ≥ 31.5% MAC).',
          systems:
            'ELACs continuously trim the Trimmable Horizontal Stabilizer (THS) to zero steady-state elevator hinge moment.',
          engineering:
            'Static margin = (x_NP − x_CG) / MAC ≈ (42% − %MAC)/100. Moving CG aft reduces tail-down trim drag (higher cruise efficiency) at the expense of lower pitch stiffness (|C_mα|).',
          investigation:
            'Reset CG back to 0% or -5% and compare THS Trim angle required at the same Mach 0.78 speed.',
        },
      },
      {
        id: 'mod-d-3',
        title: 'Visualize 3D Aerodynamic Force Vectors',
        instruction:
          'Switch to 3D Aircraft and enable "Aero Vectors" on the bottom dock to inspect the live Lift, Weight, Thrust, and Drag arrows.',
        targetWorkspace: 'airframe',
        completionText: '3D Aerodynamic Force Vectors displayed.',
        evaluate: (s) => s.viewOptions.showAeroVectors,
        guidance: {
          operational:
            'Go to 3D Aircraft and click "Aero Vectors" in the lower right control bar.',
          systems:
            'Vector lengths scale directly from the 6-DoF rigid-body aerodynamics solver outputs.',
          engineering:
            'Note how Lift acts perpendicular to the relative wind while Weight always points down along inertial Earth gravity.',
          investigation:
            'Click Step or Set 25° Bank Turn in Aero Lab then return to 3D view—observe Lift tilting inward to provide centripetal acceleration.',
        },
      },
    ],
    mistakeDetectors: [
      {
        code: 'CG_OUT_OF_ENVELOPE',
        title: 'CG Outside Operational %MAC Envelope',
        hint: 'Keep Center of Gravity within 17%–41% MAC.',
        penaltyPts: 12,
        detect: (s) => !s.massBalance.withinCgEnvelope,
      },
    ],
  },
  {
    id: 'mod-e-takeoff',
    letter: 'E',
    title: 'Takeoff Roll, Rotation & Climb Out',
    category: 'Operations',
    estimatedMin: 6,
    prerequisiteIds: ['mod-c-ground-ops'],
    initialScenario: 'takeoff-hold-rwy',
    recommendedWorkspace: 'aerodynamics-lab',
    objective:
      'Perform a full TOGA takeoff from RWY 27L: release brakes, accelerate past Vr (~140 kt), apply aft sidestick to rotate, lift off out of ground effect, and retract gear.',
    assessmentCriteria: [
      'Release parking brake and set TOGA thrust with CONF 1+F',
      'Accelerate past 130 kt and rotate smoothly (+8° to +16° pitch) with aft stick',
      'Achieve positive climb > 500 fpm above 400 ft AGL and retract landing gear',
    ],
    steps: [
      {
        id: 'mod-e-1',
        title: 'Release Brakes & Set TOGA Takeoff Thrust',
        instruction:
          'Release the Parking Brake and select TOGA thrust detent in CONF 1+F to begin runway acceleration.',
        targetWorkspace: 'aerodynamics-lab',
        completionText: 'Takeoff roll accelerating past 80 kt under TOGA.',
        evaluate: (s) =>
          !s.systems.gearBrakes.parkingBrakeOn &&
          s.systems.propulsion.engines[0].tla >= 0.92 &&
          s.kinematics.casKt >= 80,
        guidance: {
          operational:
            'Click "TOGA Takeoff Roll" in Flight Dynamics Lab (or release Parking Brake + click TOGA in Cockpit).',
          systems:
            'FADEC commands maximum rated takeoff N1 (~96–98%) while RTO autobrake stays disarmed during forward thrust.',
          engineering:
            'Net horizontal acceleration is a_x = (T − D − μ_roll·N) / m. Ground effect temporarily cuts induced drag factor by ~25% near the runway.',
          investigation:
            'Watch Ground Effect % drop smoothly from 100% toward 0% as the wings climb one wingspan (34 m) above RWY 27L.',
        },
      },
      {
        id: 'mod-e-2',
        title: 'Rotate at Vr & Achieve Positive Liftoff',
        instruction:
          'Pull aft sidestick above 132 kt to pitch up smoothly and lift off from RWY 27L.',
        targetWorkspace: 'aerodynamics-lab',
        completionText: 'Airborne climb established above RWY 27L.',
        evaluate: (s) =>
          !s.kinematics.onGround &&
          s.flightDynamics.verticalSpeedFpm > 350 &&
          s.atmosphere.altitudeFt > 180,
        guidance: {
          operational:
            'Once CAS exceeds 132 kt, click "Full Aft Stick (+1.0)" (or pull cockpit sidestick aft) until liftoff, then release stick back toward neutral.',
          systems:
            'Airbus Normal Law blends from Ground Mode into Flight Mode upon liftoff, automatically holding 1g pitch trajectory when sidestick returns to neutral.',
          engineering:
            'Rotation raises wing angle of attack from 0° to ~9–11°, lifting C_L above W / (q̄·S) so Lift exceeds Weight and vertical acceleration turns positive.',
          investigation:
            'Watch PFD vertical speed and pitch attitude rise smoothly; avoid over-rotating past 16° to stay clear of tailstrike.',
        },
      },
      {
        id: 'mod-e-3',
        title: 'Positive Climb — Retract Landing Gear',
        instruction:
          'Confirm positive climb above 300 ft AGL and raise the landing gear to reduce parasitic drag.',
        targetWorkspace: 'cockpit',
        completionText: 'Landing gear retracted in positive climb.',
        evaluate: (s) =>
          !s.kinematics.onGround &&
          s.atmosphere.altitudeFt > 280 &&
          !s.systems.gearBrakes.gearLeverDown &&
          s.surfaces.gearExtension < 0.2,
        guidance: {
          operational:
            'Switch GEAR UP in the Cockpit Pedestal (or 3D Aircraft dock) once positively climbing.',
          systems:
            'Green hydraulic pressure retracts the nose and main bogies and closes the main gear doors.',
          engineering:
            'Extended landing gear adds ΔC_D0 ≈ 0.022 of bluff-body parasitic drag, heavily penalizing climb gradient ((T − D)/W).',
          investigation:
            'Check Drag (kN) before and after gear retraction—notice L/D jump immediately as gear doors close.',
        },
      },
    ],
    mistakeDetectors: [
      {
        code: 'EARLY_ROTATION',
        title: 'Premature Aft Stick Below 105 kt',
        hint: 'Wait until rotation speed Vr (~135 kt) before pulling aft stick to avoid taildrag/excess induced drag.',
        penaltyPts: 10,
        detect: (s) =>
          s.kinematics.onGround &&
          s.kinematics.casKt < 105 &&
          s.systems.flightControls.sidestick.pitch > 0.6,
      },
      {
        code: 'HIGH_AOA_CLIMB',
        title: 'Alpha Protection Engaged on Climb-Out',
        hint: 'Relax aft sidestick to let airspeed build above V2 + 10 kt.',
        penaltyPts: 10,
        detect: (s) => !s.kinematics.onGround && s.flightDynamics.aero.alphaProtActive,
      },
    ],
  },
  {
    id: 'mod-f-cruise',
    letter: 'F',
    title: 'High-Altitude Cruise, ISA & Mach Economy',
    category: 'Engineering',
    estimatedMin: 5,
    prerequisiteIds: ['mod-d-fundamentals'],
    initialScenario: 'cruise-fl350',
    recommendedWorkspace: 'aircraft-performance',
    objective:
      'Analyze why 264 kt CAS corresponds to ~449 kt TAS (M0.78) at FL350, investigate hot-day ISA +15°C thrust/density effects, and manage FCU speed.',
    assessmentCriteria: [
      'Inspect Compressible CAS/TAS/Mach disparity at FL350 in ISA & Mass Lab',
      'Test an ISA +15°C hot-day deviation and observe density & TAS changes',
      'Adjust FCU selected speed or altitude cleanly with AP1 + A/THR engaged',
    ],
    steps: [
      {
        id: 'mod-f-1',
        title: 'Compare Sea-Level vs FL350 Density & TAS',
        instruction:
          'Open ISA & Mass workspace in Cruise FL350 and observe air density ρ dropping to ~0.38 kg/m³ while TAS reaches ~449 kt at M0.78.',
        targetWorkspace: 'aircraft-performance',
        completionText: 'FL350 compressibility and density ratio inspected.',
        evaluate: (s) =>
          s.atmosphere.altitudeFt >= 33000 && s.kinematics.tasKt > s.kinematics.casKt + 150,
        guidance: {
          operational:
            'Open ISA & Mass Lab while Cruise FL350 is loaded.',
          systems:
            'Pitot-static probes sense dynamic impact pressure (q_c), giving CAS = 264 kt, while ADIRU Mach/TAT compensation computes TAS = 449 kt.',
          engineering:
            'At FL350, ρ drops to 31% of sea-level standard. Maintaining the same aerodynamic dynamic pressure q̄ = ½ρV² requires V_TAS to rise by √(ρ₀/ρ) ≈ 1.79×.',
          investigation:
            'Note the speed of sound drop from 661 kt at sea level to 574 kt at -54°C tropopause temperature.',
        },
      },
      {
        id: 'mod-f-2',
        title: 'Inject ISA +15°C Hot-Day Deviation',
        instruction:
          'Set ΔISA temperature deviation to +15°C or higher in ISA & Mass Lab to test non-standard atmospheric density.',
        targetWorkspace: 'aircraft-performance',
        completionText: 'Hot-day ISA +15°C temperature lapse tested.',
        evaluate: (s) => s.atmosphere.deltaIsaC >= 15,
        guidance: {
          operational:
            'In ISA & Mass Lab, move the ΔISA Deviation slider to +15°C or higher.',
          systems:
            'Warmer air decreases local density ρ = P / (R·T), slightly raising TAS for a given CAS and increasing turbine inlet EGT margin demand.',
          engineering:
            'Turbofan thrust scales strongly with inlet air density ρ; hot-day conditions reduce max cruise ceiling and climb rate.',
          investigation:
            'Observe static air temperature (SAT), speed of sound, and density ratio σ update live as ΔISA increases.',
        },
      },
      {
        id: 'mod-f-3',
        title: 'Command Speed Change via Cockpit FCU',
        instruction:
          'In Cockpit FCU, switch SPD to selected mode or change FCU Speed/Altitude with AP1 and A/THR engaged.',
        targetWorkspace: 'cockpit',
        completionText: 'FCU AP1 + A/THR speed/altitude command verified.',
        evaluate: (s) =>
          s.systems.avionics.ap1Engaged &&
          s.systems.avionics.athrEngaged &&
          (!s.systems.avionics.fcu.spdManaged ||
            s.systems.avionics.fcu.selectedAltFt !== 35000),
        guidance: {
          operational:
            'In Cockpit FCU, click the SPD knob toggle (or +/- on SPD or ALT FT) while AP1 and A/THR are active.',
          systems:
            'FCU target values feed FG (Flight Guidance) vertical and autothrust outer loops driving the 6-DoF aerodynamic elevator and thrust actuators.',
          engineering:
            'Closed-loop proportional-derivative energy management trades thrust (A/THR) and pitch attitude (AP1) to stay inside VMO/MMO and Green Dot.',
          investigation:
            'Check the PFD 5-column FMA to confirm mode annunciations switch cleanly between SPEED/MACH and ALT/OP CLB.',
        },
      },
    ],
    mistakeDetectors: [
      {
        code: 'MMO_OVERSPEED',
        title: 'High-Speed Mach Limit (MMO 0.82) Exceeded',
        hint: 'Reduce selected FCU speed/Mach to stay below 0.82M / 350 kt CAS.',
        penaltyPts: 12,
        detect: (s) =>
          s.kinematics.mach > 0.825 ||
          s.flightDynamics.aero.highSpeedProtActive,
      },
    ],
  },
  {
    id: 'mod-g-landing',
    letter: 'G',
    title: 'Approach Configuration, Touchdown & Braking',
    category: 'Operations',
    estimatedMin: 6,
    prerequisiteIds: ['mod-e-takeoff'],
    initialScenario: 'approach-conf2',
    recommendedWorkspace: 'cockpit',
    objective:
      'Configure an A320 on final approach (CONF 2 -> CONF FULL), arm MED Autobrake, descend smoothly, and verify ground spoiler/braking deceleration.',
    assessmentCriteria: [
      'Extend landing flaps from CONF 2 to CONF FULL below VFE (177 kt)',
      'Arm Autobrake (LO or MED) and confirm Gear Down 3 Green',
      'Monitor PFD glide/speed stability (~135–145 kt) toward runway touchdown',
    ],
    steps: [
      {
        id: 'mod-g-1',
        title: 'Verify Gear Down & Select CONF FULL',
        instruction:
          'Starting from Approach CONF 2 (2,500 ft, 165 kt), confirm Gear Down and extend Flaps smoothly to CONF 3 then CONF FULL.',
        targetWorkspace: 'cockpit',
        completionText: 'CONF FULL landing configuration and Gear Down locked.',
        evaluate: (s) =>
          s.surfaces.flapConfig === 'FULL' &&
          s.surfaces.flapDeg >= 38 &&
          s.surfaces.gearExtension > 0.95,
        guidance: {
          operational:
            'In Cockpit Pedestal (or 3D Aircraft dock), step Flaps to 3 and then FULL while below 177 kt.',
          systems:
            'CONF FULL sets 40° flap / 27° slat schedule via SFCC 1+2 and updates PFD VLS / VAPP margins.',
          engineering:
            'Full flaps increase zero-lift drag C_D0 sharply, allowing a stabilized -3° glideslope descent without engine idle over-speeding.',
          investigation:
            'Watch pitch attitude drop slightly as wing camber increases at constant 145–160 kt airspeed.',
        },
      },
      {
        id: 'mod-g-2',
        title: 'Arm Landing Autobrake (LO or MED)',
        instruction:
          'Select LO or MED Autobrake in Cockpit Pedestal or Systems Lab Gear/Brakes panel for landing deceleration.',
        targetWorkspace: 'cockpit',
        completionText: 'Autobrake armed (LO/MED) for runway touchdown.',
        evaluate: (s) =>
          s.systems.gearBrakes.autobrake === 'LO' ||
          s.systems.gearBrakes.autobrake === 'MED',
        guidance: {
          operational:
            'Click the Autobrake selector in the Cockpit Pedestal (or Systems Lab Gear/Brakes) until LO or MED is active.',
          systems:
            'Normal braking uses Green hydraulic pressure regulated by BSCU anti-skid valves upon main wheel spin-up.',
          engineering:
            'Kinetic energy E_k = ½ m V² dissipated into carbon brake rotors scales with the square of groundspeed—making stable VAPP critical.',
          investigation:
            'Compare Normal Braking (Green) vs Alternate Braking (Yellow) in Systems Lab.',
        },
      },
      {
        id: 'mod-g-3',
        title: 'Command Stabilized Approach Speed (~140 kt)',
        instruction:
          'Set FCU Selected Speed ≤ 145 kt with A/THR active and observe stabilized approach parameters on PFD.',
        targetWorkspace: 'cockpit',
        completionText: 'Stabilized approach speed ≤ 145 kt established.',
        evaluate: (s) =>
          s.systems.avionics.athrEngaged &&
          s.kinematics.casKt <= 152 &&
          s.kinematics.casKt >= 118,
        guidance: {
          operational:
            'Toggle FCU SPD to selected mode and dial speed down to 140 kt with A/THR engaged.',
          systems:
            'A/THR modulates CFM56 N1 seamlessly to hold target VAPP while AP1 / manual pitch tracks the glideslope.',
          engineering:
            'Keeping V ≥ 1.23 V_S1g provides a ~30% stall speed safety margin against low-level windshear gusts.',
          investigation:
            'Watch the amber VLS band and target speed magenta triangle align on the PFD speed tape.',
        },
      },
    ],
    mistakeDetectors: [
      {
        code: 'VFE_CONF_FULL',
        title: 'Flap FULL Overspeed (> 177 kt)',
        hint: 'Decelerate below 177 kt before selecting CONF FULL.',
        penaltyPts: 15,
        detect: (s) => s.surfaces.flapConfig === 'FULL' && s.kinematics.casKt > 180,
      },
      {
        code: 'APPROACH_STALL',
        title: 'Approach Speed Decay Into Alpha Prot',
        hint: 'Maintain at least 130 kt with engines active in CONF FULL.',
        penaltyPts: 15,
        detect: (s) => s.flightDynamics.aero.inStall,
      },
    ],
  },
  {
    id: 'mod-h-advanced',
    letter: 'H',
    title: 'Failure Analysis & FBW Stall Envelope Study',
    category: 'Engineering',
    estimatedMin: 7,
    prerequisiteIds: ['mod-b-systems', 'mod-d-fundamentals'],
    initialScenario: 'cruise-fl350',
    recommendedWorkspace: 'aircraft-systems',
    objective:
      'Compare Airbus Normal Law high-AoA Alpha Protection against Direct Law unguarded stall, and simulate Dual Generator Loss triggering automatic RAT deployment.',
    assessmentCriteria: [
      'Inject GEN1_FAIL + GEN2_FAIL to deploy Ram Air Turbine & EMER GEN',
      'Restore electrical power and test Full Aft Stick under Normal Law (α_prot clamps stall)',
      'Kill ADIRUs 1–3 to degrade into DIRECT Law and observe actual aerodynamic stall (>15°)',
    ],
    steps: [
      {
        id: 'mod-h-1',
        title: 'Inject Dual GEN Failure -> Verify RAT & EMER GEN',
        instruction:
          'In Systems Lab, inject both GEN1_FAIL and GEN2_FAIL (with APU OFF) to trigger automatic RAT deployment and AC ESS emergency supply.',
        targetWorkspace: 'aircraft-systems',
        completionText: 'RAT deployed & EMER GEN energizing AC ESS.',
        evaluate: (s) =>
          s.systems.faults.GEN1_FAIL &&
          s.systems.faults.GEN2_FAIL &&
          s.systems.electrical.ratDeployed &&
          s.systems.electrical.emerGenActive,
        guidance: {
          operational:
            'Open Systems Lab, go to Fault Injection, and trigger GEN1_FAIL and GEN2_FAIL (ensure APU is OFF).',
          systems:
            'Loss of AC1 and AC2 causes the Ram Air Turbine (RAT) to drop into the airstream automatically, powering Blue hydraulics and the 5 kVA EMER GEN for AC ESS.',
          engineering:
            'Load shedding disconnects galley and non-essential AC_ESS_SHED buses so limited wind-turbine power sustains ELAC1, FAC1, PFD1, and primary flight controls.',
          investigation:
            'Check ECAM ELEC SD page to see AC1/AC2 amber OFF while AC ESS remains green via EMER GEN.',
        },
      },
      {
        id: 'mod-h-2',
        title: 'Clear GEN Faults & Test Normal Law Alpha Protection',
        instruction:
          'Clear GEN1_FAIL and GEN2_FAIL, then open Flight Dynamics Lab and hold Full Aft Stick (+1.0) in NORMAL Law to verify α_prot prevents stall.',
        targetWorkspace: 'aerodynamics-lab',
        completionText: 'Normal Law Alpha Protection verified (no stall).',
        evaluate: (s) =>
          !s.systems.faults.GEN1_FAIL &&
          !s.systems.faults.GEN2_FAIL &&
          s.systems.flightControls.activeLaw === 'NORMAL' &&
          s.flightDynamics.aero.alphaProtActive &&
          !s.flightDynamics.aero.inStall,
        guidance: {
          operational:
            'Clear GEN1_FAIL and GEN2_FAIL in Systems Lab, switch to Flight Dynamics Lab, and click "Full Aft Stick (+1.0)".',
          systems:
            'ELAC 1/2 transition from load-factor C* demand to Alpha-Demand once α exceeds α_prot (~11.6°), bounding α below α_max.',
          engineering:
            'Because α never crosses the clean wing stall peak (~15.2°), wing airflow stays attached and post-stall roll-off cannot occur.',
          investigation:
            'Watch the Lift Curve operating point hold steady just before the red α_stall vertical line.',
        },
      },
      {
        id: 'mod-h-3',
        title: 'Degrade to DIRECT Law & Observe Full Stall',
        instruction:
          'Click "Kill ADIRUs (Direct Law)" while holding Full Aft Stick to bypass Normal Law protections and cross α_stall into post-stall lift roll-off.',
        targetWorkspace: 'aerodynamics-lab',
        completionText: 'Direct Law degradation and post-stall roll-off observed.',
        evaluate: (s) =>
          s.systems.flightControls.activeLaw === 'DIRECT' &&
          s.flightDynamics.aero.inStall,
        guidance: {
          operational:
            'Click "Kill ADIRUs (Direct Law)" in Flight Dynamics Lab while holding Full Aft Stick (+1.0).',
          systems:
            'Loss of all 3 ADIRUs strips angle-of-attack feedback from ELAC/SEC, reverting surface deflection directly proportional to sidestick.',
          engineering:
            'Without alpha limiting, elevator pushes α past 15.2° into flow separation: C_L drops steeply while C_D spikes, collapsing L/D and causing nose-drop/wing-drop tendency.',
          investigation:
            'Restore ADIRUs and release aft stick—or test 1g Level Trim to observe upset recovery.',
        },
      },
    ],
    mistakeDetectors: [
      {
        code: 'PROLONGED_STALL_UNRECOVERED',
        title: 'Unrecovered Deep Stall',
        hint: 'Release aft stick and restore ADIRUs or lower nose after observing stall behavior.',
        penaltyPts: 8,
        detect: (s) =>
          s.flightDynamics.aero.inStall &&
          s.kinematics.alphaDeg > 28 &&
          s.kinematics.casKt < 115,
      },
    ],
  },
];

export function getTrainingModule(moduleId: string): TrainingModuleDef | undefined {
  return TRAINING_MODULES.find((m) => m.id === moduleId);
}
