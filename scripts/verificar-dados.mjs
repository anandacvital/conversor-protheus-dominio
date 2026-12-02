#!/usr/bin/env node
/**
 * VERIFICAÇÃO DE DADOS SENSÍVEIS
 * ------------------------------------------------------------------
 * Este repositório é PÚBLICO. Este script roda:
 *   - no GitHub, a cada envio (workflow "Verificações");
 *   - na sua máquina, com `npm run verificar-dados`.
 *
 * Ele reprova o envio quando encontra:
 *   1. Arquivos de dados (xlsx, csv, txt, pdf, ofx, json de empresa...).
 *   2. Números com cara de CNPJ ou CPF (formatados ou não, com dígito
 *      verificador válido — por isso não confunde com outros números).
 *   3. Termos proibidos (nomes de empresas, pessoas etc.) de uma lista
 *      PRIVADA, que nunca fica no repositório:
 *        - no GitHub: segredo do repositório chamado TERMOS_PROIBIDOS;
 *        - na sua máquina: arquivo `.termos-proibidos` (ignorado pelo Git).
 *      Um termo por linha. Maiúsculas/minúsculas e acentos não importam.
 *
 * Exceção: uma linha que contenha a palavra FICTICIO (ex.: um CNPJ inventado
 * num teste) não é reprovada pela regra 2.
 * ------------------------------------------------------------------
 */
import { execSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'

// --- 1. Extensões proibidas -------------------------------------------------
const EXTENSOES_PROIBIDAS = [
  '.xlsx', '.xls', '.xlsm', '.ods', '.csv', '.txt', '.pdf', '.ofx', '.ofc',
  '.ret', '.rem', '.zip', '.rar', '.7z',
]
// JSON só é aceito nestes arquivos de configuração do próprio projeto.
const JSON_PERMITIDOS = /^(package(-lock)?\.json|tsconfig[\w.]*\.json|\.vscode\/[\w.-]+\.json)$/

// Arquivos que não são lidos na busca de conteúdo (gerados automaticamente).
const IGNORAR_CONTEUDO = /^(package-lock\.json)$/

// --- Utilidades ---------------------------------------------------------------
/** Remove acentos e passa para minúsculas, para comparar termos. */
const normalizar = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Dígito verificador de CNPJ válido? (14 dígitos) */
function cnpjValido(d) {
  if (!/^\d{14}$/.test(d) || /^(\d)\1{13}$/.test(d)) return false
  const calc = (base, pesos) => {
    const soma = base.split('').reduce((acc, n, i) => acc + Number(n) * pesos[i], 0)
    const resto = soma % 11
    return resto < 2 ? 0 : 11 - resto
  }
  const p1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
  const p2 = [6, ...p1]
  return calc(d.slice(0, 12), p1) === Number(d[12]) && calc(d.slice(0, 13), p2) === Number(d[13])
}

/** Dígito verificador de CPF válido? (11 dígitos) */
function cpfValido(d) {
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false
  const calc = (base, pesoInicial) => {
    const soma = base.split('').reduce((acc, n, i) => acc + Number(n) * (pesoInicial - i), 0)
    const resto = (soma * 10) % 11
    return resto === 10 ? 0 : resto
  }
  return calc(d.slice(0, 9), 10) === Number(d[9]) && calc(d.slice(0, 10), 11) === Number(d[10])
}

function carregarTermos() {
  const fontes = []
  if (process.env.TERMOS_PROIBIDOS) fontes.push(process.env.TERMOS_PROIBIDOS)
  if (existsSync('.termos-proibidos')) fontes.push(readFileSync('.termos-proibidos', 'utf8'))
  return fontes
    .join('\n')
    .split(/\r?\n/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !t.startsWith('#'))
    .map(normalizar)
}

// --- Execução -----------------------------------------------------------------
const arquivos = execSync('git ls-files -co --exclude-standard', { encoding: 'utf8' })
  .split('\n')
  .filter(Boolean)
  .filter((f) => existsSync(f))

const termos = carregarTermos()
const problemas = []

for (const arquivo of arquivos) {
  const nome = arquivo.toLowerCase()

  if (EXTENSOES_PROIBIDAS.some((ext) => nome.endsWith(ext))) {
    problemas.push(`${arquivo}: tipo de arquivo de dados não pode ir para o repositório`)
    continue
  }
  if (nome.endsWith('.json') && !JSON_PERMITIDOS.test(arquivo)) {
    problemas.push(`${arquivo}: JSON de configuração de empresa não pode ir para o repositório`)
    continue
  }
  if (IGNORAR_CONTEUDO.test(arquivo)) continue

  let conteudo
  try {
    conteudo = readFileSync(arquivo, 'utf8')
  } catch {
    continue
  }
  if (conteudo.includes('\u0000')) continue // arquivo binário (ex.: imagem)

  conteudo.split(/\r?\n/).forEach((linha, i) => {
    const onde = `${arquivo}:${i + 1}`

    // 2. CNPJ / CPF
    if (!/FICTICIO/i.test(linha)) {
      const candidatos = linha.match(/\d[\d./-]{9,19}\d/g) ?? []
      for (const c of candidatos) {
        const digitos = c.replace(/\D/g, '')
        if (cnpjValido(digitos)) problemas.push(`${onde}: possível CNPJ (${c})`)
        else if (cpfValido(digitos)) problemas.push(`${onde}: possível CPF (${c})`)
      }
    }

    // 3. Termos proibidos (o termo em si não é impresso, para não vazar no log)
    if (termos.length) {
      const l = normalizar(linha)
      termos.forEach((t, idx) => {
        if (l.includes(t)) problemas.push(`${onde}: contém o termo proibido nº ${idx + 1} da lista privada`)
      })
    }
  })
}

if (problemas.length) {
  console.error('\n❌ Dados sensíveis encontrados. Nada foi aprovado:\n')
  problemas.forEach((p) => console.error('  - ' + p))
  console.error('\nRemova esses dados antes de enviar. Em caso de dúvida, não envie.\n')
  process.exit(1)
}
console.log(
  `✅ Verificação de dados OK: ${arquivos.length} arquivos, ${termos.length} termos proibidos verificados.`,
)
