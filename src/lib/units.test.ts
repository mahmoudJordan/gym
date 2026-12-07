import { describe, expect, it } from 'vitest'
import { displayStep, formatWeight, fromDisplay, stepKgFor, toDisplay } from './units'

describe('units', () => {
  it('stores kg and converts to lb only for display', () => {
    expect(toDisplay(20, 'kg')).toBe(20)
    expect(toDisplay(20, 'lb')).toBeCloseTo(44.09, 1)
    expect(fromDisplay(45, 'lb')).toBeCloseTo(20.412, 3)
  })
  it('formats with at most one decimal', () => {
    expect(formatWeight(42.5, 'kg')).toBe('42.5 kg')
    expect(formatWeight(40, 'kg', false)).toBe('40')
    expect(formatWeight(20.412, 'lb')).toBe('45 lb')
  })
  it('steps by 5 lb / 10 lb in lb mode', () => {
    expect(displayStep(2.5, 'lb')).toBe(5)
    expect(displayStep(5, 'lb')).toBe(10)
    expect(stepKgFor(2.5, 'lb')).toBeCloseTo(2.268, 3)
    expect(stepKgFor(2.5, 'kg')).toBe(2.5)
  })
})
