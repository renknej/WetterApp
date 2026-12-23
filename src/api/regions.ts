/**
 * Regionsprüfungen anhand von Bounding-Boxen.
 *
 * Diese Boxen sind die einzige Quelle für Regionsprüfungen (keine
 * Land-/Ortsdaten); die Grenzen sind inklusiv.
 */

export function isInGermany(latitude: number, longitude: number): boolean {
  return latitude >= 47.2 && latitude <= 55.2 && longitude >= 5.8 && longitude <= 15.1;
}

export function isInEurope(latitude: number, longitude: number): boolean {
  return latitude >= 34 && latitude <= 72 && longitude >= -25 && longitude <= 45;
}
