/**
 * CODIFICAÇÃO WINDOWS-1252 (o "latin-1" que a Domínio espera)
 * ------------------------------------------------------------------
 * O navegador só sabe gravar texto em UTF-8. A Domínio lê o arquivo em
 * Windows-1252: se mandarmos UTF-8, "AÇÃO" vira "AÃ‡ÃƒO" no histórico.
 * Por isso convertemos cada caractere para o byte correspondente.
 *
 * - Caracteres de 0x00–0x7F e 0xA0–0xFF são iguais ao Unicode.
 * - A faixa 0x80–0x9F tem símbolos especiais (€, aspas curvas, travessão...).
 * - Caractere que não existe no Windows-1252 (ex.: emoji) é trocado por uma
 *   versão sem acento, ou por "?" — e isso é informado em `substituidos`,
 *   para nunca acontecer em silêncio.
 * ------------------------------------------------------------------
 */

/** Símbolos da faixa 0x80–0x9F do Windows-1252 → byte. */
const ESPECIAIS: Record<string, number> = {
  '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87,
  'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e,
  '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97,
  '˜': 0x98, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f,
}

export interface ResultadoCodificacao {
  bytes: Uint8Array
  /** Caracteres que não existem no Windows-1252 e foram substituídos. */
  substituidos: string[]
}

/** Converte um caractere em byte Windows-1252, ou `undefined` se não existir. */
function byteDe(caractere: string): number | undefined {
  const codigo = caractere.codePointAt(0)!
  if (codigo <= 0x7f || (codigo >= 0xa0 && codigo <= 0xff)) return codigo
  return ESPECIAIS[caractere]
}

export function codificarWindows1252(texto: string): ResultadoCodificacao {
  const bytes: number[] = []
  const substituidos = new Set<string>()

  for (const caractere of texto) {
    const b = byteDe(caractere)
    if (b !== undefined) {
      bytes.push(b)
      continue
    }
    // Tenta a versão sem acento/diacrítico (ex.: "ő" → "o").
    substituidos.add(caractere)
    const semAcento = caractere.normalize('NFD').replace(/[̀-ͯ]/g, '')
    for (const c of semAcento) bytes.push(byteDe(c) ?? 0x3f /* "?" */)
  }

  return { bytes: Uint8Array.from(bytes), substituidos: [...substituidos] }
}

/** Operação inversa: usada nos testes e para ler arquivos da Domínio. */
export function decodificarWindows1252(bytes: Uint8Array): string {
  return new TextDecoder('windows-1252').decode(bytes)
}
