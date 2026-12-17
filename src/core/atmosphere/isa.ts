/**
 * International Standard Atmosphere (ISA 1976) [PUBLIC]
 * Valid for Troposphere (0–11,000 m) and Lower Stratosphere (11,000–20,000 m),
 * with user-configurable delta-ISA temperature offset.
 */

export const ISA_CONSTANTS = {
  G0: 9.80665,          // Standard gravity (m/s^2)
  R_AIR: 287.05287,     // Specific gas constant for dry air (J/(kg·K))
  GAMMA: 1.4,           // Ratio of specific heats (cp/cv)
  T0: 288.15,           // Sea-level standard temperature (K) = 15.0 °C
  P0: 101325,           // Sea-level standard pressure (Pa)
  RHO0: 1.225,          // Sea-level standard density (kg/m^3)
  A0: 340.294,          // Sea-level speed of sound (m/s)
  LAPSE_TROP: -0.0065,  // Tropospheric lapse rate (K/m)
  H_TROP: 11000,        // Tropopause geopotential altitude (m)
  H_STRAT_MAX: 20000,   // Lower stratosphere cap (m)
} as const;

export interface AtmosphereState {
  altitudeM: number;
  altitudeFt: number;
  deltaIsaC: number;
  temperatureK: number;
  temperatureC: number;
  pressurePa: number;
  pressureHpa: number;
  densityKgM3: number;
  densityRatioSigma: number;
  speedOfSoundMps: number;
  speedOfSoundKt: number;
}

export function feetToMeters(ft: number): number {
  return ft * 0.3048;
}

export function metersToFeet(m: number): number {
  return m / 0.3048;
}

export function knotsToMps(kt: number): number {
  return kt * 0.5144444444444445;
}

export function mpsToKnots(mps: number): number {
  return mps / 0.5144444444444445;
}

export function computeAtmosphere(
  altitudeFt: number,
  deltaIsaC = 0,
): AtmosphereState {
  const {
    G0,
    R_AIR,
    GAMMA,
    T0,
    P0,
    LAPSE_TROP,
    H_TROP,
    H_STRAT_MAX,
  } = ISA_CONSTANTS;

  const clampedAltM = Math.min(H_STRAT_MAX, Math.max(-500, feetToMeters(altitudeFt)));
  const clampedAltFt = metersToFeet(clampedAltM);

  let stdTempK: number;
  let pressurePa: number;

  if (clampedAltM <= H_TROP) {
    stdTempK = T0 + LAPSE_TROP * clampedAltM;
    const exponent = -G0 / (LAPSE_TROP * R_AIR);
    pressurePa = P0 * Math.pow(stdTempK / T0, exponent);
  } else {
    const tTrop = T0 + LAPSE_TROP * H_TROP;
    const pTrop = P0 * Math.pow(tTrop / T0, -G0 / (LAPSE_TROP * R_AIR));
    stdTempK = tTrop;
    pressurePa = pTrop * Math.exp((-G0 * (clampedAltM - H_TROP)) / (R_AIR * tTrop));
  }

  const temperatureK = Math.max(150, stdTempK + deltaIsaC);
  const densityKgM3 = pressurePa / (R_AIR * temperatureK);
  const speedOfSoundMps = Math.sqrt(GAMMA * R_AIR * temperatureK);

  return {
    altitudeM: clampedAltM,
    altitudeFt: clampedAltFt,
    deltaIsaC,
    temperatureK,
    temperatureC: temperatureK - 273.15,
    pressurePa,
    pressureHpa: pressurePa / 100,
    densityKgM3,
    densityRatioSigma: densityKgM3 / ISA_CONSTANTS.RHO0,
    speedOfSoundMps,
    speedOfSoundKt: mpsToKnots(speedOfSoundMps),
  };
}

/**
 * Compressible subsonic impact pressure -> Calibrated Airspeed (CAS) from TAS.
 * Based on Saint-Venant isentropic pitot relation [PUBLIC].
 */
export function tasToCasKt(tasKt: number, atm: AtmosphereState): number {
  const tasMps = Math.max(0, knotsToMps(tasKt));
  const mach = tasMps / atm.speedOfSoundMps;
  const gamma = ISA_CONSTANTS.GAMMA;
  const factor = (gamma - 1) / 2;

  // Impact pressure qc = P * ((1 + 0.2*M^2)^3.5 - 1)
  const qc = atm.pressurePa * (Math.pow(1 + factor * mach * mach, gamma / (gamma - 1)) - 1);

  const term = Math.pow(qc / ISA_CONSTANTS.P0 + 1, (gamma - 1) / gamma) - 1;
  const casMps = ISA_CONSTANTS.A0 * Math.sqrt((2 / (gamma - 1)) * Math.max(0, term));
  return mpsToKnots(casMps);
}

/**
 * Calibrated Airspeed (CAS) -> True Airspeed (TAS) in knots.
 */
export function casToTasKt(casKt: number, atm: AtmosphereState): number {
  const casMps = Math.max(0, knotsToMps(casKt));
  const gamma = ISA_CONSTANTS.GAMMA;
  const factor = (gamma - 1) / 2;

  const qc =
    ISA_CONSTANTS.P0 *
    (Math.pow(1 + factor * Math.pow(casMps / ISA_CONSTANTS.A0, 2), gamma / (gamma - 1)) - 1);

  const term = Math.pow(qc / atm.pressurePa + 1, (gamma - 1) / gamma) - 1;
  const mach = Math.sqrt((2 / (gamma - 1)) * Math.max(0, term));
  return mpsToKnots(mach * atm.speedOfSoundMps);
}

export function computeDynamicPressurePa(tasKt: number, densityKgM3: number): number {
  const vMps = knotsToMps(Math.max(0, tasKt));
  return 0.5 * densityKgM3 * vMps * vMps;
}
