type LinkType = 'recovery' | 'invite'
interface LinkResult {
  data: { user: { id: string } | null }
  error: unknown
}

// Contrato mínimo para as versões do SDK usadas pelo módulo Nuxt e pelo app.
interface LinkAuth {
  onAuthStateChange: (callback: (event: string) => void) => { data: { subscription: { unsubscribe: () => void } } }
  exchangeCodeForSession: (code: string) => Promise<LinkResult>
  verifyOtp: (input: { token_hash: string; type: LinkType }) => Promise<LinkResult>
  setSession: (input: { access_token: string; refresh_token: string }) => Promise<LinkResult>
}

/** A sessão anterior nunca comprova que o link atual é válido. */
export async function verifyAuthLink(auth: LinkAuth, url: URL, type: LinkType): Promise<string | null> {
  const query = url.searchParams
  const hash = new URLSearchParams(url.hash.slice(1))
  if (query.has('error') || query.has('error_code') || hash.has('error') || hash.has('error_code'))
    return null

  const code = query.get('code')
  if (code) {
    let recovery = false

    const { data: listener } = auth.onAuthStateChange(event => {
      if (event === 'PASSWORD_RECOVERY')
        recovery = true
    })

    try {
      const { data, error } = await auth.exchangeCodeForSession(code)

      return !error && (type === 'invite' || recovery) ? data.user?.id ?? null : null
    }
    finally {
      listener.subscription.unsubscribe()
    }
  }

  const tokenHash = query.get('token_hash')
  if (tokenHash && query.get('type') === type) {
    const { data, error } = await auth.verifyOtp({ token_hash: tokenHash, type })

    return !error ? data.user?.id ?? null : null
  }

  const accessToken = hash.get('access_token')
  const refreshToken = hash.get('refresh_token')
  if (hash.get('type') === type && accessToken && refreshToken) {
    const { data, error } = await auth.setSession({ access_token: accessToken, refresh_token: refreshToken })

    return !error ? data.user?.id ?? null : null
  }

  return null
}

export function passwordUpdateError(error: unknown): string {
  const code = (error as { code?: string })?.code
  if (code === 'same_password')
    return 'Escolha uma senha diferente da atual.'
  if (code === 'weak_password')
    return 'A senha não atende aos requisitos de segurança. Escolha uma senha mais forte.'
  if (['session_not_found', 'refresh_token_not_found', 'otp_expired'].includes(code ?? ''))
    return 'A sessão expirou. Solicite um novo link.'

  return 'Não foi possível atualizar a senha. Tente novamente ou solicite um novo link.'
}
