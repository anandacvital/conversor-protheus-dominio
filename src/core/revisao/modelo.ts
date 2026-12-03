/**
 * REVISÃO DO MÊS — o que fica salvo no Drive (rascunho)
 * ------------------------------------------------------------------
 * As decisões da pessoa que revisa a conversão de um mês. Ficam em
 *   <CNPJ>_<NOME>/<ANO>/<MM-AAAA>/RASCUNHO_<MM-AAAA>.json
 * e são reaplicadas sobre a conversão sempre que o CTBA102 é reaberto:
 * fechar a aba não perde o trabalho, e nada fica no navegador.
 *
 * Decisões possíveis:
 *  - aprovar um documento em amarelo (fica registrado quem e quando);
 *  - excluir um documento (motivo obrigatório);
 *  - trocar a conta Domínio de uma partida (e, se quiser, propor a regra
 *    para o de/para da empresa);
 *  - incluir um lançamento avulso (motivo obrigatório).
 * ------------------------------------------------------------------
 */

export const VERSAO_RASCUNHO = 1

export interface Aprovacao {
  por: string
  em: string
  /**
   * "Retrato" do documento no momento da aprovação (contas e valores).
   * Se a conversão mudar depois (outra troca de conta, de/para alterado),
   * a aprovação deixa de valer e o documento volta para "a decidir".
   */
  assinatura: string
}

export interface Exclusao {
  motivo: string
  por: string
  em: string
}

export interface Troca {
  reduzido: string
  por: string
  em: string
  /** Conta Protheus da partida (para propor a regra). */
  contaProtheus: string
}

export interface Avulso {
  id: string
  /** "aaaa-mm-dd" */
  data: string
  contaDebito: string
  contaCredito: string
  valorCentavos: number
  historico: string
  motivo: string
  por: string
  em: string
}

/** Troca de conta que a pessoa pediu para virar regra no de/para. */
export interface PropostaRegra {
  contaProtheus: string
  reduzido: string
  /** Documento em que a troca foi feita (exemplo para quem aprova). */
  documento: string
  por: string
  em: string
  /** Preenchido quando a proposta foi gravada no de/para da empresa. */
  gravadaEm?: string
}

export interface Rascunho {
  versaoFormato: number
  cnpj: string
  /** "aaaa-mm" */
  periodo: string
  /** Identificação do CTBA102 revisado (nome + assinatura do conteúdo). */
  arquivo: { nome: string; assinatura: string }
  aprovacoes: Record<string, Aprovacao>
  exclusoes: Record<string, Exclusao>
  /** Chave: "<linha da planilha>|<D ou C>" (ver chavePartida). */
  trocas: Record<string, Troca>
  avulsos: Avulso[]
  propostas: PropostaRegra[]
  atualizadoPor: string
  atualizadoEm: string
}

export function rascunhoVazio(cnpj: string, periodo: string, arquivo: Rascunho['arquivo'], por: string): Rascunho {
  return {
    versaoFormato: VERSAO_RASCUNHO,
    cnpj,
    periodo,
    arquivo,
    aprovacoes: {},
    exclusoes: {},
    trocas: {},
    avulsos: [],
    propostas: [],
    atualizadoPor: por,
    atualizadoEm: new Date().toISOString(),
  }
}

/** "2026-05" → "05-2026" (como nas pastas e arquivos do Drive). */
export const mesAno = (periodo: string) => `${periodo.slice(5, 7)}-${periodo.slice(0, 4)}`

/**
 * Assinatura de um conteúdo (FNV-1a de 32 bits em hexadecimal). Não é
 * criptografia: só detecta se o CTBA102 reaberto é o mesmo do rascunho.
 */
export function assinar(texto: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}
