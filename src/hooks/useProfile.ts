import { useCallback, useEffect, useState } from 'react'
import { subscribeDoc } from "../desktop/documents"
import { preloadProfileAvatar } from '../lib/profileAvatarPreload'
import { DEFAULT_PROFILE, normalizeProfilePatch, updateProfile as persistProfile, type Profile } from '../lib/profile'
import { catchWrite } from '../lib/reportError'
import { readSensitiveCache, removeSensitiveCache, writeSensitiveCache } from '../lib/authPersistence'
import { useAuth } from './useAuth'
import { isReadonlyDemo } from '../lib/demoSession'

const LS_KEY = 'x-perience:profile-cache'
const ANONYMOUS_KEY = '__anonymous__'

export type ProfileUpdater = (patch: Partial<Profile>) => Promise<boolean>

export interface ProfileQuery {
  profile: Profile
  updateProfile: ProfileUpdater
  loading: boolean
}

function readCache(): { uid: string; profile: Profile } | null {
  try {
    const raw = readSensitiveCache(LS_KEY)
    return raw ? (JSON.parse(raw) as { uid: string; profile: Profile }) : null
  } catch {
    return null
  }
}

function writeCache(uid: string, profile: Profile): void {
  writeSensitiveCache(LS_KEY, JSON.stringify({ uid, profile }))
}

function clearCache(): void {
  removeSensitiveCache(LS_KEY)
}

let profileCache = readCache()

type ProfileState = {
  key: string
  profile: Profile
  ready: boolean
}

function profileSnapshot(value: Partial<Profile> | null | undefined): Profile {
  return { ...DEFAULT_PROFILE, ...normalizeProfilePatch(value ?? {}) }
}

export function useProfileQuery(): ProfileQuery {
  const { user, loading: authLoading } = useAuth()
  const queryKey = user?.uid ?? ANONYMOUS_KEY
  const cachedAtRender = user && profileCache?.uid === user.uid
    ? profileSnapshot(profileCache.profile)
    : null
  const [state, setState] = useState<ProfileState>(() => ({
    key: queryKey,
    profile: cachedAtRender ?? DEFAULT_PROFILE,
    ready: Boolean(cachedAtRender || (!authLoading && !user)),
  }))
  const currentState = state.key === queryKey
    ? state
    : {
        key: queryKey,
        profile: cachedAtRender ?? DEFAULT_PROFILE,
        ready: Boolean(cachedAtRender || (!authLoading && !user)),
      }
  const profile = currentState.profile

  useEffect(() => {
    void preloadProfileAvatar(profile.avatarPhoto, 'high')
  }, [profile.avatarPhoto])

  useEffect(() => {
    if (authLoading) return
    if (isReadonlyDemo()) return

    if (!user) {
      profileCache = null
      clearCache()
      return
    }

    const cachedProfile = profileCache?.uid === user.uid
      ? profileSnapshot(profileCache.profile)
      : null

    let ignoredInitialEmptySnapshot = false
    return subscribeDoc<Profile>(
      'settings',
      'profile',
      (data) => {
        if (data == null && cachedProfile && !ignoredInitialEmptySnapshot) {
          ignoredInitialEmptySnapshot = true
          return
        }

        const next = profileSnapshot(data)
        profileCache = { uid: user.uid, profile: next }
        writeCache(user.uid, next)
        setState({ key: user.uid, profile: next, ready: true })
      },
      () => {
        setState((previous) => ({
          key: user.uid,
          profile: previous.key === user.uid ? previous.profile : cachedProfile ?? DEFAULT_PROFILE,
          ready: true,
        }))
      },
    )
  }, [user, authLoading])

  const applyPatch = useCallback<ProfileUpdater>(async (patch) => {
    if (isReadonlyDemo()) return false
    const sanitizedPatch = normalizeProfilePatch(patch)
    let rollbackProfile = profile
    setState((previous) => {
      const previousProfile = previous.key === queryKey ? previous.profile : profile
      rollbackProfile = previousProfile
      const next = { ...previousProfile, ...sanitizedPatch }
      if (user) {
        profileCache = { uid: user.uid, profile: next }
        writeCache(user.uid, next)
      }
      return { key: queryKey, profile: next, ready: true }
    })

    try {
      await persistProfile(sanitizedPatch)
      return true
    } catch (error) {
      catchWrite('profile.update')(error)
      setState((current) => {
        if (current.key !== queryKey) return current

        const next = { ...current.profile }
        let changed = false
        for (const key of Object.keys(sanitizedPatch) as Array<keyof Profile>) {
          if (Object.is(current.profile[key], sanitizedPatch[key])) {
            Object.assign(next, { [key]: rollbackProfile[key] })
            changed = true
          }
        }
        if (!changed) return current
        if (user) {
          profileCache = { uid: user.uid, profile: next }
          writeCache(user.uid, next)
        }
        return { ...current, profile: next }
      })
      return false
    }
  }, [profile, queryKey, user])

  return {
    profile,
    updateProfile: applyPatch,
    loading: authLoading || !currentState.ready,
  }
}

export function useProfile(): [Profile, ProfileUpdater] {
  const { profile, updateProfile: applyPatch } = useProfileQuery()
  return [profile, applyPatch]
}
