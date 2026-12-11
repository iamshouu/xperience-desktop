import { lazy, StrictMode, Suspense, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Link, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { ArrowDownToLine, ArrowUpFromLine } from 'lucide-react'
import AccountSwitcher from './components/AccountSwitcher'
import BrandChip from './components/BrandChip'
import ErrorBoundary from './components/ErrorBoundary'
import TopScrim from './components/TopScrim'
import { AccountsProvider } from './hooks/useAccounts'
import { useT } from './hooks/useT'
import { useProfileQuery } from './hooks/useProfile'
import { Toaster } from './lib/toast'
import { getTheme, setTheme } from './lib/theme'
import { LANG_LABELS, setLang, type Lang } from './lib/i18n'
import { refreshCollections } from './desktop/documents'
import { workspace } from './desktop/workspace'
import type { Currency } from './lib/profile'
import './lib/theme'
import './index.css'
import './styles/workspaceControls.css'

const Dashboard = lazy(() => import('./pages/sections/DashboardSection'))
const Trades = lazy(() => import('./pages/sections/TradesSection'))
const Trade = lazy(() => import('./pages/sections/TradeDetailPage'))
const Plans = lazy(() => import('./pages/sections/PlansSection'))
const Plan = lazy(() => import('./pages/sections/PlanDetailPage'))
const Accounts = lazy(() => import('./pages/sections/AccountsSection'))
const Notes = lazy(() => import('./pages/sections/NotesSection'))
const Calendar = lazy(() => import('./pages/sections/CalendarSection'))
const Backtests = lazy(() => import('./pages/sections/BacktestsSection'))
const Backtest = lazy(() => import('./pages/sections/BacktestSetPage'))
const System = lazy(() => import('./pages/sections/SystemSection'))
const Card = lazy(() => import('./pages/sections/SystemCardPage'))
const Analytics = lazy(() => import('./pages/sections/AnalyticsSection'))
const Analysis = lazy(() => import('./pages/sections/AnalysisPage'))
const Calculator = lazy(() => import('./pages/sections/CalculatorSection'))
const Compare = lazy(() => import('./pages/sections/CompareSection'))
const currencies: Currency[] = ['USD', 'EUR', 'RUB', 'USDT']

const navigation = [
  ['dashboard', 'nav.dashboard'], ['trades', 'nav.trades'], ['plans', 'nav.plans'],
  ['analytics', 'nav.analytics'], ['notes', 'nav.notes'], ['backtests', 'nav.backtests'],
  ['calendar', 'nav.calendar'], ['system', 'nav.system'], ['compare', 'nav.compare'],
  ['calculator', 'nav.calculator'], ['accounts', 'nav.accounts'],
  ['settings', 'settings.nav.profile'],
]

function LocalProfile() {
  const { lang } = useT()
  const { profile, updateProfile, loading } = useProfileQuery()
  const [name, setName] = useState<string | null>(null)
  const [currency, setCurrency] = useState<Currency | null>(null)
  const [status, setStatus] = useState('')
  const copy = {
    ru: ['Профиль', 'Имя', 'Валюта', 'Сохранить', 'Сохранено', 'Не удалось сохранить'],
    en: ['Profile', 'Name', 'Currency', 'Save', 'Saved', 'Could not save'],
    uk: ['Профіль', 'Ім’я', 'Валюта', 'Зберегти', 'Збережено', 'Не вдалося зберегти'],
  }[lang]

  return <section className="mx-auto max-w-lg pt-16">
    <h1 className="mb-6 text-2xl">{copy[0]}</h1>
    <form className="grid gap-4" onSubmit={event => {
      event.preventDefault()
      void updateProfile({ displayName: name ?? profile.displayName, currency: currency ?? profile.currency })
        .then(saved => setStatus(copy[saved ? 4 : 5]), () => setStatus(copy[5]))
    }}>
      <label className="grid gap-1">{copy[1]}
        <input className="rounded-lg border border-border bg-background px-3 py-2" value={name ?? profile.displayName ?? ''} maxLength={60} onChange={event => setName(event.target.value)} />
      </label>
      <label className="grid gap-1">{copy[2]}
        <select className="rounded-lg border border-border bg-background px-3 py-2" value={currency ?? profile.currency} onChange={event => setCurrency(event.target.value as Currency)}>
          {currencies.map(value => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>
      <button type="submit" disabled={loading} className="w-fit rounded-full border border-border px-4 py-2">{copy[3]}</button>
      <p role="status">{status}</p>
    </form>
  </section>
}

function DesktopWorkspace() {
  const { t, lang } = useT()
  const ru = lang === 'ru'
  const [working, setWorking] = useState(false)
  const [status, setStatus] = useState('')

  async function transfer(action: 'import' | 'export') {
    setWorking(true)
    setStatus('')
    try {
      if (action === 'export') {
        if (await workspace().exportArchive()) setStatus(ru ? 'Резервная копия сохранена' : 'Backup saved')
      } else {
        const result = await workspace().importArchive()
        if (result) {
          await refreshCollections()
          setStatus(ru ? `Добавлено ${result.inserted} из ${result.documents} записей. Вложений: ${result.media}.` : `Imported ${result.inserted} of ${result.documents} records. Attachments: ${result.media}.`)
        }
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error))
    } finally { setWorking(false) }
  }

  return <div className="journal-workspace min-h-screen">
    <TopScrim />
    <BrandChip />
    <div className="pointer-events-auto fixed right-6 top-5 z-50 flex items-center gap-2">
      <select aria-label={ru ? 'Язык' : 'Language'} className="rounded-md border border-border bg-background px-2 py-1 text-sm" value={lang} onChange={event => setLang(event.target.value as Lang)}>
        {Object.entries(LANG_LABELS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
      </select>
      <button type="button" className="rounded-md border border-border bg-background px-2 py-1 text-sm" onClick={() => setTheme(getTheme() === 'dark' ? 'light' : 'dark')}>{ru ? 'Тема' : 'Theme'}</button>
      <AccountSwitcher />
    </div>
    <main className="mx-auto w-full max-w-[1920px] px-8 pt-3 pb-32">
      <Suspense fallback={null}><Outlet /></Suspense>
      <div role="status" className="fixed bottom-20 right-6 z-50 max-w-md text-sm text-ink-100">
        {status && <span className="rounded-lg border border-border bg-background px-3 py-2">{status}</span>}
      </div>
    </main>
    <nav aria-label="Xperience" className="fixed inset-x-0 bottom-0 z-50 flex flex-wrap items-center justify-center gap-1 border-t border-border bg-background p-3">
      {navigation.map(([path, label]) => <Link className="rounded-md px-2 py-1 text-[13px] text-ink-100 hover:bg-foreground/10" to={`/app/${path}`} key={path}>{t(label)}</Link>)}
      <button className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[13px] hover:bg-foreground/10" disabled={working} onClick={() => void transfer('import')}><ArrowDownToLine size={14} />{ru ? 'Импорт' : 'Import'}</button>
      <button className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[13px] hover:bg-foreground/10" disabled={working} onClick={() => void transfer('export')}><ArrowUpFromLine size={14} />{ru ? 'Резервная копия' : 'Backup'}</button>
    </nav>
    <Toaster />
  </div>
}

document.documentElement.setAttribute('data-xperience-workspace', '')
document.documentElement.setAttribute('data-theme', getTheme())
createRoot(document.getElementById('root')!).render(<StrictMode><ErrorBoundary><HashRouter><AccountsProvider>
  <Routes>
    <Route path="/app" element={<DesktopWorkspace />}>
      <Route index element={<Navigate to="trades" replace />} />
      <Route path="dashboard" element={<Dashboard />} />
      <Route path="trades" element={<Trades />} />
      <Route path="trades/:tradeId" element={<Trade />} />
      <Route path="plans" element={<Plans />} />
      <Route path="plans/:planId" element={<Plan />} />
      <Route path="analytics" element={<Analytics />} />
      <Route path="analytics/:analysisId" element={<Analysis />} />
      <Route path="accounts" element={<Accounts />} />
      <Route path="notes" element={<Notes />} />
      <Route path="notes/:noteId" element={<Notes />} />
      <Route path="calendar" element={<Calendar />} />
      <Route path="backtests" element={<Backtests />} />
      <Route path="backtests/:setId" element={<Backtest />} />
      <Route path="system" element={<System />} />
      <Route path="system/:cardId" element={<Card />} />
      <Route path="calculator" element={<Calculator />} />
      <Route path="compare" element={<Compare />} />
      <Route path="settings" element={<LocalProfile />} />
    </Route>
    <Route path="*" element={<Navigate to="/app/trades" replace />} />
  </Routes>
</AccountsProvider></HashRouter></ErrorBoundary></StrictMode>)
