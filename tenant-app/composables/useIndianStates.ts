import { useLocationService, type State } from './locationService'

// Shared across every StateSelect so the list is fetched once per session.
let cached: Promise<State[]> | null = null

export const useIndianStates = () => {
    const { getCountries, getStatesByCountry } = useLocationService()

    const loadStates = (): Promise<State[]> => {
        if (!cached) {
            cached = (async () => {
                const india = (await getCountries()).find(c => c.iso2?.toUpperCase() === 'IN')
                if (!india) throw new Error('India is not in the country list')
                return getStatesByCountry(india.id)
            })()
            cached.catch(() => { cached = null })
        }
        return cached
    }

    return { loadStates }
}
