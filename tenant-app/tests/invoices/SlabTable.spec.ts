import { describe, it, expect } from 'vitest'
import { reactive } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import SlabTable from '../../components/invoices/termsheet/SlabTable.vue'

const slab = (from_date: string, to_date: string, monthly_amount = '500.00') => ({ from_date, to_date, monthly_amount })
const mountIt = (slabs: any[]) => mountSuspended(SlabTable, { props: { slabs: reactive(slabs), start: '2026-04-01', end: '2029-03-31' } })
const problem = async (slabs: any[]) => {
  const e = (await mountIt(slabs)).find('[data-testid="slab-error"]')
  return e.exists() ? e.text() : null
}
const A = slab('2026-04-01', '2027-03-31')
const B = slab('2027-04-01', '2029-03-31')

describe('SlabTable', () => {
  it('accepts contiguous slabs', async () => expect(await problem([{ ...A }, { ...B }])).toBeNull())
  it.each([
    ['gap', [A, { ...B, from_date: '2027-04-02' }], 'Row 2: Gap'],
    ['overlap', [A, { ...B, from_date: '2027-03-31' }], 'Row 2: Overlaps'],
    ['wrong start', [{ ...A, from_date: '2026-04-02' }, B], 'Row 1: The first slab must start on 01-04-2026'],
    ['wrong end', [A, { ...B, to_date: '2029-03-30' }], 'Row 2: The last slab must end on 31-03-2029'],
    ['reversed', [{ ...A, to_date: '2026-03-01' }, B], 'Row 1: The end date is before'],
    ['bad amount', [{ ...A, monthly_amount: '1.234' }, B], 'Row 1: Enter a monthly amount'],
  ])('flags %s', async (_n, slabs, text) => expect(await problem(slabs.map((s: any) => ({ ...s })))).toContain(text))

  it('adds the next row starting the day after the last', async () => {
    const slabs = reactive([{ ...A, to_date: '2028-02-28' }])
    const w = await mountSuspended(SlabTable, { props: { slabs, start: '2026-04-01', end: '2029-03-31' } })
    await w.find('[data-testid="add-slab"]').trigger('click')
    expect(slabs[1]).toEqual({ from_date: '2028-02-29', to_date: '2029-03-31', monthly_amount: '' })
  })
})
