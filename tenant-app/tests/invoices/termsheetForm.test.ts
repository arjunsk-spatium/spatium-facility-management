import { describe, it, expect } from 'vitest'
import { buildCharges, buildTermsheet, buildUnlockedFields, chargesForNewVersion, emptyCharge, termsheetFieldErrors, toTermsheetForm, validateTermsheet } from '../../composables/useTermsheetForm'
import { termsheet } from './termsheetFixtures'

describe('useTermsheetForm', () => {
  it('round-trips a termsheet without ids, keeping money as strings', () => {
    const body = buildTermsheet(toTermsheetForm(termsheet()))
    expect(body.security_deposit).toBe('300000.00')
    expect(body.charges).toEqual([
      { charge_type: 'rent', method: 'escalation', base_amount: '100000.00', escalation_percent: '5.000', escalation_period_months: 12, escalation_anchor_date: null, slabs: [] },
      { charge_type: 'parking_4w', method: 'slab', slabs: [
        { from_date: '2026-04-01', to_date: '2027-03-31', monthly_amount: '500.00' },
        { from_date: '2027-04-01', to_date: '2029-03-31', monthly_amount: '550.00' },
      ] },
    ])
    expect(body).not.toHaveProperty('company')
  })

  it('drops parking when its slots go to 0', () => {
    const f = toTermsheetForm(termsheet())
    f.four_wheeler_slots = 0
    expect(buildCharges(f).map(c => c.charge_type)).toEqual(['rent'])
  })

  it('a draft may leave charges blank, but not half filled', () => {
    const f = toTermsheetForm(termsheet({ charges: [] }))
    expect(validateTermsheet(f)).toEqual({})
    expect(buildCharges(f)).toEqual([])
    f.charges.rent = { ...emptyCharge(), base_amount: '1000' }
    expect(validateTermsheet(f)).toHaveProperty('rent')
  })

  it('validates the header', () => {
    expect(Object.keys(validateTermsheet(toTermsheetForm())).sort()).toEqual(['company', 'facility', 'rent_start_date'])
    const f = toTermsheetForm(termsheet())
    Object.assign(f, { rent_end_date: '2026-04-01', security_deposit: 'abc' })
    expect(validateTermsheet(f)).toMatchObject({ rent_end_date: expect.any(String), security_deposit: expect.any(String) })
  })

  it('locked saves send no commercial fields', () => {
    expect(Object.keys(buildUnlockedFields(toTermsheetForm(termsheet()))).sort())
      .toEqual(['agreement_date', 'agreement_reference', 'bank_account', 'notes', 'security_deposit'])
  })

  it('new version keeps the escalation anchor and trims slabs', () => {
    const c = chargesForNewVersion(termsheet(), '2027-06-15', '2028-12-31')
    expect(c.rent.escalation_anchor_date).toBe('2026-04-01')
    expect(c.parking_4w.slabs).toEqual([{ from_date: '2027-06-15', to_date: '2028-12-31', monthly_amount: '550.00' }])
  })

  it('maps backend errors to fields', () => {
    const base = { status: 400, code: 'X', message: 'Bad', fields: {}, details: {} }
    expect(termsheetFieldErrors({ ...base, details: { charge_type: 'rent' } })).toEqual({ rent: 'Bad' })
    expect(termsheetFieldErrors({ ...base, details: { fields: ['four_wheeler_slots'] } })).toEqual({ four_wheeler_slots: 'Bad' })
  })
})
