import { Bot, ClipboardList, MessageCircle } from 'lucide-react'
export const icons = { Ask: MessageCircle, Agent: Bot, Plan: ClipboardList }
export type Mode = 'Ask' | 'Agent' | 'Plan'
export type Application = {
  id: string
  name: string
  type: string
  context: string
  browser: boolean
  grants: string[]
}
type Person = { id: string; name: string }
export type Team = {
  id: string
  name: string
  role: 'Lead' | 'Member' | 'Pending' | 'Join'
  members: (Person & { role: string })[]
  requests: Person[]
  apps: Application[]
}
export type Step = {
  kind: 'thought' | 'search' | 'read' | 'edit' | 'browser' | 'ticket'
  title: string
  detail: string
}
export type Session = {
  id: string
  title: string
  mode: Mode
  appId: string
  updated: number
  running: boolean
  messages: { role: 'user' | 'assistant'; text: string; steps?: Step[] }[]
}
export type Fixture = {
  app: string
  kind: string
  number: string
  summary: string
  state: string
  owner: string
}
export type State = {
  user: string
  teams: Team[]
  sessions: Session[]
  sample: boolean
  live: boolean
  fixtures: Fixture[]
}
export type Command = Record<string, string | boolean | undefined>
export async function request(body?: Command): Promise<State> {
  const res = await fetch(
    '/api/workspace',
    body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : { cache: 'no-store' },
  )
  const result = await res.json().catch(() => null)
  if (!res.ok || !result) throw Error(result?.error || 'Couldn’t load your workspace. Please try again.')
  return result
}
export const initials = (s: string) =>
  s
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => x[0])
    .join('')
    .toUpperCase()
export function since(ms: number) {
  const diff = Math.max(0, Math.floor((Date.now() - ms) / 60000))
  return diff === 0
    ? 'Just now'
    : diff < 60
      ? `${diff}m ago`
      : diff < 1440
        ? `${Math.floor(diff / 60)}h ago`
        : diff < 2880
          ? 'Yesterday'
          : `${Math.floor(diff / 1440)}d ago`
}

export const actions = ['Create a team', 'Onboard an app', 'Join a team']

export function sessionName(s: Session) {
  const first = s.messages[0]?.text ?? ''
  if (/^Investigate (the )?Salesforce login failures/.test(first)) return 'Salesforce login failures'
  if (first.startsWith('Plan Workday change')) return 'Workday maintenance plan'
  if (first.startsWith('Review the failed SAP batch')) return 'Failed SAP batch jobs'
  if (first.startsWith('Check SAP S/4HANA health')) return 'SAP application health'
  if (first.startsWith('Review open Salesforce requests')) return 'Salesforce requests'
  return s.title
}
