// Leitor do relatório "Plano de Contas" da Domínio (texto copiado do PDF).
// Exemplo INVENTADO, com as armadilhas vistas no relatório real.
import { describe, expect, it } from 'vitest'
import { lerLinhaPlano, lerPlanoTexto } from '../src/core/dominio/planoContas'

const RELATORIO = [
  'Empresa:          EMPRESA FICTICIA LTDA                Folha:        0001',
  'C.N.P.J.:         00.000.000/0001-00',
  '                          PLANO DE CONTAS',
  '   Código T          Classificação              Nome                  Grau',
  '            1 S      1                          ATIVO                    1',
  '            2 S      1.1                         ATIVO CIRCULANTE         2',
  '',
  '            4 S      1.1.1.01                           CAIXA            4',
  '            5        1.1.1.01.00001                      CAIXA GERAL      5',
  '1           6        1.1.1.01.00002                      FUNDO FIXO 2     5',
  '            7        1.1.1.01.00003                      NOME MUITO LONGO QUE CORTOU O GRAU',
  'Sistema licenciado para EMPRESA FICTICIA',
  'Empresa:          EMPRESA FICTICIA LTDA                Folha:        0002',
  '           99 X      ????',
].join('\n')

describe('plano de contas da Domínio', () => {
  const r = lerPlanoTexto(RELATORIO)

  it('lê sintéticas (S) e analíticas (sem S), ignorando cabeçalho e rodapé', () => {
    expect(r.contas.map((c) => [c.reduzido, c.classificacao, c.nome, c.analitica])).toEqual([
      ['1', '1', 'ATIVO', false],
      ['2', '1.1', 'ATIVO CIRCULANTE', false],
      ['4', '1.1.1.01', 'CAIXA', false],
      ['5', '1.1.1.01.00001', 'CAIXA GERAL', true],
      ['6', '1.1.1.01.00002', 'FUNDO FIXO 2', true], // "1" solto removido; o "2" do nome fica
      ['7', '1.1.1.01.00003', 'NOME MUITO LONGO QUE CORTOU O GRAU', true],
    ])
  })

  it('linha com cara de conta que não foi entendida volta para conferência', () => {
    expect(r.naoReconhecidas).toEqual([{ linha: 14, texto: '99 X      ????' }])
  })

  it('aceita linha copiada do Excel (tabulação)', () => {
    expect(lerLinhaPlano('0010\t1.1.1.01.00001\tCAIXA GERAL\tS')).toEqual({
      reduzido: '10', classificacao: '1.1.1.01.00001', nome: 'CAIXA GERAL', analitica: true,
    })
    expect(lerLinhaPlano('4\t1.1.1.01\tCAIXA\tN')?.analitica).toBe(false)
  })

  it('acusa reduzido repetido e analítica com contas abaixo', () => {
    const e = lerPlanoTexto('  5   1.1   CAIXA  2\n  5   1.1.1   CAIXA GERAL  3').erros
    expect(e).toContain('Reduzido 5 aparece mais de uma vez')
    expect(e.some((x) => x.includes('está como analítica mas tem contas abaixo'))).toBe(true)
  })
})
