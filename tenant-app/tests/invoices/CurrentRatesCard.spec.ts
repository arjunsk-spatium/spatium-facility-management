import { describe, it, expect } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import CurrentRatesCard from '../../components/invoices/termsheet/CurrentRatesCard.vue'
import { termsheet } from './termsheetFixtures'

describe('CurrentRatesCard', () => {
  it('renders rent with its increase and next rate, and parking per slot', async () => {
    const text = (await mountSuspended(CurrentRatesCard, { props: { rates: termsheet().current_rates } })).text().replace(/\s+/g, ' ')
    expect(text).toContain('Current rent ₹1,05,000.00')
    expect(text).toContain('(+₹5,000.00 after 1 escalation)')
    expect(text).toContain('Next: ₹1,10,250.00 from 1 Apr 2028')
    expect(text).toContain('Parking – 4W: ₹550.00/slot × 10 = ₹5,500.00/month')
  })
  it('handles no rates', async () => {
    expect((await mountSuspended(CurrentRatesCard, { props: { rates: [] } })).text()).toBe('No rates yet')
  })
})
