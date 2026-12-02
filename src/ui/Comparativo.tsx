/**
 * TELA DE CONVERSÃO E COMPARATIVO (ETAPA 1)
 * ------------------------------------------------------------------
 * Roda o motor sobre um CTBA102 real, NO SEU NAVEGADOR, sem enviar nada a
 * lugar nenhum e sem precisar do Google. Serve para o critério de aceite da
 * Etapa 1: comparar o CSV do conversor com um CSV manual já validado.
 *
 * Passos:
 *   1. configuração da empresa: cadastrada no Drive (Etapa 2) ou a
 *      planilha-modelo com plano, de/para e mapas;
 *   2. CTBA102 do mês;
 *   3. resultado: conferências, pendências e CSV;
 *   4. comparativo com o CSV manual.
 * ------------------------------------------------------------------
 */
import { useMemo, useState } from 'react'
import { comparar, lerCsvDominio, type ResultadoComparativo } from '../core/comparar'
import { lerPlanilhaConfig, type ResultadoConfig } from '../core/config/planilhaConfig'
import { conferir } from '../core/conversao/conferencias'
import { converterDocumentos, type DocumentoConvertido } from '../core/conversao/converter'
import { gerarCsvDominio } from '../core/csv/dominio'
import { lerCtba102, type ResultadoLeitura } from '../core/protheus/leitorCtba102'
import { formatarMoeda } from '../core/util'
import { empresasAtivas, type Empresa } from '../core/empresas/modelo'
import { validarConfig } from '../core/empresas/validarConfig'
import { abrirCadastro, abrirConfig as abrirConfigDrive } from '../google/cadastro'
import { baixar, gerarModeloConfig, lerCsv, lerPrimeiraAba, lerXlsx } from './arquivos'
import { useSessao } from './sessao'

interface Resultado {
  leitura: ResultadoLeitura
  docs: DocumentoConvertido[]
  conf: ReturnType<typeof conferir>
}

const LIMITE_EXIBICAO = 300

/** Último dia do mês "aaaa-mm". */
const fimDoMes = (mes: string) => {
  const [a, m] = mes.split('-').map(Number)
  return `${mes}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, '0')}`
}

export default function Comparativo() {
  const { usuario, pasta } = useSessao()
  const [empresas, setEmpresas] = useState<Empresa[] | null>(null)
  const [escolhida, setEscolhida] = useState('')
  const [cfg, setCfg] = useState<(ResultadoConfig & { arquivo: string }) | null>(null)
  const [mes, setMes] = useState('')
  const [resultado, setResultado] = useState<(Resultado & { arquivo: string }) | null>(null)
  const [comparativo, setComparativo] = useState<ResultadoComparativo | null>(null)
  const [erro, setErro] = useState<Record<string, string>>({})
  const [ocupado, setOcupado] = useState(false)
  const [filtro, setFiltro] = useState<'VERMELHO' | 'AMARELO' | 'CINZA'>('VERMELHO')

  async function tentar(passo: string, acao: () => Promise<void>) {
    setOcupado(true)
    setErro((e) => ({ ...e, [passo]: '' }))
    try {
      await acao()
    } catch (e) {
      setErro((x) => ({ ...x, [passo]: (e as Error).message }))
    } finally {
      setOcupado(false)
    }
  }

  const abrirConfig = (f: File) =>
    tentar('config', async () => {
      setResultado(null)
      setComparativo(null)
      setCfg({ ...lerPlanilhaConfig(await lerXlsx(f)), arquivo: f.name })
    })

  /** Configuração vinda do cadastro no Drive (Etapa 2). */
  const listarEmpresas = () => tentar('config', async () => setEmpresas(empresasAtivas((await abrirCadastro(pasta!.id)).dados)))
  const usarEmpresa = () =>
    tentar('config', async () => {
      const e = empresas!.find((x) => x.cnpj === escolhida)!
      const lido = await abrirConfigDrive(e)
      setResultado(null)
      setComparativo(null)
      const erros = validarConfig(lido.dados.config).filter((p) => p.nivel === 'VERMELHO').map((p) => `${p.onde}: ${p.texto}`)
      setCfg({ config: lido.dados.config, erros, arquivo: `${e.nomeCurto} (Drive, salvo em ${new Date(lido.dados.atualizadoEm).toLocaleString('pt-BR')})` })
    })

  const converter = (f: File) =>
    tentar('ctba', async () => {
      setComparativo(null)
      const leitura = lerCtba102(await lerPrimeiraAba(f))
      const periodo = mes ? { inicio: `${mes}-01`, fim: fimDoMes(mes) } : undefined
      const docs = converterDocumentos(cfg!.config, leitura.documentos, { periodo })
      setResultado({ leitura, docs, conf: conferir(leitura, docs), arquivo: f.name })
    })

  /** CSV com os documentos que puderam ser convertidos. */
  const csv = useMemo(() => (resultado ? gerarCsvDominio(resultado.docs.flatMap((d) => d.lotes)) : null), [resultado])

  const compararManual = (f: File) =>
    tentar('comparar', async () => {
      setComparativo(comparar(lerCsvDominio(csv!.texto), lerCsvDominio(await lerCsv(f))))
    })

  const nomeBase = `IMPORTACAO_DOMINIO_${mes || 'PERIODO'}`
  const mensagens = resultado
    ? resultado.docs.flatMap((d) =>
        filtro === 'CINZA'
          ? d.status === 'CINZA'
            ? [{ d, texto: d.motivoExclusao ?? '', linha: d.documento.linhas[0]?.linhaPlanilha }]
            : d.linhasExcluidas.map((e) => ({ d, texto: e.motivo, linha: e.linha.linhaPlanilha }))
          : d.mensagens.filter((m) => m.nivel === filtro).map((m) => ({ d, texto: m.texto, linha: m.linhaPlanilha })),
      )
    : []

  return (
    <div>
      <aside className="aviso">
        Os arquivos são lidos só na memória desta aba: nada é enviado a servidor nenhum e nada fica guardado.
      </aside>

      {/* 1. Configuração */}
      <section className="cartao">
        <h2><span className={`numero ${cfg && !cfg.erros.length ? 'feito' : ''}`}>1</span>Configuração da empresa</h2>
        <p>
          Planilha com o plano da Domínio, o de/para e os mapas especiais. Primeira vez? Baixe o modelo, preencha e
          guarde no Drive (nunca no GitHub).
        </p>
        {usuario && pasta ? (
          <div className="linha">
            {!empresas ? (
              <button disabled={ocupado} onClick={listarEmpresas}>Usar empresa cadastrada no Drive</button>
            ) : (
              <>
                <select value={escolhida} onChange={(e) => setEscolhida(e.target.value)}>
                  <option value="">Escolha a empresa...</option>
                  {empresas.map((e) => <option key={e.cnpj} value={e.cnpj}>{e.nomeCurto}</option>)}
                </select>
                <button disabled={ocupado || !escolhida} onClick={usarEmpresa}>Usar esta empresa</button>
              </>
            )}
          </div>
        ) : (
          <p className="dica">Para usar uma empresa cadastrada, entre com Google na aba Empresas. Ou use a planilha:</p>
        )}
        <div className="linha">
          <button className="secundario" onClick={async () => baixar('MODELO_CONFIGURACAO_EMPRESA.xlsx', await gerarModeloConfig())}>
            Baixar modelo em branco
          </button>
          <label className="arquivo">
            Abrir planilha de configuração
            <input type="file" accept=".xlsx" disabled={ocupado} onChange={(e) => e.target.files?.[0] && abrirConfig(e.target.files[0])} />
          </label>
        </div>
        {cfg && (
          <p className={`mensagem ${cfg.erros.length ? 'erro' : 'ok'}`}>
            {cfg.arquivo}: {cfg.config.plano.length} contas no plano, {cfg.config.depara.length} linhas de de/para,{' '}
            {cfg.config.mapasItem.length} mapa(s) por item, {cfg.config.mapasDepreciacao.length} mapa(s) de depreciação,{' '}
            {cfg.config.regras.lotesExcluidos.length} lote(s) excluído(s).
          </p>
        )}
        {cfg?.erros.length ? <ul className="avisos">{cfg.erros.slice(0, 50).map((e, i) => <li key={i}>{e}</li>)}</ul> : null}
        {erro.config && <p className="mensagem erro">{erro.config}</p>}
      </section>

      {/* 2. CTBA102 */}
      <section className={`cartao ${!cfg ? 'bloqueado' : ''}`}>
        <h2><span className={`numero ${resultado ? 'feito' : ''}`}>2</span>CTBA102 do Protheus</h2>
        {!cfg ? <p className="dica">Conclua o passo anterior.</p> : (
          <div className="linha">
            <label>Mês de competência<input type="month" value={mes} onChange={(e) => setMes(e.target.value)} /></label>
            <label className="arquivo">
              Abrir CTBA102 (.xlsx) e converter
              <input type="file" accept=".xlsx" disabled={ocupado} onChange={(e) => e.target.files?.[0] && converter(e.target.files[0])} />
            </label>
          </div>
        )}
        {ocupado && <p className="mensagem info">Processando...</p>}
        {erro.ctba && <p className="mensagem erro">{erro.ctba}</p>}
      </section>

      {/* 3. Resultado */}
      {resultado && csv && (
        <section className="cartao">
          <h2><span className={`numero ${resultado.conf.podeGerarArquivo ? 'feito' : ''}`}>3</span>Resultado da conversão</h2>
          <div className="indicadores">
            <Indicador rotulo="Linhas lidas" valor={resultado.conf.linhas.lidas} />
            <Indicador rotulo="Convertidas" valor={resultado.conf.linhas.convertidas} />
            <Indicador rotulo="Excluídas c/ motivo" valor={resultado.conf.linhas.excluidas} />
            <Indicador rotulo="Cont.Hist" valor={resultado.conf.linhas.continuacoesHistorico} />
            <Indicador rotulo="Erros de leitura" valor={resultado.conf.linhas.errosLeitura} alerta />
          </div>
          <div className="indicadores">
            <Indicador rotulo="Docs verdes" valor={resultado.conf.documentos.verde} cor="verde" />
            <Indicador rotulo="Docs amarelos" valor={resultado.conf.documentos.amarelo} cor="amarelo" />
            <Indicador rotulo="Docs vermelhos" valor={resultado.conf.documentos.vermelho} cor="vermelho" />
            <Indicador rotulo="Docs excluídos" valor={resultado.conf.documentos.cinza} cor="cinza" />
            <Indicador rotulo="Total D = C" valor={`${formatarMoeda(resultado.conf.totalDebito)}`} />
          </div>

          {resultado.conf.podeGerarArquivo ? (
            <p className="mensagem ok">Todas as conferências fecharam. O arquivo pode ser gerado.</p>
          ) : (
            <div className="mensagem erro">
              <strong>Arquivo final bloqueado:</strong>
              <ul>{resultado.conf.bloqueios.slice(0, 20).map((b, i) => <li key={i}>{b}</li>)}</ul>
            </div>
          )}

          {resultado.leitura.erros.length > 0 && (
            <ul className="avisos">
              {resultado.leitura.erros.slice(0, 50).map((e, i) => <li key={i}>{e.linhaPlanilha ? `Linha ${e.linhaPlanilha} da planilha: ` : ''}{e.mensagem}</li>)}
            </ul>
          )}

          <div className="linha">
            {(['VERMELHO', 'AMARELO', 'CINZA'] as const).map((f) => (
              <button key={f} className={filtro === f ? '' : 'secundario'} onClick={() => setFiltro(f)}>
                {f === 'VERMELHO' ? 'Bloqueios' : f === 'AMARELO' ? 'Para confirmar' : 'Excluídos'}
              </button>
            ))}
          </div>
          <table>
            <thead><tr><th>Linha planilha</th><th>Data</th><th>Lote</th><th>Doc</th><th>Mensagem</th></tr></thead>
            <tbody>
              {mensagens.slice(0, LIMITE_EXIBICAO).map((m, i) => (
                <tr key={i} className={`status-${filtro.toLowerCase()}`}>
                  <td>{m.linha ?? '—'}</td><td>{m.d.documento.data}</td><td>{m.d.documento.lote}</td><td>{m.d.documento.doc}</td><td>{m.texto}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {mensagens.length > LIMITE_EXIBICAO && <p className="dica">Mostrando {LIMITE_EXIBICAO} de {mensagens.length}.</p>}
          {!mensagens.length && <p className="dica">Nada nesta categoria.</p>}

          <div className="linha">
            {resultado.conf.podeGerarArquivo ? (
              <button onClick={() => baixar(`${nomeBase}_PROPOSTA.csv`, new Blob([csv.bytes as BlobPart], { type: 'text/csv' }))}>
                Baixar CSV (proposta)
              </button>
            ) : (
              <button className="secundario" onClick={() => baixar(`CONFERENCIA_PARCIAL_NAO_IMPORTAR_${mes || 'PERIODO'}.csv`, new Blob([csv.bytes as BlobPart], { type: 'text/csv' }))}>
                Baixar CSV parcial (só para conferência — NÃO importar)
              </button>
            )}
          </div>
        </section>
      )}

      {/* 4. Comparativo */}
      {resultado && csv && (
        <section className="cartao">
          <h2><span className={`numero ${comparativo?.movimentoOk ? 'feito' : ''}`}>4</span>Comparar com a conversão manual</h2>
          <p>Abra o CSV manual já validado do mesmo mês. Compara o movimento por data e conta (tem que dar zero) e as linhas.</p>
          <div className="linha">
            <label className="arquivo">
              Abrir CSV manual
              <input type="file" accept=".csv,.txt" disabled={ocupado} onChange={(e) => e.target.files?.[0] && compararManual(e.target.files[0])} />
            </label>
          </div>
          {erro.comparar && <p className="mensagem erro">{erro.comparar}</p>}
          {comparativo && (
            <>
              <p className={`mensagem ${comparativo.movimentoOk ? 'ok' : 'erro'}`}>
                {comparativo.movimentoOk
                  ? 'Movimento por data e conta IDÊNTICO ao manual.'
                  : `${comparativo.diferencasMovimento.length} diferença(s) de movimento por data e conta.`}{' '}
                Linhas idênticas: {comparativo.linhasIguais}. Só no conversor: {comparativo.soNoConversor.length}. Só no manual:{' '}
                {comparativo.soNoManual.length}. Totais: conversor {formatarMoeda(comparativo.totais.conversor)} × manual{' '}
                {formatarMoeda(comparativo.totais.manual)}.
              </p>
              {comparativo.diferencasMovimento.length > 0 && (
                <table>
                  <thead><tr><th>Data</th><th>Conta</th><th>D conversor</th><th>D manual</th><th>C conversor</th><th>C manual</th></tr></thead>
                  <tbody>
                    {comparativo.diferencasMovimento.slice(0, LIMITE_EXIBICAO).map((d, i) => (
                      <tr key={i}>
                        <td>{d.data}</td><td>{d.conta}</td>
                        <td>{formatarMoeda(d.debitoConversor)}</td><td>{formatarMoeda(d.debitoManual)}</td>
                        <td>{formatarMoeda(d.creditoConversor)}</td><td>{formatarMoeda(d.creditoManual)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </>
          )}
        </section>
      )}
    </div>
  )
}

function Indicador(p: { rotulo: string; valor: number | string; cor?: string; alerta?: boolean }) {
  const destaque = p.alerta && Number(p.valor) > 0 ? 'vermelho' : p.cor
  return (
    <div className={`indicador ${destaque ?? ''}`}>
      <span>{p.rotulo}</span>
      <strong>{p.valor}</strong>
    </div>
  )
}
