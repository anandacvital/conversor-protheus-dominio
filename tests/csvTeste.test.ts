// Testes do CSV de homologação da Etapa 0.
import { describe, expect, it } from 'vitest'
import { montarLotesTeste, regua, TAMANHOS_REGUA } from '../src/core/csv/csvTeste'
import { gerarCsvDominio } from '../src/core/csv/dominio'

describe('regua', () => {
  it('tem exatamente o tamanho pedido e marcas a cada 10 caracteres', () => {
    for (const t of TAMANHOS_REGUA) expect(regua(t)).toHaveLength(t)
    expect(regua(30)).toBe('P010------P020------P030------')
  })
})

describe('montarLotesTeste', () => {
  it('gera um arquivo válido (passa por todas as travas do gerador)', () => {
    const lotes = montarLotesTeste({ data: '2026-01-10', contaA: '11', contaB: '22' })
    const r = gerarCsvDominio(lotes)
    expect(lotes).toHaveLength(4 + TAMANHOS_REGUA.length)
    expect(r.texto).toContain('ACENTUAÇÃO')
    // a régua de 255 sai inteira, identificada pelo valor 2,55
    expect(r.texto).toContain(`;2,55;;${regua(255)};1;`)
    // "|" e ";" do teste 04 chegam corrigidos
    expect(r.avisos.length).toBe(2)
  })
})
