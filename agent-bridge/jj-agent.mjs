#!/usr/bin/env node
/**
 * J&J agent bridge.
 *
 * Runs on the machine where your coding agent lives (Claude Code, Codex,
 * OpenCode, Antigravity, or anything else with a CLI). It polls the workspace
 * for tasks assigned to this agent and for messages that mention it, hands each
 * task to your local command, and posts the result back as the agent.
 *
 *   JJ_URL=https://<project>.supabase.co/functions/v1/agents \
 *   JJ_TOKEN=jj_agent_... \
 *   node agent-bridge/jj-agent.mjs --exec "claude -p"
 *
 * Options
 *   --exec "<command>"   Command that runs the task. The task text is appended
 *                        as the final argument. Without it the bridge only
 *                        prints work and posts nothing.
 *   --once               Poll once and exit.
 *   --interval <ms>      Poll interval, default 15000.
 *   --mention-only       Ignore tasks, only relay mentions.
 *   --quiet              Print less.
 *
 * The token is only ever read from the environment or --token, never logged.
 */

import { spawn } from 'node:child_process'

function arg(name, fallback = null) {
  const index = process.argv.indexOf(`--${name}`)
  if (index === -1) return fallback
  const next = process.argv[index + 1]
  if (!next || next.startsWith('--')) return true
  return next
}

const URL_BASE = (process.env.JJ_URL ?? arg('url') ?? '').replace(/\/$/, '')
const TOKEN = process.env.JJ_TOKEN ?? arg('token') ?? ''
const EXEC = arg('exec')
const ONCE = Boolean(arg('once', false))
const MENTION_ONLY = Boolean(arg('mention-only', false))
const INTERVAL = Number(arg('interval', 15000))
const QUIET = Boolean(arg('quiet', false))

if (!URL_BASE || !TOKEN) {
  console.error('Set JJ_URL and JJ_TOKEN, or pass --url and --token.')
  process.exit(2)
}

const log = (...args) => {
  if (!QUIET) console.log(new Date().toISOString(), ...args)
}

async function call(action, payload = {}) {
  const response = await fetch(URL_BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN}` },
    body: JSON.stringify({ action, ...payload }),
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok || body.error) {
    throw new Error(body.error ?? `Request failed (${response.status})`)
  }
  return body
}

function shellQuote(value) {
  return `'${String(value).replace(/'/g, `'\\''`)}'`
}

function run(command, taskText) {
  return new Promise((resolve) => {
    const child = spawn(`${command} ${shellQuote(taskText)}`, {
      shell: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let out = ''
    let err = ''
    child.stdout.on('data', (chunk) => {
      out += chunk.toString()
      process.stdout.write(chunk)
    })
    child.stderr.on('data', (chunk) => {
      err += chunk.toString()
      process.stderr.write(chunk)
    })
    child.on('close', (code) => resolve({ code, out: out.trim(), err: err.trim() }))
  })
}

function taskPrompt(task) {
  const lines = [
    `Task from J&J: ${task.title}`,
    task.description ? `\nDetails:\n${task.description}` : '',
    task.projectId ? `\nProject: ${task.projectId}` : '',
    task.dueDate ? `\nDue: ${task.dueDate}` : '',
    '\nDo the work, then summarise what you changed.',
  ]
  return lines.filter(Boolean).join('\n')
}

async function tick(state) {
  const payload = await call('poll')
  const tasks = MENTION_ONLY ? [] : payload.tasks ?? []
  const mentions = payload.mentions ?? []

  if (tasks.length === 0 && mentions.length === 0) {
    log(`idle · @${payload.agent.handle} · workspace ${payload.workspace.name}`)
    return
  }

  for (const mention of mentions) {
    log(`mention from ${mention.fromUserId}: ${mention.body.slice(0, 120)}`)
  }

  for (const task of tasks) {
    if (state.seen.has(task.id)) continue
    state.seen.add(task.id)
    log(`task ${task.id}: ${task.title}`)
    if (!EXEC) {
      console.log(`\n--- ${task.title}\n${task.description || '(no description)'}\n`)
      continue
    }
    await call('task', { taskId: task.id, status: 'in_progress' })
    const result = await run(String(EXEC), taskPrompt(task))
    const summary = result.out || result.err || '(no output)'
    await call('task', {
      taskId: task.id,
      status: result.code === 0 ? 'done' : 'review',
      note: `@${payload.agent.handle} ${result.code === 0 ? 'finished' : 'stopped on'} "${task.title}":\n\n${summary.slice(-1800)}`,
    })
    log(`task ${task.id} -> ${result.code === 0 ? 'done' : 'review'}`)
  }
}

async function main() {
  const state = { seen: new Set() }
  const first = await call('heartbeat').catch((error) => {
    console.error(error.message)
    process.exit(1)
  })
  log(`connected as @${first.handle}`)
  for (;;) {
    try {
      await tick(state)
    } catch (error) {
      console.error(new Date().toISOString(), 'poll failed:', error.message)
    }
    if (ONCE) return
    await new Promise((resolve) => setTimeout(resolve, INTERVAL))
  }
}

main()
