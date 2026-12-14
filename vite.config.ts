import react from '@vitejs/plugin-react'
import { defineConfig, type ViteDevServer, type PreviewServer } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { tsImport } from 'tsx/esm/api'

async function workspace(server: ViteDevServer | PreviewServer) {
  const api = await tsImport('./api/workspace.ts', import.meta.url)
  server.middlewares.use('/api/workspace', async (req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'POST') {
        res.writeHead(405).end()
        return
      }
      const chunks: Buffer[] = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > 64000) {
          res.writeHead(413).end()
          return
        }
        chunks.push(chunk)
      }
      const response: Response = await api[req.method](
        new Request('http://localhost/api/workspace', {
          headers: req.headers as Record<string, string>,
          method: req.method,
          body: req.method === 'POST' ? Buffer.concat(chunks) : undefined,
        }),
      )
      res.writeHead(response.status, Object.fromEntries(response.headers)).end(await response.text())
    } catch {
      res.writeHead(500).end('{"error":"Workspace unavailable"}')
    }
  })
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    { name: 'workspace', configureServer: workspace, configurePreviewServer: workspace },
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: {
    host: '0.0.0.0',
    port: 4276,
    strictPort: true,
    hmr: { host: '127.0.0.1', clientPort: 4276 },
    fs: {
      deny: [
        '.env*',
        '**/.git/**',
        '**/.pglite*/**',
        '**/sandbox/**',
        '**/.vault/**',
        '**/worker/**',
        '**/*.pem',
        '**/*.key',
      ],
    },
  },
})
