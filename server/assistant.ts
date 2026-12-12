import { execFile } from 'node:child_process'
import { demonstrate, lookupFixture, type Step } from './harness.js'

export type Message = { role: 'user' | 'assistant'; text: string; steps?: Step[] }
export type Task = {
  teamId: string
  appId: string
  sessionId: string
  userId: string
  context: string
  history: Message[]
  prompt: string
  mode: 'Ask' | 'Agent' | 'Plan'
  browser: boolean
}

const timeout = 600_000
function python() {
  if (!process.env.CURSOR_APP_ID && !process.env.VERCEL) return process.env.OPS_PYTHON?.trim()
}
export function live() {
  return Boolean(python() || process.env.OPENAI_API_KEY?.trim())
}

function worker(executable: string, task: Task) {
  return new Promise<string>((resolve, reject) => {
    const child = execFile(
      executable,
      ['-m', 'worker'],
      { timeout, killSignal: 'SIGKILL', maxBuffer: 512 * 1024 },
      (error, stdout) => {
        if (error) return reject(error)
        try {
          resolve(JSON.parse(stdout).text)
        } catch (parseError) {
          reject(parseError)
        }
      },
    )
    child.stdin?.on('error', reject)
    child.stdin?.end(
      JSON.stringify(task.appId ? task : { ...task, teamId: 'general', appId: 'general', browser: false }),
    )
  })
}

const toolNames = ['search_incidents', 'search_changes', 'search_requests', 'read_cmdb', 'read_context', 'draft_handoff']
const tools = toolNames.map((name) => ({
  type: 'function',
  name,
  description: `Use the local sample ${name.replaceAll('_', ' ')} catalog. This is fixture data, not a live system.`,
  strict: true,
  parameters: {
    type: 'object',
    additionalProperties: false,
    properties: { query: { type: 'string', description: 'Ticket number or keywords. Empty lists the sample rows.' } },
    required: ['query'],
  },
}))

async function respond(task: Task, appName: string) {
  const model = process.env.OPENAI_MODEL?.trim() || 'gpt-4.1-mini'
  const steps: Step[] = [{ kind: 'thought', title: 'Asked OpenAI', detail: `${model} · sample catalog only` }]
  const input: unknown[] = [
    ...task.history.map((m) => ({ role: m.role, content: m.text })),
    { role: 'user', content: task.prompt },
  ]
  let requireTool = true
  for (let round = 0; round < 4; round++) {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      signal: AbortSignal.timeout(timeout),
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.OPENAI_API_KEY?.trim()}`,
      },
      body: JSON.stringify({
        model,
        store: false,
        max_output_tokens: 1200,
        tools,
        tool_choice: requireTool ? 'required' : 'auto',
        instructions: `You are Optima, a local IT support assistant for ${appName || 'general support'}. ${task.mode === 'Plan' ? 'Build a plan with checkpoints.' : task.mode === 'Agent' ? 'Draft a handoff.' : 'Answer directly.'} Call the sample tools before answering. Their results are fixture records, not ServiceNow or production. Say that they are sample data. Never claim a ticket, file, or browser changed.`,
        input,
      }),
    })
    requireTool = false
    if (!response.ok) throw new Error('Provider unavailable')
    const result = (await response.json()) as {
      output?: { type?: string; name?: string; arguments?: string; call_id?: string; content?: { type: string; text?: string }[] }[]
    }
    const output = result.output ?? []
    const text = output
      .flatMap((item) => item.content ?? [])
      .filter((item) => item.type === 'output_text')
      .map((item) => item.text)
      .join('\n')
    const calls = output.filter((item) => item.type === 'function_call' && toolNames.includes(item.name ?? '')).slice(0, 3)
    if (!calls.length) return { text, steps }
    for (const call of calls) {
      let query = ''
      try {
        query = String(JSON.parse(call.arguments ?? '{}').query ?? '')
      } catch {
        query = ''
      }
      const used = lookupFixture(appName, task.context, call.name ?? '', query)
      steps.push(used.step)
      input.push({ type: 'function_call', name: call.name, arguments: call.arguments ?? '{}', call_id: call.call_id })
      input.push({ type: 'function_call_output', call_id: call.call_id, output: used.output.slice(0, 2000) })
    }
    if (text.trim()) return { text, steps }
  }
  return { text: '', steps }
}

function clean(text: string) {
  return text
    .trim()
    .slice(0, 16000)
    .replaceAll('\0', '\ufffd')
    .replace(/[\ud800-\udfff]/gu, '\ufffd')
}

export async function answer(task: Task, appName: string) {
  const executable = python()
  const demo = demonstrate({
    appName,
    prompt: task.prompt,
    context: task.context,
    mode: task.mode,
    browser: task.browser,
  })
  if (executable) {
    const text = await worker(executable, task).catch((error) => {
      if (!process.env.OPENAI_API_KEY?.trim()) return demo.text
      throw error
    })
    if (typeof text !== 'string' || !text.trim()) throw new Error('Missing response')
    return { text: clean(text) }
  }
  if (!live()) return { text: clean(demo.text), steps: demo.steps }
  const traced = await respond(task, appName)
  const text = traced.text.trim() ? traced.text : demo.text
  return { text: clean(text), steps: traced.steps.length > 1 ? traced.steps : demo.steps }
}
