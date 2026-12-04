import { describe, it, expect } from 'vitest'
import { apiError, template } from './fixtures'
import { toInvoiceError } from '../../composables/useInvoiceErrors'
import {
  buildRecurring, buildRecurringPatch, isTemplateLocked, previewSchedule, recurringApiErrors, toRecurringForm, validateRecurring,
} from '../../composables/useRecurringForm'

const dates = (o = {}) => ({ recurrences_per_year: 12 as const, start_date: '2026-01-31', end_date: '2026-04-15', first_generation_date: '2026-01-31', ...o })

describe('previewSchedule', () => {
  it('clamps from the base date: 31 Jan, 28 Feb, 31 Mar', () => {
    const { runs, more } = previewSchedule(dates())
    expect(runs.map(r => r.generation_date)).toEqual(['2026-01-31', '2026-02-28', '2026-03-31'])
    expect(runs.map(r => [r.period_from, r.period_to])).toEqual([
      ['2026-01-31', '2026-02-27'], ['2026-02-28', '2026-03-30'], ['2026-03-31', '2026-04-15'],
    ])
    expect(more).toBe(false)
  })
  it('quarterly, generated in advance', () => {
    const { runs } = previewSchedule(dates({ recurrences_per_year: 4, start_date: '2026-04-01', end_date: '2027-03-31', first_generation_date: '2026-03-25' }))
    expect(runs.map(r => r.generation_date)).toEqual(['2026-03-25', '2026-06-25', '2026-09-25', '2026-12-25'])
    expect(runs[3]).toMatchObject({ period_from: '2027-01-01', period_to: '2027-03-31' })
  })
  it('includes a one-day last period and says when there are more', () => {
    expect(previewSchedule(dates({ start_date: '2026-01-01', end_date: '2026-03-01' })).runs.at(-1)).toMatchObject({ period_from: '2026-03-01', period_to: '2026-03-01' })
    const long = previewSchedule(dates({ end_date: '2030-01-01' }))
    expect([long.runs.length, long.more]).toEqual([6, true])
  })
  it('a shorter last period billed after it ends is drafted the same delay after its own end', () => {
    const { runs } = previewSchedule(dates({ recurrences_per_year: 2, start_date: '2026-05-01', end_date: '2026-11-30', first_generation_date: '2026-11-03' }))
    expect(runs.map(r => [r.generation_date, r.period_from, r.period_to])).toEqual([
      ['2026-11-03', '2026-05-01', '2026-10-31'], ['2026-12-03', '2026-11-01', '2026-11-30'],
    ])
  })
  it('full periods and billing in advance keep their on-cycle dates', () => {
    const full = previewSchedule(dates({ recurrences_per_year: 2, start_date: '2026-05-01', end_date: '2027-10-31', first_generation_date: '2026-11-03' }))
    expect(full.runs.map(r => r.generation_date)).toEqual(['2026-11-03', '2027-05-03', '2027-11-03'])
    const advance = previewSchedule(dates({ recurrences_per_year: 4, start_date: '2026-04-01', end_date: '2026-11-15', first_generation_date: '2026-03-25' }))
    expect(advance.runs[2]!.generation_date).toBe('2026-09-25')
  })
  it('the first run never moves', () => {
    const { runs } = previewSchedule(dates({ recurrences_per_year: 12, start_date: '2026-11-04', end_date: '2026-11-27', first_generation_date: '2026-12-05' }))
    expect(runs.map(r => r.generation_date)).toEqual(['2026-12-05'])
  })
  it('is empty until the dates are valid', () => {
    expect(previewSchedule(dates({ end_date: null })).runs).toEqual([])
    expect(previewSchedule(dates({ end_date: '2026-01-31' })).runs).toEqual([])
  })
})

describe('validateRecurring', () => {
  const header = (o = {}) => validateRecurring(Object.assign(toRecurringForm(template()), o)).header
  it('bounds the first generation date, inclusive', () => {
    expect(header({ first_generation_date: '2026-01-01' })).toEqual({})
    expect(header({ first_generation_date: '2027-03-31' })).toEqual({})
    expect(header({ first_generation_date: '2025-12-31' }).first_generation_date).toBe('Must be from 1 Jan 2026 to 31 Mar 2027')
    expect(header({ first_generation_date: '2027-04-01' }).first_generation_date).toBeDefined()
  })
  it('end must be after start', () => expect(header({ end_date: '2026-04-01' }).end_date).toBeDefined())
  it('lines need no category', () => {
    const f = toRecurringForm()
    f.lines[0]!.item = 'x'; f.lines[0]!.unit_price = '1'
    expect(validateRecurring(f).lines).toEqual([{}])
  })
})

describe('payloads and errors', () => {
  it('sends no UI-only fields', () => {
    expect(buildRecurring(toRecurringForm(template())).lines).toEqual([{ item: 'Lunch', description: '', hsn_sac_code: '', quantity: '1.000', unit_price: '100.00' }])
  })
  it('patches only what changed', () => {
    const t = template(), f = toRecurringForm(t)
    expect(buildRecurringPatch(f, t)).toEqual({})
    f.end_date = '2028-03-31'; f.facility = null
    expect(buildRecurringPatch(f, t)).toEqual({ end_date: '2028-03-31', facility: null })
  })
  it('is locked by drafts, even deleted ones', () => {
    expect(isTemplateLocked(template())).toBe(false)
    expect(isTemplateLocked(template({ generated_count: 1 }))).toBe(true)
    expect(isTemplateLocked(template({ next_sequence_index: 1 }))).toBe(true)
  })
  it('puts row errors on their row', () => {
    const e = toInvoiceError(apiError('VALIDATION_ERROR', 'x', { fields: { lines: ["{'quantity': [ErrorDetail(string='Too small', code='invalid')]}"], name: ['Bad'] } }))
    expect(recurringApiErrors(toRecurringForm(template()), e)).toEqual({ header: { name: 'Bad' }, lines: [{ quantity: 'Too small' }] })
  })
})
