/**
 * ABA DE/PARA: conta Protheus → reduzido da Domínio, com status e aprovador.
 *  - Aprovar (DIRETO/APROVADO) carimba seu e-mail e a data.
 *  - "Incluir contas de um CTBA102": traz como PENDENTE as contas do
 *    movimento que ainda não têm de/para (nada é presumido).
 *  - "Copiar de outra empresa": casa pela classificação e nome no plano
 *    desta empresa; nada chega aprovado.
 */
import { useMemo, useState } from 'react'
import type { RegraDePara, StatusDePara } from '../../core/config/tipos'
import { contasAnaliticas, copiarDePara, editarRegra, incluirContasPendentes, ordenar, resumoDePara } from '../../core/empresas/depara'
import type { Empresa } from '../../core/empresas/modelo'
import { lerCtba102 } from '../../core/protheus/leitorCtba102'
import { normalizarTexto, somenteDigitos } from '../../core/util'
import { abrirConfig } from '../../google/cadastro'
import { lerPrimeiraAba } from '../arquivos'
import { useSessao } from '../sessao'
import type { PropsAba } from './EditorEmpresa'
import Paginado from './Paginado'

const ROTULO: Record<StatusDePara, string> = { DIRETO: 'Direto', APROVADO: 'Aprovado', A_CONFIRMAR: 'A confirmar', PENDENTE: 'Pendente' }
const COR: Record<StatusDePara, string> = { DIRETO: '', APROVADO: '', A_CONFIRMAR: 'status-amarelo', PENDENTE: 'status-vermelho' }

export default function AbaDePara({ config, alterar, editavel, outras, nomeEmpresa }: PropsAba & { outras: Empresa[]; nomeEmpresa: string }) {
  const { usuario } = useSessao()
  const [filtroStatus, setFiltroStatus] = useState<StatusDePara | ''>('')
  const [filtro, setFiltro] = useState('')
  const [nova, setNova] = useState({ conta: '', descricao: '' })
  const [origem, setOrigem] = useState('')
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro' | 'info'; texto: string } | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const plano = useMemo(() => new Map(config.plano.map((c) => [c.reduzido, c])), [config.plano])
  const analiticas = useMemo(() => contasAnaliticas(config.plano), [config.plano])
  const resumo = resumoDePara(config.depara)

  const f = normalizarTexto(filtro)
  const linhas = config.depara.filter(
    (r) =>
      (!filtroStatus || r.status === filtroStatus) &&
      (!f || normalizarTexto(`${r.contaProtheus} ${r.descricao ?? ''} ${r.reduzido} ${plano.get(r.reduzido)?.nome ?? ''} ${r.criterio ?? ''}`).includes(f)),
  )

  const mudar = (conta: string, m: Partial<RegraDePara>) =>
    alterar({ ...config, depara: config.depara.map((r) => (r.contaProtheus === conta ? editarRegra(r, m, usuario!) : r)) })

  async function agir(acao: () => Promise<void>) {
    setOcupado(true)
    setMsg(null)
    try {
      await acao()
    } catch (e) {
      setMsg({ tipo: 'erro', texto: (e as Error).message })
    } finally {
      setOcupado(false)
    }
  }

  const incluirDoCtba = (arquivo: File) =>
    agir(async () => {
      const leitura = lerCtba102(await lerPrimeiraAba(arquivo))
      const contas = [...new Set(leitura.linhas.flatMap((l) => [l.contaDebito, l.contaCredito]).filter(Boolean))].map((conta) => ({ conta }))
      const r = incluirContasPendentes(config, contas)
      alterar(r.config)
      setMsg({
        tipo: r.incluidas ? 'info' : 'ok',
        texto: `${contas.length} contas usadas no arquivo; ${r.incluidas} sem de/para foram incluídas como PENDENTE.` +
          (leitura.erros.length ? ` Atenção: ${leitura.erros.length} linha(s) do arquivo não foram lidas.` : ''),
      })
    })

  const copiar = () =>
    agir(async () => {
      const outra = outras.find((e) => e.cnpj === origem)!
      const r = copiarDePara((await abrirConfig(outra)).dados.config, config, outra.nomeCurto)
      alterar({ ...config, depara: r.depara })
      setMsg({
        tipo: 'info',
        texto: `Copiado de ${outra.nomeCurto}: ${r.aConfirmar} A CONFIRMAR (mesma classificação e nome no plano de ${nomeEmpresa}), ` +
          `${r.pendentes} PENDENTE(S) e ${r.mantidas} já existiam e foram mantidas. Nada foi aprovado automaticamente.`,
      })
    })

  const incluirManual = () => {
    const conta = somenteDigitos(nova.conta)
    if (!conta) return
    if (config.depara.some((r) => r.contaProtheus === conta)) {
      setMsg({ tipo: 'erro', texto: `A conta ${conta} já está no de/para.` })
      return
    }
    alterar({ ...config, depara: ordenar([...config.depara, { contaProtheus: conta, descricao: nova.descricao || undefined, reduzido: '', status: 'PENDENTE' }]) })
    setNova({ conta: '', descricao: '' })
    setFiltro(conta)
  }

  return (
    <>
      <div className="indicadores">
        {(Object.keys(ROTULO) as StatusDePara[]).map((s) => (
          <button key={s} className={`indicador ${filtroStatus === s ? 'selecionado' : ''} ${s === 'PENDENTE' && resumo[s] ? 'vermelho' : s === 'A_CONFIRMAR' ? 'amarelo' : 'verde'}`} onClick={() => setFiltroStatus(filtroStatus === s ? '' : s)}>
            <span>{ROTULO[s]}</span>
            <strong>{resumo[s]}</strong>
          </button>
        ))}
      </div>

      {editavel && (
        <div className="bloco">
          <div className="linha">
            <label className="arquivo">
              Incluir contas de um CTBA102
              <input type="file" accept=".xlsx" disabled={ocupado} onChange={(e) => { if (e.target.files?.[0]) incluirDoCtba(e.target.files[0]); e.target.value = '' }} />
            </label>
            {outras.length > 0 && (
              <>
                <select value={origem} onChange={(e) => setOrigem(e.target.value)}>
                  <option value="">Copiar de outra empresa...</option>
                  {outras.map((e) => <option key={e.cnpj} value={e.cnpj}>{e.nomeCurto}</option>)}
                </select>
                <button className="secundario" disabled={ocupado || !origem} onClick={copiar}>Copiar de/para</button>
              </>
            )}
          </div>
          <div className="linha">
            <label>Conta Protheus<input value={nova.conta} onChange={(e) => setNova({ ...nova, conta: e.target.value })} /></label>
            <label style={{ flex: 2 }}>Descrição<input value={nova.descricao} onChange={(e) => setNova({ ...nova, descricao: e.target.value })} /></label>
            <button className="secundario" disabled={!nova.conta} onClick={incluirManual}>Incluir linha</button>
          </div>
          {!config.plano.length && <p className="mensagem erro">Importe o plano da Domínio (aba Plano) antes de preencher o de/para.</p>}
        </div>
      )}
      {msg && <p className={`mensagem ${msg.tipo}`}>{msg.texto}</p>}

      <input placeholder="Filtrar por conta, descrição, reduzido, nome ou critério" value={filtro} onChange={(e) => setFiltro(e.target.value)} />

      {/* Uma única lista de contas analíticas para todos os campos de reduzido. */}
      <datalist id="contas-analiticas">
        {analiticas.map((c) => <option key={c.reduzido} value={c.reduzido}>{`${c.classificacao} ${c.nome}`}</option>)}
      </datalist>

      <Paginado
        itens={linhas}
        cabecalho={<tr><th>Conta Protheus</th><th>Descrição</th><th>Reduzido</th><th>Conta Domínio</th><th>Status</th><th>Critério</th><th>Aprovação</th>{editavel && <th></th>}</tr>}
        linha={(r) => {
          const conta = r.reduzido ? plano.get(r.reduzido) : undefined
          const problema = r.reduzido && (!conta ? 'não existe no plano' : !conta.analitica ? 'é sintética' : '')
          return (
            <tr key={r.contaProtheus} className={problema ? 'status-vermelho' : COR[r.status]}>
              <td>{r.contaProtheus}</td>
              <td>{r.descricao}</td>
              <td>
                {editavel ? (
                  <input className="curto" list="contas-analiticas" defaultValue={r.reduzido} key={r.reduzido}
                    onBlur={(e) => { const v = somenteDigitos(e.target.value).replace(/^0+(?=\d)/, ''); if (v !== r.reduzido) mudar(r.contaProtheus, { reduzido: v }) }} />
                ) : r.reduzido}
              </td>
              <td className={problema ? 'texto-vermelho' : ''}>{problema ? `Reduzido ${problema}` : conta ? `${conta.classificacao} ${conta.nome}` : ''}</td>
              <td>
                {editavel ? (
                  <select value={r.status} onChange={(e) => mudar(r.contaProtheus, { status: e.target.value as StatusDePara })}>
                    {(Object.keys(ROTULO) as StatusDePara[]).map((s) => <option key={s} value={s} disabled={s !== 'PENDENTE' && !r.reduzido}>{ROTULO[s]}</option>)}
                  </select>
                ) : ROTULO[r.status]}
              </td>
              <td>
                {editavel ? (
                  <input defaultValue={r.criterio ?? ''} key={r.criterio ?? ''} onBlur={(e) => e.target.value !== (r.criterio ?? '') && mudar(r.contaProtheus, { criterio: e.target.value || undefined })} />
                ) : r.criterio}
              </td>
              <td className="dica">{r.aprovadoPor ? `${r.aprovadoPor} ${r.aprovadoEm ? new Date(r.aprovadoEm + 'T12:00').toLocaleDateString('pt-BR') : ''}` : ''}</td>
              {editavel && (
                <td>
                  <button className="link" onClick={() => confirm(`Excluir a linha da conta ${r.contaProtheus}?`) && alterar({ ...config, depara: config.depara.filter((x) => x.contaProtheus !== r.contaProtheus) })}>
                    excluir
                  </button>
                </td>
              )}
            </tr>
          )
        }}
      />
    </>
  )
}
