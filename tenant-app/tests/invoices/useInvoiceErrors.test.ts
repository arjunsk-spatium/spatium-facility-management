import { describe, it, expect } from 'vitest'
import { toInvoiceError } from '../../composables/useInvoiceErrors'

describe('toInvoiceError', () => {
  it('flattens VALIDATION_ERROR fields', () => {
    const e = toInvoiceError({ statusCode: 400, data: { code: 'VALIDATION_ERROR', message: 'Bad', error: { type: 'VALIDATION', fields: { gst_rate: [{ code: 'INVALID', message: 'Too high' }], other: 'plain' } } } })
    expect(e).toEqual({ status: 400, code: 'VALIDATION_ERROR', message: 'Bad', fields: { gst_rate: ['Too high'], other: ['plain'] }, details: {} })
  })
  it('flattens nested serializer errors', () => {
    const e = toInvoiceError({ data: { error: { fields: { charges: [{}, { base_amount: [{ code: 'X', message: 'Too big' }] }] } } } })
    expect(e.fields).toEqual({ charges: ['Too big'] })
  })
  it('keeps BUSINESS_RULE details', () => {
    const e = toInvoiceError({ statusCode: 400, data: { code: 'TERMSHEET_LOCKED', message: 'Locked', error: { type: 'BUSINESS_RULE', details: { fields: ['charges'] } } } })
    expect(e.code).toBe('TERMSHEET_LOCKED')
    expect(e.details).toEqual({ fields: ['charges'] })
  })
  it('handles non-envelope errors', () => {
    expect(toInvoiceError(new Error('Network down'))).toMatchObject({ status: 0, code: 'UNKNOWN', message: 'Network down' })
    expect(toInvoiceError(undefined).message).toBe('Something went wrong')
  })
})
