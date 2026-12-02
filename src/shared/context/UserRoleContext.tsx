import { useEffect, useState, type ReactNode } from 'react'
import { type UserRole, UserRoleContext } from './useUserRole'
import { readStoredRole, storeRole } from '@/shared/lib/role/roleStorage'

const ROLE_CYCLE: readonly UserRole[] = ['spotter', 'collector', 'donor']

function browserStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

// The chosen role is kept in this browser across sign-out and restored on the next sign-in.
export function UserRoleProvider({ children }: { children: ReactNode }) {
  const [role, setRoleState] = useState<UserRole>(() => readStoredRole(browserStorage()) ?? 'collector')

  useEffect(() => {
    storeRole(browserStorage(), role)
  }, [role])

  const setRole = (newRole: UserRole) => {
    setRoleState(newRole)
  }

  const toggleRole = () => {
    setRoleState((prev) => {
      const index = ROLE_CYCLE.indexOf(prev)
      return ROLE_CYCLE[(index + 1) % ROLE_CYCLE.length]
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
