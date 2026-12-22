<script setup lang="ts">
import { passwordUpdateError } from '@/utils/authLink'

definePageMeta({ layout: 'blank' })
useHead({ title: 'Redefinir senha' })

const supabase = useSupabaseClient()
const { checking, ready, hasVerifiedSession } = useAuthLink('recovery')
const password = ref('')
const confirmation = ref('')
const loading = ref(false)
const error = ref('')
const success = ref(false)
const logoutError = ref(false)
const formRef = ref()

async function resetPassword() {
  if (loading.value)
    return
  const { valid } = await formRef.value?.validate()
  if (!valid || loading.value)
    return

  loading.value = true
  error.value = ''
  try {
    if (!await hasVerifiedSession()) {
      error.value = 'Este link não é válido ou expirou. Solicite uma nova recuperação de senha.'

      return
    }
    if (password.value !== confirmation.value) {
      error.value = 'As senhas não coincidem.'

      return
    }
    const { error: updateError } = await supabase.auth.updateUser({ password: password.value })
    if (updateError)
      throw updateError

    success.value = true
    password.value = ''
    confirmation.value = ''
    await finishLogout()
  }
  catch (caught) {
    error.value = passwordUpdateError(caught)
  }
  finally {
    loading.value = false
  }
}

async function finishLogout() {
  try {
    const { error: signOutError } = await supabase.auth.signOut()

    logoutError.value = Boolean(signOutError)
  }
  catch {
    logoutError.value = true
  }
}
</script>

<template>
  <main
    class="d-flex align-center justify-center pa-4"
    style="min-block-size: 100vh;"
    aria-labelledby="password-reset-title"
  >
    <VCard
      max-width="480"
      width="100%"
      class="pa-6"
    >
      <VCardTitle
        id="password-reset-title"
        tag="h1"
        class="text-h4 text-wrap"
      >
        Redefinir senha
      </VCardTitle>
      <VCardText>
        <VAlert
          v-if="success"
          type="success"
          variant="tonal"
          role="status"
          class="mb-4"
        >
          Senha atualizada com sucesso. {{ logoutError ? 'Não foi possível encerrar a sessão. Tente sair novamente.' : 'Entre novamente para continuar.' }}
        </VAlert>
        <VBtn
          v-if="success && logoutError"
          block
          class="mb-4"
          @click="finishLogout"
        >
          Encerrar sessão
        </VBtn>
        <VAlert
          v-if="error"
          type="error"
          variant="tonal"
          role="alert"
          class="mb-4"
          :text="error"
        />

        <p
          v-if="checking"
          role="status"
        >
          Verificando link seguro…
        </p>
        <template v-else-if="!success && ready">
          <p class="text-body-1 text-medium-emphasis mb-6">
            Escolha uma nova senha com pelo menos 12 caracteres.
          </p>
          <VForm
            ref="formRef"
            @submit.prevent="resetPassword"
          >
            <VTextField
              v-model="password"
              label="Nova senha"
              type="password"
              autocomplete="new-password"
              hint="Mínimo de 12 caracteres"
              persistent-hint
              required
              minlength="12"
              :rules="[requiredRule, value => String(value).length >= 12 || 'Use pelo menos 12 caracteres']"
              class="mb-4"
            />
            <VTextField
              v-model="confirmation"
              label="Confirme a nova senha"
              type="password"
              autocomplete="new-password"
              required
              :rules="[requiredRule]"
              class="mb-4"
            />
            <VBtn
              block
              type="submit"
              :loading="loading"
            >
              Atualizar senha
            </VBtn>
          </VForm>
        </template>
        <template v-else-if="!success">
          <VAlert
            type="warning"
            variant="tonal"
            class="mb-4"
            role="status"
          >
            Este link não é válido ou expirou. Solicite uma nova recuperação de senha.
          </VAlert>
          <VBtn
            to="/recuperar-senha"
            block
          >
            Solicitar novo link
          </VBtn>
        </template>
      </VCardText>
      <VCardActions class="justify-center pt-0">
        <VBtn
          to="/login"
          variant="text"
        >
          Voltar para o login
        </VBtn>
      </VCardActions>
    </VCard>
  </main>
</template>
