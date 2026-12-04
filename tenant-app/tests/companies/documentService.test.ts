import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { useCompanyService } from '../../composables/companyService'

const api = vi.hoisted(() => vi.fn())
mockNuxtImport('useNuxtApp', () => () => ({ $api: api }))

beforeEach(() => api.mockReset())

describe('company document calls', () => {
  it('lists the company documents, leaving out those on a termsheet', async () => {
    api.mockResolvedValue({ data: { results: [{ id: 'a', termsheet: null }, { id: 'b', termsheet: 't1' }] } })
    expect(await useCompanyService().getCompanyDocuments('c1')).toEqual([{ id: 'a', termsheet: null }])
    expect(api).toHaveBeenCalledWith(expect.stringMatching(/\/api\/portal\/companies\/documents\/$/),
      { query: { company: 'c1', ordering: '-created_at', page: 1, page_size: 100 } })
  })

  it('uploads as a form without a termsheet', async () => {
    api.mockResolvedValue({ data: { id: 'd' } })
    const f = new File(['x'], 'pan.pdf')
    await useCompanyService().uploadCompanyDocument('c1', 'pan', f)
    const body = api.mock.calls[0]![1].body as FormData
    expect(api.mock.calls[0]![1].method).toBe('POST')
    expect([...body.keys()]).toEqual(['company', 'document_type', 'file'])
    expect(body.get('document_type')).toBe('pan')
    expect(body.get('file')).toBe(f)
  })

  it('deletes by id', async () => {
    api.mockResolvedValue({ success: true })
    await useCompanyService().deleteCompanyDocument('d1')
    expect(api).toHaveBeenCalledWith(expect.stringMatching(/documents\/d1\/$/), { method: 'DELETE' })
  })
})
