/**
 * DADOS FICTÍCIOS PARA TESTES
 * Contas, itens, valores e textos inventados. Nenhum dado real de empresa.
 * Protheus: contas de 13 dígitos começando com 999 (não existem no plano real).
 * Domínio: reduzidos de 1 a 99.
 */
import { REGRAS_PADRAO, type ConfigEmpresa } from '../src/core/config/tipos'

export const C = {
  banco: '9990101010001',
  caixa: '9990101010002',
  fornecedores: '9992010101001',
  despesaGeral: '9994010101001',
  despesaDepreciacao: '9994040101001',
  deprecAcumMaquinas: '9991030101001',
  deprecAcumMoveis: '9991030101002',
  resultado: '9993030101001',
  semDePara: '9994999999999',
}

export const R = {
  banco: '10', caixa: '11', fornecedoresGenerica: '20', fornecedorA: '21',
  despesaGeral: '40', deprecMaquinas: '41', deprecMoveis: '42',
  acumMaquinas: '30', acumMoveis: '31', resultado: '50', sintetica: '1',
}

export function configFicticia(sobrescrever: Partial<ConfigEmpresa['regras']> = {}): ConfigEmpresa {
  const analitica = (reduzido: string, nome: string) => ({ reduzido, classificacao: `9.${reduzido}`, nome, analitica: true })
  return {
    plano: [
      { reduzido: R.sintetica, classificacao: '1', nome: 'ATIVO', analitica: false },
      analitica(R.banco, 'BANCO FICTICIO'),
      analitica(R.caixa, 'CAIXA'),
      analitica(R.fornecedoresGenerica, 'FORNECEDORES NACIONAIS'),
      analitica(R.fornecedorA, 'FORNECEDOR A'),
      analitica(R.despesaGeral, 'DESPESAS GERAIS'),
      analitica(R.deprecMaquinas, 'DEPRECIACAO MAQUINAS'),
      analitica(R.deprecMoveis, 'DEPRECIACAO MOVEIS'),
      analitica(R.acumMaquinas, '(-) DEPREC ACUM MAQUINAS'),
      analitica(R.acumMoveis, '(-) DEPREC ACUM MOVEIS'),
      analitica(R.resultado, 'APURACAO DO RESULTADO'),
    ],
    depara: [
      { contaProtheus: C.banco, reduzido: R.banco, status: 'DIRETO' },
      { contaProtheus: C.caixa, reduzido: R.caixa, status: 'APROVADO' },
      { contaProtheus: C.despesaGeral, reduzido: R.despesaGeral, status: 'A_CONFIRMAR' },
      { contaProtheus: C.deprecAcumMaquinas, reduzido: R.acumMaquinas, status: 'DIRETO' },
      { contaProtheus: C.deprecAcumMoveis, reduzido: R.acumMoveis, status: 'DIRETO' },
      { contaProtheus: C.resultado, reduzido: R.resultado, status: 'DIRETO' },
    ],
    mapasItem: [
      { contaProtheus: C.fornecedores, anoIndividualizacao: 2026, contaGenerica: R.fornecedoresGenerica, itens: { F001: R.fornecedorA } },
    ],
    mapasDepreciacao: [
      {
        contaProtheus: C.despesaDepreciacao,
        porContrapartida: { [C.deprecAcumMaquinas]: R.deprecMaquinas, [C.deprecAcumMoveis]: R.deprecMoveis },
      },
    ],
    regras: { ...REGRAS_PADRAO, ...sobrescrever },
  }
}

/** Uma linha do CTBA102 no formato da planilha (colunas base 0). */
export function linha(p: {
  data?: string
  lote?: string
  doc?: string
  linha?: string
  tipo: 'Debito' | 'Credito' | 'Partida Dobrada' | 'Cont.Hist'
  d?: string
  c?: string
  valor?: number | string
  hist?: string
  itemD?: string
  itemC?: string
}): unknown[] {
  return [
    '01', p.data ?? '15/01/2026', p.lote ?? '008850', '001', p.doc ?? '000001', p.linha ?? '001', '01', p.tipo,
    p.d ?? '', p.c ?? '', p.valor ?? '', p.hist ?? '', '', '', p.itemD ?? '', p.itemC ?? '',
  ]
}

/** Cabeçalho do CTBA102 ("Listagem do Browse"): só os nomes das colunas. */
export const CABECALHO_CTBA102 = [
  'Filial', 'Data Lcto', 'Numero Lote', 'Sub Lote', 'Numero Doc', 'Numero Linha', 'Moeda Lancto', 'Tipo Lcto',
  'Cta Debito', 'Cta Credito', 'Valor', 'Hist Lanc', 'C Custo Deb', 'C Custo Crd', 'Item Conta D', 'Item Conta C',
  'Cod Cl Val D', 'Cod Cl Val C', 'Empresa Orig', 'Filial Orig', 'Origem', 'Status Conf.', 'Obs Conf', 'Nro Diario',
  'Estorno/Canc', 'Estorno',
]

/** Planilha completa: linha de título + cabeçalho + dados (dados a partir da linha 3). */
export const planilha = (...linhas: unknown[][]): unknown[][] => [['Listagem do Browse'], CABECALHO_CTBA102, ...linhas]

/** Exportação SEM a linha de título: cabeçalho na linha 1, dados a partir da 2. */
export const planilhaSemTitulo = (...linhas: unknown[][]): unknown[][] => [CABECALHO_CTBA102, ...linhas]
