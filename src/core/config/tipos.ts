/**
 * CONFIGURAÇÃO DE UMA EMPRESA
 * ------------------------------------------------------------------
 * Estes são os formatos dos JSON que ficam SOMENTE no Google Drive
 * (_config/<CNPJ>/...). O código conhece só o formato; os valores
 * (contas, itens, nomes) nunca ficam no repositório.
 * ------------------------------------------------------------------
 */

/** Uma conta do plano da Domínio (extraída do relatório "Contas"). */
export interface ContaDominio {
  /** Código reduzido (o que vai no arquivo de importação). */
  reduzido: string
  classificacao: string
  nome: string
  /** true = analítica (aceita lançamento); false = sintética. */
  analitica: boolean
}

/**
 * Situação de uma linha do de/para.
 * DIRETO e APROVADO convertem sem alerta; A_CONFIRMAR converte em amarelo;
 * PENDENTE bloqueia.
 */
export type StatusDePara = 'DIRETO' | 'APROVADO' | 'A_CONFIRMAR' | 'PENDENTE'

export interface RegraDePara {
  /** Conta do Protheus, só dígitos (ex.: 13 dígitos). */
  contaProtheus: string
  descricao?: string
  /** Reduzido da Domínio. Vazio enquanto PENDENTE. */
  reduzido: string
  status: StatusDePara
  /** Por que esta conta foi escolhida (texto livre). */
  criterio?: string
  aprovadoPor?: string
  /** "aaaa-mm-dd" */
  aprovadoEm?: string
}

/**
 * Mapa 1→N pelo Item Contábil (ex.: conta única de fornecedores no Protheus
 * aberta em contas individuais na Domínio).
 */
export interface MapaItemContabil {
  contaProtheus: string
  /** A partir deste ano usa a conta individual; antes, sempre a genérica. */
  anoIndividualizacao: number
  /** Reduzido da conta genérica (usada antes do ano acima, ou sem item mapeado). */
  contaGenerica: string
  /** Item Contábil → reduzido individual. */
  itens: Record<string, string>
}

/**
 * Mapa 1→N da despesa de depreciação: a conta única do Protheus é aberta
 * pela classe do bem, identificada pela contrapartida (depreciação acumulada).
 */
export interface MapaDepreciacao {
  /** Conta única de despesa de depreciação no Protheus. */
  contaProtheus: string
  /** Conta Protheus da depreciação acumulada da classe → reduzido da despesa na Domínio. */
  porContrapartida: Record<string, string>
}

export interface LoteExcluido {
  lote: string
  motivo: string
}

/** Sinalização em amarelo por padrão de histórico (ex.: recibo, título avulso). */
export interface Sinalizacao {
  nome: string
  /** Expressão regular aplicada ao histórico normalizado (maiúsculas, sem acento). */
  padrao: string
  mensagem: string
  /** Não sinaliza quando a conta débito Protheus estiver nesta lista. */
  excetoContaDebito?: string[]
}

export interface RegrasEmpresa {
  /** Lotes que não são importados (ex.: vêm da Escrita Fiscal ou da Folha). */
  lotesExcluidos: LoteExcluido[]
  apuracao: {
    /** Trechos de histórico que identificam apuração/zeramento. */
    padroesHistorico: string[]
    /** Lotes de encerramento. */
    lotesEncerramento: string[]
    /**
     * Anos em que a apuração É importada (ECD já transmitida: lançamentos
     * precisam ficar 100% iguais à ECD).
     */
    importarNosAnos: number[]
  }
  sinalizacoes: Sinalizacao[]
  /** Sufixo de rastreio do histórico. Marcadores: {lote} {sublote} {doc} {linha}. */
  sufixoRastreio: string
  /** Limite de caracteres do Complemento Histórico (medido na Etapa 0). */
  limiteComplemento?: number
}

export interface ConfigEmpresa {
  plano: ContaDominio[]
  depara: RegraDePara[]
  mapasItem: MapaItemContabil[]
  mapasDepreciacao: MapaDepreciacao[]
  regras: RegrasEmpresa
}

/**
 * Regras genéricas do grupo, usadas como ponto de partida de uma empresa
 * nova. São convenções do Protheus, não dados de empresa.
 */
export const REGRAS_PADRAO: RegrasEmpresa = {
  lotesExcluidos: [],
  apuracao: {
    // "TRANSFERENCIA PARA RESULTADO (DO EXERCICIO)": formato dos zeramentos
    // trimestrais visto nos arquivos reais (o lote de encerramento muda de
    // empresa para empresa; o histórico é critério mais estável).
    padroesHistorico: ['APURACAO DO RESULTADO', 'APURACAO DE RESULTADO', 'ZERAMENTO', 'TRANSFERENCIA PARA RESULTADO'],
    lotesEncerramento: [],
    importarNosAnos: [],
  },
  sinalizacoes: [
    { nome: 'REC', padrao: '\\bR\\s*/\\s*\\d+', mensagem: 'Recibo (série R): não vem pela Escrita. Confirmar lançamento avulso.' },
    { nome: 'INC. CP', padrao: '\\bINC\\.?\\s*CP\\b', mensagem: 'Título a pagar avulso (INC. CP), sem NF. Confirmar.' },
    { nome: 'INC. CR', padrao: '\\bINC\\.?\\s*CR\\b', mensagem: 'Título a receber avulso (INC. CR), sem NF. Confirmar.' },
    { nome: 'PARCELA', padrao: 'LIQUIDACAO DE PARCELA', mensagem: 'Parcela de empréstimo: conferir juros × principal.' },
    { nome: 'PIX', padrao: '\\bPIX\\b', mensagem: 'PIX: conferir contrapartida (pessoa física, grupo econômico).' },
    { nome: 'NF NAO IDENTIFICADA', padrao: 'NF NAO IDENTIFICADA', mensagem: 'NF não identificada: decisão manual.' },
  ],
  sufixoRastreio: ' - PROT L{lote} D{doc}',
}
