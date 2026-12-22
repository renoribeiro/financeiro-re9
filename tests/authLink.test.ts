import assert from 'node:assert/strict'
import { passwordUpdateError, verifyAuthLink } from '../utils/authLink'

function fixture(options: { recovery?: boolean; error?: boolean; throws?: boolean } = {}) {
  let callback: (event: string) => void = () => {}
  const calls: string[] = []

  const result = () => options.error
    ? { data: { user: null }, error: { code: 'otp_expired' } }
    : { data: { user: { id: 'test-user' } }, error: null }

  const auth = {
    onAuthStateChange(fn: typeof callback) {
      callback = fn

      return { data: { subscription: { unsubscribe: () => calls.push('unsubscribe') } } }
    },
    async exchangeCodeForSession() {
      calls.push('exchange')
      if (options.throws)
        throw new Error('network unavailable')
      callback(options.recovery ? 'PASSWORD_RECOVERY' : 'SIGNED_IN')

      return result()
    },
    async verifyOtp(input: { type: string }) {
      calls.push(input.type)

      return result()
    },
    async setSession() {
      calls.push('setSession')

      return result()
    },
  } as unknown as Parameters<typeof verifyAuthLink>[0]

  return { auth, calls }
}

const base = 'https://test.invalid/redefinir-senha'
const existing = fixture()

assert.equal(await verifyAuthLink(existing.auth, new URL(base), 'recovery'), null, 'sessão prévia não libera a troca sem link')
assert.deepEqual(existing.calls, [])

const valid = fixture({ recovery: true })

assert.equal(await verifyAuthLink(valid.auth, new URL(`${base}?code=test-code`), 'recovery'), 'test-user')
assert.deepEqual(valid.calls, ['exchange', 'unsubscribe'])
assert.equal(await verifyAuthLink(fixture().auth, new URL(`${base}?code=invite-code`), 'recovery'), null, 'código de login/convite não é recuperação')
assert.equal(await verifyAuthLink(fixture().auth, new URL(`${base}?code=invite-code`), 'invite'), 'test-user')
assert.equal(await verifyAuthLink(fixture({ error: true }).auth, new URL(`${base}?code=expired`), 'recovery'), null, 'código expirado não aproveita sessão anterior')

const failed = fixture({ throws: true })

await assert.rejects(verifyAuthLink(failed.auth, new URL(`${base}?code=test-code`), 'recovery'))
assert.deepEqual(failed.calls, ['exchange', 'unsubscribe'], 'listener sempre removido em falha')

const otp = fixture()

assert.equal(await verifyAuthLink(otp.auth, new URL(`${base}?token_hash=test-hash&type=recovery`), 'recovery'), 'test-user')
assert.deepEqual(otp.calls, ['recovery'])
assert.equal(await verifyAuthLink(fixture().auth, new URL(`${base}?token_hash=test-hash&type=invite`), 'recovery'), null)
assert.equal(await verifyAuthLink(fixture().auth, new URL(`${base}#type=recovery`), 'recovery'), null)
assert.equal(await verifyAuthLink(fixture().auth, new URL(`${base}#type=recovery&access_token=test-access&refresh_token=test-refresh`), 'recovery'), 'test-user')
assert.equal(await verifyAuthLink(fixture({ error: true }).auth, new URL(`${base}#type=recovery&access_token=test-access&refresh_token=test-refresh`), 'recovery'), null)
assert.equal(await verifyAuthLink(fixture().auth, new URL(`${base}?error_code=otp_expired&code=test-code`), 'recovery'), null)
assert.equal(await verifyAuthLink(fixture().auth, new URL(`${base}#error=access_denied`), 'recovery'), null)
assert.equal(passwordUpdateError({ code: 'same_password' }), 'Escolha uma senha diferente da atual.')
assert.ok(!passwordUpdateError(new Error('secret provider detail')).includes('secret'))
console.log('Auth links: 17 verificações passaram.')
