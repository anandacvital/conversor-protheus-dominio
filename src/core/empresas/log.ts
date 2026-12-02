/**
 * LOG DE ALTERAÇÕES (auditoria)
 * ------------------------------------------------------------------
 * Um arquivo por sessão de trabalho em _log/ (AAAA-MM-DD_HHMM_<usuario>.json).
 * Só quem abriu a sessão grava nele, e só acrescenta: dois usuários nunca
 * disputam o mesmo arquivo. Cada entrada diz quem, quando, em que empresa,
 * o que mudou (antes → depois).
 * ------------------------------------------------------------------
 */

export interface EntradaLog {
  quando: string
  email: string
  cnpj: string
  /** Ex.: "DEPARA_ALTERADO", "PLANO_IMPORTADO", "EMPRESA_CRIADA". */
  acao: string
  /** Chave do que mudou (ex.: conta Protheus). */
  chave?: string
  antes?: unknown
  depois?: unknown
  observacao?: string
}

export interface ArquivoLog {
  email: string
  inicio: string
  entradas: EntradaLog[]
}

/** Nome do arquivo de log da sessão. */
export function nomeArquivoLog(email: string, inicio: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  const d = `${inicio.getFullYear()}-${p(inicio.getMonth() + 1)}-${p(inicio.getDate())}_${p(inicio.getHours())}${p(inicio.getMinutes())}`
  const usuario = email.split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '')
  return `${d}_${usuario}.json`
}

/**
 * Diferenças entre duas listas (por chave), para registrar no log só o que
 * mudou ao salvar — e não a configuração inteira.
 */
export function diferencas<T>(antes: T[], depois: T[], chave: (x: T) => string): { chave: string; antes?: T; depois?: T }[] {
  const a = new Map(antes.map((x) => [chave(x), x]))
  const d = new Map(depois.map((x) => [chave(x), x]))
  const r: { chave: string; antes?: T; depois?: T }[] = []
  for (const [k, v] of d) {
    const velho = a.get(k)
    if (!velho) r.push({ chave: k, depois: v })
    else if (JSON.stringify(velho) !== JSON.stringify(v)) r.push({ chave: k, antes: velho, depois: v })
  }
  for (const [k, v] of a) if (!d.has(k)) r.push({ chave: k, antes: v })
  return r
}
