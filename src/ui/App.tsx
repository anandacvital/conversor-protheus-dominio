/**
 * ESTRUTURA DA PÁGINA: topo + abas.
 * Cada aba é uma tela independente; trocar de aba não apaga o que foi
 * carregado na outra (as duas ficam montadas, só uma visível).
 */
import { useState } from 'react'
import Comparativo from './Comparativo'
import Diagnostico from './Diagnostico'

const ABAS = [
  { id: 'conversao', titulo: 'Conversão e comparativo', componente: Comparativo },
  { id: 'diagnostico', titulo: 'Diagnóstico (Google e Domínio)', componente: Diagnostico },
] as const

export default function App() {
  const [aba, setAba] = useState<string>(ABAS[0].id)
  return (
    <div className="pagina">
      <header className="topo">
        <div>
          <h1>Conversor Protheus → Domínio</h1>
          <p>Lançamentos contábeis · CTBA102 → leiaute 3.1</p>
        </div>
      </header>
      <nav className="abas">
        {ABAS.map((a) => (
          <button key={a.id} className={aba === a.id ? 'ativa' : ''} onClick={() => setAba(a.id)}>
            {a.titulo}
          </button>
        ))}
      </nav>
      <main>
        {ABAS.map((a) => (
          <div key={a.id} hidden={aba !== a.id}>
            <a.componente />
          </div>
        ))}
      </main>
    </div>
  )
}
