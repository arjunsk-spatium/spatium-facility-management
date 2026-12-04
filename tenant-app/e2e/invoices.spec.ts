import { test, expect, type Page } from '@playwright/test'
import { mockInvoiceApi, NUMBER } from './support/invoiceApi'

// The tenant comes from the subdomain; every API call is mocked (see support/invoiceApi.ts)
test.use({ baseURL: 'http://acme.localhost:4000' })
// Only Chromium resolves *.localhost reliably
test.skip(({ browserName }) => browserName !== 'chromium', 'Chromium only')

const item = (page: Page, label: string) =>
  page.locator('.ant-form-item').filter({ has: page.locator('label', { hasText: new RegExp(`^${label}`) }) }).first()
const choose = async (page: Page, select: ReturnType<Page['locator']>, option: string) => {
  await select.locator('.ant-select-selector').click()
  await page.locator('.ant-select-dropdown:visible .ant-select-item-option', { hasText: option }).click()
}
const setDate = async (page: Page, label: string, value: string) => {
  const input = item(page, label).locator('input')
  await input.click()
  await input.fill(value)
  await input.press('Enter')
}

test('termsheet → activate → rent invoice → submit → PDF → cancel', async ({ page }) => {
  const api = await mockInvoiceApi(page)

  // termsheet
  await page.goto('/invoices/termsheets/new')
  await choose(page, item(page, 'Client'), 'Acme Pvt Ltd')
  await choose(page, item(page, 'Facility'), 'HQ Tower')
  await setDate(page, 'Rent start date', '01-04-2026')
  await setDate(page, 'Rent end date', '31-03-2029')
  await item(page, 'Base amount').locator('input').fill('100000')
  await item(page, 'Escalation').locator('input').fill('5')
  await item(page, 'Every').locator('input').fill('12')
  await page.getByTestId('create').click()
  await expect(page).toHaveURL(/\/invoices\/termsheets\/t1$/)
  await page.getByTestId('activate').click()
  await page.locator('.ant-popover:visible').getByRole('button', { name: 'Activate' }).click()
  await expect(page.getByText('Raise rent invoice')).toBeVisible()

  // rent invoice
  await page.getByText('Raise rent invoice').click()
  await expect(page).toHaveURL(/\/invoices\/rent\/new/)
  const period = item(page, 'Billing period').locator('input')
  await period.first().click()
  await period.first().fill('2026-06-01')
  await period.first().press('Enter')
  await period.last().fill('2026-06-30')
  await period.last().press('Enter')
  await page.getByTestId('preview').click()
  await expect(page.getByTestId('invoice-totals')).toContainText('₹1,18,000.00')
  await page.getByTestId('create').click()
  await expect(page).toHaveURL(/\/invoices\/i1$/)

  // submit
  await page.getByTestId('submit').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Submit' }).click()
  await expect(page.getByRole('heading', { name: NUMBER })).toBeVisible()
  await expect(page.getByTestId('edit')).toHaveCount(0)

  // PDF
  const download = page.waitForEvent('download')
  await page.getByTestId('download-pdf').click()
  expect((await download).suggestedFilename()).toBe('NXS-26-27-00001.pdf')
  const popup = page.waitForEvent('popup')
  await page.getByTestId('view-pdf').click()
  await popup

  // cancel
  await page.getByTestId('cancel').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByTestId('cancel-reason').fill('bad')
  await dialog.getByRole('button', { name: 'Cancel invoice' }).click()
  await expect(dialog).toContainText('at least 5 characters')
  await dialog.getByTestId('cancel-reason').fill('Wrong period')
  await dialog.getByRole('button', { name: 'Cancel invoice' }).click()
  await expect(page.getByTestId('cancelled-banner')).toContainText('Wrong period')

  // the termsheet is now locked
  await page.goto('/invoices/termsheets/t1')
  await expect(page.getByTestId('lock-alert')).toBeVisible()

  const sent = (path: RegExp) => api.calls.filter(c => c.method === 'POST' && path.test(c.path))
  expect(sent(/termsheets\/$/)[0]!.body).toMatchObject({ company: 'c1', facility: 'f1', rent_start_date: '2026-04-01', rent_end_date: '2029-03-31' })
  expect(sent(/rent-invoices\/$/)[0]!.body).toMatchObject({ termsheet_id: 't1', period_from: '2026-06-01', period_to: '2026-06-30', include_rent: true })
  expect(sent(/submit\/$/)).toHaveLength(1)
  expect(sent(/cancel\/$/).map(c => c.body)).toEqual([{ reason: 'Wrong period' }])
})

const PAGES = [
  '/invoices', '/invoices/i1', '/invoices/rent/new?termsheet=t1', '/invoices/consumption/new', '/invoices/recurring',
  '/invoices/recurring/new', '/invoices/recurring/t1', '/invoices/termsheets', '/invoices/termsheets/new',
  '/invoices/termsheets/t1', '/invoices/tax-settings', '/configure?tab=invoicing',
]
for (const path of PAGES) {
  test(`fits a phone: ${path}`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    await page.setViewportSize({ width: 375, height: 812 })
    const { unknown } = await mockInvoiceApi(page, { seed: true })
    await page.goto(path)
    await expect(page.locator('h1, h2').first()).toBeVisible()
    await page.waitForLoadState('networkidle')
    // Wide tables scroll inside themselves; the page must not
    const wide = await page.evaluate(() => {
      const scrolls = (e: Element | null): boolean => !!e && e !== document.body && (/(auto|scroll|hidden)/.test(getComputedStyle(e).overflowX) && e.tagName !== 'MAIN' || scrolls(e.parentElement))
      return [...document.querySelectorAll('main *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1 && !scrolls(e.parentElement) && !scrolls(e))
        .map(e => `${e.tagName}.${e.className}`).slice(0, 5)
    })
    expect(wide).toEqual([])
    expect(errors).toEqual([])
    if (process.env.E2E_SHOTS) {
      const name = path.replace(/\W+/g, '_')
      await page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}_phone.png` })
      if (unknown.length) console.log(path, unknown)
    }
  })
}

test('dark mode: disabled and invalid fields are recognisable', async ({ page }) => {
  await mockInvoiceApi(page, { seed: true, dark: true })
  await page.goto('/invoices/recurring/new')
  const style = (label: string, prop: string, css = '.ant-select-selector') =>
    item(page, label).locator(css).evaluate((e, p) => getComputedStyle(e).getPropertyValue(p), prop)
  // Facility is disabled until a client is chosen
  expect(await style('Facility', 'background-color')).not.toBe(await style('Client', 'background-color'))
  await page.getByTestId('save-template').click()
  await expect(item(page, 'Client')).toContainText('Select a client')
  const red = 'rgb(220, 68, 70)'
  await expect.poll(() => style('Client', 'border-top-color')).toBe(red)
  await expect.poll(() => style('Name', 'border-top-color', 'input')).toBe(red)
})

test('cards, alerts and steps do not touch', async ({ page }) => {
  await mockInvoiceApi(page, { seed: true })
  for (const path of ['/invoices/i1', '/invoices/recurring/t1', '/invoices/rent/new?termsheet=t1']) {
    await page.goto(path)
    await expect(page.locator('main .ant-card').first()).toBeVisible()
    const gaps = await page.evaluate(() => {
      const els = [...document.querySelectorAll('main .ant-card, main .ant-alert, main .ant-steps')].filter(e => !e.parentElement!.closest('.ant-card'))
      // The approval card sits beside the others, not below them
      const stacked = els.filter(e => !e.closest('[data-testid="review-card"]'))
      return stacked.slice(1).map((e, i) => e.getBoundingClientRect().top - stacked[i]!.getBoundingClientRect().bottom)
    })
    expect(gaps.length, path).toBeGreaterThan(0)
    expect(Math.min(...gaps), path).toBeGreaterThanOrEqual(16)
  }
})

test('a view-only invoice user sees no actions and cannot open other pages', async ({ page }) => {
  await mockInvoiceApi(page, { seed: true, permissions: ['invoices-list:view'] })
  await page.goto('/invoices/i1')
  await expect(page.getByTestId('preview-pdf')).toBeVisible()
  for (const id of ['edit', 'regenerate', 'delete', 'submit']) await expect(page.getByTestId(id)).toHaveCount(0)

  await page.locator('.ant-menu-submenu-title', { hasText: 'Invoices' }).click()
  await expect(page.locator('.ant-menu-sub .ant-menu-item')).toHaveText(['All Invoices'])
  // An old type link still opens the list on that type
  await page.goto('/invoices?source_type=rent')
  await expect(page.locator('[data-testid="type-switch"] .ant-segmented-item-selected')).toHaveText('Rent')
  await expect(page.locator('.ant-menu-item-selected')).toHaveText('All Invoices')
  await expect(page.getByTestId('new-invoice')).toHaveCount(0)

  for (const path of ['/invoices/rent/new', '/invoices/termsheets', '/invoices/tax-settings', '/invoices/recurring/t1']) {
    await page.goto(path)
    await expect(page).not.toHaveURL(new RegExp(`${path}$`))
  }
})
