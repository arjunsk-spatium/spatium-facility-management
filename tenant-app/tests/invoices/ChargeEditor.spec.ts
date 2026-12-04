import { describe, it, expect } from 'vitest'
import { reactive, nextTick } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ChargeEditor from '../../components/invoices/termsheet/ChargeEditor.vue'
import TermsFields from '../../components/invoices/termsheet/TermsFields.vue'
import { emptyCharge, toTermsheetForm } from '../../composables/useTermsheetForm'

describe('ChargeEditor', () => {
  it('switches between escalation and slab fields', async () => {
    const charge = reactive(emptyCharge())
    const w = await mountSuspended(ChargeEditor, { props: { type: 'parking_2w', charge, start: null, end: null } })
    expect(w.text()).toContain('per slot per month')
    charge.method = 'slab'
    await nextTick()
    expect(w.text()).toContain('Add row')
    expect(w.text()).not.toContain('per slot per month')
  })

  it('parking panels follow the slot counts', async () => {
    const form = reactive(toTermsheetForm())
    const w = await mountSuspended(TermsFields, { props: { form, errors: {} } })
    const charges = () => w.find('[data-testid="charges"]').text()
    expect(charges()).toContain('Rent')
    expect(charges()).not.toContain('Parking')
    form.four_wheeler_slots = 3
    await nextTick()
    expect(charges()).toContain('Parking – 4W')
    expect(charges()).not.toContain('Parking – 2W')
  })
})
