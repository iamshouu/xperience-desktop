const user = {
  uid: 'local-workspace', email: null as string | null, displayName: null as string | null,
  photoURL: null as string | null, emailVerified: true, createdAt: null as string | null,
}

export type AppUser = typeof user
export const getCurrentUser = () => user
export const getAuthSnapshot = () => ({ user, resolved: true })
export function watchAuth(listener: (user: AppUser) => void) {
  listener(user)
  return () => {}
}

export async function signOut() { /* The desktop workspace belongs to the Windows profile. */ }
