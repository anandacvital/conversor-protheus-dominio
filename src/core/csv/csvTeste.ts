/**
 * CSV DE HOMOLOGAÇÃO (Etapa 0)
 * ------------------------------------------------------------------
 * Gera um arquivo pequeno para importar numa EMPRESA DE TESTE da Domínio e
 * confirmar, na prática, três coisas antes de construirmos o resto:
 *   1. o formato é aceito (cabeçalho, datas, valores, CRLF);
 *   2. acentos chegam corretos (codificação Windows-1252);
 *   3. qual é o limite real do "Complemento Histórico".
 *
 * Como ler o teste de limite: cada linha de régua tem marcas "P010", "P020"...
 * a cada 10 caracteres. Depois de importar, abra o lançamento na Domínio:
 * a última marca visível indica até onde o texto foi gravado.
 * O VALOR de cada linha identifica a régua: 1,00 = 100 caracteres,
 * 2,00 = 200, 2,55 = 255, 3,00 = 300, 5,00 = 500.
 * ------------------------------------------------------------------
 */
import type { LoteDominio } from './dominio'

export interface ParametrosCsvTeste {
  /** Data dos lançamentos (aaaa-mm-dd), dentro de um período aberto da empresa de teste. */
  data: string
  /** Código reduzido de uma conta analítica da empresa de teste. */
  contaA: string
  /** Código reduzido de outra conta analítica da empresa de teste. */
  contaB: string
}

export const TAMANHOS_REGUA = [100, 200, 255, 300, 500] as const

/** Texto de exatamente `tamanho` caracteres: "P010------P020------..." */
export function regua(tamanho: number): string {
  let s = ''
  for (let k = 1; s.length < tamanho; k++) s += `P${String(k * 10).padStart(3, '0')}------`
  return s.slice(0, tamanho)
}

export function montarLotesTeste({ data, contaA, contaB }: ParametrosCsvTeste): LoteDominio[] {
  const dobrada = (valorCentavos: number, complemento: string): LoteDominio => ({
    linhas: [{ data, contaDebito: contaA, contaCredito: contaB, valorCentavos, complemento }],
  })

  return [
    // 1. Partida dobrada em lote próprio (formato de 2 linhas do Protheus)
    dobrada(1000, 'TESTE 01 PARTIDA DOBRADA EM LOTE PROPRIO'),

    // 2. Lançamento com várias linhas: só partidas simples, D = C
    {
      linhas: [
        { data, contaDebito: contaA, valorCentavos: 2000, complemento: 'TESTE 02 SIMPLES DEBITO' },
        { data, contaCredito: contaB, valorCentavos: 1500, complemento: 'TESTE 02 SIMPLES CREDITO 1' },
        { data, contaCredito: contaB, valorCentavos: 500, complemento: 'TESTE 02 SIMPLES CREDITO 2' },
      ],
    },

    // 3. Acentos e símbolos comuns em histórico
    dobrada(3000, 'TESTE 03 ACENTUAÇÃO ÁÉÍÓÚ ÂÊÔ ÃÕ Ç À Ü Nº 1ª – FIM'),

    // 4. Caracteres proibidos: "|" e ";" devem chegar trocados por espaço e ","
    dobrada(4000, 'TESTE 04 PIPE | E PONTO E VIRGULA ; CORRIGIDOS'),

    // 5. Réguas para medir o limite do Complemento Histórico
    ...TAMANHOS_REGUA.map((t) => dobrada(t, regua(t))),
  ]
}
