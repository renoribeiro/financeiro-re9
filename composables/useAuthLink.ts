import { verifyAuthLink } from '@/utils/authLink'

export function useAuthLink(type: 'recovery' | 'invite') {
  const supabase = useSupabaseClient()
  const checking = ref(true)
  const verifiedUserId = ref<string | null>(null)
  const ready = computed(() => Boolean(verifiedUserId.value))

  onMounted(async () => {
    try {
      verifiedUserId.value = await verifyAuthLink(supabase.auth, new URL(window.location.href), type)
    }
    catch {
      verifiedUserId.value = null
    }
    finally {
      // Códigos/tokens descartáveis não permanecem no histórico nem em links copiados.
      window.history.replaceState(window.history.state, '', window.location.pathname)
      checking.value = false
    }
  })

  async function hasVerifiedSession() {
    if (!verifiedUserId.value)
      return false

    try {
      const { data, error } = await supabase.auth.getUser()
      if (!error && data.user?.id === verifiedUserId.value)
        return true
    }
    catch {
      // Uma sessão incerta não autoriza atualizar a senha.
    }
    verifiedUserId.value = null

    return false
  }

  return { checking, ready, hasVerifiedSession }
}
