/**
 * LEITOR DO PLANO DE CONTAS DA DOMÍNIO
 * ------------------------------------------------------------------
 * A Domínio não exporta o cadastro de contas em planilha: o caminho prático
 * é o RELATÓRIO "Plano de Contas" em PDF. Este leitor aceita o TEXTO desse
 * relatório (copiado do PDF e colado na tela, ou extraído com pdftotext) e
 * também linhas copiadas do Excel (separadas por tabulação).
 *
 * Linha de conta no relatório:
 *     Código  T  Classificação        Nome                 Grau
 *          4  S  1.1.1.01               CAIXA                 4
 *          5     1.1.1.01.00001          CAIXA GERAL           5
 *   T = "S" → sintética; vazio → analítica (aceita lançamento).
 *
 * Armadilhas tratadas (vistas no relatório real):
 *  - um "1" solto no começo da linha (artefato da listra do PDF);
 *  - o Grau some quando o nome é longo: o grau é calculado pela classificação;
 *  - cabeçalho "Empresa/Folha/C.N.P.J." repetido a cada página, rodapé
 *    "Sistema licenciado para..." e linhas em branco: ignorados.
 * Nada é descartado em silêncio: linhas não reconhecidas que parecem conta
 * voltam em `naoReconhecidas`, para conferência.
 * ------------------------------------------------------------------
 */
import type { ContaDominio } from '../config/tipos'

export interface ResultadoPlano {
  contas: ContaDominio[]
  /** Linhas com cara de conta que não deu para ler (número da linha + texto). */
  naoReconhecidas: { linha: number; texto: string }[]
  /** Problemas de consistência (duplicidade etc.). */
  erros: string[]
}

const CLASSIFICACAO = /^\d+(\.\d+)*$/
const CODIGO = /^\d+$/

/** Grau = quantidade de níveis da classificação ("1.1.1.01" → 4). */
export const grauDaClassificacao = (c: string) => c.split('.').length

/** Linhas de cabeçalho/rodapé do relatório que nunca são conta. */
const RUIDO = /^(EMPRESA|C\.?N\.?P\.?J|FOLHA|PLANO DE CONTAS|C[OÓ]DIGO\b|SISTEMA LICENCIADO|EMISS[AÃ]O|P[AÁ]GINA)/i

/** Lê UMA linha do relatório. Devolve null se não for linha de conta. */
export function lerLinhaPlano(linha: string): ContaDominio | null {
  // Linha vinda do Excel, no formato da aba Plano do modelo:
  // Reduzido | Classificação | Nome | Analítica (S/N)
  if (linha.includes('\t')) {
    const [red, cls, nome, tipo] = linha.split('\t').map((c) => c.trim())
    if (!CODIGO.test(red ?? '') || !CLASSIFICACAO.test(cls ?? '') || !nome) return null
    const t = (tipo ?? '').trim().toUpperCase()
    return { reduzido: red.replace(/^0+(?=\d)/, ''), classificacao: cls, nome, analitica: t.startsWith('S') || t === 'A' }
  }

  const tokens = linha.trim().split(/\s+/)
  if (tokens.length < 3) return null
  // Artefato: "1" solto antes do código ("1  5  1.1.1.01.00001 ...").
  if (CODIGO.test(tokens[0]) && CODIGO.test(tokens[1]) && (tokens[2] === 'S' || /\./.test(tokens[2]))) tokens.shift()

  const [codigo, ...resto] = tokens
  if (!CODIGO.test(codigo)) return null
  let sintetica = false
  if (resto[0] === 'S') {
    sintetica = true
    resto.shift()
  }
  const classificacao = resto.shift() ?? ''
  if (!CLASSIFICACAO.test(classificacao) || !resto.length) return null

  // Grau no fim é opcional: só é removido se bater com o grau da classificação.
  const grau = grauDaClassificacao(classificacao)
  if (resto.length > 1 && resto[resto.length - 1] === String(grau)) resto.pop()

  return { reduzido: codigo.replace(/^0+(?=\d)/, ''), classificacao, nome: resto.join(' '), analitica: !sintetica }
}

export function lerPlanoTexto(texto: string): ResultadoPlano {
  const contas: ContaDominio[] = []
  const naoReconhecidas: ResultadoPlano['naoReconhecidas'] = []
  texto.split(/\r?\n/).forEach((bruta, i) => {
    const l = bruta.replace(/ /g, ' ')
    if (!l.trim() || RUIDO.test(l.trim())) return
    const conta = lerLinhaPlano(l)
    if (conta) contas.push(conta)
    // Só reclama de linha que começa com número (cara de conta); texto solto é ruído do relatório.
    else if (/^\s*\d/.test(l)) naoReconhecidas.push({ linha: i + 1, texto: l.trim() })
  })
  return { contas, naoReconhecidas, erros: conferirPlano(contas) }
}

/** Consistência do plano: reduzido e classificação únicos; sintética com filhas. */
export function conferirPlano(contas: ContaDominio[]): string[] {
  const erros: string[] = []
  const repetidos = (chave: (c: ContaDominio) => string, nome: string) => {
    const vistos = new Set<string>()
    for (const c of contas) {
      const k = chave(c)
      if (vistos.has(k)) erros.push(`${nome} ${k} aparece mais de uma vez`)
      vistos.add(k)
    }
  }
  repetidos((c) => c.reduzido, 'Reduzido')
  repetidos((c) => c.classificacao, 'Classificação')
  const classificacoes = contas.map((c) => c.classificacao)
  for (const c of contas) {
    if (c.analitica && classificacoes.some((k) => k.startsWith(c.classificacao + '.'))) {
      erros.push(`Conta ${c.reduzido} (${c.classificacao}) está como analítica mas tem contas abaixo dela`)
    }
  }
  return erros
}
