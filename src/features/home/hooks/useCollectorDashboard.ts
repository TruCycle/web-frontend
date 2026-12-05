import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  createItemClaim,
  fetchBrowseItems,
  fetchCollectedItems,
} from '@/features/items/api/itemsApi'
import type { BrowseItem } from '@/features/items/types'
import { withLoadRetry } from '@/shared/lib/api/loadRetry'

interface CollectorDashboardFilters {
  readonly search: string
  readonly category: string
  readonly condition: string
  readonly location: string
}

export function useCollectorDashboard(enabled: boolean = true, postcode?: string) {
  const [filters, setFilters] = useState<CollectorDashboardFilters>({
    search: '',
    category: 'All Items',
    condition: 'All condition',
    location: '',
  })
  const [items, setItems] = useState<BrowseItem[]>([])
  const itemRequest = useRef<AbortController | null>(null)
  const statsRequest = useRef<AbortController | null>(null)
  const [allCategories, setAllCategories] = useState<string[]>(['All Items'])
  const [isLoadingItems, setIsLoadingItems] = useState(true)
  const [isLoadingStats, setIsLoadingStats] = useState(true)
  const [isClaimingItemId, setIsClaimingItemId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Completed exchanges as collector; null until loaded or when the request failed.
  const [completedExchanges, setCompletedExchanges] = useState<number | null>(null)

  const loadItems = useCallback(async () => {
    itemRequest.current?.abort()
    const request = new AbortController()
    itemRequest.current = request
    try {
      setIsLoadingItems(true)
      setError(null)
      const result = await fetchBrowseItems({
        category: filters.category,
        search: filters.search,
        postcode,
        signal: request.signal,
      })
      if (request.signal.aborted) return
      setItems(result)
      if (filters.category === 'All Items' && filters.search.trim().length === 0) {
        const computedCategories = new Set<string>(['All Items'])
        result.forEach((item) => {
          const category = item.category.trim()
          if (category.length > 0) {
            computedCategories.add(category)
          }
        })
        setAllCategories([...computedCategories])
      }
    } catch {
      if (request.signal.aborted) return
      setError('Unable to load available items right now.')
    } finally {
      if (itemRequest.current === request) {
        itemRequest.current = null
        if (!request.signal.aborted) setIsLoadingItems(false)
      }
    }
  }, [filters.category, filters.search, postcode])

  const loadStats = useCallback(async () => {
    statsRequest.current?.abort()
    const request = new AbortController()
    statsRequest.current = request
    try {
      setIsLoadingStats(true)
      setCompletedExchanges(null)
      // This endpoint is collector-scoped; /items/me/impact is donor-scoped.
      const completed = await withLoadRetry(
        () => fetchCollectedItems({ claimStatus: 'complete', page: 1, limit: 1, signal: request.signal }),
        { signal: request.signal },
      )
      if (request.signal.aborted) return
      setCompletedExchanges(completed.pagination.total)
    } catch {
      if (request.signal.aborted) return
      setError('Unable to load your impact metrics right now.')
    } finally {
      if (statsRequest.current === request) {
        statsRequest.current = null
        if (!request.signal.aborted) setIsLoadingStats(false)
      }
    }
  }, [])

  useEffect(() => {
    if (!enabled) {
      return
    }
    void loadItems()
    return () => { itemRequest.current?.abort() }
  }, [enabled, loadItems])

  useEffect(() => {
    if (!enabled) {
      return
    }
    void loadStats()
    return () => { statsRequest.current?.abort() }
  }, [enabled, loadStats])

  const categoriesFromItems = useMemo(() => {
    const computedCategories = new Set<string>(['All Items'])
    items.forEach((item) => {
      const category = item.category.trim()
      if (category.length > 0) {
        computedCategories.add(category)
      }
    })
    return [...computedCategories]
  }, [items])
  const categories = allCategories.length > 1 ? allCategories : categoriesFromItems

  const conditions = useMemo(() => {
    const computedConditions = new Set<string>(['All condition'])
    items.forEach((item) => {
      const condition = item.condition.trim()
      if (condition.length > 0) {
        computedConditions.add(condition)
      }
    })
    return [...computedConditions]
  }, [items])

  const filteredItems = useMemo(() => {
    const normalizedCondition = filters.condition.trim().toLowerCase()
    const normalizedLocation = filters.location.trim().toLowerCase()

    return items.filter((item) => {
      const conditionMatches =
        !normalizedCondition ||
        normalizedCondition === 'all condition' ||
        item.condition.toLowerCase() === normalizedCondition
      const locationMatches =
        !normalizedLocation ||
        item.locationLabel.toLowerCase().includes(normalizedLocation)

      return conditionMatches && locationMatches
    })
  }, [filters.condition, filters.location, items])

  const updateSearch = useCallback((nextSearch: string) => {
    setFilters((currentFilters) => ({ ...currentFilters, search: nextSearch }))
  }, [])

  const updateCategory = useCallback((nextCategory: string) => {
    const normalizedCategory = nextCategory.trim()
    setFilters((currentFilters) => ({
      ...currentFilters,
      category: normalizedCategory.length > 0 ? normalizedCategory : 'All Items',
    }))
  }, [])

  const updateCondition = useCallback((nextCondition: string) => {
    const normalizedCondition = nextCondition.trim()
    setFilters((currentFilters) => ({
      ...currentFilters,
      condition: normalizedCondition.length > 0 ? normalizedCondition : 'All condition',
    }))
  }, [])

  const updateLocation = useCallback((nextLocation: string) => {
    setFilters((currentFilters) => ({ ...currentFilters, location: nextLocation }))
  }, [])

  const clearFilters = useCallback(() => {
    setFilters({
      search: '',
      category: 'All Items',
      condition: 'All condition',
      location: '',
    })
  }, [])

  const claimItem = useCallback(async (itemId: string) => {
    try {
      setIsClaimingItemId(itemId)
      setError(null)
      await createItemClaim(itemId)
      setItems((currentItems) =>
        currentItems.map((item) =>
          item.id === itemId ? { ...item, claimStatus: 'pending_approval' } : item,
        ),
      )
    } catch {
      setError('Unable to create claim request right now.')
      throw new Error('Claim creation failed.')
    } finally {
      setIsClaimingItemId(null)
    }
  }, [])

  return {
    filters,
    items: filteredItems,
    categories,
    conditions,
    completedExchanges,
    isLoadingItems,
    isLoadingStats,
    isClaimingItemId,
    error,
    reloadItems: loadItems,
    reloadStats: loadStats,
    updateSearch,
    updateCategory,
    updateCondition,
    updateLocation,
    clearFilters,
    claimItem,
  }
}
