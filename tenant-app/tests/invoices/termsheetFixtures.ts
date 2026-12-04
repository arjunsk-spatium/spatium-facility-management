import type { Termsheet } from '../../composables/invoiceTypes'

export const termsheet = (o: Partial<Termsheet> = {}): Termsheet => ({
  id: 't1', company: 'c1', company_name: 'Acme Pvt Ltd', facility: 'f1', facility_name: 'HQ Tower',
  facility_state: { id: 's1', name: 'Karnataka', state_code: '29' },
  agreement_reference: 'AGR-2026-014', agreement_date: '2026-03-15',
  rent_start_date: '2026-04-01', rent_end_date: '2029-03-31',
  bank_account: 'b1', bank_account_details: { id: 'b1', custom_title: '', bank_name: 'HDFC Bank', account_name: 'Nex', account_number_masked: 'XXXX5678', ifsc_code: 'HDFC0000123', branch: 'K' },
  security_deposit: '300000.00', four_wheeler_slots: 10, two_wheeler_slots: 0,
  status: 'draft', version: 1, previous_version: null, activated_at: null, is_locked: false, notes: '', extra_fields: {},
  charges: [
    { id: 'x', charge_type: 'rent', method: 'escalation', base_amount: '100000.00', escalation_percent: '5.000', escalation_period_months: 12, escalation_anchor_date: null, slabs: [] },
    { id: 'y', charge_type: 'parking_4w', method: 'slab', base_amount: null, escalation_percent: null, escalation_period_months: null, escalation_anchor_date: null, slabs: [
      { id: 'p', from_date: '2026-04-01', to_date: '2027-03-31', monthly_amount: '500.00' },
      { id: 'q', from_date: '2027-04-01', to_date: '2029-03-31', monthly_amount: '550.00' },
    ] },
  ],
  current_rates: [
    { charge_type: 'rent', method: 'escalation', base_amount: '100000.00', current_monthly_rate: '105000.00', periods_completed: 1, increase_since_start: '5000.00', next_change_date: '2028-04-01', next_rate: '110250.00', slots: null, current_monthly_total: '105000.00' },
    { charge_type: 'parking_4w', method: 'slab', base_amount: '500.00', current_monthly_rate: '550.00', periods_completed: 1, increase_since_start: '50.00', next_change_date: null, next_rate: null, slots: 10, current_monthly_total: '5500.00' },
  ],
  created_at: '', updated_at: '', ...o,
})
