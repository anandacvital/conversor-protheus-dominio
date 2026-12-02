/**
 * ABA PLANO: importa o plano de contas da Domínio e mostra as contas.
 * Entrada: o texto do relatório "Plano de Contas" (abra o PDF, Ctrl+A,
 * Ctrl+C e cole aqui) ou linhas copiadas do Excel no formato da aba Plano.
 * Antes de substituir, mostra o que foi lido e o que mudaria.
 */
import { useMemo, useState } from 'react'
import { diferencas } from '../../core/empresas/log'
import { lerPlanoTexto, type ResultadoPlano } from '../../core/dominio/planoContas'
import { normalizarTexto } from '../../core/util'
import type { PropsAba } from './EditorEmpresa'
import Paginado from './Paginado'

export default function AbaPlano({ config, alterar, editavel }: PropsAba) {
  const [texto, setTexto] = useState('')
  const [lido, setLido] = useState<ResultadoPlano | null>(null)
  const [filtro, setFiltro] = useState('')

  const mudancas = useMemo(() => (lido ? diferencas(config.plano, lido.contas, (c) => c.reduzido) : []), [lido, config.plano])
  const emUso = useMemo(() => {
    const usados = new Set([
      ...config.depara.map((r) => r.reduzido),
      ...config.mapasItem.flatMap((m) => [m.contaGenerica, ...Object.values(m.itens)]),
      ...config.mapasDepreciacao.flatMap((m) => Object.values(m.porContrapartida)),
    ])
    return lido ? [...usados].filter((r) => r && !lido.contas.some((c) => c.reduzido === r)) : []
  }, [lido, config])

  const f = normalizarTexto(filtro)
  const contas = config.plano.filter((c) => !f || normalizarTexto(`${c.reduzido} ${c.classificacao} ${c.nome}`).includes(f))

  return (
    <>
      {editavel && (
        <div className="bloco">
          <h3>Importar plano da Domínio</h3>
          <p className="dica">
            Na Domínio, emita o relatório <strong>Plano de Contas</strong> em PDF. Abra o PDF, selecione tudo (Ctrl+A), copie
            (Ctrl+C) e cole abaixo. Também aceita linhas copiadas do Excel: Reduzido, Classificação, Nome, Analítica (S/N).
          </p>
          <textarea rows={8} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Cole aqui o texto do relatório" />
          <div className="linha">
            <button disabled={!texto.trim()} onClick={() => setLido(lerPlanoTexto(texto))}>Ler texto colado</button>
          </div>
          {lido && (
            <>
              <p className={`mensagem ${lido.erros.length || lido.naoReconhecidas.length ? 'info' : 'ok'}`}>
                {lido.contas.length} contas lidas ({lido.contas.filter((c) => !c.analitica).length} sintéticas,{' '}
                {lido.contas.filter((c) => c.analitica).length} analíticas). Em relação ao plano atual: {mudancas.filter((m) => !m.antes).length}{' '}
                nova(s), {mudancas.filter((m) => m.antes && m.depois).length} alterada(s), {mudancas.filter((m) => !m.depois).length} que
                deixariam de existir.
              </p>
              {emUso.length > 0 && (
                <p className="mensagem erro">
                  Atenção: {emUso.length} reduzido(s) usados no de/para ou nos mapas não existem no plano novo: {emUso.slice(0, 20).join(', ')}
                  {emUso.length > 20 ? '...' : ''}. Eles ficarão em vermelho na conferência.
                </p>
              )}
              {lido.erros.length > 0 && (
                <ul className="avisos">{lido.erros.slice(0, 30).map((e, i) => <li key={i}>{e}</li>)}</ul>
              )}
              {lido.naoReconhecidas.length > 0 && (
                <>
                  <p className="dica">Linhas que começam com número mas não foram reconhecidas como conta (confira):</p>
                  <ul className="avisos">
                    {lido.naoReconhecidas.slice(0, 30).map((l) => <li key={l.linha}>Linha {l.linha}: <code>{l.texto}</code></li>)}
                  </ul>
                </>
              )}
              <div className="linha">
                <button
                  disabled={!lido.contas.length}
                  onClick={() => {
                    alterar({ ...config, plano: lido.contas })
                    setLido(null)
                    setTexto('')
                  }}
                >
                  Substituir o plano pelo lido ({lido.contas.length} contas)
                </button>
                <button className="secundario" onClick={() => setLido(null)}>Cancelar</button>
              </div>
            </>
          )}
        </div>
      )}

      <h3>Plano atual ({config.plano.length} contas)</h3>
      <input placeholder="Filtrar por reduzido, classificação ou nome" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
      <Paginado
        itens={contas}
        cabecalho={<tr><th>Reduzido</th><th>Classificação</th><th>Nome</th><th>Tipo</th></tr>}
        linha={(c) => (
          <tr key={c.reduzido}>
            <td>{c.reduzido}</td>
            <td>{c.classificacao}</td>
            <td style={{ paddingLeft: 8 + (c.classificacao.split('.').length - 1) * 12 }}>{c.analitica ? c.nome : <strong>{c.nome}</strong>}</td>
            <td>{c.analitica ? 'Analítica' : 'Sintética'}</td>
          </tr>
        )}
      />
    </>
  )
}
