import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { GET, POST } from '../api/workspace.js'
import { workspace } from './workspace.js'
import type { Task } from './assistant.js'

// Never connect to an operator's services or local PGlite file from tests.
process.env.NODE_ENV = 'test'
for (const key of ['DATABASE_URL', 'OPS_PYTHON', 'OPENAI_API_KEY', 'CURSOR_APP_ID', 'VERCEL'])
  delete process.env[key]
const url = 'http://localhost/api/workspace'
const post = (body: unknown, headers: Record<string, string> = {}) =>
  POST(
    new Request(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    }),
  )
const lead = { id: 'lead', name: 'Lead', scope: 'company', sample: false }
const member = { ...lead, id: 'member', name: 'Member' }

test('JSON requests reject cross-site writes, invalid fields, large bodies and malformed inputs', async () => {
  const command = { action: 'send', prompt: 'Test' }
  for (const site of ['same-site', 'cross-site']) {
    assert.equal((await post(command, { 'sec-fetch-site': site })).status, 403)
  }
  assert.equal((await post(command, { 'content-type': 'text/plain' })).status, 415)
  assert.equal((await post({ ...command, prompt: 'x'.repeat(65536) })).status, 413)
  for (const bad of [
    null,
    [],
    {},
    { ...command, userId: 'lead' },
    { ...command, prompt: 'x'.repeat(12001) },
    { ...command, browser: 'true' },
    { ...command, mode: 'unknown' },
    { ...command, prompt: '\0' },
  ]) {
    const response = await post(bad)
    assert.equal(response.status, 400)
    assert.ok(((await response.json()) as { error: string }).error)
  }
})

test('local viewer is fixed and seeded once, without persisting deleted samples again', async () => {
  const response = await GET(new Request(url, { headers: { 'x-cursor-identity-v2': 'spoof' } }))
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
  const data = (await response.json()) as Awaited<ReturnType<typeof workspace>>
  assert.equal(data.sample, true)
  assert.equal(data.live, false)
  assert.equal(data.teams[0].role, 'Lead')
  assert.equal(data.teams[0].name, 'Digital Operations')
  assert.deepEqual(
    data.teams[0].apps.map((a) => a.type),
    ['SaaS', 'SaaS', 'COTS'],
  )
  assert.equal(data.sessions.length, 3)
  assert.ok(data.sessions[0].updated > data.sessions[1].updated)
  const deleted = await post({ action: 'delete', sessionId: data.sessions[0].id })
  assert.equal(deleted.status, 200)
  const after = (await (await GET(new Request(url))).json()) as typeof data
  assert.equal(after.sessions.length, 2)
})

test('scope, team, app grants, and personal session ownership are independent', async () => {
  const [team] = (await workspace(lead, { action: 'createTeam', name: 'Operations' })).teams
  const teamId = team.id
  const { apps } = (
    await workspace(lead, { action: 'createApp', teamId, type: 'SaaS', name: 'CRM', context: 'Internal' })
  ).teams[0]
  const appId = apps[0].id
  const send = { action: 'send', teamId, appId, prompt: 'Triage failed jobs' }
  assert.deepEqual((await workspace({ ...lead, scope: 'preview' })).teams, [])
  const outsider = (await workspace(member)).teams[0]
  assert.deepEqual([outsider.members, outsider.requests, outsider.apps], [[], [], []])
  await assert.rejects(workspace(member, send), { status: 403 })
  const request = { action: 'join', teamId }
  assert.equal((await workspace(member, request)).teams[0].role, 'Pending')
  await assert.rejects(workspace(member, { action: 'approve', teamId, memberId: member.id }), { status: 403 })
  await workspace(lead, { action: 'deny', teamId, memberId: member.id })
  assert.equal((await workspace(member)).teams[0].role, 'Join')
  await workspace(member, request)
  await workspace(lead, { action: 'approve', teamId, memberId: member.id })
  await assert.rejects(workspace(member, send), { status: 403 })
  const grant = { action: 'grant', teamId, memberId: member.id, appId }
  await assert.rejects(workspace(member, grant), { status: 403 })
  await workspace(lead, grant)
  await assert.rejects(workspace(member, { action: 'configure', teamId, appId, context: 'changed' }), {
    status: 403,
  })
  const second = await workspace(member, { action: 'createTeam', name: 'Other' })
  const otherTeam = second.teams[1].id
  await assert.rejects(
    workspace(member, { action: 'configure', teamId: otherTeam, appId, context: 'changed' }),
    { status: 404 },
  )
  await assert.rejects(workspace(member, { ...send, teamId: otherTeam }), { status: 403 })
  const [session] = (await workspace(member, send)).sessions
  assert.equal(session.running, false)
  assert.match(session.messages[1].text, /Offline guidance/)
  assert.ok(session.messages[1].steps?.some((step) => step.kind === 'search'))
  const sessionId = session.id
  assert.deepEqual((await workspace(lead)).sessions, [])
  await assert.rejects(workspace(lead, { ...send, sessionId }), { status: 404 })
  await assert.rejects(workspace(lead, { action: 'delete', sessionId }), { status: 404 })
  await assert.rejects(workspace(member, { ...send, sessionId, appId: '' }), { status: 409 })
  await workspace(lead, grant)
  assert.deepEqual((await workspace(member)).sessions, [])
  await assert.rejects(workspace(member, { ...send, sessionId }), { status: 403 })
  await workspace(lead, { action: 'promote', teamId, memberId: member.id })
  const updated = await workspace(member, { action: 'configure', teamId, appId, browser: true })
  assert.equal(updated.teams[0].apps[0].browser, true)
  assert.equal(updated.sessions[0].id, sessionId)
})

test('committed pending state is pollable, rejects duplicate sends and cannot revive deleted sessions', async (t) => {
  const viewer = { ...lead, scope: 'polling' }
  const original = globalThis.fetch
  t.after(() => {
    globalThis.fetch = original
    delete process.env.OPENAI_API_KEY
  })
  process.env.OPENAI_API_KEY = 'test-only'
  for (const remove of [false, true]) {
    let started!: () => void
    const pending = new Promise<void>((resolve) => {
      started = resolve
    })
    let complete!: (r: Response) => void
    globalThis.fetch = async () =>
      new Promise<Response>((resolve) => {
        complete = resolve
        started()
      })
    const send = { action: 'send', appId: '', prompt: 'General question' }
    const result = workspace(viewer, send)
    await pending
    const [session] = (await workspace(viewer)).sessions
    assert.equal(session.running, true)
    assert.equal(session.messages.length, 1)
    const sessionId = session.id
    await assert.rejects(workspace(viewer, { ...send, sessionId }), { status: 409 })
    if (remove) await workspace(viewer, { action: 'delete', sessionId })
    complete(Response.json({ output: [{ content: [{ type: 'output_text', text: 'Complete' }] }] }))
    const final = (await result).sessions.find((s) => s.id === sessionId)
    if (remove) assert.equal(final, undefined)
    else {
      assert.equal(final?.running, false)
      assert.equal(final?.messages[1].text, 'Complete')
      assert.ok(final?.messages[1].steps?.length)
    }
  }
})

test('local worker gets authorized context and history, not browser-supplied settings', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'ops-fixture-'))
  t.after(async () => {
    delete process.env.OPS_PYTHON
    await rm(dir, { recursive: true, force: true })
  })
  const exe = join(dir, 'worker-fixture')
  await writeFile(
    exe,
    `#!/usr/bin/env node
if (process.argv.slice(2).join(' ') !== '-m worker') process.exit(1)
const text = require('node:fs').readFileSync(0,'utf8')
process.stdout.write(JSON.stringify({text}))
`,
    { mode: 0o700 },
  )
  process.env.OPS_PYTHON = exe
  const viewer = { ...lead, scope: 'worker', sample: true }
  const {
    teams: [team],
    sessions: [session],
    live,
  } = await workspace(viewer)
  assert.equal(live, true)
  const result = await workspace(viewer, {
    action: 'send',
    sessionId: session.id,
    prompt: 'Continue',
    context: 'untrusted',
    browser: false,
  })
  const task = JSON.parse(result.sessions[0].messages[3].text) as Task
  assert.equal(task.teamId, team.id)
  assert.equal(task.appId, team.apps[0].id)
  assert.equal(task.context, team.apps[0].context)
  assert.equal(task.browser, true)
  assert.deepEqual(task.history, session.messages)
})
