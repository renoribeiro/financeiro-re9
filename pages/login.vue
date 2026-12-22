<script setup lang="ts">
import { useTheme } from 'vuetify'
import { useAuthStore } from '@/stores/auth'
import logo from '@images/logo.svg?raw'
import authV1MaskDark from '@images/pages/auth-v1-mask-dark.png'
import authV1MaskLight from '@images/pages/auth-v1-mask-light.png'
import authV1Tree2 from '@images/pages/auth-v1-tree-2.png'
import authV1Tree from '@images/pages/auth-v1-tree.png'

const auth = useAuthStore()
const user = useSupabaseUser()

// Depois do login, a sessão do Supabase chega ao app de forma assíncrona. Ir
// para o Dashboard antes disso fazia a proteção de rota devolver o usuário ao
// login. Por isso navegamos só quando o usuário logado já está disponível.
const signedIn = ref(false)

watch([user, signedIn], ([current, done]) => {
  if (current && done)
    navigateTo('/dashboard')
}, { immediate: true })

const form = ref({
  email: '',
  password: '',
})

const error = ref<string | null>(null)
const loading = ref(false)
const formRef = ref()

async function onSubmit() {
  if (loading.value)
    return
  const { valid } = await formRef.value?.validate()
  if (!valid)
    return

  error.value = null
  loading.value = true
  try {
    await auth.login(form.value.email, form.value.password)
    signedIn.value = true
  }
  catch (e) {
    error.value = (e as Error).message === 'Invalid login credentials'
      ? 'E-mail ou senha inválidos.'
      : (e as Error).message || 'Não foi possível entrar.'
  }
  finally {
    loading.value = false
  }
}

const vuetifyTheme = useTheme()

const authThemeMask = computed(() => {
  return vuetifyTheme.global.name.value === 'light'
    ? authV1MaskLight
    : authV1MaskDark
})

const isPasswordVisible = ref(false)

definePageMeta({ layout: 'blank' })
</script>

<template>
  <!-- eslint-disable vue/no-v-html -->

  <main
    class="auth-wrapper d-flex align-center justify-center pa-4"
    aria-labelledby="login-title"
  >
    <VCard
      class="auth-card pa-4 pt-7"
      max-width="448"
    >
      <VCardItem class="justify-center">
        <NuxtLink
          to="/"
          class="d-flex align-center gap-3"
          aria-label="Página inicial da RE9 Finanças"
        >
          <!-- eslint-disable vue/no-v-html -->
          <div
            class="d-flex"
            v-html="logo"
          />
          <span class="font-weight-medium text-2xl text-uppercase">
            RE9 Finanças
          </span>
        </NuxtLink>
      </VCardItem>

      <VCardText class="pt-2">
        <h1
          id="login-title"
          class="text-h4 mb-1"
        >
          Bem-vindo à RE9 Finanças! 👋
        </h1>
        <p class="mb-0">
          Acesse sua conta para gerenciar as finanças da empresa
        </p>
      </VCardText>

      <VCardText>
        <VForm
          ref="formRef"
          @submit.prevent="onSubmit"
        >
          <VRow>
            <VCol
              v-if="error"
              cols="12"
              class="pb-0"
            >
              <VAlert
                type="error"
                variant="tonal"
                density="compact"
                :text="error"
              />
            </VCol>
            <!-- email -->
            <VCol cols="12">
              <VTextField
                :id="useId()"
                v-model="form.email"
                label="E-mail"
                type="email"
                placeholder="usuario@empresa.com.br"
                autocomplete="email"
                required
                :rules="[requiredRule, emailRule]"
              />
            </VCol>

            <!-- senha -->
            <VCol cols="12">
              <VTextField
                :id="useId()"
                v-model="form.password"
                label="Senha"
                placeholder="············"
                :type="isPasswordVisible ? 'text' : 'password'"
                autocomplete="current-password"
                required
                :rules="[requiredRule]"
                :append-inner-icon="isPasswordVisible ? 'ri-eye-off-line' : 'ri-eye-line'"
                @click:append-inner="isPasswordVisible = !isPasswordVisible"
              />

              <!-- lembrar -->
              <div class="d-flex align-center justify-space-between flex-wrap gap-y-2 my-6">
                <NuxtLink
                  class="text-primary"
                  to="/recuperar-senha"
                >
                  Esqueceu a senha?
                </NuxtLink>
              </div>

              <!-- botão entrar -->
              <VBtn
                block
                type="submit"
                :loading="loading"
              >
                Entrar
              </VBtn>
            </VCol>

            <!-- criar conta -->
            <VCol
              cols="12"
              class="text-center text-base"
            >
              <span>Precisa de acesso?</span>
              <NuxtLink
                class="text-primary ms-2"
                to="/register"
              >
                Entenda como receber um convite
              </NuxtLink>
            </VCol>
          </VRow>
        </VForm>
      </VCardText>
    </VCard>

    <VImg
      class="auth-footer-start-tree d-none d-md-block"
      :src="authV1Tree"
      :width="250"
    />

    <VImg
      :src="authV1Tree2"
      class="auth-footer-end-tree d-none d-md-block"
      :width="350"
    />

    <!-- bg img -->
    <VImg
      class="auth-footer-mask d-none d-md-block"
      :src="authThemeMask"
    />
  </main>
</template>

<style lang="scss">
@use "@core/scss/template/pages/page-auth";
</style>
