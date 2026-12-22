// ============================================================================
// Proteção de rota: usuários não autenticados só acessam login/register.
// O estado de autenticação vem da sessão do Supabase (useSupabaseUser),
// restaurada do cookie tanto no SSR quanto no cliente.
// ============================================================================

const publicPages = new Set(['/login', '/register', '/aceitar-convite', '/recuperar-senha', '/redefinir-senha'])

export default defineNuxtRouteMiddleware(to => {
  const user = useSupabaseUser()

  if (!user.value && !publicPages.has(to.path))
    return navigateTo('/login')

  // Convites e recuperação de senha podem ter uma sessão temporária criada pelo
  // link do Supabase; nesse caso, nunca redirecionamos antes de concluir o fluxo.
  if (user.value && publicPages.has(to.path) && !['/aceitar-convite', '/redefinir-senha'].includes(to.path))
    return navigateTo('/dashboard')
})
