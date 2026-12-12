import {
  ArrowUpRight,
  CalendarClock,
  ChartNoAxesCombined,
  CircleAlert,
  FileText,
  Layers,
  Users,
  UserPlus,
  Sparkles,
} from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu'
import { Illustration } from './Artwork'
import type { Mode } from './model'

import { actions } from './model'
const setupIcons = [Users, Layers, UserPlus]
const descriptions = ['Start a new workspace', 'Connect an application', 'Request team access']
type Open = (name: string) => void

export function Welcome({ open }: { open: Open }) {
  return (
    <div className="welcome">
      <DropdownMenu>
        <DropdownMenuTrigger
          className="companion"
          aria-label="Open Optima shortcuts"
          title="Optima shortcuts"
        >
          <img src="/companion.svg" alt="" />
          <span className="twinkle" />
          <span className="twinkle" />
          <span className="twinkle" />
        </DropdownMenuTrigger>
        <DropdownMenuContent side="right" sideOffset={22} align="center" className="companion-menu w-56">
          <DropdownMenuItem onClick={() => open('Using Optima')}>
            <Sparkles />
            How Optima works
          </DropdownMenuItem>
          {actions.map((name, i) => {
            const Icon = setupIcons[i]
            return (
              <DropdownMenuItem key={name} onClick={() => open(name)}>
                <Icon />
                {name}
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuContent>
      </DropdownMenu>
      <h1>
        How can I help you <em>today?</em>
      </h1>
    </div>
  )
}

export type Suggestion = { mode: Mode; app: string; prompt: string }
const prompts = [
  {
    icon: CircleAlert,
    label: 'Triage an incident',
    mode: 'Agent',
    app: 'Salesforce CRM',
    prompt:
      'Investigate the Salesforce login failures in INC0012845 and draft a handoff for the support team.',
  },
  {
    icon: CalendarClock,
    label: 'Plan a change',
    mode: 'Plan',
    app: 'Workday',
    prompt: 'Plan Workday change CHG003421 around payroll. Include validation and rollback steps.',
  },
  {
    icon: ChartNoAxesCombined,
    label: 'Check app health',
    mode: 'Ask',
    app: 'SAP S/4HANA',
    prompt: 'Check SAP S/4HANA health using the CMDB and recent batch incidents. What needs attention?',
  },
  {
    icon: FileText,
    label: 'Review requests',
    mode: 'Ask',
    app: 'Salesforce CRM',
    prompt: 'Review open Salesforce requests, identify their owners, and list next steps.',
  },
] as const

export function Shortcuts({
  open,
  suggest,
  busy,
}: {
  open: Open
  suggest: (prompt: Suggestion) => void
  busy: boolean
}) {
  return (
    <>
      <div className="starters" role="group" aria-label="Suggested prompts">
        {prompts.map((p) => (
          <button key={p.label} onClick={() => suggest(p)} disabled={busy}>
            <p.icon />
            {p.label}
          </button>
        ))}
      </div>
      <section className="setups">
        <h2>Quick actions</h2>
        <div className="setup-grid">
          {actions.map((name, i) => (
            <button key={name} onClick={() => open(name)}>
              <Illustration index={i} />
              <ArrowUpRight />
              <strong>{name}</strong>
              <small>{descriptions[i]}</small>
            </button>
          ))}
        </div>
      </section>
    </>
  )
}
