import type { UserRole } from '@/shared/context/useUserRole'

/** Unchanged key, so roles chosen before this release are kept. */
export const ROLE_STORAGE_KEY = 'tc.activeRole'

interface RoleStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

const roleLabels: Record<UserRole, string> = {
  donor: 'Donor',
  collector: 'Collector',
  spotter: 'Spotter',
}

export function readStoredRole(storage: RoleStorage | null | undefined): UserRole | null {
  try {
    const raw = storage?.getItem(ROLE_STORAGE_KEY)
    return raw === 'donor' || raw === 'collector' || raw === 'spotter' ? raw : null
  } catch {
    // Storage can be blocked (private browsing); fall back to the default role.
    return null
  }
}

export function storeRole(storage: RoleStorage | null | undefined, role: UserRole): void {
  try {
    storage?.setItem(ROLE_STORAGE_KEY, role)
  } catch {
    // Ignore quota / privacy errors.
  }
}

export function roleLabel(role: UserRole): string {
  return roleLabels[role]
}
