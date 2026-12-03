/**
 * GRADE DE REVISÃO: um documento do Protheus por linha.
 * ------------------------------------------------------------------
 *  - Filtros: situação, conta (Protheus ou reduzido), lote e texto.
 *  - Em massa (selecionados): aprovar e excluir (motivo obrigatório).
 *  - Por linha: aprovar, excluir, desfazer; "Detalhes" mostra as linhas
 *    do Protheus, as linhas geradas para a Domínio e permite trocar a
 *    conta de cada partida (opcionalmente propondo regra no de/para).
 * Toda decisão passa por `decidir`, que aplica a função pura do núcleo,
 * registra no log e agenda o salvamento no Drive.
 * ------------------------------------------------------------------
 */
import { Fragment, useMemo, useState } from 'react'
import type { ContaDominio } from '../../core/config/tipos'
import type { DocumentoConvertido } from '../../core/conversao/converter'
import { chavePartida } from '../../core/conversao/converter'
import { contasAnaliticas } from '../../core/empresas/depara'
import { aprovar, desfazer, excluir, trocarConta, type Resultado } from '../../core/revisao/decisoes'
import type { Rascunho } from '../../core/revisao/modelo'
import { ROTULO_SITUACAO, corDaSituacao, type DocumentoRevisado, type ResultadoRevisao, type Situacao } from '../../core/revisao/revisao'
import { formatarMoeda, normalizarTexto } from '../../core/util'

const POR_PAGINA = 50
const dataBr = (iso: string) => iso.split('-').reverse().join('/')
const totalDoc = (dc: DocumentoConvertido) => dc.documento.linhas.reduce((s, l) => s + l.valorCentavos, 0)

interface Props {
  resultado: ResultadoRevisao
  rascunho: Rascunho
  plano: ContaDominio[]
  decidir: (f: (r: Rascunho) => Resultado) => string[]
  usuario: string
}

export default function Grade({ resultado, rascunho, plano, decidir, usuario }: Props) {
  const [fSituacao, setFSituacao] = useState<Situacao | ''>('A_DECIDIR')
  const [fConta, setFConta] = useState('')
  const [fLote, setFLote] = useState('')
  const [fTexto, setFTexto] = useState('')
  const [pagina, setPagina] = useState(0)
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set())
  const [aberto, setAberto] = useState<string | null>(null)
  const [motivoMassa, setMotivoMassa] = useState('')
  const [excluindo, setExcluindo] = useState<{ chave: string; motivo: string } | null>(null)
  const [recusados, setRecusados] = useState<string[]>([])

  const nomes = useMemo(() => new Map(plano.map((c) => [c.reduzido, c.nome])), [plano])
  const lotes = useMemo(() => [...new Set(resultado.documentos.map((d) => d.dc.documento.lote))].sort(), [resultado.documentos])

  const filtrados = useMemo(() => {
    const conta = fConta.trim()
    const texto = normalizarTexto(fTexto)
    return resultado.documentos.filter(({ dc, situacao }) => {
      if (fSituacao && situacao !== fSituacao) return false
      if (fLote && dc.documento.lote !== fLote) return false
      if (conta) {
        const contas = [
          ...dc.documento.linhas.flatMap((l) => [l.contaDebito, l.contaCredito]),
          ...dc.partidas.map((p) => p.reduzido ?? ''),
        ]
        if (!contas.some((c) => c && c.startsWith(conta))) return false
      }
      if (texto) {
        const alvo = normalizarTexto(
          `${dc.documento.doc} ${dc.documento.lote} ${dc.documento.linhas.map((l) => l.historico).join(' ')} ${dc.mensagens.map((m) => m.texto).join(' ')}`,
        )
        if (!alvo.includes(texto)) return false
      }
      return true
    })
  }, [resultado.documentos, fSituacao, fConta, fLote, fTexto])

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA))
  const pag = Math.min(pagina, totalPaginas - 1)
  const visiveis = filtrados.slice(pag * POR_PAGINA, (pag + 1) * POR_PAGINA)

  // Seleção só conta documentos que ainda estão no filtro atual.
  const escolhidos = filtrados.filter((d) => selecionados.has(d.dc.documento.chave)).map((d) => d.dc)
  const alternar = (chave: string) => {
    const s = new Set(selecionados)
    if (s.has(chave)) s.delete(chave)
    else s.add(chave)
    setSelecionados(s)
  }
  const todosVisiveis = visiveis.length > 0 && visiveis.every((d) => selecionados.has(d.dc.documento.chave))
  const alternarVisiveis = () => {
    const s = new Set(selecionados)
    visiveis.forEach((d) => (todosVisiveis ? s.delete(d.dc.documento.chave) : s.add(d.dc.documento.chave)))
    setSelecionados(s)
  }
  const filtrar = (f: () => void) => {
    f()
    setPagina(0)
  }

  const executar = (f: (r: Rascunho) => Resultado, limparSelecao = false) => {
    setRecusados(decidir(f))
    if (limparSelecao) setSelecionados(new Set())
  }
  const temDecisao = (dc: DocumentoConvertido) =>
    Boolean(rascunho.aprovacoes[dc.documento.chave] || rascunho.exclusoes[dc.documento.chave]) ||
    dc.documento.linhas.some((l) => rascunho.trocas[chavePartida(l.linhaPlanilha, 'D')] || rascunho.trocas[chavePartida(l.linhaPlanilha, 'C')])

  return (
    <section className="cartao">
      <h2><span className="numero">3</span>Documentos</h2>
      <div className="linha filtros">
        <label>Situação
          <select value={fSituacao} onChange={(e) => filtrar(() => setFSituacao(e.target.value as Situacao | ''))}>
            <option value="">Todas</option>
            {(Object.keys(ROTULO_SITUACAO) as Situacao[]).map((s) => (
              <option key={s} value={s}>{ROTULO_SITUACAO[s]} ({resultado.contagem[s]})</option>
            ))}
          </select>
        </label>
        <label>Conta (Protheus ou reduzido)<input value={fConta} onChange={(e) => filtrar(() => setFConta(e.target.value))} placeholder="começa com..." /></label>
        <label>Lote
          <select value={fLote} onChange={(e) => filtrar(() => setFLote(e.target.value))}>
            <option value="">Todos</option>
            {lotes.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </label>
        <label>Texto<input value={fTexto} onChange={(e) => filtrar(() => setFTexto(e.target.value))} placeholder="histórico, doc, mensagem" /></label>
      </div>

      <div className="linha acoes-massa">
        <span className="dica">{escolhidos.length} selecionado(s) de {filtrados.length.toLocaleString('pt-BR')} no filtro</span>
        <button disabled={!escolhidos.length} onClick={() => executar((r) => aprovar(r, escolhidos, usuario), true)}>Aprovar selecionados</button>
        <input value={motivoMassa} onChange={(e) => setMotivoMassa(e.target.value)} placeholder="Motivo da exclusão (obrigatório)" />
        <button className="secundario" disabled={!escolhidos.length || motivoMassa.trim().length < 5}
          onClick={() => { executar((r) => excluir(r, escolhidos, motivoMassa, usuario), true); setMotivoMassa('') }}>
          Excluir selecionados
        </button>
      </div>

      {recusados.length > 0 && (
        <div className="mensagem erro">
          <strong>Não aplicado:</strong>
          <ul>{recusados.map((t, i) => <li key={i}>{t}</li>)}</ul>
          <button className="secundario" onClick={() => setRecusados([])}>Fechar</button>
        </div>
      )}

      <div className="tabela-rolavel">
        <table className="grade-revisao">
          <thead>
            <tr>
              <th><input type="checkbox" aria-label="Selecionar a página" checked={todosVisiveis} onChange={alternarVisiveis} /></th>
              <th>Situação</th><th>Data</th><th>Lote</th><th>Doc</th><th>Linhas</th><th className="num">Valor</th><th>Histórico / nota</th><th>Ações</th>
            </tr>
          </thead>
          <tbody>
            {visiveis.map((d) => {
              const { dc, situacao } = d
              const chave = dc.documento.chave
              const nota = dc.motivoExclusao ?? dc.mensagens.filter((m) => m.nivel !== 'VERDE').map((m) => m.texto)[0] ?? ''
              return (
                <Fragment key={chave}>
                  <tr className={`status-${corDaSituacao(situacao).toLowerCase()}`}>
                    <td><input type="checkbox" aria-label={`Selecionar doc ${dc.documento.doc}`} checked={selecionados.has(chave)} onChange={() => alternar(chave)} /></td>
                    <td>
                      <span className={`selo ${corDaSituacao(situacao).toLowerCase()}`}>{ROTULO_SITUACAO[situacao]}</span>
                      {d.aprovacaoVencida && <div className="dica">aprovação anterior perdeu validade</div>}
                    </td>
                    <td>{dataBr(dc.documento.data)}</td>
                    <td>{dc.documento.lote}</td>
                    <td>{dc.documento.doc}</td>
                    <td>{dc.documento.linhas.length}</td>
                    <td className="num">{formatarMoeda(totalDoc(dc))}</td>
                    <td className="texto-curto">
                      {dc.documento.linhas[0]?.historico}
                      {nota && <div className="dica">{nota}</div>}
                    </td>
                    <td className="acoes">
                      {situacao === 'A_DECIDIR' && <button onClick={() => executar((r) => aprovar(r, [dc], usuario))}>Aprovar</button>}
                      {situacao !== 'EXCLUIDO' && (
                        <button className="secundario" onClick={() => setExcluindo({ chave, motivo: '' })}>Excluir</button>
                      )}
                      {temDecisao(dc) && <button className="secundario" onClick={() => executar((r) => desfazer(r, dc, usuario))}>Desfazer</button>}
                      <button className="secundario" onClick={() => setAberto(aberto === chave ? null : chave)}>{aberto === chave ? 'Fechar' : 'Detalhes'}</button>
                    </td>
                  </tr>
                  {excluindo?.chave === chave && (
                    <tr className="detalhe">
                      <td colSpan={9}>
                        <div className="linha">
                          <input autoFocus value={excluindo.motivo} onChange={(e) => setExcluindo({ chave, motivo: e.target.value })} placeholder="Motivo da exclusão (obrigatório)" />
                          <button disabled={excluindo.motivo.trim().length < 5} onClick={() => { executar((r) => excluir(r, [dc], excluindo.motivo, usuario)); setExcluindo(null) }}>
                            Confirmar exclusão
                          </button>
                          <button className="secundario" onClick={() => setExcluindo(null)}>Cancelar</button>
                        </div>
                      </td>
                    </tr>
                  )}
                  {aberto === chave && (
                    <tr className="detalhe">
                      <td colSpan={9}>
                        <Detalhe d={d} rascunho={rascunho} plano={plano} nomes={nomes} usuario={usuario} executar={executar} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
            {!visiveis.length && <tr><td colSpan={9} className="dica">Nenhum documento neste filtro.</td></tr>}
          </tbody>
        </table>
      </div>

      {totalPaginas > 1 && (
        <div className="linha paginacao">
          <button className="secundario" disabled={pag === 0} onClick={() => setPagina(pag - 1)}>‹ Anterior</button>
          <span className="dica">Página {pag + 1} de {totalPaginas}</span>
          <button className="secundario" disabled={pag >= totalPaginas - 1} onClick={() => setPagina(pag + 1)}>Próxima ›</button>
        </div>
      )}
    </section>
  )
}

/** Linhas do Protheus, partidas com troca de conta e lotes gerados para a Domínio. */
function Detalhe({
  d,
  rascunho,
  plano,
  nomes,
  usuario,
  executar,
}: {
  d: DocumentoRevisado
  rascunho: Rascunho
  plano: ContaDominio[]
  nomes: Map<string, string>
  usuario: string
  executar: (f: (r: Rascunho) => Resultado) => void
}) {
  const { dc } = d
  const analiticas = useMemo(() => contasAnaliticas(plano), [plano])
  const idLista = `contas-${dc.documento.doc}-${dc.documento.lote}`
  const [troca, setTroca] = useState<{ k: string; reduzido: string; propor: boolean } | null>(null)
  const nome = (r?: string) => (r ? `${r} ${nomes.get(r) ?? '(fora do plano)'}` : '—')

  return (
    <div className="detalhe-doc">
      <datalist id={idLista}>{analiticas.map((c) => <option key={c.reduzido} value={c.reduzido}>{c.nome}</option>)}</datalist>
      {dc.mensagens.length > 0 && (
        <ul className="avisos">{dc.mensagens.map((m, i) => <li key={i} className={m.nivel === 'VERMELHO' ? 'texto-vermelho' : ''}>{m.linhaPlanilha ? `Linha ${m.linhaPlanilha}: ` : ''}{m.texto}</li>)}</ul>
      )}

      <h4>Partidas (Protheus → Domínio)</h4>
      {dc.partidas.length === 0 ? (
        <p className="dica">Sem partidas (documento excluído).</p>
      ) : (
        <table>
          <thead><tr><th>Linha</th><th>D/C</th><th>Conta Protheus</th><th>Item</th><th>Conta Domínio</th><th className="num">Valor</th><th>Histórico</th><th></th></tr></thead>
          <tbody>
            {dc.partidas.map((p) => {
              const k = chavePartida(p.linha.linhaPlanilha, p.lado)
              const trocada = rascunho.trocas[k]
              return (
                <Fragment key={k}>
                  <tr className={p.nivel === 'VERMELHO' ? 'status-vermelho' : p.nivel === 'AMARELO' ? 'status-amarelo' : ''}>
                    <td>{p.linha.linhaPlanilha}</td>
                    <td>{p.lado}</td>
                    <td>{p.contaProtheus}</td>
                    <td>{p.lado === 'D' ? p.linha.itemDebito : p.linha.itemCredito}</td>
                    <td>{nome(p.reduzido)}{trocada && <div className="dica">trocada por {trocada.por}</div>}</td>
                    <td className="num">{formatarMoeda(p.valorCentavos)}</td>
                    <td className="texto-curto">{p.linha.historico}</td>
                    <td>
                      {d.situacao !== 'EXCLUIDO' && (
                        <button className="secundario" onClick={() => setTroca(troca?.k === k ? null : { k, reduzido: p.reduzido ?? '', propor: true })}>Trocar conta</button>
                      )}
                    </td>
                  </tr>
                  {troca?.k === k && (
                    <tr>
                      <td colSpan={8}>
                        <div className="linha">
                          <label>Novo reduzido<input list={idLista} value={troca.reduzido} onChange={(e) => setTroca({ ...troca, reduzido: e.target.value.trim() })} /></label>
                          <span className="dica">{troca.reduzido ? nome(troca.reduzido) : ''}</span>
                          <label className="caixa">
                            <input type="checkbox" checked={troca.propor} onChange={(e) => setTroca({ ...troca, propor: e.target.checked })} />
                            Propor como regra no de/para (fica A CONFIRMAR)
                          </label>
                          <button disabled={!troca.reduzido}
                            onClick={() => { executar((r) => trocarConta(r, dc, p.linha.linhaPlanilha, p.lado, troca.reduzido, usuario, troca.propor)); setTroca(null) }}>
                            Aplicar
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      )}

      {dc.linhasExcluidas.length > 0 && (
        <p className="dica">Linhas excluídas: {dc.linhasExcluidas.map((x) => `${x.linha.linhaPlanilha} (${x.motivo})`).join('; ')}</p>
      )}

      <h4>Linhas geradas para a Domínio</h4>
      {dc.lotes.length === 0 ? (
        <p className="dica">Nenhuma (documento excluído ou bloqueado).</p>
      ) : (
        <table>
          <thead><tr><th>Lote</th><th>Débito</th><th>Crédito</th><th className="num">Valor</th><th>Complemento</th></tr></thead>
          <tbody>
            {dc.lotes.flatMap((l, i) => l.linhas.map((x, j) => (
              <tr key={`${i}-${j}`}>
                <td>{j === 0 ? i + 1 : ''}</td>
                <td>{nome(x.contaDebito)}</td>
                <td>{nome(x.contaCredito)}</td>
                <td className="num">{formatarMoeda(x.valorCentavos)}</td>
                <td className="texto-curto">{x.complemento}</td>
              </tr>
            )))}
          </tbody>
        </table>
      )}
    </div>
  )
}
