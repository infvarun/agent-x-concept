import { randomUUID } from 'node:crypto'

type Person = { id: string; name: string }
export type Viewer = Person & { scope: string; sample: boolean }
type Member = Person & { role: 'Lead' | 'Member' }
type App = { id: string; name: string; type: string; context: string; browser: boolean; grants: string[] }
export type Team = { id: string; name: string; members: Member[]; requests: Person[]; apps: App[] }

export class Problem extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}
export type Command = {
  action: string
  teamId?: string
  appId?: string
  memberId?: string
  sessionId?: string
  mode?: 'Ask' | 'Agent' | 'Plan'
  name?: string
  type?: string
  browser?: boolean
  context?: string
  prompt?: string
}
export function required(value: string | undefined) {
  if (!value?.trim()) throw new Problem('A required field is missing.')
  return value.trim()
}
export function validate(value: unknown): Command {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Problem('Expected a JSON object.')
  const limits = new Map(
    Object.entries({
      action: 20,
      teamId: 80,
      appId: 80,
      memberId: 80,
      sessionId: 80,
      name: 100,
      type: 64,
      context: 12000,
      prompt: 12000,
      mode: 10,
    }),
  )
  for (const [field, x] of Object.entries(value)) {
    if (field === 'browser' && typeof x === 'boolean') continue
    if (
      !limits.has(field) ||
      typeof x !== 'string' ||
      x.length > limits.get(field)! ||
      x.includes('\0') ||
      /[\ud800-\udfff]/u.test(x)
    )
      throw new Problem('Unexpected or invalid field.')
  }
  const command = value as Command
  if (command.mode !== undefined && !['Ask', 'Plan', 'Agent'].includes(command.mode))
    throw new Problem('Unknown mode.')
  if (
    ![
      'createTeam',
      'join',
      'approve',
      'deny',
      'promote',
      'grant',
      'createApp',
      'configure',
      'send',
      'delete',
    ].includes(command.action)
  )
    throw new Problem('Unknown action.')
  return command
}

export function visibleTeams(teams: Team[], userId: string) {
  return teams.map((team) => {
    const member = team.members.find((person) => person.id === userId)
    const lead = member?.role === 'Lead'
    return {
      id: team.id,
      name: team.name,
      role: member?.role ?? (team.requests.some((person) => person.id === userId) ? 'Pending' : 'Join'),
      members: member ? team.members : [],
      requests: lead ? team.requests : [],
      apps: lead
        ? team.apps
        : member
          ? team.apps
              .filter((app) => app.grants.includes(userId))
              .map((app) => ({ ...app, grants: [userId] }))
          : [],
    }
  })
}

function makeTeam(name: string, leader: Person): Team {
  return {
    id: randomUUID(),
    name,
    members: [{ id: leader.id, name: leader.name, role: 'Lead' }],
    requests: [],
    apps: [],
  }
}

export function changeDirectory(teams: Team[], { id, name }: Viewer, cmd: Command) {
  if (cmd.action === 'createTeam') {
    const label = required(cmd.name)
    if (teams.some((t) => t.name.toLowerCase() === label.toLowerCase()))
      throw new Problem('This team name is taken.', 409)
    if (teams.length >= 100) throw new Problem('The team limit has been reached.', 409)
    teams.push(makeTeam(label, { id, name }))
    return
  }
  const team = teams.find((t) => t.id === cmd.teamId)
  if (!team) throw new Problem('Select a team.', 404)
  const member = team.members.find((person) => person.id === id)
  if (cmd.action === 'join') {
    if (member || team.requests.some((p) => p.id === id))
      throw new Problem('Already joined or requested.', 409)
    if (team.requests.length >= 500) throw new Problem('Too many requests.', 409)
    team.requests.push({ id, name })
    return
  }
  if (member?.role !== 'Lead') throw new Problem('Only a team lead can make this change.', 403)
  if (cmd.action === 'approve' || cmd.action === 'deny') {
    const index = team.requests.findIndex((person) => person.id === cmd.memberId)
    if (index < 0) throw new Problem('No matching request.', 404)
    const [person] = team.requests.splice(index, 1)
    if (cmd.action === 'approve') team.members.push({ ...person, role: 'Member' })
    return
  }
  const target = team.members.find((person) => person.id === cmd.memberId && person.role === 'Member')
  if (cmd.action === 'promote') {
    if (!target) throw new Problem('Select a team member.', 404)
    target.role = 'Lead'
    return
  }
  if (cmd.action === 'createApp') {
    if (team.apps.length >= 50) throw new Problem('The app limit has been reached.', 409)
    team.apps.push({
      id: randomUUID(),
      name: required(cmd.name),
      type: required(cmd.type),
      context: cmd.context ?? '',
      browser: cmd.browser ?? false,
      grants: [],
    })
    return
  }
  const app = team.apps.find((a) => a.id === cmd.appId)
  if (!app) throw new Problem('Select an app in this team.', 404)
  if (cmd.action === 'configure') {
    if (cmd.name !== undefined) app.name = required(cmd.name)
    if (cmd.type !== undefined) app.type = required(cmd.type)
    app.context = cmd.context ?? app.context
    app.browser = cmd.browser ?? app.browser
  } else if (cmd.action === 'grant') {
    if (!target) throw new Problem('Select a team member.', 404)
    if (app.grants.includes(target.id)) app.grants = app.grants.filter((grant) => grant !== target.id)
    else app.grants.push(target.id)
  } else throw new Problem('Invalid team action.')
}

export function samples(viewer: Viewer) {
  const team = makeTeam('Digital Operations', viewer)
  const maya = { id: randomUUID(), name: 'Maya Chen' }
  const alex = { id: randomUUID(), name: 'Alex Rivera' }
  team.members.push({ ...maya, role: 'Member' }, { ...alex, role: 'Member' })
  team.requests.push({ id: randomUUID(), name: 'Jordan Lee' })
  team.apps = [
    {
      id: randomUUID(),
      name: 'Salesforce CRM',
      type: 'SaaS',
      context:
        'Support Salesforce production incidents. Assess impact by region and feature, compare service status with recent releases, and route sign-in issues to Identity Operations.',
      grants: [maya.id, alex.id],
      browser: true,
    },
    {
      id: randomUUID(),
      name: 'Workday',
      type: 'SaaS',
      context:
        'Coordinate Workday changes with HR systems support. Protect payroll cutoffs and integration windows. Exclude personal data from incident reports.',
      grants: [maya.id],
      browser: false,
    },
    {
      id: randomUUID(),
      name: 'SAP S/4HANA',
      type: 'COTS',
      context:
        'Support business-critical batch processing with SAP Basis. Check upstream dependencies and reconciliation totals before recommending a rerun.',
      grants: [alex.id],
      browser: true,
    },
  ]
  return [team, makeTeam('Cloud Infrastructure', maya), makeTeam('Enterprise Applications', alex)]
}
