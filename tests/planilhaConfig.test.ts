// Leitura da planilha de configuração (modelo). Dados FICTÍCIOS.
import { describe, expect, it } from 'vitest'
import { lerPlanilhaConfig, MODELO_CONFIG } from '../src/core/config/planilhaConfig'

const abas = (extra: Record<string, unknown[][]> = {}) => ({
  Plano: [MODELO_CONFIG.Plano, ['0010', '1.1.1', 'BANCO', 'S'], ['1', '1', 'ATIVO', 'N']],
  DePara: [MODELO_CONFIG.DePara, ['999.0101.010001', 'BANCO', 10, 'Direto'], ['9990101010002', 'CAIXA', '', 'A confirmar']],
  MapaItem: [MODELO_CONFIG.MapaItem, ['9992010101001', 2026, 20, 'F001', 21], ['9992010101001', 2026, 20, 'F002', 22]],
  MapaDepreciacao: [MODELO_CONFIG.MapaDepreciacao, ['9994040101001', '9991030101001', 41]],
  LotesExcluidos: [MODELO_CONFIG.LotesExcluidos, [8810, 'Escrita Fiscal']],
  Parametros: [MODELO_CONFIG.Parametros, ['Anos com apuração importada', '2025;2024'], ['Limite do Complemento Histórico', 200]],
  ...extra,
})

describe('lerPlanilhaConfig', () => {
  it('lê todas as abas e normaliza contas, reduzidos, status e lotes', () => {
    const { config, erros } = lerPlanilhaConfig(abas())
    expect(erros).toEqual([])
    expect(config.plano[0]).toEqual({ reduzido: '10', classificacao: '1.1.1', nome: 'BANCO', analitica: true })
    expect(config.plano[1].analitica).toBe(false)
    expect(config.depara[0]).toMatchObject({ contaProtheus: '9990101010001', reduzido: '10', status: 'DIRETO' })
    expect(config.depara[1].status).toBe('A_CONFIRMAR')
    expect(config.mapasItem[0].itens).toEqual({ F001: '21', F002: '22' })
    expect(config.mapasDepreciacao[0].porContrapartida).toEqual({ '9991030101001': '41' })
    expect(config.regras.lotesExcluidos).toEqual([{ lote: '008810', motivo: 'Escrita Fiscal' }])
    expect(config.regras.apuracao.importarNosAnos).toEqual([2025, 2024])
    expect(config.regras.limiteComplemento).toBe(200)
  })

  it('aponta status inválido e conta repetida no de/para', () => {
    const { erros } = lerPlanilhaConfig(
      abas({ DePara: [MODELO_CONFIG.DePara, ['9990101010001', '', 10, 'TALVEZ'], ['9990101010001', '', 11, 'DIRETO']] }),
    )
    expect(erros.some((e) => e.includes('status "TALVEZ" inválido'))).toBe(true)
    expect(erros.some((e) => e.includes('aparece mais de uma vez'))).toBe(true)
  })
})
