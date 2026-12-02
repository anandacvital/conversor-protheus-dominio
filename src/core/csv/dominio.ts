/**
 * GERADOR DO ARQUIVO DE IMPORTAÇÃO DA DOMÍNIO
 * Leiaute: "Lançamentos Contábeis (Partida Simples/Múltiplas) (3.1)"
 * ------------------------------------------------------------------
 * Formato exigido:
 *  - separador ";", quebra de linha CRLF, codificação Windows-1252;
 *  - valor com vírgula decimal e sem separador de milhar (1234,56);
 *  - data dd/mm/aaaa; contas pelo código REDUZIDO da Domínio;
 *  - "Inicia Lote" = 1 na primeira linha de cada lote, vazio nas demais;
 *  - centros de custo vazios.
 *
 * Armadilhas da Domínio (aprendidas na prática) que este gerador IMPEDE:
 *  - partida dobrada dentro de lote com várias linhas faz a Domínio validar
 *    o lote pela metade ("valor a crédito diferente...");
 *  - linhas simples depois de uma dobrada no mesmo lote são IGNORADAS sem erro.
 *  Regra aplicada: lote com partida dobrada tem UMA linha só; lote com várias
 *  linhas tem só partidas simples e precisa fechar D = C.
 *
 * Valores em CENTAVOS (número inteiro): evita erros de arredondamento do
 * computador (ex.: 0,1 + 0,2 = 0,30000000000000004).
 * ------------------------------------------------------------------
 */
import { codificarWindows1252 } from './windows1252'
import { limparHistorico } from './historico'

export const CABECALHO_DOMINIO =
  'Data;Cód. Conta Debito;Cód. Conta Credito;Valor;Cód. Histórico;Complemento Histórico;' +
  'Inicia Lote;Código Matriz/Filial;Centro de Custo Débito;Centro de Custo Crédito'

/** Uma linha do arquivo da Domínio. */
export interface LinhaDominio {
  /** Data no formato ISO "aaaa-mm-dd". */
  data: string
  /** Código reduzido da conta a débito (vazio na partida simples a crédito). */
  contaDebito?: string
  /** Código reduzido da conta a crédito (vazio na partida simples a débito). */
  contaCredito?: string
  /** Valor em centavos, inteiro e positivo. */
  valorCentavos: number
  /** Código de histórico padrão da Domínio (ex.: 74 no saldo inicial). */
  codigoHistorico?: number
  /** Texto livre já com o sufixo de rastreio. */
  complemento: string
  /** Código da matriz/filial na Domínio, quando a empresa usar. */
  codigoFilial?: string
}

/** Um lote = um lançamento na Domínio. */
export interface LoteDominio {
  linhas: LinhaDominio[]
}

export interface ResultadoCsv {
  /** Texto do arquivo (para exibir na tela). */
  texto: string
  /** Bytes em Windows-1252, prontos para gravar no Drive. */
  bytes: Uint8Array
  /** Correções automáticas feitas (vão para o log). */
  avisos: string[]
}

/** Erro bloqueante: o arquivo NÃO é gerado. */
export class ErroLoteDominio extends Error {}

// --- Formatação -----------------------------------------------------------------

/** 123456 centavos → "1234,56" */
export function formatarValor(centavos: number): string {
  if (!Number.isInteger(centavos)) throw new ErroLoteDominio(`Valor não inteiro em centavos: ${centavos}`)
  const negativo = centavos < 0
  const abs = Math.abs(centavos)
  const reais = Math.floor(abs / 100)
  const cent = String(abs % 100).padStart(2, '0')
  return `${negativo ? '-' : ''}${reais},${cent}`
}

/** "2026-01-31" → "31/01/2026" */
export function formatarData(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) throw new ErroLoteDominio(`Data inválida: "${iso}" (esperado aaaa-mm-dd)`)
  return `${m[3]}/${m[2]}/${m[1]}`
}

// --- Validação ------------------------------------------------------------------

const ehDobrada = (l: LinhaDominio) => Boolean(l.contaDebito) && Boolean(l.contaCredito)

/**
 * Confere um lote antes de gerar. Lança ErroLoteDominio com a explicação
 * em português, apontando o número do lote (1 = primeiro).
 */
export function validarLote(lote: LoteDominio, numero: number): void {
  const onde = `Lote ${numero}`
  if (lote.linhas.length === 0) throw new ErroLoteDominio(`${onde}: lote vazio`)

  lote.linhas.forEach((l, i) => {
    if (!l.contaDebito && !l.contaCredito)
      throw new ErroLoteDominio(`${onde}, linha ${i + 1}: sem conta a débito nem a crédito`)
    if (!(l.valorCentavos > 0))
      throw new ErroLoteDominio(`${onde}, linha ${i + 1}: valor deve ser maior que zero`)
  })

  const temDobrada = lote.linhas.some(ehDobrada)
  if (temDobrada && lote.linhas.length > 1) {
    throw new ErroLoteDominio(
      `${onde}: partida dobrada misturada com outras linhas. ` +
        'A Domínio ignora as linhas seguintes sem avisar. ' +
        'Dobrada deve ficar em lote próprio; lançamentos com mais linhas, só em partidas simples.',
    )
  }
  if (!temDobrada) {
    const debito = lote.linhas.filter((l) => l.contaDebito).reduce((s, l) => s + l.valorCentavos, 0)
    const credito = lote.linhas.filter((l) => l.contaCredito).reduce((s, l) => s + l.valorCentavos, 0)
    if (debito !== credito) {
      throw new ErroLoteDominio(
        `${onde}: débito (${formatarValor(debito)}) diferente do crédito (${formatarValor(credito)})`,
      )
    }
  }
}

// --- Geração --------------------------------------------------------------------

export function gerarCsvDominio(lotes: LoteDominio[]): ResultadoCsv {
  const avisos: string[] = []
  const linhasTexto: string[] = [CABECALHO_DOMINIO]

  lotes.forEach((lote, idx) => {
    validarLote(lote, idx + 1)
    lote.linhas.forEach((l, i) => {
      const hist = limparHistorico(l.complemento)
      hist.correcoes.forEach((c) => avisos.push(`Lote ${idx + 1}, linha ${i + 1}: ${c}`))
      linhasTexto.push(
        [
          formatarData(l.data),
          l.contaDebito ?? '',
          l.contaCredito ?? '',
          formatarValor(l.valorCentavos),
          l.codigoHistorico ?? '',
          hist.texto,
          i === 0 ? '1' : '',
          l.codigoFilial ?? '',
          '', // centro de custo débito: não é levado do Protheus
          '', // centro de custo crédito: não é levado do Protheus
        ].join(';'),
      )
    })
  })

  const texto = linhasTexto.join('\r\n') + '\r\n'
  const { bytes, substituidos } = codificarWindows1252(texto)
  if (substituidos.length) {
    avisos.push(`Caracteres sem equivalente no Windows-1252 foram substituídos: ${substituidos.join(' ')}`)
  }
  return { texto, bytes, avisos }
}
