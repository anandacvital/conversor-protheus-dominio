/**
 * TELA DE REVISÃO DO MÊS (ETAPA 3)
 * ------------------------------------------------------------------
 * 1. Escolher a empresa cadastrada e o mês; abrir o CTBA102.
 * 2. O motor converte; as decisões já salvas (rascunho no Drive) são
 *    reaplicadas. Cada decisão nova é salva sozinha no Drive em poucos
 *    segundos e vai para o log.
 * 3. Gerar a planilha de validação (baixar ou salvar no Drive).
 * O arquivo final da Domínio (_PROPOSTA/_FINAL) é a Etapa 4.
 * ------------------------------------------------------------------
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { EntradaLog } from '../core/empresas/log'
import { empresasAtivas, type ArquivoConfig, type Empresa } from '../core/empresas/modelo'
import { lerCtba102, type ResultadoLeitura } from '../core/protheus/leitorCtba102'
import type { Resultado } from '../core/revisao/decisoes'
import { assinar, mesAno, rascunhoVazio, type Rascunho } from '../core/revisao/modelo'
import { montarPlanilhaValidacao } from '../core/revisao/planilha'
import { processarRevisao } from '../core/revisao/revisao'
import { abrirCadastro, abrirConfig, abrirRascunho, criarRascunho, pastaDoPeriodo, salvarRascunho } from '../google/cadastro'
import { ErroConflito, gravarArquivo, type JsonDrive } from '../google/drive'
import { baixar, gerarXlsx, lerPrimeiraAba } from './arquivos'
import Conexao from './Conexao'
import Avulsos from './revisao/Avulsos'
import Grade from './revisao/Grade'
import Painel from './revisao/Painel'
import Propostas from './revisao/Propostas'
import { useSessao } from './sessao'

type Log = Omit<EntradaLog, 'quando' | 'email'>
type Salvamento = { estado: 'salvo' | 'pendente' | 'salvando' | 'erro'; texto: string }

/** Mês anterior ao atual, "aaaa-mm" (o mês que normalmente se converte). */
const mesPadrao = () => {
  const d = new Date()
  d.setDate(1)
  d.setMonth(d.getMonth() - 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
const fimDoMes = (p: string) => {
  const [a, m] = p.split('-').map(Number)
  return `${p}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, '0')}`
}

export default function Revisao() {
  const { usuario, pasta, log } = useSessao()
  const [empresas, setEmpresas] = useState<Empresa[] | null>(null)
  const [cnpj, setCnpj] = useState('')
  const [periodo, setPeriodo] = useState(mesPadrao())
  const [config, setConfig] = useState<JsonDrive<ArquivoConfig> | null>(null)
  const [leitura, setLeitura] = useState<(ResultadoLeitura & { nome: string; assinatura: string }) | null>(null)
  const [pastaPeriodo, setPastaPeriodo] = useState('')
  const [rascunho, setRascunho] = useState<Rascunho | null>(null)
  const [conflitoArquivo, setConflitoArquivo] = useState<JsonDrive<Rascunho> | null>(null)
  const [salv, setSalv] = useState<Salvamento>({ estado: 'salvo', texto: '' })
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)

  // Rascunho como está no Drive (versão) e logs ainda não gravados.
  const lidoRef = useRef<JsonDrive<Rascunho> | null>(null)
  const logsPendentes = useRef<Log[]>([])
  const sujo = useRef(false)

  const empresa = empresas?.find((e) => e.cnpj === cnpj)

  async function agir(acao: () => Promise<void>) {
    setOcupado(true)
    setErro('')
    try {
      await acao()
    } catch (e) {
      setErro((e as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  // A lista é relida ao focar o campo: a empresa pode ter sido cadastrada
  // agora há pouco na aba Empresas (as abas ficam todas montadas).
  const carregarEmpresas = () => {
    if (pasta) abrirCadastro(pasta.id).then((c) => setEmpresas(empresasAtivas(c.dados)), (e) => setErro((e as Error).message))
  }
  useEffect(carregarEmpresas, [pasta?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Abre o CTBA102 e o rascunho do período (se houver). */
  const abrirArquivo = (f: File) =>
    agir(async () => {
      if (sujo.current && !confirm('Há decisões ainda não salvas. Continuar mesmo assim?')) return
      const l = lerCtba102(await lerPrimeiraAba(f))
      const assinatura = assinar(JSON.stringify(l.linhas.map((x) => [x.linhaPlanilha, x.data, x.lote, x.doc, x.contaDebito, x.contaCredito, x.valorCentavos])))
      const cfg = await abrirConfig(empresa!)
      const pastaId = await pastaDoPeriodo(pasta!.id, empresa!, periodo)
      const existente = await abrirRascunho(pastaId, periodo)
      setConfig(cfg)
      setPastaPeriodo(pastaId)
      setLeitura({ ...l, nome: f.name, assinatura })
      lidoRef.current = existente
      logsPendentes.current = []
      sujo.current = false
      setConflitoArquivo(null)
      if (existente && existente.dados.arquivo.assinatura !== assinatura) {
        setConflitoArquivo(existente)
        setRascunho(null)
        return
      }
      setRascunho(existente?.dados ?? rascunhoVazio(empresa!.cnpj, periodo, { nome: f.name, assinatura }, usuario!.email))
      setSalv({ estado: 'salvo', texto: existente ? `Rascunho de ${new Date(existente.dados.atualizadoEm).toLocaleString('pt-BR')} (${existente.dados.atualizadoPor}) reaplicado.` : 'Revisão nova.' })
    })

  /** O CTBA102 aberto é diferente do que o rascunho revisou. */
  const resolverConflito = (aplicar: boolean) => {
    const ex = conflitoArquivo!
    const base = aplicar ? ex.dados : rascunhoVazio(empresa!.cnpj, periodo, ex.dados.arquivo, usuario!.email)
    setRascunho({ ...base, arquivo: { nome: leitura!.nome, assinatura: leitura!.assinatura } })
    logsPendentes.current.push({
      cnpj: empresa!.cnpj, acao: aplicar ? 'REVISAO_RASCUNHO_REAPLICADO' : 'REVISAO_RASCUNHO_DESCARTADO',
      observacao: `${periodo}: arquivo ${ex.dados.arquivo.nome} → ${leitura!.nome}`,
    })
    sujo.current = true
    setConflitoArquivo(null)
    agendar()
  }

  // --- Salvamento automático --------------------------------------------------------
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const rascunhoRef = useRef<Rascunho | null>(null)
  rascunhoRef.current = rascunho

  async function salvarAgora() {
    const r = rascunhoRef.current
    if (!r || !sujo.current) return
    setSalv({ estado: 'salvando', texto: 'Salvando no Drive...' })
    try {
      lidoRef.current = lidoRef.current ? await salvarRascunho(lidoRef.current, r) : await criarRascunho(pastaPeriodo, r)
      sujo.current = rascunhoRef.current !== r // houve decisão durante o salvamento?
      const logs = logsPendentes.current
      logsPendentes.current = []
      await log?.registrar(logs)
      setSalv({ estado: 'salvo', texto: `Salvo no Drive às ${new Date().toLocaleTimeString('pt-BR')}.` })
      if (sujo.current) agendar()
    } catch (e) {
      const msg = e instanceof ErroConflito ? `${e.message} Suas últimas decisões NÃO foram salvas: reabra o arquivo.` : (e as Error).message
      setSalv({ estado: 'erro', texto: msg })
    }
  }
  function agendar() {
    setSalv({ estado: 'pendente', texto: 'Alterações a salvar...' })
    clearTimeout(timer.current)
    timer.current = setTimeout(salvarAgora, 1500)
  }
  useEffect(() => {
    if (!sujo.current) return
    const aviso = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', aviso)
    return () => window.removeEventListener('beforeunload', aviso)
  }, [salv.estado])

  /** Aplica uma decisão (função pura do núcleo) e agenda o salvamento. */
  const decidir = (f: (r: Rascunho) => Resultado): string[] => {
    if (salv.estado === 'erro') {
      setErro('O salvamento falhou. Reabra o arquivo antes de continuar decidindo.')
      return []
    }
    try {
      const res = f(rascunho!)
      setRascunho(res.rascunho)
      logsPendentes.current.push(...res.log)
      sujo.current = true
      agendar()
      return res.recusados
    } catch (e) {
      setErro((e as Error).message)
      return []
    }
  }

  const resultado = useMemo(
    () => (config && leitura && rascunho ? processarRevisao(config.dados.config, leitura, rascunho, { periodo: { inicio: `${periodo}-01`, fim: fimDoMes(periodo) } }) : null),
    [config, leitura, rascunho, periodo],
  )

  const nomeValidacao = empresa ? `VALIDACAO_${empresa.nomeCurto.replace(/\s+/g, '_')}_${mesAno(periodo)}.xlsx` : ''
  const planilha = async () => gerarXlsx(montarPlanilhaValidacao(resultado!, config!.dados.config.plano, rascunho!))

  if (!usuario || !pasta) return <Conexao />

  return (
    <div>
      <Conexao />
      <section className="cartao">
        <h2><span className={`numero ${leitura ? 'feito' : ''}`}>1</span>Empresa, mês e CTBA102</h2>
        <div className="linha">
          <label>Empresa
            <select value={cnpj} disabled={ocupado} onFocus={carregarEmpresas} onChange={(e) => { setCnpj(e.target.value); setLeitura(null); setRascunho(null) }}>
              <option value="">Escolha...</option>
              {(empresas ?? []).map((e) => <option key={e.cnpj} value={e.cnpj}>{e.nomeCurto}</option>)}
            </select>
          </label>
          <label>Mês<input type="month" value={periodo} disabled={ocupado} onChange={(e) => { setPeriodo(e.target.value); setLeitura(null); setRascunho(null) }} /></label>
          <label className="arquivo">
            Abrir CTBA102 (.xlsx)
            <input type="file" accept=".xlsx" disabled={ocupado || !empresa || !periodo} onChange={(e) => { if (e.target.files?.[0]) abrirArquivo(e.target.files[0]); e.target.value = '' }} />
          </label>
        </div>
        {empresas && !empresas.length && <p className="dica">Nenhuma empresa cadastrada: cadastre na aba Empresas.</p>}
        {ocupado && <p className="dica">Processando...</p>}
        {conflitoArquivo && (
          <div className="mensagem info">
            <p>
              Já existe um rascunho deste mês, feito sobre <strong>{conflitoArquivo.dados.arquivo.nome}</strong> por {conflitoArquivo.dados.atualizadoPor}, e o
              arquivo aberto agora é diferente. As decisões podem não corresponder às mesmas linhas.
            </p>
            <div className="linha">
              <button onClick={() => resolverConflito(true)}>Reaplicar as decisões (conferir depois)</button>
              <button className="secundario" onClick={() => confirm('Começar do zero substitui o rascunho existente no Drive. Continuar?') && resolverConflito(false)}>
                Começar do zero
              </button>
            </div>
          </div>
        )}
        {erro && <p className="mensagem erro">{erro}</p>}
      </section>

      {resultado && rascunho && config && empresa && (
        <>
          <Painel resultado={resultado} salvamento={salv} arquivo={leitura!.nome}
            onBaixar={async () => baixar(nomeValidacao, await planilha())}
            onSalvarDrive={() => agir(async () => {
              await gravarArquivo(nomeValidacao, pastaPeriodo, await planilha())
              await log?.registrar([{ cnpj: empresa.cnpj, acao: 'VALIDACAO_GRAVADA', observacao: `${periodo}: ${nomeValidacao}` }])
              setSalv({ estado: 'salvo', texto: `${nomeValidacao} salva no Drive.` })
            })}
            onSalvarAgora={() => { clearTimeout(timer.current); salvarAgora() }}
          />
          <Grade resultado={resultado} rascunho={rascunho} plano={config.dados.config.plano} decidir={decidir} usuario={usuario.email} />
          <Avulsos resultado={resultado} rascunho={rascunho} plano={config.dados.config.plano} periodo={periodo} decidir={decidir} usuario={usuario.email} />
          <Propostas rascunho={rascunho} empresa={empresa} plano={config.dados.config.plano}
            onGravadas={(r, cfg) => { setRascunho(r); setConfig(cfg); sujo.current = true; agendar() }} />
        </>
      )}
    </div>
  )
}
