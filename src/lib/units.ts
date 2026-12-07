import type { Units } from '../types'

export const KG_PER_LB = 0.45359237

/** Weights are stored in kg. Convert only for display. */
export function toDisplay(kg: number, units: Units): number {
  return units === 'kg' ? kg : kg / KG_PER_LB
}

export function fromDisplay(value: number, units: Units): number {
  return round3(units === 'kg' ? value : value * KG_PER_LB)
}

/** The increment one tap of + or − adds, in display units. 2.5 kg ↔ 5 lb, 5 kg ↔ 10 lb. */
export function displayStep(stepKg: number, units: Units): number {
  if (units === 'kg') return stepKg
  return stepKg <= 2.5 ? 5 : 10
}

/** Step in kg, for a given units setting. In lb mode, 5 lb is added so the display stays on round numbers. */
export function stepKgFor(stepKg: number, units: Units): number {
  return units === 'kg' ? stepKg : displayStep(stepKg, units) * KG_PER_LB
}

export function formatWeight(kg: number, units: Units, withUnit = true): string {
  const v = toDisplay(kg, units)
  const rounded = Math.round(v * 10) / 10
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
  return withUnit ? `${text} ${units}` : text
}

export function round3(n: number): number {
  return Math.round(n * 1000) / 1000
}
