/**
 * ABA REGRAS DA EMPRESA: o "catálogo parametrizado". Nada aqui é código
 * específico de empresa: só liga e ajusta as regras genéricas do motor.
 */
import { useState } from 'react'
import { REGRAS_PADRAO, type RegrasEmpresa, type Sinalizacao } from '../../core/config/tipos'
import type { PropsAba } from './EditorEmpresa'

const lista = (v: string) => v.split(/[;,\n]+/).map((x) => x.trim()).filter(Boolean)

export default function AbaRegras({ config, alterar, editavel }: PropsAba) {
  const r = config.regras
  const set = (m: Partial<RegrasEmpresa>) => alterar({ ...config, regras: { ...r, ...m } })
  const setApuracao = (m: Partial<RegrasEmpresa['apuracao']>) => set({ apuracao: { ...r.apuracao, ...m } })
  const [novoLote, setNovoLote] = useState({ lote: '', motivo: '' })
  const [novaSin, setNovaSin] = useState<Sinalizacao>({ nome: '', padrao: '', mensagem: '' })

  return (
    <>
      <h3>Lotes que não são importados</h3>
      <p className="dica">Ex.: lotes que já chegam à Domínio pela Escrita Fiscal ou pela Folha. Saem em cinza, com o motivo.</p>
      <table>
        <thead><tr><th>Lote</th><th>Motivo</th>{editavel && <th></th>}</tr></thead>
        <tbody>
          {r.lotesExcluidos.map((l) => (
            <tr key={l.lote}>
              <td>{l.lote}</td>
              <td>{l.motivo}</td>
              {editavel && <td><button className="link" onClick={() => set({ lotesExcluidos: r.lotesExcluidos.filter((x) => x.lote !== l.lote) })}>excluir</button></td>}
            </tr>
          ))}
          {editavel && (
            <tr>
              <td><input className="curto" value={novoLote.lote} onChange={(e) => setNovoLote({ ...novoLote, lote: e.target.value })} /></td>
              <td><input value={novoLote.motivo} placeholder="Ex.: vem da Escrita Fiscal" onChange={(e) => setNovoLote({ ...novoLote, motivo: e.target.value })} /></td>
              <td>
                <button className="secundario" disabled={!novoLote.lote.trim() || !novoLote.motivo.trim()}
                  onClick={() => {
                    const lote = novoLote.lote.trim().padStart(6, '0')
                    if (!r.lotesExcluidos.some((x) => x.lote === lote)) set({ lotesExcluidos: [...r.lotesExcluidos, { lote, motivo: novoLote.motivo.trim() }] })
                    setNovoLote({ lote: '', motivo: '' })
                  }}>incluir</button>
              </td>
            </tr>
          )}
        </tbody>
      </table>

      <h3>Apuração e zeramento</h3>
      <p className="dica">
        Documentos de apuração não são importados (o zeramento é refeito pela rotina da Domínio), exceto nos anos em que a ECD já
        foi transmitida e a escrituração precisa ficar idêntica.
      </p>
      <Campo rotulo="Trechos de histórico que identificam apuração (separe por ;)" valor={r.apuracao.padroesHistorico.join('; ')} editavel={editavel}
        onSalvar={(v) => setApuracao({ padroesHistorico: lista(v).map((x) => x.toUpperCase()) })} />
      <Campo rotulo="Lotes de encerramento (separe por ;)" valor={r.apuracao.lotesEncerramento.join('; ')} editavel={editavel}
        onSalvar={(v) => setApuracao({ lotesEncerramento: lista(v).map((x) => x.padStart(6, '0')) })} />
      <Campo rotulo="Anos com apuração IMPORTADA (ECD transmitida; separe por ;)" valor={r.apuracao.importarNosAnos.join('; ')} editavel={editavel}
        onSalvar={(v) => setApuracao({ importarNosAnos: lista(v).map(Number).filter((n) => n > 1900) })} />

      <h3>Histórico</h3>
      <Campo rotulo="Sufixo de rastreio ({lote} {sublote} {doc} {linha})" valor={r.sufixoRastreio} editavel={editavel}
        onSalvar={(v) => set({ sufixoRastreio: v || REGRAS_PADRAO.sufixoRastreio })} />
      <Campo rotulo="Limite do Complemento Histórico (caracteres; vazio = sem limite)" valor={r.limiteComplemento ? String(r.limiteComplemento) : ''} editavel={editavel}
        onSalvar={(v) => set({ limiteComplemento: Number(v) > 0 ? Number(v) : undefined })} />

      <h3>Sinalizações (alerta amarelo por histórico)</h3>
      <table>
        <thead><tr><th>Nome</th><th>Padrão (expressão regular)</th><th>Mensagem</th>{editavel && <th></th>}</tr></thead>
        <tbody>
          {r.sinalizacoes.map((s) => (
            <tr key={s.nome}>
              <td>{s.nome}</td>
              <td><code>{s.padrao}</code></td>
              <td>{s.mensagem}</td>
              {editavel && <td><button className="link" onClick={() => set({ sinalizacoes: r.sinalizacoes.filter((x) => x.nome !== s.nome) })}>excluir</button></td>}
            </tr>
          ))}
          {editavel && (
            <tr>
              <td><input className="curto" value={novaSin.nome} onChange={(e) => setNovaSin({ ...novaSin, nome: e.target.value })} /></td>
              <td><input value={novaSin.padrao} onChange={(e) => setNovaSin({ ...novaSin, padrao: e.target.value })} /></td>
              <td><input value={novaSin.mensagem} onChange={(e) => setNovaSin({ ...novaSin, mensagem: e.target.value })} /></td>
              <td>
                <button className="secundario" disabled={!novaSin.nome || !novaSin.padrao || !novaSin.mensagem || r.sinalizacoes.some((x) => x.nome === novaSin.nome) || !regexValida(novaSin.padrao)}
                  onClick={() => { set({ sinalizacoes: [...r.sinalizacoes, novaSin] }); setNovaSin({ nome: '', padrao: '', mensagem: '' }) }}>incluir</button>
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {editavel && (
        <div className="linha">
          <button className="secundario" onClick={() => confirm('Voltar as sinalizações para o padrão do grupo?') && set({ sinalizacoes: structuredClone(REGRAS_PADRAO.sinalizacoes) })}>
            Restaurar sinalizações padrão
          </button>
        </div>
      )}
    </>
  )
}

function regexValida(p: string) {
  try {
    new RegExp(p)
    return true
  } catch {
    return false
  }
}

/** Campo de texto que aplica ao sair (não a cada tecla). */
function Campo({ rotulo, valor, editavel, onSalvar }: { rotulo: string; valor: string; editavel: boolean; onSalvar: (v: string) => void }) {
  return (
    <div className="linha">
      <label style={{ flex: 1 }}>
        {rotulo}
        <input disabled={!editavel} defaultValue={valor} key={valor} onBlur={(e) => e.target.value.trim() !== valor && onSalvar(e.target.value.trim())} />
      </label>
    </div>
  )
}
