/** Save a fetched file under a name. */
export const saveBlob = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob)
    const a = Object.assign(document.createElement('a'), { href: url, download: name })
    document.body.appendChild(a); a.click(); a.remove()
    URL.revokeObjectURL(url)
}

export const usePdfDownload = () => {
    const { $api } = useNuxtApp()
    const fetchPdf = (id: string, preview = false, download = false) =>
        $api<Blob>(`/api/portal/invoices/invoices/${id}/${preview ? 'preview-pdf' : 'pdf'}/`,
            // download=1 adds it to the invoice history
            { responseType: 'blob', query: download ? { download: 1 } : undefined })

    const openPdf = async (id: string, preview = false) => {
        // Open before the request: Safari blocks windows opened after an await
        const w = window.open('', '_blank')
        let url: string
        try {
            url = URL.createObjectURL(await fetchPdf(id, preview))
        } catch (err) {
            w?.close()
            throw err
        }
        if (w) w.location.href = url
        else window.open(url, '_blank')
        setTimeout(() => URL.revokeObjectURL(url), 60_000)
    }

    const downloadPdf = async (id: string, displayNumber: string) => {
        saveBlob(await fetchPdf(id, false, true), `${displayNumber.replace(/\//g, '-')}.pdf`)
    }
    return { openPdf, downloadPdf }
}
