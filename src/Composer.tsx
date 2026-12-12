import { useRef, useState, useImperativeHandle, type Ref } from 'react'
import { ArrowUp, Check, ChevronDown, LayoutGrid, Paperclip, X, LoaderCircle } from 'lucide-react'
import {
  DropdownMenu as Menu,
  DropdownMenuTrigger as Trigger,
  DropdownMenuContent as Options,
  DropdownMenuItem as Item,
} from '@/components/ui/dropdown-menu'
import { Textarea } from '@/components/ui/textarea'
import type { Mode, Team } from './model'
import { AppLogo } from './Artwork'

import { icons } from './model'
const descriptions = {
  Ask: 'Get a direct answer',
  Plan: 'Break down a task',
  Agent: 'Work through a request',
}
export type ComposerHandle = { suggest: (text: string) => void }
type Props = {
  ref: Ref<ComposerHandle>
  teams: Team[]
  appId: string
  mode: Mode
  setApp: (id: string) => void
  setMode: (mode: Mode) => void
  locked: boolean
  busy: boolean
  submit: (text: string) => Promise<boolean>
}
export default function Composer({
  ref,
  teams,
  appId,
  mode,
  setApp,
  setMode,
  locked,
  busy,
  submit,
}: Props) {
  const [text, write] = useState('')
  const [file, attach] = useState<{ name: string; text: string }>()
  const [error, report] = useState('')
  const upload = useRef<HTMLInputElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  useImperativeHandle(
    ref,
    () => ({
      suggest(prompt) {
        write(prompt)
        report('')
        input.current?.focus()
      },
    }),
    [],
  )
  const app = teams.flatMap((t) => t.apps).find((a) => a.id === appId)
  const Icon = icons[mode]
  async function send() {
    if (!text.trim() || busy) return
    const prompt = text.trim() + (file ? `\n\nAttachment (${file.name}):\n${file.text}` : '')
    if (prompt.length > 12000) return report('Shorten the message and attachment to 12,000 characters.')
    if (await submit(prompt)) {
      write('')
      attach(undefined)
      report('')
    }
  }
  return (
    <div className="composer">
      <Textarea
        ref={input}
        aria-label="Message Optima"
        placeholder={
          locked ? 'Ask a follow-up…' : 'Ask Optima about incidents, changes, or your applications…'
        }
        readOnly={busy}
        value={text}
        maxLength={12000}
        onChange={(e) => write(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            void send()
          }
        }}
      />
      {file && (
        <button className="tag" onClick={() => attach(undefined)}>
          {file.name}
          <X size={14} />
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="tools">
        <Menu>
          <Trigger className="tool mode" disabled={busy}>
            <Icon />
            {mode}
            <ChevronDown />
          </Trigger>
          <Options className="w-56">
            {(['Ask', 'Agent', 'Plan'] as const).map((m) => {
              const Glyph = icons[m]
              return (
                <Item key={m} onClick={() => setMode(m)}>
                  <Glyph />
                  <span>
                    {m}
                    <small>{descriptions[m]}</small>
                  </span>
                  {m === mode && <Check className="ml-auto" />}
                </Item>
              )
            })}
          </Options>
        </Menu>
        <Menu>
          <Trigger
            disabled={locked || busy}
            className="tool picker"
            title={locked ? 'Start a new session to switch apps' : 'Application context'}
          >
            {app ? <AppLogo name={app.name} /> : <LayoutGrid />}
            <span>{app?.name || (locked ? 'General' : 'Select app')}</span>
            {!locked && <ChevronDown />}
          </Trigger>
          <Options className="w-60">
            <Item onClick={() => setApp('')}>
              General support {!app && <Check className="ml-auto" />}
            </Item>
            {!teams.some((t) => t.apps.length) && (
              <small className="p-2">Onboard an app or request access from a team lead.</small>
            )}
            {teams
              .filter((t) => t.apps.length)
              .map((t) => (
                <div key={t.id}>
                  <small className="p-2">{t.name}</small>
                  {t.apps.map((a) => (
                    <Item key={a.id} onClick={() => setApp(a.id)}>
                      <AppLogo name={a.name} />
                      {a.name}
                      {appId === a.id && <Check className="ml-auto" />}
                    </Item>
                  ))}
                </div>
              ))}
          </Options>
        </Menu>
        <input
          type="file"
          ref={upload}
          hidden
          accept=".md,.txt,.log,.csv,.json"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            if (f.size > 11000 || !/\.(txt|log|md|csv|json)$/i.test(f.name))
              return report('Choose a text, log, Markdown, CSV or JSON file under 11 KB.')
            try {
              attach({ name: f.name, text: await f.text() })
              report('')
              input.current?.focus()
            } catch {
              report('Could not read this file.')
            }
          }}
        />
        <button
          className="icon attach"
          disabled={busy}
          title="Attach text file · no secrets"
          aria-label="Attach text file"
          onClick={() => upload.current?.click()}
        >
          <Paperclip />
        </button>
        <button
          className="send"
          disabled={busy}
          aria-label="Send message"
          onClick={() => (text.trim() ? void send() : input.current?.focus())}
        >
          {busy ? <LoaderCircle className="animate-spin" /> : <ArrowUp />}
        </button>
      </div>
    </div>
  )
}
