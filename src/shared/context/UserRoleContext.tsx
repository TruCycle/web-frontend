import { useEffect, useState, type ReactNode } from 'react'
import { type UserRole, UserRoleContext } from './useUserRole'
import { readStoredRole, storeRole } from '@/shared/lib/role/roleStorage'
import { useAuthSession } from './useAuthSession'

const ROLE_CYCLE: readonly UserRole[] = ['spotter', 'collector', 'donor']

function browserStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

// Each account's chosen role is kept in this browser across sign-out and restored on
// its next sign-in. Another account signing in starts from the default role.
export function UserRoleProvider({ children }: { children: ReactNode }) {
  const { user } = useAuthSession()
  const userId = user?.id ?? null
  const [state, setState] = useState<{ readonly userId: string | null; readonly role: UserRole }>({ userId: null, role: 'collector' })
  // While signed out the last role stays on screen; a different account loads its own.
  if (userId !== null && userId !== state.userId) {
    setState({ userId, role: readStoredRole(browserStorage(), userId) ?? 'collector' })
  }
  const role = state.role

  useEffect(() => {
    if (state.userId) storeRole(browserStorage(), state.userId, state.role)
  }, [state])

  const setRole = (newRole: UserRole) => {
    setState((current) => ({ ...current, role: newRole }))
  }

  const toggleRole = () => {
    setState((current) => {
      const index = ROLE_CYCLE.indexOf(current.role)
      return { ...current, role: ROLE_CYCLE[(index + 1) % ROLE_CYCLE.length] }
    })
  }

  const isDonorMode = role === 'donor'
  const isSpotterMode = role === 'spotter'
  const isCollectorMode = role === 'collector'

  return (
    <UserRoleContext.Provider
      value={{ role, isDonorMode, isSpotterMode, isCollectorMode, setRole, toggleRole }}
    >
      {children}
    </UserRoleContext.Provider>
  )
}
