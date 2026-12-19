import {
  computeAtmosphere,
  computeDynamicPressurePa,
  knotsToMps,
  metersToFeet,
  mpsToKnots,
  tasToCasKt,
} from '../../core/atmosphere/isa';
import {
  quatConjugate,
  quatFromEuler,
  quatMultiply,
  quatNormalize,
  quatToEuler,
  rotateVecByQuat,
} from '../../core/math/quat';
import { clamp } from '../../core/math/vec3';
import type {
  AircraftState,
  FlightDynamicsState,
} from '../../core/types/aircraft';
import { A320_214_PROFILE } from '../../data/variants/a320_214';
import { computeAerodynamics, computeLevelTrim } from './aeroModel';

const G0 = 9.80665;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const MPS_TO_FPM = 196.850394;

export function createInitialFlightDynamicsState(
  stateWithoutDynamics: Omit<AircraftState, 'flightDynamics'>,
): FlightDynamicsState {
  const { atmosphere, kinematics, massBalance, surfaces, systems } = stateWithoutDynamics;
  const trim = kinematics.onGround
    ? { alphaDeg: 0, thsTrimDeg: 0 }
    : computeLevelTrim({
        massKg: massBalance.totalMassKg,
        dynamicPressurePa: kinematics.dynamicPressurePa,
        mach: kinematics.mach,
        flapDeg: surfaces.flapDeg,
        slatDeg: surfaces.slatDeg,
        gearExtension: surfaces.gearExtension,
        cgPercentMac: massBalance.cgPercentMac,
      });

  const aero = computeAerodynamics({
    alphaDeg: kinematics.onGround ? 0 : trim.alphaDeg,
    betaDeg: 0,
    tasMps: knotsToMps(kinematics.tasKt),
    mach: kinematics.mach,
    dynamicPressurePa: kinematics.dynamicPressurePa,
    altitudeAglM: kinematics.onGround ? 0 : atmosphere.altitudeM,
    flapDeg: surfaces.flapDeg,
    slatDeg: surfaces.slatDeg,
    gearExtension: surfaces.gearExtension,
    spoilersFrac: surfaces.spoilersFrac,
    elevatorDeg: surfaces.elevatorDeg,
    aileronLeftDeg: surfaces.aileronLeftDeg,
    aileronRightDeg: surfaces.aileronRightDeg,
    rudderDeg: surfaces.rudderDeg,
    thsTrimDeg: trim.thsTrimDeg,
    cgPercentMac: massBalance.cgPercentMac,
    massKg: massBalance.totalMassKg,
    thrustN: systems.propulsion.totalThrustKn * 1000,
    bodyRatesRadPerSec: { p: 0, q: 0, r: 0 },
    alphaProtActive: false,
    highSpeedProtActive: false,
    icingSeverity: systems.antiIce.icingSeverity,
  });

  const groundElevationM = kinematics.onGround ? atmosphere.altitudeM : 0;

  return {
    physicsEnabled: true,
    bodyRatesDegPerSec: { p: 0, q: 0, r: 0 },
    flightPathAngleDeg: kinematics.onGround
      ? 0
      : kinematics.eulerDeg.pitch - trim.alphaDeg,
    verticalSpeedFpm: 0,
    groundSpeedKt: computeInitialGroundSpeedKt(stateWithoutDynamics),
    betaDeg: 0,
    thsTrimDeg: trim.thsTrimDeg,
    groundElevationM,
    groundReactionN: kinematics.onGround ? massBalance.totalMassKg * G0 : 0,
    runwayDistanceM: 0,
    aero: aero.state,
  };
}

function getWindVectorNedMps(state: Pick<AircraftState, 'environment' | 'kinematics'>): {
  x: number;
  y: number;
  z: number;
} {
  if (state.kinematics.onGround && state.kinematics.tasKt < 15) {
    return { x: 0, y: 0, z: 0 };
  }
  const windSpeedMps = knotsToMps(state.environment.windKt);
  const toRad = ((state.environment.windDirDeg + 180) * DEG_TO_RAD);
  return {
    x: windSpeedMps * Math.cos(toRad),
    y: windSpeedMps * Math.sin(toRad),
    z: 0,
  };
}

function computeInitialGroundSpeedKt(
  state: Omit<AircraftState, 'flightDynamics'>,
): number {
  const windNed = getWindVectorNedMps(state);
  const airNed = rotateVecByQuat(state.kinematics.velocityBodyMps, state.kinematics.orientation);
  return mpsToKnots(Math.hypot(airNed.x + windNed.x, airNed.y + windNed.y));
}

/**
 * Steps 6-DoF rigid-body flight dynamics, Airbus FBW laws, autopilot/autothrust outer loops,
 * and runway landing gear physics forward by dt (typically 1/60s) using 4th-order Runge-Kutta.
 */
export function stepFlightDynamics(state: AircraftState, dt: number): void {
  const fd = state.flightDynamics;
  const kin = state.kinematics;
  const sys = state.systems;
  const surf = state.surfaces;
  const mb = state.massBalance;
  const fc = sys.flightControls;
  const fcu = sys.avionics.fcu;
  const massKg = Math.max(30000, mb.totalMassKg);

  // Instantaneous aerodynamic state update even if flight path is frozen (Bench Mode)
  if (!fd.physicsEnabled || dt <= 0) {
    const tasMps = knotsToMps(kin.tasKt);
    const aglM = kin.onGround ? 0 : Math.max(0, state.atmosphere.altitudeM - fd.groundElevationM);
    const aeroEval = computeAerodynamics({
      alphaDeg: kin.alphaDeg,
      betaDeg: fd.betaDeg,
      tasMps,
      mach: kin.mach,
      dynamicPressurePa: kin.dynamicPressurePa,
      altitudeAglM: aglM,
      flapDeg: surf.flapDeg,
      slatDeg: surf.slatDeg,
      gearExtension: surf.gearExtension,
      spoilersFrac: surf.spoilersFrac,
      elevatorDeg: surf.elevatorDeg,
      aileronLeftDeg: surf.aileronLeftDeg,
      aileronRightDeg: surf.aileronRightDeg,
      rudderDeg: surf.rudderDeg,
      thsTrimDeg: fd.thsTrimDeg,
      cgPercentMac: mb.cgPercentMac,
      massKg,
      thrustN: sys.propulsion.totalThrustKn * 1000,
      bodyRatesRadPerSec: { p: 0, q: 0, r: 0 },
      alphaProtActive: false,
      highSpeedProtActive: false,
      icingSeverity: sys.antiIce.icingSeverity,
    });
    fd.aero = aeroEval.state;
    if (!fd.physicsEnabled) {
      fd.verticalSpeedFpm = 0;
    }
    const windNed = getWindVectorNedMps(state);
    const airNed = rotateVecByQuat(kin.velocityBodyMps, kin.orientation);
    fd.groundSpeedKt = mpsToKnots(Math.hypot(airNed.x + windNed.x, airNed.y + windNed.y));
    fd.groundReactionN = kin.onGround ? massKg * G0 : 0;
    return;
  }

  // 1. Autothrust (A/THR) Speed / Mach / Climb outer loop
  if (sys.avionics.athrEngaged && sys.propulsion.engines.some((e) => e.phase === 'RUNNING')) {
    const maxDetentTla = 0.72; // A/THR capped at CL detent in normal ops
    const altErr = fcu.selectedAltFt - state.atmosphere.altitudeFt;
    let targetTla = 0.5;
    if (!kin.onGround && Math.abs(altErr) > 350 && !fcu.altManaged && fcu.vsFpm === 0) {
      targetTla = altErr > 0 ? maxDetentTla : 0.04;
    } else {
      const targetCas = fcu.machMode
        ? kin.casKt * (fcu.selectedMach / Math.max(0.25, kin.mach || 0.78))
        : fcu.selectedSpdKt;
      const spdErrKt = targetCas - kin.casKt;
      const totalThrustMaxN = Math.max(
        20000,
        2 *
          A320_214_PROFILE.propulsion.slsMaxThrustKn.value *
          1000 *
          Math.pow(state.atmosphere.densityRatioSigma, 0.72) *
          Math.max(0.55, 1 - 0.18 * kin.mach),
      );
      const thrustFrac = clamp(fd.aero.dragN / totalThrustMaxN, 0.015, 0.98);
      const n1RatioNeeded = Math.pow(thrustFrac, 1 / 2.35);
      const baseTla = clamp((n1RatioNeeded * 98.5 - 19.5) / 79.0, 0.04, 0.85);
      targetTla = clamp(baseTla + spdErrKt * 0.018, 0.02, maxDetentTla);
    }
    for (const eng of sys.propulsion.engines) {
      if (eng.phase === 'RUNNING' && !eng.reverseSelected) {
        eng.tla = eng.tla + (targetTla - eng.tla) * Math.min(1, 1.8 * dt);
      }
    }
  }

  // 2. Autopilot (AP1) & Fly-by-Wire Control Laws -> Elevator, Aileron, Rudder, THS
  const hydAvail = fc.activeLaw !== 'MECH_BACKUP';
  const normalLaw = fc.activeLaw === 'NORMAL';
  const alternateOrDirect = fc.activeLaw === 'ALTERNATE' || fc.activeLaw === 'DIRECT';

  let pitchCmd = fc.sidestick.pitch;
  let rollCmd = fc.sidestick.roll;

  // Autopilot disconnects automatically if pilot applies strong sidestick input (>0.35)
  if (sys.avionics.ap1Engaged && (Math.abs(pitchCmd) > 0.35 || Math.abs(rollCmd) > 0.35)) {
    sys.avionics.ap1Engaged = false;
  }

  if (sys.avionics.ap1Engaged && !kin.onGround && normalLaw) {
    // Target altitude either follows 3° ILS glideslope beam (LFBO RWY 27L) or FCU selected altitude
    let effectiveTargetAltFt = fcu.selectedAltFt;
    if (fcu.apprArmed && fcu.lsOn && state.atmosphere.altitudeFt <= 4500 && kin.positionNedM.y > 100) {
      const gsHeightM = Math.tan(3.0 * DEG_TO_RAD) * kin.positionNedM.y;
      effectiveTargetAltFt = clamp(85 + metersToFeet(gsHeightM), 85, 4500);
    }

    const altErrFt = effectiveTargetAltFt - state.atmosphere.altitudeFt;
    const targetVsFpm =
      fcu.apprArmed && fcu.lsOn && state.atmosphere.altitudeFt <= 4500
        ? clamp(altErrFt * 2.2 - 700, -1400, 200)
        : Math.abs(altErrFt) <= 150
          ? clamp(altErrFt * 3.0, -400, 400)
          : !fcu.altManaged && fcu.vsFpm !== 0
            ? fcu.vsFpm
            : clamp(altErrFt * 1.4, -2400, 2400);
    const vsErrFpm = targetVsFpm - fd.verticalSpeedFpm;
    const targetPitchDeg = clamp(kin.alphaDeg + (targetVsFpm / Math.max(80, kin.tasKt)) * 0.57, -12, 16);
    const pitchErr = targetPitchDeg - kin.eulerDeg.pitch;
    pitchCmd = clamp(pitchErr * 0.08 + vsErrFpm * 0.00022, -0.55, 0.55);

    let targetHeadingDeg = fcu.selectedHdgDeg;
    if (fcu.locArmed && fcu.lsOn && kin.positionNedM.y > 100) {
      // Steer onto RWY 27L centerline (x_N = 0, inbound heading 270°)
      const interceptCorr = clamp(kin.positionNedM.x * 0.04, -30, 30);
      targetHeadingDeg = (270 + interceptCorr + 360) % 360;
    }

    const hdgErr = ((((targetHeadingDeg - kin.eulerDeg.yaw) % 360) + 540) % 360) - 180;
    const targetBankDeg = clamp(hdgErr * 1.2, -25, 25);
    const bankErr = targetBankDeg - kin.eulerDeg.roll;
    rollCmd = clamp(bankErr * 0.045, -0.45, 0.45);
  }

  // Envelope Protections under Normal Law
  let alphaProtActive = false;
  let highSpeedProtActive = false;
  const stallAlpha = fd.aero.stallAlphaDeg || 14.5;
  const alphaProtThreshold = stallAlpha - 3.6;
  const alphaMaxLimit = stallAlpha - 2.1;

  if (normalLaw && !kin.onGround) {
    if (kin.alphaDeg >= alphaProtThreshold && pitchCmd > -0.15) {
      alphaProtActive = true;
    }
    if (
      (kin.casKt > A320_214_PROFILE.operatingLimits.vmoKt.value + 4 ||
        kin.mach > A320_214_PROFILE.operatingLimits.mmoMach.value + 0.01) &&
      pitchCmd <= 0
    ) {
      highSpeedProtActive = true;
      pitchCmd = Math.max(pitchCmd, 0.28);
    }
  }

  // Convert control commands into actual surface deflections (respecting per-surface hydraulics)
  const qRateDeg = fd.bodyRatesDegPerSec.q;
  const pRateDeg = fd.bodyRatesDegPerSec.p;
  if (hydAvail) {
    if (normalLaw && !kin.onGround) {
      // High-AoA smooth blend into Alpha-Demand law so stick aft never overshoots into stall
      const alphaBlend = clamp((kin.alphaDeg - (alphaProtThreshold - 2.2)) / 2.2, 0, 1);
      const targetNz = 1.0 + pitchCmd * 1.15;
      const nzErr = targetNz - fd.aero.loadFactorNz;
      const nzElevDeg = -nzErr * 10.5 + qRateDeg * 0.45 - pitchCmd * 7.5;

      const targetAlpha =
        alphaProtThreshold + clamp(pitchCmd, 0, 1) * (alphaMaxLimit - alphaProtThreshold);
      const alphaErr = targetAlpha - kin.alphaDeg;
      const alphaElevDeg = -alphaErr * 2.8 + qRateDeg * 1.85;

      if (fc.elevatorsPowered) {
        surf.elevatorDeg = clamp(
          nzElevDeg * (1 - alphaBlend) + alphaElevDeg * alphaBlend,
          -24,
          16,
        );
      }
      if (!alphaProtActive && fc.thsPowered) {
        // Auto-trim slowly relieves steady elevator deflection via THS outside alpha prot
        fd.thsTrimDeg = clamp(fd.thsTrimDeg + surf.elevatorDeg * 0.16 * dt, -13.5, 4.0);
      }

      // Roll-rate command + 33° bank protection (+rollCmd = right wing down = +aileronLeftDeg)
      if (fc.aileronsPowered) {
        const targetRollRateDeg =
          Math.abs(rollCmd) > 0.04
            ? rollCmd * 18
            : Math.abs(kin.eulerDeg.roll) > 33
              ? -Math.sign(kin.eulerDeg.roll) * 8
              : 0;
        const pErr = targetRollRateDeg - pRateDeg;
        surf.aileronLeftDeg = clamp(pErr * 0.9 + rollCmd * 8, -24, 24);
        surf.aileronRightDeg = -surf.aileronLeftDeg;
      }
      // Turn coordination damper + persistent rudder trim offset
      if (fc.rudderPowered) {
        surf.rudderDeg = clamp(fc.rudderTrimDeg - fd.betaDeg * 1.4, -22, 22);
      }
    } else {
      // Ground rotation or Direct / Alternate law: proportional surface deflection
      const auth = fc.activeLaw === 'ALTERNATE' ? 0.85 : 1.0;
      if (fc.elevatorsPowered) {
        surf.elevatorDeg = clamp(-pitchCmd * 24 * auth, -28, 17);
      }
      if (fc.aileronsPowered) {
        surf.aileronLeftDeg = clamp(rollCmd * 22 * auth, -25, 25);
        surf.aileronRightDeg = -surf.aileronLeftDeg;
      }
      if (fc.rudderPowered) {
        if (alternateOrDirect && !kin.onGround) {
          surf.rudderDeg =
            fc.activeLaw === 'ALTERNATE'
              ? clamp(fc.rudderTrimDeg - fd.betaDeg * 0.8, -22, 22)
              : clamp(fc.rudderTrimDeg, -25, 25);
        } else {
          surf.rudderDeg = clamp(fc.rudderTrimDeg, -25, 25);
        }
      }
    }
  } else {
    // Mechanical Backup: only THS & rudder respond manually
    fd.thsTrimDeg = clamp(fd.thsTrimDeg - pitchCmd * 2.8 * dt, -13.5, 4.0);
    surf.rudderDeg = clamp(fc.rudderTrimDeg + rollCmd * 18, -25, 25);
  }

  // 3. Body Frame Velocities, Euler/Quat, Inertia & Aerodynamics
  const vBody = kin.velocityBodyMps;
  let u = vBody.x;
  let v = vBody.y;
  let w = vBody.z;
  let p = fd.bodyRatesDegPerSec.p * DEG_TO_RAD;
  let q = fd.bodyRatesDegPerSec.q * DEG_TO_RAD;
  let r = fd.bodyRatesDegPerSec.r * DEG_TO_RAD;

  const tasMps = Math.hypot(u, v, w);
  const tasKt = mpsToKnots(tasMps);
  const atm = state.atmosphere;
  const qBar = computeDynamicPressurePa(tasKt, atm.densityKgM3);
  const alphaDeg =
    tasMps > 2 ? clamp(Math.atan2(w, Math.max(0.5, u)) * RAD_TO_DEG, -25, 35) : kin.eulerDeg.pitch;
  const betaDeg = tasMps > 3 ? clamp(Math.asin(clamp(v / tasMps, -1, 1)) * RAD_TO_DEG, -30, 30) : 0;
  const mach = tasMps / atm.speedOfSoundMps;

  const thrustL_N = sys.propulsion.engines[0].thrustKn * 1000;
  const thrustR_N = sys.propulsion.engines[1].thrustKn * 1000;
  const thrustN = thrustL_N + thrustR_N;
  const groundNedZ = -fd.groundElevationM;
  const altitudeAglM = Math.max(0, groundNedZ - kin.positionNedM.z);

  const aeroEval = computeAerodynamics({
    alphaDeg,
    betaDeg,
    tasMps,
    mach,
    dynamicPressurePa: qBar,
    altitudeAglM,
    flapDeg: surf.flapDeg,
    slatDeg: surf.slatDeg,
    gearExtension: surf.gearExtension,
    spoilersFrac: surf.spoilersFrac,
    elevatorDeg: surf.elevatorDeg,
    aileronLeftDeg: surf.aileronLeftDeg,
    aileronRightDeg: surf.aileronRightDeg,
    rudderDeg: surf.rudderDeg,
    thsTrimDeg: fd.thsTrimDeg,
    cgPercentMac: mb.cgPercentMac,
    massKg,
    thrustN,
    bodyRatesRadPerSec: { p, q, r },
    alphaProtActive,
    highSpeedProtActive,
    icingSeverity: sys.antiIce.icingSeverity,
  });

  // 4. Wind-to-Body Aerodynamic Force + Engine Thrust + Asymmetric Engine/Fuel Moments
  const alphaRad = alphaDeg * DEG_TO_RAD;
  const sinA = Math.sin(alphaRad);
  const cosA = Math.cos(alphaRad);
  const liftN = aeroEval.state.liftN;
  const dragN = aeroEval.state.dragN;

  let fx = thrustN + liftN * sinA - dragN * cosA;
  let fy = aeroEval.state.sideForceN;
  let fz = -liftN * cosA - dragN * sinA;

  // Inertia tensor scaled by mass + wing fuel roll inertia contribution
  const massRatio = massKg / 64000;
  const wingFuelInertia = ((mb.fuelWingLeftKg + mb.fuelWingRightKg) / 10800) * 1.4e5;
  const ixx = 1.45e6 * massRatio + wingFuelInertia;
  const iyy = 3.15e6 * massRatio;
  const izz = 4.35e6 * massRatio + wingFuelInertia;

  let rollMoment =
    aeroEval.momentsNm.l +
    (mb.fuelWingRightKg - mb.fuelWingLeftKg) * G0 * 5.4;
  // OEI asymmetric thrust yaw torque (5.75 m nacelle arm) + underwing thrust pitch-up couple (0.55 m)
  let pitchMoment = aeroEval.momentsNm.m + thrustN * 0.55;
  let yawMoment = aeroEval.momentsNm.n + (thrustL_N - thrustR_N) * 5.75;

  // 5. Ground Contact, Gear Reaction, Runway Friction, Brakes & Nose-Wheel Steering
  const qInv = quatConjugate(kin.orientation);
  const gBody0 = rotateVecByQuat({ x: 0, y: 0, z: G0 }, qInv);
  const wheelContact = kin.onGround || (altitudeAglM <= 0.15 && fz + massKg * gBody0.z > 0);
  let groundReactionN = 0;
  let noseGearComp = 0;
  let mainGearComp = 0;

  if (wheelContact) {
    const staticDownN = Math.max(0, massKg * G0 - liftN);
    groundReactionN = staticDownN;

    if (staticDownN > 10) {
      fz = Math.min(fz, -massKg * gBody0.z);

      const gb = sys.gearBrakes;
      const thrustIdleOrRev = sys.propulsion.engines.every(
        (e) => e.tla <= 0.08 || e.reverseSelected,
      );
      const brakeCoeff = gb.parkingBrakeOn
        ? 0.45
        : !thrustIdleOrRev
          ? 0
          : gb.autobrake === 'MAX'
            ? 0.35
            : gb.autobrake === 'MED'
              ? 0.22
              : gb.autobrake === 'LO'
                ? 0.12
                : 0;
      const mu = 0.018 + brakeCoeff;
      const maxFrictionN = staticDownN * mu;

      if (Math.abs(u) < 0.25 && Math.abs(fx + massKg * gBody0.x) <= maxFrictionN) {
        fx = -massKg * gBody0.x;
        u = 0;
      } else {
        const dir = u >= 0 ? 1 : -1;
        fx -= dir * maxFrictionN;
      }

      fy -= v * massKg * 4.2;

      const eulerNow = quatToEuler(kin.orientation);
      const rollDegNow = eulerNow.roll * RAD_TO_DEG;
      const pitchDegNow = eulerNow.pitch * RAD_TO_DEG;
      rollMoment -= rollDegNow * 9.5e5 + p * 2.2e6;

      if (pitchDegNow < 0 || (surf.elevatorDeg > -3.0 && pitchDegNow < 3.0)) {
        pitchMoment -= pitchDegNow * 2.8e6 + q * 4.2e6;
      }
      pitchMoment -= clamp(pitchDegNow, 0, 15) * 3.5e4;

      if (gb.nwsAvailable && Math.abs(u) > 1.0) {
        yawMoment -= surf.rudderDeg * 1.4e4;
      }

      const loadFrac = clamp(staticDownN / (66000 * G0), 0, 1.4);
      const pitchShare = clamp(1 - pitchDegNow / 6.0, 0, 1);
      noseGearComp = clamp(0.55 * loadFrac * pitchShare, 0, 1);
      mainGearComp = clamp(0.62 * loadFrac * (1.15 - 0.15 * pitchShare), 0, 1);
    }
  }
  sys.gearBrakes.noseGearCompression = noseGearComp;
  sys.gearBrakes.mainGearCompression = mainGearComp;

  // 6. 4th-Order Runge-Kutta Rigid-Body Step [u, v, w, p, q, r, qw, qx, qy, qz, N, E, D]
  const windNed = getWindVectorNedMps(state);
  const deriv = (
    su: number,
    sv: number,
    sw: number,
    sp: number,
    sq: number,
    sr: number,
    qState: typeof kin.orientation,
  ) => {
    const qInvLocal = quatConjugate(qState);
    const gBody = rotateVecByQuat({ x: 0, y: 0, z: G0 }, qInvLocal);
    const totalFx = fx + (wheelContact ? 0 : massKg * gBody.x);
    const totalFy = fy + massKg * gBody.y;
    const totalFz = wheelContact ? Math.min(0, fz + massKg * gBody.z) : fz + massKg * gBody.z;

    const du = totalFx / massKg - (sq * sw - sr * sv);
    const dv = totalFy / massKg - (sr * su - sp * sw);
    const dw = totalFz / massKg - (sp * sv - sq * su);

    // Euler rotational equations with inertia cross-coupling: I * omega_dot = M - omega x (I * omega)
    const dp = (rollMoment - (izz - iyy) * sq * sr) / ixx;
    const dq = (pitchMoment - (ixx - izz) * sp * sr) / iyy;
    const dr = (yawMoment - (iyy - ixx) * sp * sq) / izz;

    const qSpin = { w: 0, x: sp, y: sq, z: sr };
    const qDot = quatMultiply(qState, qSpin);
    const vNedStep = rotateVecByQuat({ x: su, y: sv, z: sw }, qState);

    return {
      du,
      dv,
      dw,
      dp,
      dq,
      dr,
      dqw: 0.5 * qDot.w,
      dqx: 0.5 * qDot.x,
      dqy: 0.5 * qDot.y,
      dqz: 0.5 * qDot.z,
      dN: vNedStep.x + windNed.x,
      dE: vNedStep.y + windNed.y,
      dD: vNedStep.z,
    };
  };

  const k1 = deriv(u, v, w, p, q, r, kin.orientation);
  const k2 = deriv(
    u + 0.5 * dt * k1.du,
    v + 0.5 * dt * k1.dv,
    w + 0.5 * dt * k1.dw,
    p + 0.5 * dt * k1.dp,
    q + 0.5 * dt * k1.dq,
    r + 0.5 * dt * k1.dr,
    quatNormalize({
      w: kin.orientation.w + 0.5 * dt * k1.dqw,
      x: kin.orientation.x + 0.5 * dt * k1.dqx,
      y: kin.orientation.y + 0.5 * dt * k1.dqy,
      z: kin.orientation.z + 0.5 * dt * k1.dqz,
    }),
  );
  const k3 = deriv(
    u + 0.5 * dt * k2.du,
    v + 0.5 * dt * k2.dv,
    w + 0.5 * dt * k2.dw,
    p + 0.5 * dt * k2.dp,
    q + 0.5 * dt * k2.dq,
    r + 0.5 * dt * k2.dr,
    quatNormalize({
      w: kin.orientation.w + 0.5 * dt * k2.dqw,
      x: kin.orientation.x + 0.5 * dt * k2.dqx,
      y: kin.orientation.y + 0.5 * dt * k2.dqy,
      z: kin.orientation.z + 0.5 * dt * k2.dqz,
    }),
  );
  const k4 = deriv(
    u + dt * k3.du,
    v + dt * k3.dv,
    w + dt * k3.dw,
    p + dt * k3.dp,
    q + dt * k3.dq,
    r + dt * k3.dr,
    quatNormalize({
      w: kin.orientation.w + dt * k3.dqw,
      x: kin.orientation.x + dt * k3.dqx,
      y: kin.orientation.y + dt * k3.dqy,
      z: kin.orientation.z + dt * k3.dqz,
    }),
  );

  u += (dt / 6) * (k1.du + 2 * k2.du + 2 * k3.du + k4.du);
  v += (dt / 6) * (k1.dv + 2 * k2.dv + 2 * k3.dv + k4.dv);
  w += (dt / 6) * (k1.dw + 2 * k2.dw + 2 * k3.dw + k4.dw);
  p += (dt / 6) * (k1.dp + 2 * k2.dp + 2 * k3.dp + k4.dp);
  q += (dt / 6) * (k1.dq + 2 * k2.dq + 2 * k3.dq + k4.dq);
  r += (dt / 6) * (k1.dr + 2 * k2.dr + 2 * k3.dr + k4.dr);

  const nextQuat = quatNormalize({
    w: kin.orientation.w + (dt / 6) * (k1.dqw + 2 * k2.dqw + 2 * k3.dqw + k4.dqw),
    x: kin.orientation.x + (dt / 6) * (k1.dqx + 2 * k2.dqx + 2 * k3.dqx + k4.dqx),
    y: kin.orientation.y + (dt / 6) * (k1.dqy + 2 * k2.dqy + 2 * k3.dqy + k4.dqy),
    z: kin.orientation.z + (dt / 6) * (k1.dqz + 2 * k2.dqz + 2 * k3.dqz + k4.dqz),
  });

  let nextN = kin.positionNedM.x + (dt / 6) * (k1.dN + 2 * k2.dN + 2 * k3.dN + k4.dN);
  let nextE = kin.positionNedM.y + (dt / 6) * (k1.dE + 2 * k2.dE + 2 * k3.dE + k4.dE);
  let nextD = kin.positionNedM.z + (dt / 6) * (k1.dD + 2 * k2.dD + 2 * k3.dD + k4.dD);

  const vAirNed = rotateVecByQuat({ x: u, y: v, z: w }, nextQuat);
  const vGroundNed = { x: vAirNed.x + windNed.x, y: vAirNed.y + windNed.y, z: vAirNed.z };

  let nextEuler = quatToEuler(nextQuat);
  let onGround = false;

  // Enforce ground plane boundary with oleo contact tolerance while weight-on-wheels
  if (nextD >= groundNedZ - (groundReactionN > 0 ? 0.08 : 0)) {
    if (groundReactionN > 0 || -vGroundNed.z <= 0.25) {
      nextD = groundNedZ;
      onGround = true;
      if (vGroundNed.z > 0) {
        const clampedNed = { x: vAirNed.x, y: vAirNed.y, z: 0 };
        const clampedBody = rotateVecByQuat(clampedNed, quatConjugate(nextQuat));
        u = clampedBody.x;
        v = clampedBody.y;
        w = clampedBody.z;
      }
      const safePitch = clamp(nextEuler.pitch, -0.02, 0.28);
      const safeRoll = clamp(nextEuler.roll, -0.03, 0.03);
      nextEuler = { roll: safeRoll, pitch: safePitch, yaw: nextEuler.yaw };
    }
  } else {
    onGround = false;
  }

  const finalQuat = onGround
    ? quatFromEuler(nextEuler.roll, nextEuler.pitch, nextEuler.yaw)
    : nextQuat;

  const finalAltM = Math.max(0, -nextD);
  const finalAltFt = metersToFeet(finalAltM);
  const nextAtm = computeAtmosphere(finalAltFt, atm.deltaIsaC);
  const finalTasMps = Math.hypot(u, v, w);
  const finalTasKt = mpsToKnots(finalTasMps);
  const finalCasKt = tasToCasKt(finalTasKt, nextAtm);
  const finalMach = finalTasMps / nextAtm.speedOfSoundMps;
  const finalQBar = computeDynamicPressurePa(finalTasKt, nextAtm.densityKgM3);

  const yawDeg = ((nextEuler.yaw * RAD_TO_DEG) % 360 + 360) % 360;
  const pitchDeg = nextEuler.pitch * RAD_TO_DEG;
  const rollDeg = nextEuler.roll * RAD_TO_DEG;
  const finalAlphaDeg =
    finalTasMps > 2
      ? clamp(Math.atan2(w, Math.max(0.5, u)) * RAD_TO_DEG, -25, 35)
      : pitchDeg;
  const finalBetaDeg =
    finalTasMps > 3 ? clamp(Math.asin(clamp(v / finalTasMps, -1, 1)) * RAD_TO_DEG, -30, 30) : 0;

  // Commit Kinematics & FlightDynamics state
  kin.positionNedM = { x: nextN, y: nextE, z: -finalAltM };
  kin.velocityBodyMps = { x: u, y: v, z: w };
  kin.orientation = finalQuat;
  kin.eulerDeg = { roll: rollDeg, pitch: pitchDeg, yaw: yawDeg };
  kin.onGround = onGround;
  kin.tasKt = finalTasKt;
  kin.casKt = finalCasKt;
  kin.mach = finalMach;
  kin.dynamicPressurePa = finalQBar;
  kin.alphaDeg = finalAlphaDeg;
  state.atmosphere = nextAtm;

  const climbMps = -vGroundNed.z;
  fd.verticalSpeedFpm = onGround ? 0 : climbMps * MPS_TO_FPM;
  fd.flightPathAngleDeg =
    finalTasMps > 5
      ? clamp(Math.asin(clamp(climbMps / finalTasMps, -1, 1)) * RAD_TO_DEG, -45, 45)
      : 0;
  fd.groundSpeedKt = mpsToKnots(Math.hypot(vGroundNed.x, vGroundNed.y));
  fd.betaDeg = finalBetaDeg;
  fd.bodyRatesDegPerSec = {
    p: p * RAD_TO_DEG,
    q: q * RAD_TO_DEG,
    r: r * RAD_TO_DEG,
  };
  fd.groundReactionN = onGround ? groundReactionN : 0;
  fd.runwayDistanceM = Math.hypot(nextN, nextE);
  fd.aero = aeroEval.state;
}
