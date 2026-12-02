import type { UserRole } from '@/shared/context/useUserRole'

/** Key used before roles were kept per account; read once and moved to the first account that signs in. */
export const ROLE_STORAGE_KEY = 'tc.activeRole'

interface RoleStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

const roleLabels: Record<UserRole, string> = {
  donor: 'Donor',
  collector: 'Collector',
  spotter: 'Spotter',
}

function asRole(value: string | null | undefined): UserRole | null {
  return value === 'donor' || value === 'collector' || value === 'spotter' ? value : null
}

export function roleStorageKey(userId: string): string {
  return `${ROLE_STORAGE_KEY}:${userId}`
}

/** The role this account last chose in this browser. */
export function readStoredRole(storage: RoleStorage | null | undefined, userId: string): UserRole | null {
  try {
    if (!storage) return null
    const own = asRole(storage.getItem(roleStorageKey(userId)))
    if (own) return own
    // Migrate the old shared key to this account only, so a second account does not inherit it.
    const legacy = asRole(storage.getItem(ROLE_STORAGE_KEY))
    storage.removeItem(ROLE_STORAGE_KEY)
    if (legacy) storage.setItem(roleStorageKey(userId), legacy)
    return legacy
  } catch {
    // Storage can be blocked (private browsing); fall back to the default role.
    return null
  }
}

export function storeRole(storage: RoleStorage | null | undefined, userId: string, role: UserRole): void {
  try {
    storage?.setItem(roleStorageKey(userId), role)
  } catch {
    // Ignore quota / privacy errors.
  }
}

export function roleLabel(role: UserRole): string {
  return roleLabels[role]
}
