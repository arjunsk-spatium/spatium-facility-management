import { describe, it, expect } from 'vitest'
import { estimateLineAmount, formatMoney, maskAccountNumber } from '../../composables/useMoney'

describe('useMoney', () => {
  it('formats with lakh grouping', () => {
    expect(formatMoney('1234567.5')).toBe('₹12,34,567.50')
    expect(formatMoney('0.00')).toBe('₹0.00')
    expect(formatMoney(null)).toBe('—')
    expect(formatMoney('')).toBe('—')
  })
  it('estimates exactly, rounding half up', () => {
    expect(estimateLineAmount('1250', '9.50')).toBe('11875.00')
    expect(estimateLineAmount('2.5', '33.33')).toBe('83.33')
    expect(estimateLineAmount('0.001', '1.00')).toBe('0.00')
    expect(estimateLineAmount('0.005', '1.00')).toBe('0.01')
  })
  it('returns null for non-numeric input', () => {
    for (const bad of ['abc', '', '-1', '1e3']) expect(estimateLineAmount(bad, '1')).toBeNull()
  })
  it('masks account numbers', () => {
    expect(maskAccountNumber('123456785678')).toBe('XXXX5678')
    expect(maskAccountNumber('')).toBe('—')
  })
})
