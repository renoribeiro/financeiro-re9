// Cria somente sessões das duas contas de teste JÁ existentes na cópia local.
// Não cria usuários, altera senhas ou concede perfis. Nunca usar em produção.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { createClient } from '@supabase/supabase-js'

const workdir = process.argv[2]
assert.ok(workdir, 'Informe a pasta da cópia local do Supabase.')
const status = JSON.parse(execFileSync('supabase', ['status', '-o', 'json', '--workdir', workdir], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }))
assert.equal(status.API_URL, 'http://127.0.0.1:56621')
const require = createRequire(new URL('../node_modules/@nuxtjs/supabase/package.json', import.meta.url))
const { createServerClient } = require('@supabase/ssr')
const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })

const server = createServer(async (req, res) => {
  const fixture = req.url === '/admin' ? 'admin.teste' : req.url === '/corretor' ? 'corretor.teste' : null
  if (!fixture || req.headers.host !== '127.0.0.1:3001') {
    res.writeHead(404).end()
    return
  }
  try {
    const email = `${fixture}@copia.local`
    const users = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 })
    assert.equal(users.error, null)
    assert.ok(users.data.users.some(user => user.email === email), 'A conta de teste precisa existir previamente.')
    const link = await admin.auth.admin.generateLink({ type: 'magiclink', email })
    assert.equal(link.error, null)
    const setCookies: string[] = []
    const client = createServerClient(status.API_URL, status.ANON_KEY, {
      auth: { autoRefreshToken: false, detectSessionInUrl: false },
      cookieOptions: { name: 'sb-127-auth-token', secure: false, sameSite: 'lax', path: '/' },
      cookies: {
        getAll: () => [],
        setAll: (cookies: Array<{ name: string; value: string; options: { maxAge?: number } }>) => {
          setCookies.push(...cookies.map(cookie => `${cookie.name}=${encodeURIComponent(cookie.value)}; Path=/; SameSite=Lax; Max-Age=${cookie.options.maxAge ?? 3600}`))
        },
      },
    })
    const verified = await client.auth.verifyOtp({ token_hash: link.data.properties.hashed_token, type: 'magiclink' })
    assert.equal(verified.error, null)
    assert.ok(setCookies.length)
    res.writeHead(302, {
      'Set-Cookie': setCookies,
      'Location': 'http://127.0.0.1:3000/dashboard',
      'Cache-Control': 'no-store',
    }).end()
  }
  catch {
    res.writeHead(500).end('Não foi possível iniciar a sessão da conta de teste local.')
  }
})
server.listen(3001, '127.0.0.1', () => console.log('Sessões locais de teste: http://127.0.0.1:3001/admin ou /corretor. Nenhuma credencial é exibida.'))
