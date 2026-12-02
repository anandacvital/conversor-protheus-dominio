/**
 * LOGIN GOOGLE (Google Identity Services)
 * ------------------------------------------------------------------
 * - O usuário entra com a própria conta Google; o app recebe um "token" que
 *   vale cerca de 1 hora e permite usar o Drive em nome dele.
 * - O token fica SÓ na memória desta aba. Fechou a aba, acabou: nada é
 *   gravado no navegador (sem localStorage, sem cookies do app).
 * - Quando o token está para vencer, `obterToken()` pede outro sem perder
 *   o trabalho da tela (o Google pode mostrar um pop-up rápido).
 * ------------------------------------------------------------------
 */
import { config } from '../config'

// Tipos mínimos da biblioteca do Google (carregada por <script>).
interface RespostaToken {
  access_token?: string
  expires_in?: number
  error?: string
  error_description?: string
}
interface ClienteToken {
  requestAccessToken(opcoes?: { prompt?: string }): void
  callback: (r: RespostaToken) => void
}
declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient(c: {
            client_id: string
            scope: string
            callback: (r: RespostaToken) => void
            error_callback?: (e: { type: string; message?: string }) => void
          }): ClienteToken
          revoke(token: string, feito?: () => void): void
        }
      }
    }
  }
}

let cliente: ClienteToken | null = null
let token: string | null = null
let validoAte = 0

/** Carrega um script externo uma única vez. */
export function carregarScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve()
    const s = document.createElement('script')
    s.src = src
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => reject(new Error(`Não foi possível carregar ${src}. Verifique a internet.`))
    document.head.appendChild(s)
  })
}

async function iniciarCliente(): Promise<ClienteToken> {
  if (cliente) return cliente
  if (!config.googleClientId) {
    throw new Error('Client ID do Google não configurado. Veja docs/CONFIGURAR_GOOGLE.md.')
  }
  await carregarScript('https://accounts.google.com/gsi/client')
  cliente = window.google!.accounts.oauth2.initTokenClient({
    client_id: config.googleClientId,
    scope: config.googleEscopo,
    callback: () => undefined, // substituído a cada pedido
    // Pop-up fechado ou bloqueado: sem isto o pedido ficaria esperando para sempre.
    error_callback: (e) => {
      const motivo: Record<string, string> = {
        popup_closed: 'A janela de login do Google foi fechada antes de terminar.',
        popup_failed_to_open: 'O navegador bloqueou a janela de login do Google. Permita pop-ups para este site.',
      }
      cancelarPendente?.(new Error(motivo[e.type] ?? `Login do Google falhou (${e.type}).`))
    },
  })
  return cliente
}

/** Recusa o pedido de token em andamento (usado quando o pop-up falha). */
let cancelarPendente: ((e: Error) => void) | null = null

/** Pede um token novo ao Google (abre o pop-up de login/consentimento). */
async function pedirToken(prompt: '' | 'consent'): Promise<string> {
  const c = await iniciarCliente()
  return new Promise((resolve, reject) => {
    cancelarPendente = (e) => {
      cancelarPendente = null
      reject(e)
    }
    c.callback = (r) => {
      cancelarPendente = null
      if (r.error || !r.access_token) {
        reject(new Error(r.error_description || r.error || 'Login cancelado'))
        return
      }
      token = r.access_token
      // Renova 5 minutos antes de vencer, por segurança.
      validoAte = Date.now() + ((r.expires_in ?? 3600) - 300) * 1000
      resolve(token)
    }
    c.requestAccessToken({ prompt })
  })
}

/** Primeiro login (mostra a tela de permissão do Google). */
export const entrar = () => pedirToken('consent')

/** Token válido para chamar o Drive; renova sozinho quando necessário. */
export async function obterToken(): Promise<string> {
  if (token && Date.now() < validoAte) return token
  return pedirToken('')
}

export const estaLogado = () => token !== null

/** Sai e revoga a permissão desta sessão. */
export function sair(): void {
  if (token && window.google) window.google.accounts.oauth2.revoke(token)
  token = null
  validoAte = 0
}
