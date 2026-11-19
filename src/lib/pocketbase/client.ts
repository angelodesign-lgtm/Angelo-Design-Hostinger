import PocketBase from 'pocketbase'
import { applyLoginPersistence, createHybridAuthStore } from '@/lib/authStorage'

// AuthStore híbrido: "Permanecer conectado" gravar em localStorage;
// desmarcado, sessionStorage (encerra ao fechar a aba). No boot restaura
// do sessionStorage primeiro, senão do localStorage.
const pb = new PocketBase(import.meta.env.VITE_POCKETBASE_URL, createHybridAuthStore())
pb.autoCancellation(false)
applyLoginPersistence(pb, true)

export default pb
