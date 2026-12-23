const load = () => import('./client')

export function preloadClient() {
  void load().catch(() => undefined)
}

export async function loadClient() {
  try {
    const { createClient } = await load()
    return createClient()
  } catch {
    return null
  }
}
