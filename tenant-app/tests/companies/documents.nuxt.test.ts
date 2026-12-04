import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import { message } from 'ant-design-vue'
import CompanyDocumentsCard from '../../components/companies/CompanyDocumentsCard.vue'
import DocumentUploadModal from '../../components/DocumentUploadModal.vue'
import { useCompanyService } from '../../composables/companyService'

const m = vi.hoisted(() => ({ getCompanyDocuments: vi.fn(), uploadCompanyDocument: vi.fn(), deleteCompanyDocument: vi.fn() }))
vi.mock('../../composables/companyService', async (orig) => {
  const real = await orig<any>()
  return { ...real, useCompanyService: () => ({ ...real.useCompanyService(), ...m }) }
})

const doc = (o = {}) => ({ id: 'd1', company: 'c1', termsheet: null, document_type: 'pan', document_type_display: 'PAN',
  file: 'https://files.test/pan.pdf', original_filename: 'pan.pdf', file_size: 20480, created_at: '2026-11-20T10:00:00Z', ...o })
const file = (name: string, size = 1000) => { const f = new File(['x'], name); Object.defineProperty(f, 'size', { value: size }); return f }

const mount = async (permissions: string[] = ['companies-list:view', 'companies-list:update', 'companies-list:delete']) => {
  const w = await mountSuspended(CompanyDocumentsCard, {
    props: { companyId: 'c1' },
    global: { plugins: [createTestingPinia({ createSpy: vi.fn, stubActions: false, initialState: { auth: { permissions } } })] },
  })
  await flushPromises()
  return w
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(message, 'error').mockImplementation((() => {}) as any)
  vi.spyOn(message, 'success').mockImplementation((() => {}) as any)
  m.getCompanyDocuments.mockResolvedValue([doc()])
  m.uploadCompanyDocument.mockResolvedValue(doc({ id: 'd2' }))
  m.deleteCompanyDocument.mockResolvedValue(undefined)
})
afterEach(() => vi.restoreAllMocks())

describe('company documents card', () => {
  it('lists the documents and offers only the KYC types', async () => {
    const w = await mount()
    expect(m.getCompanyDocuments).toHaveBeenCalledWith('c1')
    expect(w.text()).toContain('PAN')
    expect(w.find('a[href="https://files.test/pan.pdf"]').text()).toBe('pan.pdf')
    expect((w.findComponent(DocumentUploadModal).vm as any).type).toBe('aadhar')
    const { KYC_DOCUMENT_TYPES } = await import('../../composables/companyService')
    expect(KYC_DOCUMENT_TYPES.map(t => t.value)).toEqual(['aadhar', 'pan', 'incorporation_certificate', 'gst_certificate', 'gstr_filing', 'udyam_certificate'])
  })

  it('choosing a file does not upload it; Upload sends it and reloads', async () => {
    const w = await mount()
    await w.find('[data-testid="upload-document"]').trigger('click')
    const modal = w.findComponent(DocumentUploadModal)
    expect(modal.props('open')).toBe(true)
    const vm = modal.vm as any
    vm.type = 'gst_certificate'
    const f = file('gst.pdf')
    expect(vm.pick(f)).toBe(false)
    expect(vm.selected).toBe(f)
    expect(m.uploadCompanyDocument).not.toHaveBeenCalled()
    await vm.submit()
    await flushPromises()
    expect(m.uploadCompanyDocument).toHaveBeenCalledWith('c1', 'gst_certificate', f)
    expect(m.getCompanyDocuments).toHaveBeenCalledTimes(2)
    expect(modal.props('open')).toBe(false)
  })

  it('does nothing on Upload without a file', async () => {
    const w = await mount()
    await (w.findComponent(DocumentUploadModal).vm as any).submit()
    expect(m.uploadCompanyDocument).not.toHaveBeenCalled()
  })

  it.each([['notes.txt', 1000], ['big.pdf', 11 * 1024 * 1024]])('rejects %s when chosen', async (name, size) => {
    const w = await mount()
    const vm = w.findComponent(DocumentUploadModal).vm as any
    vm.pick(file(name, size))
    expect(vm.selected).toBeNull()
    expect(vm.fileError).not.toBe('')
    expect(m.uploadCompanyDocument).not.toHaveBeenCalled()
  })

  it('keeps the dialog open and shows why the backend refused a file', async () => {
    m.uploadCompanyDocument.mockRejectedValue({ data: { message: 'file: Unsupported file format.',
      error: { type: 'VALIDATION', fields: { file: [{ code: 'INVALID', message: 'Unsupported file format.' }] } } } })
    const w = await mount()
    await w.find('[data-testid="upload-document"]').trigger('click')
    const modal = w.findComponent(DocumentUploadModal)
    const vm = modal.vm as any
    vm.pick(file('a.pdf'))
    await vm.submit()
    expect(vm.fileError).toBe('Unsupported file format.')
    expect(modal.props('open')).toBe(true)
  })

  it('deletes a document', async () => {
    const w = await mount()
    await (w.vm as any).remove('d1')
    expect(m.deleteCompanyDocument).toHaveBeenCalledWith('d1')
    expect((w.vm as any).documents).toEqual([])
  })

  it('is read-only without update and delete', async () => {
    const w = await mount(['companies-list:view'])
    expect(w.find('[data-testid="upload-document"]').exists()).toBe(false)
    expect(w.find('[data-testid="delete-document"]').exists()).toBe(false)
    expect(w.text()).toContain('pan.pdf')
  })

  it('shows a failed load with Retry', async () => {
    m.getCompanyDocuments.mockRejectedValueOnce({ data: { message: 'Offline' } })
    const w = await mount()
    expect(w.text()).toContain('Offline')
  })
})
