import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import HsnCodeSelect from '../../components/invoices/HsnCodeSelect.vue'
import { hsnFormCode, isValidOn, rangeCovers, rangesOverlap, templateTaxDate } from '../../composables/useHsnCodes'

const m = vi.hoisted(() => ({ listTaxSettings: vi.fn() }))
vi.mock('../../composables/invoiceService', async (orig) => ({ ...(await orig<any>()), useInvoiceService: () => m }))

const s = (hsn_sac_code: string, gst_rate: string, o = {}) => ({ id: hsn_sac_code, category: 'k1', hsn_sac_code, gst_rate, is_default: false, effective_from: '2026-04-01', effective_to: null, ...o })
const opts = (w: any) => w.findComponent({ name: 'ASelect' }).props('options')
const mount = async (props = {}) => {
  const w = await mountSuspended(HsnCodeSelect, { props: { category: 'k1', date: '2026-06-30', ...props } })
  await flushPromises()
  return w
}

describe('HSN helpers', () => {
  it('date ranges are inclusive', () => {
    const r = (effective_from: string, effective_to: string | null) => ({ effective_from, effective_to })
    expect(isValidOn(r('2026-04-01', '2026-04-30'), '2026-04-30')).toBe(true)
    expect(isValidOn(r('2026-04-01', '2026-04-30'), '2026-05-01')).toBe(false)
    expect(rangesOverlap(r('2026-04-01', '2026-04-30'), r('2026-04-30', null))).toBe(true)
    expect(rangesOverlap(r('2026-04-01', '2026-04-30'), r('2026-05-01', null))).toBe(false)
    expect(rangeCovers(r('2026-04-01', null), r('2026-04-01', null))).toBe(true)
    expect(rangeCovers(r('2026-04-01', '2027-03-31'), r('2026-04-01', null))).toBe(false)
  })

  it('auto-filled codes go back blank', () => {
    expect(hsnFormCode({ hsn_sac_code: '1905', calc_meta: { hsn_from_tax_setting: true } })).toBe('')
    expect(hsnFormCode({ hsn_sac_code: '2202', calc_meta: {} })).toBe('2202')
  })

  it('templates use the next date once drafts exist', () => {
    const t = { first_generation_date: '2026-04-01', next_generation_date: '2026-07-01', next_sequence_index: 0 }
    expect(templateTaxDate(t)).toBe('2026-04-01')
    expect(templateTaxDate({ ...t, next_sequence_index: 1 })).toBe('2026-07-01')
    expect(templateTaxDate({ ...t, next_sequence_index: 3, next_generation_date: null })).toBe('2026-04-01')
  })
})

describe('HsnCodeSelect', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    m.listTaxSettings.mockResolvedValue({ next: null, results: [s('1905', '5.00', { is_default: true }), s('2202', '18.00'), s('3000', '12.00', { effective_to: '2026-05-31' })] })
  })

  it('offers the default and the codes valid on the date; others are disabled', async () => {
    const w = await mount()
    expect(opts(w)).toEqual([
      { value: '', label: 'Use default (1905 – 5.00%)' },
      { value: '1905', label: '1905 – 5.00%' }, { value: '2202', label: '2202 – 18.00%' },
      { value: '3000', label: '3000 – 12.00% (1 Apr 2026 – 31 May 2026)', disabled: true },
    ])
    expect(w.find('[data-testid="hsn-hint"]').exists()).toBe(false)
    await w.setProps({ date: '2026-05-01' })
    expect(opts(w).filter((o: any) => !o.disabled)).toHaveLength(4)
  })

  it('explains why nothing can be selected', async () => {
    const hint = (w: any) => w.find('[data-testid="hsn-hint"]').text()
    const w = await mount({ date: '2025-11-05' })
    expect(hint(w)).toContain('No HSN/SAC code is valid on 5 Nov 2025.')
    expect(opts(w).slice(1).every((o: any) => o.disabled)).toBe(true)
    expect(opts(w)[1].label).toBe('1905 – 5.00% (from 1 Apr 2026)')
    m.listTaxSettings.mockResolvedValue({ next: null, results: [s('2202', '18.00')] })
    expect(hint(await mount())).toContain('No default code on 30 Jun 2026')
    m.listTaxSettings.mockResolvedValue({ next: null, results: [] })
    expect(hint(await mount())).toContain('no tax settings')
  })

  it('reads every page', async () => {
    m.listTaxSettings.mockReset()
      .mockResolvedValueOnce({ next: 'x', results: [s('1111', '5.00')] })
      .mockResolvedValueOnce({ next: null, results: [s('2222', '18.00')] })
    expect(opts(await mount()).map((o: any) => o.value)).toEqual(['', '1111', '2222'])
    expect(m.listTaxSettings.mock.calls.map(c => c[0].page)).toEqual([1, 2])
  })

  it('says when there is no default and flags a code with no setting', async () => {
    m.listTaxSettings.mockResolvedValue({ next: null, results: [s('2202', '18.00')] })
    const w = await mount({ modelValue: '9999' })
    expect(opts(w)[0].label).toBe('Use default (none set)')
    expect(opts(w)).toContainEqual({ value: '9999', label: '9999 – no tax setting' })
    expect(w.findComponent({ name: 'ASelect' }).props('status')).toBe('error')
  })

  it('resets the code when the category changes, not on first load', async () => {
    const w = await mount({ modelValue: '2202' })
    expect(w.emitted('update:modelValue')).toBeUndefined()
    await w.setProps({ category: 'k2' })
    expect(w.emitted('update:modelValue')).toEqual([['']])
  })

  it('does not call a code missing when loading failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    m.listTaxSettings.mockRejectedValue(new Error('x'))
    const w = await mount({ modelValue: '2202' })
    expect(opts(w)).toEqual([{ value: '', label: 'Use default' }, { value: '2202', label: '2202' }])
  })
})
