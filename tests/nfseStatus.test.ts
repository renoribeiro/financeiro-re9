import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { useFinanceStore } from '../stores/finance'

setActivePinia(createPinia())

const finance = useFinanceStore()
const runtime = globalThis as unknown as { $fetch: () => Promise<unknown> }
const previousFetch = runtime.$fetch
try {
  const configured = { configured: true, enabled: true, provider: 'ginfes', ambiente: 'producao' }

  runtime.$fetch = async () => configured
  assert.deepEqual(await finance.loadNfseStatus(), configured)
  assert.equal(finance.nfseStatusError, false)
  runtime.$fetch = async () => {
    throw new Error('network unavailable')
  }
  assert.equal(await finance.loadNfseStatus(true), null, 'erro não pode conservar status verde anterior nem inventar ambiente de homologação')
  assert.equal(finance.nfseStatusError, true)
  runtime.$fetch = async () => ({ configured: false, enabled: false, provider: 'ginfes', ambiente: 'homologacao' })
  assert.equal((await finance.loadNfseStatus(true))?.configured, false)
  assert.equal(finance.nfseStatusError, false, 'nova consulta bem-sucedida deve permitir sair do estado de erro')
  console.log('NFS-e status: 6 verificações passaram; nenhuma chamada fiscal executada.')
}
finally {
  runtime.$fetch = previousFetch
}
