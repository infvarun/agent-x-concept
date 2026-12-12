import { Background, Controls, ReactFlow, useNodesState } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { useState } from 'react'
import { BookOpen, Globe, LayoutGrid, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import type { Application, Command, Team } from './model'

export default function Canvas({
  team,
  app,
  change,
  busy,
}: {
  team: Team
  app: Application
  change: (cmd: Command, message: string) => Promise<boolean>
  busy: boolean
}) {
  const [section, choose] = useState('context')
  const [context, edit] = useState(app.context)
  const [browser, toggle] = useState(app.browser)
  const lead = team.role === 'Lead'
  const members = team.members.filter((m) => m.role === 'Member')
  const [nodes, , onNodesChange] = useNodesState([
    {
      id: 'app',
      position: { x: 170, y: 0 },
      data: {
        label: (
          <>
            <LayoutGrid />
            {app.name}
          </>
        ),
      },
    },
    {
      id: 'context',
      position: { x: 0, y: 135 },
      data: {
        label: (
          <>
            <BookOpen />
            context.md
          </>
        ),
      },
    },
    {
      id: 'browser',
      position: { x: 170, y: 135 },
      data: {
        label: (
          <>
            <Globe />
            Browser
          </>
        ),
      },
    },
    {
      id: 'access',
      position: { x: 340, y: 135 },
      data: {
        label: (
          <>
            <Users />
            App access
          </>
        ),
      },
    },
  ])
  return (
    <>
      <small>
        {team.name} · {app.type} · {lead ? 'Select a node to configure' : 'Read only'}
      </small>
      <div className="canvas">
        <ReactFlow
          fitView
          fitViewOptions={{ padding: 0.22 }}
          nodes={nodes.map((n) => ({ ...n, selected: n.id === section }))}
          nodesConnectable={false}
          onNodesChange={onNodesChange}
          deleteKeyCode={null}
          onNodeClick={(_, n) => choose(n.id)}
          edges={nodes.slice(1).map((n) => ({ id: n.id, source: 'app', target: n.id, animated: true }))}
        >
          <Background />
          <Controls showInteractive={false} orientation="horizontal" position="top-left" />
        </ReactFlow>
      </div>
      {section === 'app' && (
        <p>
          Team ID: <code>{team.id}</code>
          <br />
          Application ID: <code>{app.id}</code>
          <br />
          Share these IDs with the administrator for ServiceNow and browser configuration.
        </p>
      )}
      {section === 'context' && (
        <label>
          context.md
          <Textarea
            className="mt-2 min-h-28"
            readOnly={!lead}
            placeholder="Add runbook steps, escalation contacts and support boundaries. Never include secrets."
            value={context}
            onChange={(e) => edit(e.target.value)}
            maxLength={12000}
          />
        </label>
      )}
      {section === 'browser' && (
        <label>
          <input
            type="checkbox"
            disabled={!lead}
            checked={browser}
            onChange={(e) => toggle(e.target.checked)}
          />{' '}
          Allow Playwright health checks
          <small>Requires a local Python worker with an administrator-approved URL for this app.</small>
        </label>
      )}
      {section === 'access' && (
        <div>
          <p>
            Leads have access to every app.{' '}
            {lead ? 'Changes take effect immediately.' : 'Your lead manages member access.'}
          </p>
          {lead &&
            (members.length ? (
              members.map((m) => (
                <label className="line" key={m.id}>
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={app.grants.includes(m.id)}
                    onChange={() =>
                      void change(
                        { action: 'grant', teamId: team.id, appId: app.id, memberId: m.id },
                        'Access updated',
                      )
                    }
                  />
                  {m.name}
                </label>
              ))
            ) : (
              <small>No team members yet.</small>
            ))}
        </div>
      )}
      {lead && (
        <Button
          disabled={busy || (context === app.context && browser === app.browser)}
          onClick={() =>
            void change(
              { action: 'configure', teamId: team.id, appId: app.id, context, browser },
              'Configuration saved',
            )
          }
        >
          Save configuration
        </Button>
      )}
    </>
  )
}
