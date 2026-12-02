/**
 * SESSÃO GOOGLE COMPARTILHADA ENTRE AS ABAS
 * ------------------------------------------------------------------
 * Quem está logado e qual pasta raiz do Drive está em uso valem para todas
 * as telas (Empresas, Conversão, Diagnóstico). Fica só na memória da aba:
 * fechar a aba encerra a sessão. A pasta vai no endereço (?pasta=ID) para
 * o favorito já abrir a pasta certa.
 * ------------------------------------------------------------------
 */
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { LogSessao, type Usuario } from '../google/cadastro'

export interface Pasta {
  id: string
  nome: string
}

interface Sessao {
  usuario: Usuario | null
  pasta: Pasta | null
  setUsuario: (u: Usuario | null) => void
  usarPasta: (p: Pasta) => void
  /** Log de alterações desta sessão (existe quando há usuário e pasta). */
  log: LogSessao | null
}

const Contexto = createContext<Sessao | null>(null)

/** A pasta raiz pode vir no endereço (?pasta=ID). */
export const pastaDaUrl = () => new URLSearchParams(location.search).get('pasta')

export function SessaoProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null)
  const [pasta, setPasta] = useState<Pasta | null>(null)

  const usarPasta = (p: Pasta) => {
    setPasta(p)
    const url = new URL(location.href)
    url.searchParams.set('pasta', p.id)
    history.replaceState(null, '', url)
  }

  // Um log por combinação usuário + pasta (novo login = nova sessão de log).
  const log = useMemo(() => (usuario && pasta ? new LogSessao(pasta.id, usuario) : null), [usuario, pasta])

  return <Contexto.Provider value={{ usuario, pasta, setUsuario, usarPasta, log }}>{children}</Contexto.Provider>
}

export function useSessao(): Sessao {
  const s = useContext(Contexto)
  if (!s) throw new Error('useSessao fora do SessaoProvider')
  return s
}
