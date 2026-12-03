/**
 * DECISÕES DA REVISÃO (funções puras sobre o rascunho)
 * ------------------------------------------------------------------
 * Cada função recebe o rascunho e devolve um rascunho NOVO e as entradas
 * de log da decisão (quem, o quê, antes e depois). A tela só chama estas
 * funções e salva o resultado no Drive.
 * ------------------------------------------------------------------
 */
import type { ConfigEmpresa, RegraDePara } from '../config/tipos'
import { chavePartida, type DocumentoConvertido } from '../conversao/converter'
import { ordenar } from '../empresas/depara'
import type { EntradaLog } from '../empresas/log'
import type { Avulso, Rascunho } from './modelo'
import { assinaturaDocumento } from './revisao'

type Log = Omit<EntradaLog, 'quando' | 'email'>
export interface Resultado {
  rascunho: Rascunho
  log: Log[]
  /** Itens que não puderam receber a decisão, com o porquê. */
  recusados: string[]
}

const agora = () => new Date().toISOString()
const carimbar = (r: Rascunho, por: string): Rascunho => ({ ...r, atualizadoPor: por, atualizadoEm: agora() })
const rotulo = (dc: DocumentoConvertido) => `Lote ${dc.documento.lote} Doc ${dc.documento.doc} (${dc.documento.data})`

/** Aprova documentos em AMARELO. Vermelho e cinza são recusados. */
export function aprovar(r: Rascunho, docs: DocumentoConvertido[], por: string): Resultado {
  const aprovacoes = { ...r.aprovacoes }
  const log: Log[] = []
  const recusados: string[] = []
  for (const dc of docs) {
    if (dc.status === 'VERMELHO') {
      recusados.push(`${rotulo(dc)}: bloqueado (vermelho) não pode ser aprovado. Troque a conta ou exclua.`)
      continue
    }
    if (dc.status !== 'AMARELO') continue // verde não precisa; cinza já excluído
    aprovacoes[dc.documento.chave] = { por, em: agora(), assinatura: assinaturaDocumento(dc) }
    log.push({ cnpj: r.cnpj, acao: 'REVISAO_APROVADO', chave: dc.documento.chave, observacao: `${r.periodo} ${rotulo(dc)}` })
  }
  return { rascunho: carimbar({ ...r, aprovacoes }, por), log, recusados }
}

/** Exclui documentos (motivo obrigatório). */
export function excluir(r: Rascunho, docs: DocumentoConvertido[], motivo: string, por: string): Resultado {
  const m = motivo.trim()
  if (m.length < 5) throw new Error('Informe o motivo da exclusão (pelo menos 5 caracteres).')
  const exclusoes = { ...r.exclusoes }
  const aprovacoes = { ...r.aprovacoes }
  const log: Log[] = []
  for (const dc of docs) {
    const chave = dc.documento.chave
    if (exclusoes[chave]) continue
    exclusoes[chave] = { motivo: m, por, em: agora() }
    delete aprovacoes[chave]
    log.push({ cnpj: r.cnpj, acao: 'REVISAO_EXCLUIDO', chave, observacao: `${r.periodo} ${rotulo(dc)}: ${m}` })
  }
  return { rascunho: carimbar({ ...r, exclusoes, aprovacoes }, por), log, recusados: [] }
}

/** Desfaz aprovação, exclusão e trocas de conta de um documento. */
export function desfazer(r: Rascunho, dc: DocumentoConvertido, por: string): Resultado {
  const chave = dc.documento.chave
  const aprovacoes = { ...r.aprovacoes }
  const exclusoes = { ...r.exclusoes }
  const trocas = { ...r.trocas }
  const antes = { aprovacao: aprovacoes[chave], exclusao: exclusoes[chave] }
  delete aprovacoes[chave]
  delete exclusoes[chave]
  for (const l of dc.documento.linhas) {
    delete trocas[chavePartida(l.linhaPlanilha, 'D')]
    delete trocas[chavePartida(l.linhaPlanilha, 'C')]
  }
  return {
    rascunho: carimbar({ ...r, aprovacoes, exclusoes, trocas }, por),
    log: [{ cnpj: r.cnpj, acao: 'REVISAO_DESFEITO', chave, antes, observacao: `${r.periodo} ${rotulo(dc)}` }],
    recusados: [],
  }
}

/**
 * Troca a conta Domínio de uma partida. Com `proporRegra`, registra a
 * proposta de levar a escolha para o de/para da empresa (para aprovação).
 */
export function trocarConta(
  r: Rascunho,
  dc: DocumentoConvertido,
  linhaPlanilha: number,
  lado: 'D' | 'C',
  reduzido: string,
  por: string,
  proporRegra: boolean,
): Resultado {
  const linha = dc.documento.linhas.find((l) => l.linhaPlanilha === linhaPlanilha)
  if (!linha) throw new Error(`Linha ${linhaPlanilha} não pertence ao documento.`)
  const contaProtheus = lado === 'D' ? linha.contaDebito : linha.contaCredito
  if (!contaProtheus) throw new Error(`A linha ${linhaPlanilha} não tem conta a ${lado === 'D' ? 'débito' : 'crédito'}.`)
  const k = chavePartida(linhaPlanilha, lado)
  const antes = r.trocas[k]
  const trocas = { ...r.trocas, [k]: { reduzido, por, em: agora(), contaProtheus } }
  let propostas = r.propostas
  if (proporRegra) {
    propostas = [
      ...r.propostas.filter((p) => p.contaProtheus !== contaProtheus || p.gravadaEm),
      { contaProtheus, reduzido, documento: rotulo(dc), por, em: agora() },
    ]
  }
  return {
    rascunho: carimbar({ ...r, trocas, propostas }, por),
    log: [{
      cnpj: r.cnpj, acao: 'REVISAO_CONTA_TROCADA', chave: `${dc.documento.chave}|${k}`, antes: antes?.reduzido, depois: reduzido,
      observacao: `${r.periodo} ${rotulo(dc)}, linha ${linhaPlanilha} ${lado}, conta Protheus ${contaProtheus}${proporRegra ? ' (proposta de regra)' : ''}`,
    }],
    recusados: [],
  }
}

export function adicionarAvulso(r: Rascunho, a: Omit<Avulso, 'id' | 'por' | 'em'>, por: string): Resultado {
  if (a.motivo.trim().length < 5) throw new Error('Informe o motivo do lançamento avulso.')
  if (!a.contaDebito || !a.contaCredito) throw new Error('Informe as contas de débito e de crédito.')
  if (!(a.valorCentavos > 0)) throw new Error('Informe um valor maior que zero.')
  if (!a.data.startsWith(r.periodo)) throw new Error(`A data do avulso precisa estar no período ${r.periodo}.`)
  const id = `A${String(r.avulsos.reduce((m, x) => Math.max(m, Number(x.id.slice(1)) || 0), 0) + 1).padStart(3, '0')}`
  const avulso: Avulso = { ...a, id, historico: a.historico.trim(), motivo: a.motivo.trim(), por, em: agora() }
  return {
    rascunho: carimbar({ ...r, avulsos: [...r.avulsos, avulso] }, por),
    log: [{ cnpj: r.cnpj, acao: 'REVISAO_AVULSO_INCLUIDO', chave: id, depois: avulso, observacao: r.periodo }],
    recusados: [],
  }
}

export function removerAvulso(r: Rascunho, id: string, por: string): Resultado {
  const antes = r.avulsos.find((a) => a.id === id)
  return {
    rascunho: carimbar({ ...r, avulsos: r.avulsos.filter((a) => a.id !== id) }, por),
    log: [{ cnpj: r.cnpj, acao: 'REVISAO_AVULSO_REMOVIDO', chave: id, antes, observacao: r.periodo }],
    recusados: [],
  }
}

/**
 * Leva as propostas ainda não gravadas para o de/para da empresa, como
 * A CONFIRMAR (a aprovação continua sendo de quem cuida do de/para).
 * Não mexe em linha já DIRETO/APROVADO com outra conta nem em conta que
 * está num mapa especial: essas voltam como recusadas, com o motivo.
 */
export function gravarPropostas(
  config: ConfigEmpresa,
  r: Rascunho,
  por: string,
): { config: ConfigEmpresa; rascunho: Rascunho; gravadas: number; recusadas: string[] } {
  const depara = new Map(config.depara.map((d) => [d.contaProtheus, d]))
  const emMapa = new Set([...config.mapasItem, ...config.mapasDepreciacao].map((m) => m.contaProtheus))
  const recusadas: string[] = []
  let gravadas = 0
  const quando = agora()
  const propostas = r.propostas.map((p) => {
    if (p.gravadaEm) return p
    const atual = depara.get(p.contaProtheus)
    if (emMapa.has(p.contaProtheus)) {
      recusadas.push(`Conta ${p.contaProtheus}: está num mapa especial (Item Contábil ou depreciação); ajuste o mapa.`)
      return p
    }
    if (atual && (atual.status === 'DIRETO' || atual.status === 'APROVADO') && atual.reduzido !== p.reduzido) {
      recusadas.push(`Conta ${p.contaProtheus}: já aprovada com o reduzido ${atual.reduzido}; altere no cadastro se for o caso.`)
      return p
    }
    if (atual && atual.reduzido === p.reduzido && (atual.status === 'DIRETO' || atual.status === 'APROVADO')) return { ...p, gravadaEm: quando }
    const nova: RegraDePara = {
      contaProtheus: p.contaProtheus,
      descricao: atual?.descricao,
      reduzido: p.reduzido,
      status: 'A_CONFIRMAR',
      criterio: `Proposta na revisão de ${r.periodo} por ${p.por} (${p.documento})`,
    }
    depara.set(p.contaProtheus, nova)
    gravadas++
    return { ...p, gravadaEm: quando }
  })
  return {
    config: { ...config, depara: ordenar([...depara.values()]) },
    rascunho: carimbar({ ...r, propostas }, por),
    gravadas,
    recusadas,
  }
}
