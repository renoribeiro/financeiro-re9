// Integração descartável: somente Auth e caixa de e-mail locais, sem permissões financeiras.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { parseEnv } from 'node:util'
import { createClient } from '@supabase/supabase-js'
import { verifyAuthLink } from '../utils/authLink'

const configPath = process.argv[2]
assert.ok(configPath, 'Informe o arquivo de ambiente da cópia local.')
const config = parseEnv(readFileSync(configPath, 'utf8'))
const url = config.SUPABASE_URL || config.NUXT_PUBLIC_SUPABASE_URL
assert.equal(url, 'http://127.0.0.1:56621', 'Este teste só aceita o Supabase local conhecido.')
const key = config.SUPABASE_KEY || config.NUXT_PUBLIC_SUPABASE_KEY
assert.ok(key)
const status = JSON.parse(execFileSync('supabase', ['status', '-o', 'json', '--workdir', dirname(configPath)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }))
assert.equal(status.API_URL, url)
const adminKey = status.SERVICE_ROLE_KEY
assert.ok(adminKey)
const admin = createClient(url, adminKey, { auth: { persistSession: false, autoRefreshToken: false } })
const storage = new Map<string, string>()
const client = createClient(url, key, {
  auth: {
    flowType: 'pkce', detectSessionInUrl: false, autoRefreshToken: false,
    storage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => { storage.set(key, value) }, removeItem: key => { storage.delete(key) } },
  },
})
const mailbox = `re9-recovery-${Date.now()}`
const email = `${mailbox}@example.test`
const originalPassword = randomBytes(24).toString('base64url')
const newPassword = randomBytes(24).toString('base64url')
let userId: string | undefined
try {
  const created = await admin.auth.admin.createUser({ email, password: originalPassword, email_confirm: true })
  assert.equal(created.error, null)
  userId = created.data.user?.id
  assert.ok(userId)
  const requested = await client.auth.resetPasswordForEmail(email, { redirectTo: 'http://127.0.0.1:3000/redefinir-senha' })
  assert.equal(requested.error, null)

  let messages: Array<{ ID: string; To: Array<{ Address: string }> }> = []
  for (let attempt = 0; attempt < 30 && !messages.length; attempt++) {
    const inbox = await (await fetch('http://127.0.0.1:56624/api/v1/messages')).json()
    messages = inbox.messages.filter((message: typeof messages[number]) => message.To.some(recipient => recipient.Address === email))
    if (!messages.length)
      await new Promise(resolve => setTimeout(resolve, 100))
  }
  assert.ok(messages.length, 'E-mail deve chegar à caixa local.')
  const message = await (await fetch(`http://127.0.0.1:56624/api/v1/message/${messages[0].ID}`)).json()
  const link = String(message.HTML).match(/href="([^"]+)"/)?.[1]?.replaceAll('&amp;', '&')
  assert.ok(link)
  assert.equal(new URL(link).origin, url, 'E-mail de teste não pode apontar para produção.')
  const response = await fetch(link, { redirect: 'manual' })
  const callback = new URL(response.headers.get('location')!)
  assert.equal(callback.origin, 'http://127.0.0.1:3000')
  assert.equal(callback.pathname, '/redefinir-senha')
  assert.equal(await verifyAuthLink(client.auth, callback, 'recovery'), userId, 'Link PKCE deve validar mesmo para usuário sem perfil financeiro.')
  assert.equal((await client.auth.updateUser({ password: newPassword })).error, null)
  assert.equal((await client.auth.signOut()).error, null)
  assert.equal((await client.auth.getSession()).data.session, null)
  assert.equal((await client.auth.signInWithPassword({ email, password: newPassword })).error, null)
  assert.ok((await client.auth.signInWithPassword({ email, password: originalPassword })).error)
  assert.equal(await verifyAuthLink(client.auth, new URL('http://127.0.0.1:3000/redefinir-senha'), 'recovery'), null, 'Sessão ativa não valida link ausente.')
  assert.equal(await verifyAuthLink(client.auth, callback, 'recovery'), null, 'Código consumido não pode ser reutilizado, mesmo com sessão ativa.')
  console.log('Auth local: e-mail capturado, redirect, PKCE, troca, logout, novo login e rejeição de reutilização passaram. Nenhum usuário real alterado.')
}
finally {
  await client.auth.signOut()
  if (userId)
    assert.equal((await admin.auth.admin.deleteUser(userId)).error, null)
  console.log('Usuário descartável local removido; nenhuma permissão financeira foi criada.')
}
