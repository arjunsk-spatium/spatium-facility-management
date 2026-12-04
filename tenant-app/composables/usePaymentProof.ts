/** Why a payment proof can't be uploaded ('' when it can). The backend checks the same rules. */
export const proofError = (file: File): string => {
    if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) return 'Use a PDF, JPG or PNG file'
    return file.size > 10 * 1024 * 1024 ? 'The file must be 10 MB or smaller' : ''
}
