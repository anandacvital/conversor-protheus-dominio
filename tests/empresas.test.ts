// Etapa 2: cadastro de empresas — CNPJ, de/para, trava, log e conferência.
// Dados FICTÍCIOS (contas 999..., reduzidos de 1 a 99).
import { describe, expect, it } from 'vitest'
import { cnpjValido, formatarCnpj, limparCnpj } from '../src/core/empresas/cnpj'
import { copiarDePara, editarRegra, incluirContasPendentes, resumoDePara } from '../src/core/empresas/depara'
import { diferencas, nomeArquivoLog } from '../src/core/empresas/log'
import { configVazia, nomePastaEmpresa, normalizarNomeCurto } from '../src/core/empresas/modelo'
import { avaliarTrava, novaTrava, TRAVA_LIVRE, VALIDADE_TRAVA_MS } from '../src/core/empresas/trava'
import { validarConfig } from '../src/core/empresas/validarConfig'
import type { ConfigEmpresa, ContaDominio } from '../src/core/config/tipos'

const autor = { nome: 'Pessoa Teste', email: 'pessoa@exemplo.com' }

describe('CNPJ', () => {
  it('valida o numérico e o alfanumérico (IN RFB 2.229/2024)', () => {
    expect(cnpjValido('12.345.678/0001-95')).toBe(true) // FICTICIO
    expect(cnpjValido('12.345.678/0001-96')).toBe(false)
    expect(cnpjValido('12.ABC.345/01DE-35')).toBe(true) // exemplo oficial da Receita
    expect(cnpjValido('12.ABC.345/01DE-36')).toBe(false)
    expect(cnpjValido('00000000000000')).toBe(false)
    expect(cnpjValido('123')).toBe(false)
  })

  it('limpa e formata', () => {
    expect(limparCnpj('12.abc.345/01de-35')).toBe('12ABC34501DE35')
    expect(formatarCnpj('12ABC34501DE35')).toBe('12.ABC.345/01DE-35')
  })

  it('nome curto e nome da pasta', () => {
    expect(normalizarNomeCurto('  Matriz São João / Filial ')).toBe('MATRIZ SAO JOAO FILIAL')
    expect(nomePastaEmpresa('12.ABC.345/01DE-35', 'Matriz')).toBe('12ABC34501DE35_MATRIZ')
  })
})

describe('edição do de/para', () => {
  const pendente = { contaProtheus: '9991', reduzido: '', status: 'PENDENTE' as const }

  it('aprovar carimba quem e quando; voltar para A CONFIRMAR apaga o carimbo', () => {
    const aprovada = editarRegra(pendente, { reduzido: '10', status: 'APROVADO' }, autor, '2026-12-02')
    expect(aprovada).toMatchObject({ reduzido: '10', status: 'APROVADO', aprovadoPor: autor.email, aprovadoEm: '2026-12-02' })
    const voltou = editarRegra(aprovada, { status: 'A_CONFIRMAR' }, autor)
    expect(voltou.aprovadoPor).toBeUndefined()
    expect(voltou.aprovadoEm).toBeUndefined()
  })

  it('trocar a conta de uma linha aprovada carimba de novo com o novo autor', () => {
    const aprovada = editarRegra(pendente, { reduzido: '10', status: 'APROVADO' }, autor, '2026-12-01')
    const outra = editarRegra(aprovada, { reduzido: '11' }, { nome: 'B', email: 'b@exemplo.com' }, '2026-12-02')
    expect(outra).toMatchObject({ aprovadoPor: 'b@exemplo.com', aprovadoEm: '2026-12-02' })
  })

  it('sem reduzido, a linha é sempre PENDENTE', () => {
    expect(editarRegra(pendente, { status: 'APROVADO' }, autor).status).toBe('PENDENTE')
  })

  it('inclui contas do movimento como PENDENTE, sem duplicar nem repetir contas de mapa', () => {
    const cfg: ConfigEmpresa = {
      ...configVazia(),
      depara: [{ contaProtheus: '9991', reduzido: '10', status: 'DIRETO' }],
      mapasItem: [{ contaProtheus: '9993', anoIndividualizacao: 2026, contaGenerica: '', itens: {} }],
    }
    const r = incluirContasPendentes(cfg, [{ conta: '9991' }, { conta: '9992' }, { conta: '9992' }, { conta: '9993' }])
    expect(r.incluidas).toBe(1)
    expect(r.config.depara.map((d) => [d.contaProtheus, d.status])).toEqual([['9991', 'DIRETO'], ['9992', 'PENDENTE']])
  })
})

describe('copiar de/para de outra empresa', () => {
  const conta = (reduzido: string, classificacao: string, nome: string, analitica = true): ContaDominio => ({ reduzido, classificacao, nome, analitica })
  const origem: ConfigEmpresa = {
    ...configVazia(),
    plano: [conta('10', '1.1.1.01.00001', 'CAIXA GERAL'), conta('20', '2.1.1.01.00001', 'FORNECEDORES DIVERSOS')],
    depara: [
      { contaProtheus: '9991', reduzido: '10', status: 'APROVADO', aprovadoPor: 'x@exemplo.com' },
      { contaProtheus: '9992', reduzido: '20', status: 'DIRETO' },
      { contaProtheus: '9993', reduzido: '', status: 'PENDENTE' },
      { contaProtheus: '9994', reduzido: '10', status: 'APROVADO' },
    ],
  }
  const destino: ConfigEmpresa = {
    ...configVazia(),
    // Mesma classificação da caixa, com OUTRO reduzido; fornecedores com nome diferente.
    plano: [conta('55', '1.1.1.01.00001', 'Caixa Geral'), conta('56', '2.1.1.01.00001', 'FORNECEDORES NACIONAIS')],
    depara: [{ contaProtheus: '9994', reduzido: '55', status: 'DIRETO' }],
  }

  it('casa por classificação + nome, usa o reduzido do destino e NUNCA aprova', () => {
    const r = copiarDePara(origem, destino, 'ORIGEM')
    const por = Object.fromEntries(r.depara.map((d) => [d.contaProtheus, d]))
    expect(por['9991']).toMatchObject({ reduzido: '55', status: 'A_CONFIRMAR' })
    expect(por['9991'].aprovadoPor).toBeUndefined()
    expect(por['9992']).toMatchObject({ reduzido: '', status: 'PENDENTE' })
    expect(por['9993']).toMatchObject({ reduzido: '', status: 'PENDENTE' })
    expect(por['9994']).toMatchObject({ reduzido: '55', status: 'DIRETO' }) // já existia: mantida
    expect([r.aConfirmar, r.pendentes, r.mantidas]).toEqual([1, 2, 1])
    expect(resumoDePara(r.depara)).toEqual({ DIRETO: 1, APROVADO: 0, A_CONFIRMAR: 1, PENDENTE: 2 })
  })
})

describe('conferência da configuração', () => {
  it('acusa plano vazio, reduzido inexistente, conta sintética e pendências', () => {
    const cfg: ConfigEmpresa = {
      ...configVazia(),
      plano: [
        { reduzido: '1', classificacao: '1', nome: 'ATIVO', analitica: false },
        { reduzido: '10', classificacao: '1.1', nome: 'CAIXA', analitica: true },
      ],
      depara: [
        { contaProtheus: '9991', reduzido: '10', status: 'DIRETO' },
        { contaProtheus: '9992', reduzido: '77', status: 'APROVADO' },
        { contaProtheus: '9993', reduzido: '1', status: 'APROVADO' },
        { contaProtheus: '9994', reduzido: '', status: 'PENDENTE' },
      ],
    }
    const textos = validarConfig(cfg).map((p) => p.texto)
    expect(textos).toContain('Conta 9992: reduzido 77 não existe no plano')
    expect(textos).toContain('Conta 9993: reduzido 1 (ATIVO) é sintético')
    expect(textos.some((t) => t.startsWith('1 conta(s) PENDENTE'))).toBe(true)
    expect(validarConfig(configVazia()).map((p) => p.texto)).toContain('Plano de contas da Domínio não importado')
  })
})

describe('trava de edição', () => {
  const agora = Date.parse('2026-12-02T12:00:00Z')
  it('livre, minha, ocupada e vencida', () => {
    expect(avaliarTrava(TRAVA_LIVRE, autor.email, agora).tipo).toBe('livre')
    const t = novaTrava({ nome: 'B', email: 'b@exemplo.com' }, agora)
    expect(avaliarTrava(t, 'b@exemplo.com', agora).tipo).toBe('minha')
    expect(avaliarTrava(t, autor.email, agora + 1000).tipo).toBe('ocupada')
    expect(avaliarTrava(t, autor.email, agora + VALIDADE_TRAVA_MS).tipo).toBe('vencida')
  })
  it('renovar mantém o início', () => {
    const t = novaTrava(autor, agora + 5000, '2026-12-02T11:00:00.000Z')
    expect(t.desde).toBe('2026-12-02T11:00:00.000Z')
    expect(Date.parse(t.ate)).toBe(agora + 5000 + VALIDADE_TRAVA_MS)
  })
})

describe('log de alterações', () => {
  it('nome do arquivo da sessão', () => {
    expect(nomeArquivoLog('pessoa.teste@exemplo.com', new Date(2026, 11, 2, 9, 5))).toBe('2026-12-02_0905_pessoa.teste.json')
  })
  it('registra só o que mudou (incluído, alterado, excluído)', () => {
    const a = [{ k: '1', v: 'a' }, { k: '2', v: 'b' }, { k: '3', v: 'c' }]
    const d = [{ k: '1', v: 'a' }, { k: '2', v: 'B' }, { k: '4', v: 'd' }]
    expect(diferencas(a, d, (x) => x.k).map((x) => [x.chave, !!x.antes, !!x.depois])).toEqual([
      ['2', true, true], ['4', false, true], ['3', true, false],
    ])
  })
})
