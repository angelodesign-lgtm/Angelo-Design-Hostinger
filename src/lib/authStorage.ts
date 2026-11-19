import PocketBase, { BaseAuthStore, type RecordModel } from 'pocketbase'

// Armazenamento híbrido para "Permanecer conectado neste dispositivo":
// - Marcado    → auth em localStorage (sobrevive a fechar o navegador).
// - Desmarcado → auth em sessionStorage (encerra ao fechar a aba).
// No boot o sessionStorage tem prioridade (sessão mais recente da aba);
// sem ele, cai no localStorage. A chave é a mesma que o PocketBase usa por
// padrão (pocketbase_auth), para compatibilidade com sessões já existentes.
export const AUTH_STORAGE_KEY = 'pocketbase_auth'
const PERSIST_FLAG_KEY = 'angelo_auth_persist'

function readStore(store: Storage): string | null {
  try {
    return store.getItem(AUTH_STORAGE_KEY)
  } catch {
    return null
  }
}

function writeStore(store: Storage, value: string | null) {
  try {
    if (value === null) store.removeItem(AUTH_STORAGE_KEY)
    else store.setItem(AUTH_STORAGE_KEY, value)
  } catch {
    // storage indisponível (modo privado, quota): mantém só em memória
  }
}

/** AuthStore do PocketBase que escolhe localStorage OU sessionStorage. */
class HybridAuthStore extends BaseAuthStore {
  private useSession: boolean

  constructor(useSession: boolean) {
    super()
    this.useSession = useSession
    const raw = readStore(window.sessionStorage) ?? readStore(window.localStorage)
    if (raw) {
      try {
        // Mesma desserialização do LocalAuthStore do SDK.
        const decoded = JSON.parse(raw) as { token?: string; record?: RecordModel | null }
        this.save(decoded.token ?? '', decoded.record ?? null)
      } catch {
        /* payload corrompido: segue sem sessão */
      }
    }
  }

  save(token: string, record: RecordModel | null) {
    super.save(token, record)
    writeStore(
      this.useSession ? window.sessionStorage : window.localStorage,
      JSON.stringify({ token, record }),
    )
    // Garante que o outro storage não fique com sessão velha.
    writeStore(this.useSession ? window.localStorage : window.sessionStorage, null)
  }

  clear() {
    super.clear()
    writeStore(window.sessionStorage, null)
    writeStore(window.localStorage, null)
  }
}

/**
 * Escolhe onde o PRÓXIMO login grava a sessão. Chamado no boot (restaura do
 * sessionStorage quando é a sessão viva da aba) e antes de cada login.
 */
export function setLoginPersistence(persist: boolean) {
  try {
    window.sessionStorage.setItem(PERSIST_FLAG_KEY, persist ? '1' : '0')
  } catch {
    /* noop */
  }
}

/** Persistência escolhida nesta aba (default: true — permanecer conectado). */
export function getLoginPersistence(): boolean {
  try {
    return window.sessionStorage.getItem(PERSIST_FLAG_KEY) !== '0'
  } catch {
    return true
  }
}

/**
 * Cria o authStore híbrido no boot: se há sessão no sessionStorage desta aba,
 * ela vence (e continua em sessionStorage); senão restaura a "permanente" do
 * localStorage (e novos logins, sem flag, também vão para o localStorage).
 */
export function createHybridAuthStore(): BaseAuthStore {
  const hasSessionScope = readStore(window.sessionStorage) !== null
  const flag = (() => {
    try {
      const v = window.sessionStorage.getItem(PERSIST_FLAG_KEY)
      return v === null ? null : v === '1'
    } catch {
      return null
    }
  })()
  const useSession = hasSessionScope ? true : flag === false
  return new HybridAuthStore(useSession)
}

/** Liga a persistência ao cliente (usado pelo AuthContext ao logar). */
export function applyLoginPersistence(pbClient: PocketBase, persist: boolean) {
  setLoginPersistence(persist)
  // Re-grava o token atual no storage correto (troca localStorage↔sessionStorage).
  const store = pbClient.authStore as HybridAuthStore
  store.save(pbClient.authStore.token, pbClient.authStore.record)
}
