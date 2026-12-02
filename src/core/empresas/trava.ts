/**
 * TRAVA DE EDIÇÃO POR EMPRESA
 * ------------------------------------------------------------------
 * Só uma pessoa edita a configuração de uma empresa por vez. A trava é um
 * arquivo _trava.json na pasta da empresa, com dono e validade (2 horas,
 * renovada a cada salvamento). Trava vencida pode ser assumida por outro.
 *
 * Por que além da comparação de versão? A comparação sozinha tem uma janela
 * em que dois salvamentos passam; e, sem trava, a segunda pessoa só descobre
 * o conflito depois de horas editando. A trava avisa ANTES de começar.
 * A comparação de versão continua valendo como segunda proteção.
 * ------------------------------------------------------------------
 */

export const VALIDADE_TRAVA_MS = 2 * 60 * 60 * 1000

export interface Trava {
  email: string
  nome: string
  desde: string
  ate: string
}

export type SituacaoTrava =
  | { tipo: 'livre' }
  | { tipo: 'minha'; trava: Trava }
  | { tipo: 'vencida'; trava: Trava }
  | { tipo: 'ocupada'; trava: Trava }

export function avaliarTrava(trava: Trava | null | undefined, email: string, agora = Date.now()): SituacaoTrava {
  if (!trava?.email) return { tipo: 'livre' }
  if (trava.email === email) return { tipo: 'minha', trava }
  if (Date.parse(trava.ate) <= agora) return { tipo: 'vencida', trava }
  return { tipo: 'ocupada', trava }
}

export function novaTrava(usuario: { email: string; nome: string }, agora = Date.now(), desde?: string): Trava {
  return {
    email: usuario.email,
    nome: usuario.nome,
    desde: desde ?? new Date(agora).toISOString(),
    ate: new Date(agora + VALIDADE_TRAVA_MS).toISOString(),
  }
}

/** Trava vazia = liberada (o arquivo continua existindo, com email vazio). */
export const TRAVA_LIVRE: Trava = { email: '', nome: '', desde: '', ate: '' }
