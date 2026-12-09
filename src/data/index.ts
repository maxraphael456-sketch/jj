import { CloudAdapter } from './cloudAdapter'
import type { DataAdapter } from './adapter'

/**
 * J&J talks to exactly one backend: Supabase. There is no local seed, no demo
 * workspace and no sample content anywhere in this build — every row you see in
 * the product was written by a real member.
 */
export const adapter: DataAdapter = new CloudAdapter()
export * from './adapter'
