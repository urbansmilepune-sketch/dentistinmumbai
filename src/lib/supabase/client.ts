import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import { browserAdminView } from '@/lib/adminViewToken'

const WRITES = ['insert', 'update', 'upsert', 'delete'] as const

// When the owner admin is inside a dentist's clinic panel in View Only
// (src/lib/adminView.ts), table writes and file uploads from the browser are
// refused with a normal Supabase-style error instead of being sent. In Edit
// they go through and are recorded in the Clinic Access Log. For everyone
// else this is the plain browser client.
const guarded = new WeakSet<object>()
function guard(client: SupabaseClient): void {
  // @supabase/ssr hands back one shared browser client: wrap it only once.
  if (guarded.has(client)) return
  guarded.add(client)
  const from = client.from.bind(client)
  ;(client as { from: unknown }).from = (table: string) => {
    const builder = from(table) as unknown as Record<string, (...a: unknown[]) => unknown>
    for (const op of WRITES) {
      const orig = builder[op]?.bind(builder)
      if (!orig) continue
      builder[op] = (...args: unknown[]) => {
        const view = browserAdminView()
        if (view?.m === 'view') {
          if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('admin-view-blocked'))
          return blocked()
        }
        if (view?.m === 'edit') {
          try {
            void fetch('/api/admin-view/event', {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ kind: 'save', detail: `${op} ${table}` }), keepalive: true,
            })
          } catch {}
        }
        return orig(...args)
      }
    }
    return builder
  }
  const storageFrom = client.storage.from.bind(client.storage)
  ;(client.storage as { from: unknown }).from = (bucket: string) => {
    const b = storageFrom(bucket) as unknown as Record<string, (...a: unknown[]) => unknown>
    for (const op of ['upload', 'update', 'remove', 'move'] as const) {
      const orig = b[op]?.bind(b)
      if (!orig) continue
      b[op] = (...args: unknown[]) => browserAdminView()?.m === 'view' ? Promise.resolve(blockedResult()) : orig(...args)
    }
    return b
  }
}

function blockedResult() {
  return { data: null, error: { message: 'View Only: switch to Edit in the orange bar to save.', code: 'ADMIN_VIEW_ONLY', details: '', hint: '' }, count: null, status: 403, statusText: 'View Only' }
}

// A chainable stand-in for a query builder: .select().eq().single() etc. all
// return itself, and awaiting it gives the "View Only" error.
function blocked(): unknown {
  const result = blockedResult()
  const handler: ProxyHandler<object> = {
    get(_t, prop) {
      if (prop === 'then') return (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => Promise.resolve(result).then(res, rej)
      if (prop === 'catch' || prop === 'finally') return (fn: () => unknown) => Promise.resolve(result)[prop as 'finally'](fn as () => void)
      return () => proxy
    },
  }
  const proxy: object = new Proxy({}, handler)
  return proxy
}

export function createClient() {
  const client = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
  if (typeof window !== 'undefined' && browserAdminView()) guard(client as unknown as SupabaseClient)
  return client
}
