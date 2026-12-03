/**
 * PAINEL DA REVISÃO: indicadores por situação, o que ainda impede o
 * arquivo final, situação do salvamento e a planilha de validação.
 */
import { ROTULO_SITUACAO, corDaSituacao, type ResultadoRevisao, type Situacao } from '../../core/revisao/revisao'

const ORDEM: Situacao[] = ['OK', 'APROVADO', 'A_DECIDIR', 'BLOQUEADO', 'EXCLUIDO']

export default function Painel({
  resultado,
  salvamento,
  arquivo,
  onBaixar,
  onSalvarDrive,
  onSalvarAgora,
}: {
  resultado: ResultadoRevisao
  salvamento: { estado: 'salvo' | 'pendente' | 'salvando' | 'erro'; texto: string }
  arquivo: string
  onBaixar: () => void
  onSalvarDrive: () => void
  onSalvarAgora: () => void
}) {
  const { contagem, bloqueios, avulsos, podeGerarFinal } = resultado
  const classeSalv = salvamento.estado === 'erro' ? 'erro' : salvamento.estado === 'salvo' ? 'ok' : 'info'
  return (
    <section className={`cartao ${podeGerarFinal ? '' : 'bloqueado'}`}>
      <h2><span className={`numero ${podeGerarFinal ? 'feito' : ''}`}>2</span>Situação da revisão</h2>
      <p className="dica">Arquivo: {arquivo}</p>
      <div className="indicadores">
        {ORDEM.map((s) => (
          <div key={s} className={`indicador ${corDaSituacao(s).toLowerCase()}`}>
            <span>{ROTULO_SITUACAO[s]}</span>
            <strong>{contagem[s].toLocaleString('pt-BR')}</strong>
          </div>
        ))}
        <div className="indicador">
          <span>Avulsos</span>
          <strong>{avulsos.length}</strong>
        </div>
      </div>

      {podeGerarFinal ? (
        <p className="mensagem ok">Tudo decidido e conferido. O arquivo final será liberado na próxima etapa (relatório e CSV _PROPOSTA/_FINAL).</p>
      ) : (
        <div className="mensagem erro">
          <strong>Ainda impede o arquivo final:</strong>
          <ul>{bloqueios.slice(0, 20).map((b, i) => <li key={i}>{b}</li>)}</ul>
          {bloqueios.length > 20 && <p>... e mais {bloqueios.length - 20}. Veja a aba Pendências da planilha de validação.</p>}
        </div>
      )}

      <p className={`mensagem ${classeSalv}`} role="status">{salvamento.texto || 'Sem alterações.'}</p>
      <div className="linha">
        <button onClick={onBaixar}>Baixar planilha de validação</button>
        <button className="secundario" onClick={onSalvarDrive}>Salvar planilha no Drive</button>
        <button className="secundario" disabled={salvamento.estado !== 'pendente'} onClick={onSalvarAgora}>Salvar agora</button>
      </div>
    </section>
  )
}
