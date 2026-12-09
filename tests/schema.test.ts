import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { TABLE_MAP } from '@/data/mappers'

const dir = join(process.cwd(), 'supabase/migrations')
const files = readdirSync(dir).filter((name) => name.endsWith('.sql')).sort()
const sql = files.map((name) => readFileSync(join(dir, name), 'utf8')).join('\n')

const createdTables = Array.from(sql.matchAll(/create table if not exists public\.([a-z_]+)/g)).map((m) => m[1])
const rlsTables = Array.from(sql.matchAll(/alter table public\.([a-z_]+) enable row level security/g)).map((m) => m[1])

describe('migrations', () => {
  it('are present and ordered', () => {
    expect(files.length).toBeGreaterThanOrEqual(2)
    expect(files[0]).toMatch(/^\d{14}_init\.sql$/)
  })

  it('create every table the app maps to', () => {
    for (const table of Object.values(TABLE_MAP)) {
      expect(createdTables, table).toContain(table)
    }
  })

  it('enable row level security on every mapped table', () => {
    for (const table of Object.values(TABLE_MAP)) {
      expect(rlsTables, table).toContain(table)
    }
  })

  it('keep the GitHub token table unreadable by browser roles', () => {
    const tokenSection = sql.slice(sql.indexOf('create table if not exists public.github_tokens'))
    expect(tokenSection).toContain('github_tokens')
    expect(sql).toMatch(/revoke all on table public\.github_tokens from anon, authenticated/i)
    // No policy may be created on github_tokens: the service role bypasses RLS,
    // every other role is refused outright.
    expect(sql).not.toMatch(/create policy [^\n]* on public\.github_tokens/)
  })

  it('make the file bucket private', () => {
    expect(sql).toMatch(/insert into storage\.buckets[\s\S]*?'workspace-files'[\s\S]*?false/)
    expect(sql).toMatch(/storage\.objects/)
  })

  it('grant the first-run claim to authenticated users only', () => {
    expect(sql).toMatch(/grant execute on function public\.claim_workspace\(text, text\) to authenticated/)
    expect(sql).toMatch(/revoke all on function public\.claim_workspace\(text, text\) from public, anon/)
    expect(sql).toMatch(/grant execute on function public\.workspace_exists\(\) to anon, authenticated/)
  })

  it('refuse a third member inside accept_invitation', () => {
    expect(sql).toMatch(/if member_count >= 2 then\s+return false;/)
  })

  it('refuse to claim a workspace that already exists', () => {
    expect(sql).toMatch(/if exists \(select 1 from public\.workspaces\) then\s+raise exception 'This workspace has already been claimed\.'/)
  })

  it('keep bootstrap_workspace out of reach of the client', () => {
    expect(sql).toMatch(/revoke all on function public\.bootstrap_workspace\(text, text, text\) from public, anon, authenticated/)
  })
})
