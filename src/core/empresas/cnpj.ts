/**
 * CNPJ — validação e formatação
 * ------------------------------------------------------------------
 * Aceita o CNPJ numérico e o ALFANUMÉRICO (IN RFB nº 2.229/2024, emitido a
 * partir de julho de 2026): as 12 primeiras posições podem ter letras
 * maiúsculas; os 2 dígitos verificadores continuam numéricos.
 * Cálculo do DV (módulo 11): cada caractere vale (código ASCII − 48), o que
 * mantém os números iguais (0–9) e faz A=17, B=18 ... Z=42.
 * ------------------------------------------------------------------
 */

/** Tira pontuação e passa para maiúsculas: "12.ABC.345/01DE-35" → "12ABC34501DE35". */
export function limparCnpj(v: unknown): string {
  return String(v ?? '')
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
}

function digitoVerificador(base: string): number {
  // Pesos de 2 a 9, da direita para a esquerda, recomeçando em 2.
  let soma = 0
  let peso = 2
  for (let i = base.length - 1; i >= 0; i--) {
    soma += (base.charCodeAt(i) - 48) * peso
    peso = peso === 9 ? 2 : peso + 1
  }
  const resto = soma % 11
  return resto < 2 ? 0 : 11 - resto
}

export function cnpjValido(v: unknown): boolean {
  const c = limparCnpj(v)
  if (!/^[0-9A-Z]{12}\d{2}$/.test(c)) return false
  if (/^(\d)\1{13}$/.test(c)) return false // 00000000000000, 11111111111111...
  const dv1 = digitoVerificador(c.slice(0, 12))
  const dv2 = digitoVerificador(c.slice(0, 12) + dv1)
  return c.endsWith(`${dv1}${dv2}`)
}

/** "12ABC34501DE35" → "12.ABC.345/01DE-35" */
export function formatarCnpj(v: unknown): string {
  const c = limparCnpj(v)
  if (c.length !== 14) return String(v ?? '')
  return `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8, 12)}-${c.slice(12)}`
}
