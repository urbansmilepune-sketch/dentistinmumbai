// The signed-in session, kept in the phone's secure storage.
// GET/POST helpers in api.ts read it and refresh it when it runs out.
import { useSyncExternalStore } from 'react'
import * as SecureStore from 'expo-secure-store'
import AsyncStorage from '@react-native-async-storage/async-storage'

export interface Session { accessToken: string; refreshToken: string; expiresAt: number }

const KEY = 'dentistin.session'
let current: Session | null = null
let loaded = false
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(l => l())

export async function loadSession(): Promise<void> {
  try {
    const raw = await SecureStore.getItemAsync(KEY)
    current = raw ? (JSON.parse(raw) as Session) : null
  } catch {
    current = null
  }
  loaded = true
  emit()
}

export async function setSession(s: Session | null): Promise<void> {
  current = s
  emit()
  try {
    if (s) await SecureStore.setItemAsync(KEY, JSON.stringify(s))
    else await SecureStore.deleteItemAsync(KEY)
  } catch {}
}

export async function signOut(): Promise<void> {
  await setSession(null)
  // Cached screens belong to the old login.
  try { await AsyncStorage.clear() } catch {}
}

export function getSession(): Session | null { return current }

export function useAuth(): { loaded: boolean; signedIn: boolean } {
  const snap = useSyncExternalStore(
    cb => { listeners.add(cb); return () => listeners.delete(cb) },
    () => (loaded ? (current ? 'in' : 'out') : 'loading'),
  )
  return { loaded: snap !== 'loading', signedIn: snap === 'in' }
}
