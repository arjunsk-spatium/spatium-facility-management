import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { usePdfDownload } from '../../composables/usePdfDownload'

const mockFetch = vi.fn()

describe('usePdfDownload', () => {
  beforeEach(() => {
    mockFetch.mockReset().mockImplementation(async () => ({ ok: true, status: 200, blob: async () => new Blob(['x']) }))
    vi.stubGlobal('fetch', mockFetch)
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
  })
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('opens the preview PDF', async () => {
    const w = { location: { href: '' }, close: vi.fn() }
    const open = vi.spyOn(window, 'open').mockReturnValue(w as any)
    await usePdfDownload().openPdf('i', true)
    expect(mockFetch.mock.calls[0]![0]).toContain('/api/portal/invoices/invoices/i/preview-pdf/')
    expect(open).toHaveBeenCalledWith('', '_blank')
    expect(w.location.href).toBe('blob:x')
  })

  it('closes the blank tab when the PDF fails', async () => {
    const w = { location: { href: '' }, close: vi.fn() }
    vi.spyOn(window, 'open').mockReturnValue(w as any)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    mockFetch.mockResolvedValue({ ok: false, status: 500, json: async () => ({}) })
    await expect(usePdfDownload().openPdf('i')).rejects.toThrow()
    expect(w.close).toHaveBeenCalled()
  })

  it('downloads with a safe filename', async () => {
    let name = ''
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { name = this.download })
    await usePdfDownload().downloadPdf('i', 'NXS/26-27/00001')
    expect(mockFetch.mock.calls[0]![0]).toContain('/invoices/i/pdf/?download=1')
    expect(name).toBe('NXS-26-27-00001.pdf')
  })
})
