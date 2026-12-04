const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 })

/** Display only. Number() is fine here because we never do arithmetic with the result. */
export const formatMoney = (v: string | null | undefined) => (v == null || v === '' ? '—' : inr.format(Number(v)))

/** Estimate qty × unit price for live previews, exactly (ROUND_HALF_UP to 2 dp). Server stays the source of truth. */
export const estimateLineAmount = (qty: string, unitPrice: string): string | null => {
    const toScaled = (s: string, dp: number) => {
        if (!/^\d+(\.\d+)?$/.test(s?.trim() ?? '')) return null
        const [i, f = ''] = s.trim().split('.')
        return BigInt(i + (f + '0'.repeat(dp)).slice(0, dp))
    }
    const q = toScaled(qty, 3), p = toScaled(unitPrice, 2)
    if (q === null || p === null) return null
    const raw = q * p                         // scale 10^5
    const cents = (raw + 500n) / 1000n        // to 10^2, half-up (non-negative inputs)
    const s = cents.toString().padStart(3, '0')
    return `${s.slice(0, -2)}.${s.slice(-2)}`
}

/** The bank-accounts API returns the full number; never show it. */
export const maskAccountNumber = (v: string | null | undefined) => (v ? `XXXX${v.slice(-4)}` : '—')

/** "1234.5" -> 123450n. null when it is not a plain amount with at most 2 decimals. */
export const toPaise = (v: string | null | undefined): bigint | null => {
    const s = (v ?? '').trim()
    if (!/^\d{1,12}(\.\d{1,2})?$/.test(s)) return null
    const [i, f = ''] = s.split('.')
    return BigInt(i + f.padEnd(2, '0'))
}
