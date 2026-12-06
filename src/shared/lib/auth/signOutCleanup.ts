// Features register per-tab state to clear when the user signs out, without
// the auth context knowing about them. Nothing is registered by default.
const tasks = new Set<() => void>()

export function onSignOut(task: () => void): () => void {
  tasks.add(task)
  return () => { tasks.delete(task) }
}

export function runSignOutCleanup(): void {
  tasks.forEach((task) => {
    try { task() } catch { /* One failing task must not block sign-out. */ }
  })
}
