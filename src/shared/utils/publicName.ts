/** The one public label for a member with no first name on record. */
export const COMMUNITY_MEMBER_LABEL = 'Community member'

/**
 * The name other members may see: the first name only, never the last name or email.
 * The backend already sends a public `name`; this covers records that only carry name fields.
 */
export function publicFirstName(person: Record<string, unknown> | null | undefined): string {
  for (const raw of [person?.firstName, person?.first_name]) {
    const firstName = typeof raw === 'string' ? raw.trim() : ''
    if (firstName) return firstName
  }
  return COMMUNITY_MEMBER_LABEL
}
