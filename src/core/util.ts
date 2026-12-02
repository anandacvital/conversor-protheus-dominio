/**
 * UTILIDADES COMUNS DO MOTOR
 * Funções pequenas e puras (sem tela, sem Drive), usadas em vários módulos.
 */

/** Remove acentos, passa para maiúsculas e junta espaços: "Débito " → "DEBITO". */
export function normalizarTexto(s: unknown): string {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** Só os dígitos de uma conta: "1.01.01.01.0001" → "10101010001". */
export const somenteDigitos = (s: unknown) => String(s ?? '').replace(/\D/g, '')

/**
 * Converte um valor da planilha em centavos (inteiro).
 * Aceita número (1234.56) ou texto brasileiro ("1.234,56").
 * Devolve null se não for um valor.
 */
export function paraCentavos(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) : null
  const t = String(v ?? '').trim()
  if (!t) return null
  const limpo = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t
  const n = Number(limpo.replace(/[^\d.-]/g, ''))
  return Number.isFinite(n) && /\d/.test(limpo) ? Math.round(n * 100) : null
}

/**
 * Converte a data da planilha em "aaaa-mm-dd".
 * Aceita: objeto Date, número de série do Excel (ex.: 46023) ou texto "dd/mm/aaaa".
 */
export function paraDataIso(v: unknown): string | null {
  if (v instanceof Date && !isNaN(v.getTime())) {
    // O leitor de planilhas entrega as datas à meia-noite UTC: usamos os campos UTC
    // (com os campos locais, no fuso do Brasil a data voltaria um dia).
    return v.toISOString().slice(0, 10)
  }
  if (typeof v === 'number' && v > 20000 && v < 80000) {
    // Série do Excel: dias desde 30/12/1899.
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000)
    return d.toISOString().slice(0, 10)
  }
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(String(v ?? '').trim())
  if (m) {
    const ano = m[3].length === 2 ? `20${m[3]}` : m[3]
    return `${ano}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  }
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v ?? '').trim())
  return iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : null
}

export const anoDe = (dataIso: string) => Number(dataIso.slice(0, 4))
export const periodoDe = (dataIso: string) => dataIso.slice(0, 7) // "aaaa-mm"

/** Formata centavos para leitura humana: 123456 → "1.234,56". */
export function formatarMoeda(centavos: number): string {
  return (centavos / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
