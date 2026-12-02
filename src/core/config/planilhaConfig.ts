/**
 * CONFIGURAÇÃO DA EMPRESA A PARTIR DE UMA PLANILHA (modelo)
 * ------------------------------------------------------------------
 * Enquanto a tela de cadastro (Etapa 2) não existe, a configuração de uma
 * empresa pode ser montada numa planilha no modelo abaixo — que é também o
 * jeito mais rápido de trazer o de/para que já existe em Excel.
 * A planilha fica com você (ou no Drive), NUNCA no repositório.
 *
 * Abas e colunas (a 1ª linha de cada aba é o cabeçalho):
 *   Plano            Reduzido | Classificação | Nome | Analítica (S/N)
 *   DePara           Conta Protheus | Descrição | Reduzido Domínio | Status | Critério | Aprovado por | Aprovado em
 *   MapaItem         Conta Protheus | Ano individualização | Conta genérica | Item Contábil | Reduzido
 *   MapaDepreciacao  Conta despesa Protheus | Conta deprec. acumulada Protheus | Reduzido despesa
 *   LotesExcluidos   Lote | Motivo
 *   Parametros       Parâmetro | Valor
 * ------------------------------------------------------------------
 */
import { normalizarTexto, paraDataIso, somenteDigitos } from '../util'
import { REGRAS_PADRAO, type ConfigEmpresa, type MapaDepreciacao, type MapaItemContabil, type StatusDePara } from './tipos'

/** Cabeçalhos do modelo (usados para gerar a planilha em branco). */
export const MODELO_CONFIG: Record<string, string[]> = {
  Plano: ['Reduzido', 'Classificação', 'Nome', 'Analítica (S/N)'],
  DePara: ['Conta Protheus', 'Descrição', 'Reduzido Domínio', 'Status', 'Critério', 'Aprovado por', 'Aprovado em'],
  MapaItem: ['Conta Protheus', 'Ano individualização', 'Conta genérica', 'Item Contábil', 'Reduzido'],
  MapaDepreciacao: ['Conta despesa Protheus', 'Conta deprec. acumulada Protheus', 'Reduzido despesa'],
  LotesExcluidos: ['Lote', 'Motivo'],
  Parametros: ['Parâmetro', 'Valor'],
}

/** Parâmetros aceitos na aba Parametros (com explicação, para o modelo). */
export const PARAMETROS: Record<string, string> = {
  'Anos com apuração importada': 'Anos em que a ECD já foi transmitida e a apuração do Protheus É importada. Ex.: 2025;2024',
  'Lotes de encerramento': 'Lotes que identificam apuração/zeramento. Ex.: 009999',
  'Limite do Complemento Histórico': 'Número de caracteres medido no teste da Etapa 0. Vazio = sem limite',
  'Sufixo de rastreio': 'Padrão: " - PROT L{lote} D{doc}"',
}

const STATUS: Record<string, StatusDePara> = {
  DIRETO: 'DIRETO', APROVADO: 'APROVADO', 'A CONFIRMAR': 'A_CONFIRMAR', A_CONFIRMAR: 'A_CONFIRMAR', PENDENTE: 'PENDENTE',
}

const txt = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim())
/** Reduzido: só dígitos, sem zeros à esquerda ("0021" → "21"). */
const reduzido = (v: unknown) => somenteDigitos(v).replace(/^0+(?=\d)/, '')
const lista = (v: unknown) => txt(v).split(/[;,\s]+/).filter(Boolean)

export interface ResultadoConfig {
  config: ConfigEmpresa
  erros: string[]
}

/** @param abas nome da aba → linhas (a 1ª é o cabeçalho). */
export function lerPlanilhaConfig(abas: Record<string, unknown[][]>): ResultadoConfig {
  const erros: string[] = []
  const aba = (nome: string) => {
    const chave = Object.keys(abas).find((k) => normalizarTexto(k) === normalizarTexto(nome))
    return (chave ? abas[chave] : []).slice(1).filter((r) => r && r.some((c) => txt(c)))
  }

  const plano = aba('Plano').map((r, i) => {
    const red = reduzido(r[0])
    if (!red) erros.push(`Plano, linha ${i + 2}: reduzido vazio`)
    return { reduzido: red, classificacao: txt(r[1]), nome: txt(r[2]), analitica: normalizarTexto(r[3]).startsWith('S') || normalizarTexto(r[3]) === 'A' }
  })
  if (!plano.length) erros.push('Aba Plano vazia ou ausente: sem o plano da Domínio nada é validado')

  const depara = aba('DePara').map((r, i) => {
    const status = STATUS[normalizarTexto(r[3])]
    if (!status) erros.push(`DePara, linha ${i + 2}: status "${txt(r[3])}" inválido (use DIRETO, APROVADO, A CONFIRMAR ou PENDENTE)`)
    return {
      contaProtheus: somenteDigitos(r[0]),
      descricao: txt(r[1]),
      reduzido: reduzido(r[2]),
      status: status ?? 'PENDENTE',
      criterio: txt(r[4]) || undefined,
      aprovadoPor: txt(r[5]) || undefined,
      aprovadoEm: paraDataIso(r[6]) ?? undefined,
    }
  })
  const repetidas = depara.map((d) => d.contaProtheus).filter((c, i, a) => a.indexOf(c) !== i)
  ;[...new Set(repetidas)].forEach((c) => erros.push(`DePara: conta ${c} aparece mais de uma vez`))

  const mapasItem = new Map<string, MapaItemContabil>()
  aba('MapaItem').forEach((r, i) => {
    const conta = somenteDigitos(r[0])
    const ano = Number(txt(r[1]))
    if (!conta || !ano) {
      erros.push(`MapaItem, linha ${i + 2}: conta e ano são obrigatórios`)
      return
    }
    const m = mapasItem.get(conta) ?? { contaProtheus: conta, anoIndividualizacao: ano, contaGenerica: reduzido(r[2]), itens: {} }
    if (txt(r[3])) m.itens[txt(r[3])] = reduzido(r[4])
    mapasItem.set(conta, m)
  })

  const mapasDep = new Map<string, MapaDepreciacao>()
  aba('MapaDepreciacao').forEach((r) => {
    const conta = somenteDigitos(r[0])
    const m = mapasDep.get(conta) ?? { contaProtheus: conta, porContrapartida: {} }
    m.porContrapartida[somenteDigitos(r[1])] = reduzido(r[2])
    mapasDep.set(conta, m)
  })

  const lotesExcluidos = aba('LotesExcluidos').map((r) => ({ lote: txt(r[0]).padStart(6, '0'), motivo: txt(r[1]) || 'Configurado para não importar' }))

  const param = new Map(aba('Parametros').map((r) => [normalizarTexto(r[0]), r[1]]))
  const p = (nome: string) => param.get(normalizarTexto(nome))
  const limite = Number(txt(p('Limite do Complemento Histórico')))

  return {
    erros,
    config: {
      plano,
      depara,
      mapasItem: [...mapasItem.values()],
      mapasDepreciacao: [...mapasDep.values()],
      regras: {
        ...REGRAS_PADRAO,
        lotesExcluidos,
        apuracao: {
          ...REGRAS_PADRAO.apuracao,
          importarNosAnos: lista(p('Anos com apuração importada')).map(Number).filter(Boolean),
          lotesEncerramento: lista(p('Lotes de encerramento')),
        },
        limiteComplemento: limite > 0 ? limite : undefined,
        sufixoRastreio: txt(p('Sufixo de rastreio')) ? String(p('Sufixo de rastreio')) : REGRAS_PADRAO.sufixoRastreio,
      },
    },
  }
}
