import { describe, it, expect } from 'vitest'
import { buildConsumption, buildGeneralPatch, generalApiErrors, hasErrors, toGeneralForm, validateGeneralForm, emptyLine } from '../../composables/useGeneralInvoiceForm'
import { toInvoiceError } from '../../composables/useInvoiceErrors'
import { invoice, line, apiError } from './fixtures'

describe('general invoice form', () => {
  it('builds string values', () => {
    const f = toGeneralForm(invoice({ bank_account: 'b1' }))
    expect(buildConsumption(f)).toEqual({
      company_id: 'c1', facility_id: 'f1', bank_account_id: 'b1', invoice_date: '2026-06-30', due_date: '2026-07-07',
      period_from: null, period_to: null, notes: '', place_of_supply_state: null,
      lines: [{ category_id: 'k1', hsn_sac_code: '996331', item: 'Lunch', description: 'June', quantity: '1250.000', unit_price: '9.50' }],
    })
  })

  it('patches only what changed and leaves lines out', () => {
    const inv = invoice({ lines: [line({ calc_meta: { hsn_from_tax_setting: true } })] })
    const f = toGeneralForm(inv)
    expect(buildGeneralPatch(f, inv)).toEqual({})
    f.invoice_date = '2026-07-01'
    expect(buildGeneralPatch(f, inv)).toEqual({ invoice_date: '2026-07-01' })
  })

  it('sends auto-filled codes back blank when lines do change', () => {
    const inv = invoice({ lines: [line({ calc_meta: { hsn_from_tax_setting: true } }), line({ line_no: 2, hsn_sac_code: '2202' })] })
    const f = toGeneralForm(inv)
    f.lines[0]!.quantity = '2'
    expect(buildGeneralPatch(f, inv).lines!.map(l => l.hsn_sac_code)).toEqual(['', '2202'])
  })

  it('place of supply is null unless overridden', () => {
    expect(toGeneralForm(invoice()).place_of_supply_state).toBeNull()
    const inv = invoice({ place_of_supply_overridden: true })
    const f = toGeneralForm(inv)
    f.place_of_supply_state = null
    expect(buildGeneralPatch(f, inv)).toEqual({ place_of_supply_state: null })
  })

  it.each([
    [{ quantity: '0' }, 'quantity'], [{ quantity: '1.2345' }, 'quantity'], [{ quantity: '0.000' }, 'quantity'],
    [{ unit_price: '-1' }, 'unit_price'], [{ unit_price: '1.234' }, 'unit_price'], [{ unit_price: '' }, 'unit_price'],
    [{ item: ' ' }, 'item'], [{ category: null }, 'category'],
  ])('rejects line %j', (bad, name) => {
    const f = toGeneralForm(invoice())
    Object.assign(f.lines[0]!, bad)
    expect(Object.keys(validateGeneralForm(f).lines[0]!)).toEqual([name])
  })

  it('accepts a zero price, and needs both period dates or neither', () => {
    const f = toGeneralForm(invoice())
    f.lines[0]!.unit_price = '0'
    expect(hasErrors(validateGeneralForm(f))).toBe(false)
    f.period_from = '2026-06-01'
    expect(validateGeneralForm(f).header.period).toBeTruthy()
  })

  it('an untouched due date does not block a later invoice date', () => {
    const inv = invoice()
    const f = toGeneralForm(inv)
    f.invoice_date = '2026-08-01'
    expect(validateGeneralForm(f, inv).header).toEqual({})
    f.due_date = '2026-07-08'
    expect(validateGeneralForm(f, inv).header.due_date).toBeTruthy()
  })

  it('maps TAX_SETTING_MISSING to the row with that category and code', () => {
    const f = toGeneralForm(invoice({ lines: [line(), line({ hsn_sac_code: '9999' })] }))
    f.lines.push({ ...emptyLine(), category: 'k1' })
    const errs = (code: string) => generalApiErrors(f, toInvoiceError(apiError('TAX_SETTING_MISSING', 'x', { details: { category_id: 'k1', hsn_sac_code: code } }))).lines.map(l => !!l.hsn_sac_code)
    expect(errs('9999')).toEqual([false, true, false])
    expect(errs('')).toEqual([false, false, true])
  })

  it("reads the API's stringified row errors", () => {
    const f = toGeneralForm(invoice({ lines: [line(), line()] }))
    const e = toInvoiceError(apiError('VALIDATION_ERROR', 'raw', { fields: {
      company_id: [{ code: 'X', message: 'Bad client' }],
      lines: [{ code: 'INVALID', message: '{}' }, { code: 'INVALID', message: `{'quantity': [ErrorDetail(string='Too big.', code='max')], 'category_id': [ErrorDetail(string="Can't use", code='invalid')]}` }],
    } }))
    expect(generalApiErrors(f, e)).toEqual({ header: { company: 'Bad client' }, lines: [{}, { quantity: 'Too big.', category: "Can't use" }] })
  })
})
