/**
 * HISTÓRICO (Complemento Histórico da Domínio)
 * ------------------------------------------------------------------
 * Regras da especificação:
 *  - nunca usar "|" (quebra a ECD): troca por espaço;
 *  - sem quebras de linha e sem espaços duplos;
 *  - ";" é o separador do CSV: se ficasse no texto, deslocaria as colunas.
 *    Trocamos por ",";
 *  - o sufixo de rastreio (ex.: " - PROT L008850 D000123") NUNCA é cortado:
 *    se houver limite de tamanho, o texto do histórico é que é encurtado.
 * Toda correção é devolvida em `correcoes`, para ir ao log.
 * ------------------------------------------------------------------
 */

export interface HistoricoLimpo {
  texto: string
  correcoes: string[]
}

export function limparHistorico(original: string): HistoricoLimpo {
  const correcoes: string[] = []
  let texto = original

  if (texto.includes('|')) {
    texto = texto.replaceAll('|', ' ')
    correcoes.push('"|" substituído por espaço')
  }
  if (texto.includes(';')) {
    texto = texto.replaceAll(';', ',')
    correcoes.push('";" substituído por ","')
  }
  if (/[\r\n\t]/.test(texto)) {
    texto = texto.replace(/[\r\n\t]+/g, ' ')
    correcoes.push('quebra de linha removida')
  }
  texto = texto.replace(/ {2,}/g, ' ').trim()

  return { texto, correcoes }
}

/**
 * Monta "<histórico><sufixo>" respeitando o limite de caracteres.
 * Se `limite` for indefinido, não corta nada.
 */
export function montarComplemento(
  historico: string,
  sufixo: string,
  limite?: number,
): HistoricoLimpo {
  const h = limparHistorico(historico)
  const s = limparHistorico(sufixo)
  // O sufixo começa com " - ": preservamos o espaço inicial ao juntar.
  const sufixoFinal = s.texto ? (sufixo.startsWith(' ') ? ' ' : '') + s.texto : ''
  const correcoes = [...h.correcoes, ...s.correcoes]

  let corpo = h.texto
  if (limite !== undefined && corpo.length + sufixoFinal.length > limite) {
    const espaco = Math.max(0, limite - sufixoFinal.length)
    corpo = corpo.slice(0, espaco).trimEnd()
    correcoes.push(`histórico encurtado para caber em ${limite} caracteres (rastreio preservado)`)
  }
  return { texto: (corpo + sufixoFinal).trim(), correcoes }
}
