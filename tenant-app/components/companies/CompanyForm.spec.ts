import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import CompanyForm from './CompanyForm.vue'

vi.mock('../../composables/useIndianStates', () => ({
  useIndianStates: () => ({ loadStates: async () => [{ id: 's1', name: 'Karnataka', state_code: '29' }] })
}))

const filled = {
  name: 'Acme', status: 'active' as const, contactName: 'Asha', email: 'a@acme.com', address: 'HQ', phone: '+919876543210'
}
const submit = async (initialValues: any) => {
  const wrapper = await mountSuspended(CompanyForm, { props: { initialValues } })
  await (wrapper.vm as any).handleSubmit()
  await flushPromises()
  return (wrapper.emitted('submit')![0] as any)[0].contacts
}

describe('CompanyForm', () => {
  it('submits the billing state, billing flag and contact id', async () => {
    expect(await submit({ ...filled, contactId: 'c1', billingState: 's1', isBillingContact: false })).toEqual([
      expect.objectContaining({ id: 'c1', billing_state: 's1', is_billing_contact: false })
    ])
  })

  it('defaults to the billing contact with no state and no id', async () => {
    const [contact] = await submit(filled)
    expect(contact).toMatchObject({ billing_state: null, is_billing_contact: true })
    expect(contact).not.toHaveProperty('id')
  })

  it('validates SPOC Phone attributes', async () => {
    const wrapper = await mountSuspended(CompanyForm)

    // Check if the input exists and has correct attributes
    const phoneInput = wrapper.find('input[placeholder="Enter phone number"]')
    expect(phoneInput.exists()).toBe(true)
    expect(phoneInput.attributes('maxlength')).toBe('20')
  })

  it('validates GSTIN attributes', async () => {
    const wrapper = await mountSuspended(CompanyForm)

    // Check if the input exists and has correct attributes
    const gstinInput = wrapper.find('input[placeholder="Enter GSTIN"]')
    expect(gstinInput.exists()).toBe(true)
    expect(gstinInput.attributes('maxlength')).toBe('15')
  })

  it('validates Company Name attributes', async () => {
      const wrapper = await mountSuspended(CompanyForm)
      const nameInput = wrapper.find('input[placeholder="Enter company name"]')
      expect(nameInput.exists()).toBe(true)
      expect(nameInput.attributes('maxlength')).toBe('100')
  })

  it('uppercases GSTIN input', async () => {
      const wrapper = await mountSuspended(CompanyForm)
      const gstinInput = wrapper.find('input[placeholder="Enter GSTIN"]')

      await gstinInput.setValue('lowercase')
      // Note: testing v-model updates with modifiers or custom logic might be tricky with stubs,
      // but let's check if the logic is triggered if we can.
      // Since a-input is likely a component, setValue might update the model.

      // In the component: @input="form.gstin = form.gstin.toUpperCase()"
      // We can try to trigger 'input' event.
      await gstinInput.trigger('input')

      // We need to access the component instance to check the form state
      // wrapper.vm.form.gstin should be 'LOWERCASE'

      // However, form is ref inside script setup, so it might not be directly exposed on vm.
      // But let's try.
      expect((wrapper.vm as any).formState.gstin).toBe('LOWERCASE')
  })
})
