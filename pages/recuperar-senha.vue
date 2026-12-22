<script setup lang="ts">
definePageMeta({ layout: 'blank' })
useHead({ title: 'Recuperar senha' })

const supabase = useSupabaseClient()
const email = ref('')
const loading = ref(false)
const submitted = ref(false)
const error = ref('')
const formRef = ref()

async function requestRecovery() {
  const { valid } = await formRef.value?.validate()
  if (!valid || loading.value)
    return

  loading.value = true
  error.value = ''
  try {
    const redirectTo = new URL('/redefinir-senha', window.location.origin).toString()
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.value.trim(), { redirectTo })
    if (resetError)
      throw resetError

    // Mensagem neutra: não expõe se o e-mail possui conta na plataforma.
    submitted.value = true
  }
  catch {
    error.value = 'Não foi possível solicitar a recuperação agora. Aguarde alguns minutos e tente novamente.'
  }
  finally {
    loading.value = false
  }
}
</script>

<template>
  <main
    class="d-flex align-center justify-center pa-4"
    style="min-block-size: 100vh;"
    aria-labelledby="password-recovery-title"
  >
    <VCard
      max-width="480"
      width="100%"
      class="pa-6"
    >
      <VCardTitle
        id="password-recovery-title"
        tag="h1"
        class="text-h4 text-wrap"
      >
        Recuperar senha
      </VCardTitle>
      <VCardText>
        <p class="text-body-1 text-medium-emphasis mb-6">
          Informe seu e-mail. Se houver uma conta vinculada, enviaremos um link seguro para redefinir a senha.
        </p>

        <VAlert
          v-if="submitted"
          type="success"
          variant="tonal"
          role="status"
          class="mb-4"
        >
          Se o e-mail estiver cadastrado, você receberá as instruções em alguns minutos. Verifique também a caixa de spam.
        </VAlert>
        <VAlert
          v-if="error"
          type="error"
          variant="tonal"
          role="alert"
          class="mb-4"
          :text="error"
        />

        <VForm
          v-if="!submitted"
          ref="formRef"
          @submit.prevent="requestRecovery"
        >
          <VTextField
            v-model="email"
            label="E-mail"
            type="email"
            autocomplete="email"
            placeholder="usuario@empresa.com.br"
            required
            :rules="[requiredRule, emailRule]"
            class="mb-4"
          />
          <VBtn
            block
            type="submit"
            :loading="loading"
          >
            Enviar instruções
          </VBtn>
        </VForm>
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
