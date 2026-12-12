import { createHash } from 'node:crypto'
import { getIdentity } from '../cursor/identity.js'
import { Problem, validate } from '../server/directory.js'
import { workspace } from '../server/workspace.js'

async function readCommand(request: Request) {
  const site = request.headers.get('sec-fetch-site')
  if (site !== null && site !== 'same-origin' && site !== 'none')
    throw new Problem('Cross-site request rejected.', 403)
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
    throw new Problem('Use application/json.', 415)
  const reader = request.body?.getReader()
  if (!reader) throw new Problem('Missing request body.')
  const chunks: Uint8Array[] = []
  let bytes = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    bytes += value.byteLength
    if (bytes > 65536) {
      void reader.cancel().catch(() => undefined)
      throw new Problem('Request too large.', 413)
    }
    chunks.push(value)
  }
  let input: unknown
  try {
    input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)))
  } catch {
    throw new Problem('Invalid JSON.')
  }
  return validate(input)
}

const headers = { 'Cache-Control': 'private, no-store' }

async function handle(request: Request, write: boolean) {
  try {
    const sample = !process.env.CURSOR_APP_ID && !process.env.VERCEL
    // Local development has exactly one configured viewer, even behind a proxy.
    const identity = await getIdentity(sample ? new Headers() : request)
    if (!identity.verified) throw new Problem('Sign in to access your workspace.', 401)
    if (identity.kind !== 'person') throw new Problem('Person account required.', 403)
    const tenant = identity.appVisibility === 'team' ? `team:${identity.teamId}` : `private:${identity.sub}`
    const scope = JSON.stringify([process.env.CURSOR_APP_ID || 'local', identity.stage, tenant])
    const id = createHash('sha256')
      .update(JSON.stringify([scope, identity.sub]))
      .digest('hex')
    const name = identity.name.trim() || identity.email || 'Workspace user'
    const data = await workspace({ id, name, scope, sample }, write ? await readCommand(request) : undefined)
    return Response.json(data, { headers })
  } catch (error) {
    const problem = error instanceof Problem ? error : new Problem('Workspace unavailable. Try again.', 500)
    return Response.json({ error: problem.message }, { status: problem.status, headers })
  }
}

export async function GET(request: Request) {
  return handle(request, false)
}
export async function POST(request: Request) {
  return handle(request, true)
}
