// Motor de conversão — inclui os casos obrigatórios:
// lote misto dobrada + simples, depreciação 1→N, apuração antes da
// depreciação e histórico com "|". Dados FICTÍCIOS.
import { describe, expect, it } from 'vitest'
import { converterDocumentos } from '../src/core/conversao/converter'
import { conferir } from '../src/core/conversao/conferencias'
import { gerarCsvDominio } from '../src/core/csv/dominio'
import { lerCtba102 } from '../src/core/protheus/leitorCtba102'
import { C, configFicticia, linha, planilha, R } from './fixtures'

/** Lê a planilha, converte e confere — como a tela fará. */
function processar(tabela: unknown[][], config = configFicticia(), opcoes = {}) {
  const leitura = lerCtba102(tabela)
  const docs = converterDocumentos(config, leitura.documentos, opcoes)
  return { leitura, docs, conf: conferir(leitura, docs) }
}

describe('montagem de lotes (armadilha da Domínio)', () => {
  it('documento com 1 D × 1 C vira PARTIDA DOBRADA em lote próprio', () => {
    const { docs } = processar(planilha(linha({ tipo: 'Partida Dobrada', d: C.caixa, c: C.banco, valor: 50, hist: 'SAQUE' })))
    expect(docs[0].status).toBe('VERDE')
    expect(docs[0].lotes).toEqual([
      { linhas: [{ data: '2026-01-15', contaDebito: R.caixa, contaCredito: R.banco, valorCentavos: 5000, complemento: 'SAQUE - PROT L008850 D000001' }] },
    ])
  })

  it('duas partidas simples de mesmo valor também viram dobrada', () => {
    const { docs } = processar(
      planilha(linha({ tipo: 'Debito', d: C.caixa, valor: 5 }), linha({ tipo: 'Credito', c: C.banco, valor: 5 })),
    )
    expect(docs[0].lotes[0].linhas).toHaveLength(1)
  })

  it('LOTE MISTO (dobrada + simples no Protheus) sai TODO em partidas simples, D = C, e a Domínio aceita', () => {
    const { docs, conf } = processar(
      planilha(
        linha({ tipo: 'Partida Dobrada', d: C.caixa, c: C.banco, valor: 100, hist: 'TRANSF' }),
        linha({ tipo: 'Debito', d: C.caixa, valor: 30, hist: 'PARTE 1' }),
        linha({ tipo: 'Credito', c: C.banco, valor: 30, hist: 'PARTE 2' }),
      ),
    )
    const linhas = docs[0].lotes[0].linhas
    expect(docs[0].lotes).toHaveLength(1)
    expect(linhas).toHaveLength(4)
    expect(linhas.every((l) => !(l.contaDebito && l.contaCredito))).toBe(true)
    expect(conf.podeGerarArquivo).toBe(true)
    expect(() => gerarCsvDominio(docs.flatMap((d) => d.lotes))).not.toThrow()
  })
})

describe('de/para e plano', () => {
  it('conta sem de/para fica VERMELHA, sem lote, e bloqueia o arquivo final', () => {
    const { docs, conf } = processar(planilha(linha({ tipo: 'Partida Dobrada', d: C.semDePara, c: C.banco, valor: 1 })))
    expect(docs[0].status).toBe('VERMELHO')
    expect(docs[0].lotes).toEqual([])
    expect(docs[0].mensagens.some((m) => m.texto.includes('sem de/para aprovado'))).toBe(true)
    expect(conf.podeGerarArquivo).toBe(false)
  })

  it('de/para apontando para conta sintética ou inexistente bloqueia', () => {
    const cfg = configFicticia()
    cfg.depara.push({ contaProtheus: C.semDePara, reduzido: R.sintetica, status: 'DIRETO' })
    const { docs } = processar(planilha(linha({ tipo: 'Partida Dobrada', d: C.semDePara, c: C.banco, valor: 1 })), cfg)
    expect(docs[0].status).toBe('VERMELHO')
    expect(docs[0].mensagens[0].texto).toMatch(/sintética/)
  })

  it('de/para A CONFIRMAR converte em AMARELO', () => {
    const { docs } = processar(planilha(linha({ tipo: 'Partida Dobrada', d: C.despesaGeral, c: C.banco, valor: 1 })))
    expect(docs[0].status).toBe('AMARELO')
    expect(docs[0].lotes).toHaveLength(1)
  })

  it('Item Contábil: genérica antes do ano de individualização, individual depois, genérica + alerta sem item mapeado', () => {
    const t = planilha(
      linha({ tipo: 'Partida Dobrada', data: '10/12/2025', doc: '000001', d: C.fornecedores, c: C.banco, valor: 1, itemD: 'F001' }),
      linha({ tipo: 'Partida Dobrada', doc: '2', d: C.fornecedores, c: C.banco, valor: 1, itemD: 'F001' }),
      linha({ tipo: 'Partida Dobrada', doc: '3', d: C.fornecedores, c: C.banco, valor: 1, itemD: 'F999' }),
    )
    const { docs } = processar(t)
    expect(docs.map((d) => d.lotes[0].linhas[0].contaDebito)).toEqual([R.fornecedoresGenerica, R.fornecedorA, R.fornecedoresGenerica])
    expect(docs.map((d) => d.status)).toEqual(['VERDE', 'VERDE', 'AMARELO'])
  })
})

describe('depreciação 1→N', () => {
  it('conta única de despesa é aberta pela classe (contrapartida) — dobrada', () => {
    const { docs } = processar(
      planilha(linha({ tipo: 'Partida Dobrada', d: C.despesaDepreciacao, c: C.deprecAcumMoveis, valor: 80 })),
    )
    expect(docs[0].lotes[0].linhas[0]).toMatchObject({ contaDebito: R.deprecMoveis, contaCredito: R.acumMoveis })
  })

  it('um débito de despesa contra duas classes é dividido por classe', () => {
    const { docs, conf } = processar(
      planilha(
        linha({ tipo: 'Debito', d: C.despesaDepreciacao, valor: 300 }),
        linha({ tipo: 'Credito', c: C.deprecAcumMaquinas, valor: 100 }),
        linha({ tipo: 'Credito', c: C.deprecAcumMoveis, valor: 200 }),
      ),
    )
    const debitos = docs[0].lotes[0].linhas.filter((l) => l.contaDebito)
    expect(debitos.map((l) => [l.contaDebito, l.valorCentavos])).toEqual([
      [R.deprecMaquinas, 10000],
      [R.deprecMoveis, 20000],
    ])
    expect(conf.podeGerarArquivo).toBe(true)
  })

  it('sem contrapartida de classe identificável → VERMELHO', () => {
    const { docs } = processar(planilha(linha({ tipo: 'Partida Dobrada', d: C.despesaDepreciacao, c: C.banco, valor: 1 })))
    expect(docs[0].status).toBe('VERMELHO')
  })
})

describe('apuração / zeramento', () => {
  const arquivo = () =>
    planilha(
      // A apuração de 31/12 vem ANTES da depreciação do mesmo dia.
      linha({ tipo: 'Partida Dobrada', data: '31/12/2025', lote: '009999', doc: '9', d: C.resultado, c: C.despesaDepreciacao, valor: 500, hist: 'APURACAO DO RESULTADO' }),
      linha({ tipo: 'Partida Dobrada', data: '31/12/2025', doc: '1', d: C.despesaDepreciacao, c: C.deprecAcumMaquinas, valor: 150 }),
      linha({ tipo: 'Partida Dobrada', data: '31/12/2025', doc: '2', d: C.despesaDepreciacao, c: C.deprecAcumMoveis, valor: 50 }),
    )

  it('por padrão NÃO é importada (CINZA, com motivo)', () => {
    const { docs, conf } = processar(arquivo(), configFicticia(), { saldosDepreciacaoAnteriores: { [R.deprecMaquinas]: 25000, [R.deprecMoveis]: 5000 } })
    expect(docs[0].status).toBe('CINZA')
    expect(docs[0].motivoExclusao).toMatch(/zeramento é refeito pela rotina da Domínio/)
    expect(conf.linhas.ok).toBe(true)
  })

  it('APURAÇÃO ANTES DA DEPRECIAÇÃO: no ano "igual à ECD", abre a despesa pelos saldos de cada classe, mesmo vindo antes no arquivo', () => {
    const cfg = configFicticia({ apuracao: { padroesHistorico: ['APURACAO DO RESULTADO'], lotesEncerramento: [], importarNosAnos: [2025] } })
    // Saldos de jan–nov: máquinas 250,00 e móveis 50,00. Dezembro (arquivo): 150,00 + 50,00. Total 500,00.
    const { docs, conf } = processar(arquivo(), cfg, { saldosDepreciacaoAnteriores: { [R.deprecMaquinas]: 25000, [R.deprecMoveis]: 5000 } })
    const apuracao = docs[0]
    expect(apuracao.status).toBe('AMARELO')
    expect(apuracao.mensagens[0].texto).toMatch(/NÃO rode o zeramento da Domínio em 2025/)
    const creditos = apuracao.lotes[0].linhas.filter((l) => l.contaCredito)
    expect(creditos.map((l) => [l.contaCredito, l.valorCentavos])).toEqual([
      [R.deprecMaquinas, 40000],
      [R.deprecMoveis, 10000],
    ])
    expect(conf.podeGerarArquivo).toBe(true)
  })

  it('apuração que não fecha com os saldos por classe → VERMELHO (nunca presume)', () => {
    const cfg = configFicticia({ apuracao: { padroesHistorico: ['APURACAO DO RESULTADO'], lotesEncerramento: [], importarNosAnos: [2025] } })
    const { docs } = processar(arquivo(), cfg) // sem saldos anteriores: 200,00 ≠ 500,00
    expect(docs[0].status).toBe('VERMELHO')
  })
})

describe('regras gerais', () => {
  it('lote excluído (ex.: vem da Escrita) fica CINZA com motivo e a conferência de linhas fecha', () => {
    const cfg = configFicticia({ lotesExcluidos: [{ lote: '008810', motivo: 'NF de entrada vem da Escrita Fiscal' }] })
    const { docs, conf } = processar(
      planilha(
        linha({ tipo: 'Partida Dobrada', lote: '008810', d: C.caixa, c: C.banco, valor: 1 }),
        linha({ tipo: 'Partida Dobrada', doc: '2', d: C.caixa, c: C.banco, valor: 2 }),
      ),
      cfg,
    )
    expect(docs[0].status).toBe('CINZA')
    expect(docs[0].motivoExclusao).toMatch(/Escrita Fiscal/)
    expect(conf.linhas).toMatchObject({ lidas: 2, convertidas: 1, excluidas: 1, ok: true })
    expect(conf.porContaProtheus.every((c) => c.diferencaDebito === 0 && c.diferencaCredito === 0)).toBe(true)
  })

  it('REC (série R) é sinalizado em amarelo', () => {
    const { docs } = processar(planilha(linha({ tipo: 'Partida Dobrada', d: C.caixa, c: C.banco, valor: 1, hist: 'PGTO NF: R /000012345' })))
    expect(docs[0].status).toBe('AMARELO')
    expect(docs[0].mensagens[0].texto).toMatch(/^REC/)
  })

  it('valor zero é excluído com motivo; data fora do período gera alerta', () => {
    const { docs, conf } = processar(
      planilha(
        linha({ tipo: 'Partida Dobrada', d: C.caixa, c: C.banco, valor: 0 }),
        linha({ tipo: 'Partida Dobrada', doc: '2', data: '01/02/2026', d: C.caixa, c: C.banco, valor: 1 }),
      ),
      configFicticia(),
      { periodo: { inicio: '2026-01-01', fim: '2026-01-31' } },
    )
    expect(docs[0].status).toBe('CINZA')
    expect(docs[1].mensagens[0].texto).toMatch(/fora do período/)
    expect(conf.linhas.ok).toBe(true)
  })

  it('documento repetido é sinalizado como possível duplicidade', () => {
    const { docs } = processar(
      planilha(
        linha({ tipo: 'Partida Dobrada', doc: '1', d: C.caixa, c: C.banco, valor: 7, hist: 'X' }),
        linha({ tipo: 'Partida Dobrada', doc: '2', d: C.caixa, c: C.banco, valor: 7, hist: 'X' }),
      ),
    )
    expect(docs[1].status).toBe('AMARELO')
    expect(docs[1].mensagens[0].texto).toMatch(/duplicidade/)
  })

  it('documento desbalanceado no Protheus fica VERMELHO', () => {
    const { docs } = processar(
      planilha(linha({ tipo: 'Debito', d: C.caixa, valor: 10 }), linha({ tipo: 'Credito', c: C.banco, valor: 9 })),
    )
    expect(docs[0].status).toBe('VERMELHO')
  })
})

describe('histórico com "|"', () => {
  it('sai corrigido no CSV e com o sufixo de rastreio', () => {
    const { docs } = processar(planilha(linha({ tipo: 'Partida Dobrada', d: C.caixa, c: C.banco, valor: 1, hist: 'TARIFA|BANCO' })))
    const csv = gerarCsvDominio(docs.flatMap((d) => d.lotes))
    expect(csv.texto).toContain(';TARIFA BANCO - PROT L008850 D000001;')
    expect(csv.texto).not.toMatch(/TARIFA\|/)
  })
})

describe('ajustes do comparativo com arquivos reais', () => {
  it('"TRANSFERENCIA PARA RESULTADO" (em 2 pedaços via Cont.Hist) é reconhecido como apuração', () => {
    const { docs } = processar(
      planilha(
        linha({ tipo: 'Partida Dobrada', d: C.caixa, c: C.banco, valor: 9, hist: 'TRANSFERENCIA PARA RESULTADO' }),
        linha({ tipo: 'Cont.Hist', hist: 'DO EXERCICIO' }),
      ),
    )
    expect(docs[0].ehApuracao).toBe(true)
    expect(docs[0].status).toBe('CINZA')
  })

  it('sinalização (REC) aparece uma vez por documento, não uma vez por linha', () => {
    const { docs } = processar(
      planilha(
        linha({ tipo: 'Debito', d: C.caixa, valor: 5, hist: 'RECIBO R/123 FICTICIO' }),
        linha({ tipo: 'Credito', c: C.banco, valor: 5, hist: 'RECIBO R/123 FICTICIO' }),
      ),
    )
    expect(docs[0].mensagens.filter((m) => m.texto.startsWith('REC:'))).toHaveLength(1)
  })

  it('item sem conta individual e MapaItem sem genérica: mensagem clara, sem "reduzido  não existe"', () => {
    const config = configFicticia()
    config.mapasItem[0].contaGenerica = ''
    const { docs } = processar(
      planilha(linha({ tipo: 'Partida Dobrada', d: C.fornecedores, c: C.banco, valor: 5, itemD: 'F999' })),
      config,
    )
    const textos = docs[0].mensagens.map((m) => m.texto).join(' | ')
    expect(docs[0].status).toBe('VERMELHO')
    expect(textos).toMatch(/item F999 sem conta individual e sem conta genérica/)
    expect(textos).not.toMatch(/reduzido\s+não existe/)
  })
})
