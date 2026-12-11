import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
  resetKey?: unknown
  fallback?: ReactNode
}

interface State {
  error: Error | null
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary] caught:', error, info.componentStack)
  }

  componentDidUpdate(prev: Props) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) {
      this.setState({ error: null })
    }
  }

  private reset = () => this.setState({ error: null })

  render() {
    if (this.state.error) {
      return this.props.fallback ?? <DefaultFallback onReset={this.reset} error={this.state.error} />
    }
    return this.props.children
  }
}

function DefaultFallback({ onReset, error }: { onReset: () => void; error: Error }) {
  return (
    <div className="flex min-h-[60vh] w-full items-center justify-center px-6">
      <div className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-white/[0.02] p-7 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-down/10 text-down">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
        </div>
        <h2 className="mt-4 text-[16px] font-medium text-ink-50">Что-то пошло не так</h2>
        <p className="mt-2 text-[12.5px] leading-relaxed text-ink-100">
          Произошла ошибка в этом разделе. Данные не потеряны — попробуй снова или
          обнови страницу.
        </p>
        {import.meta.env.DEV && (
          <pre className="mt-4 max-h-28 overflow-auto rounded-lg border border-down/25 bg-down/5 px-3 py-2 text-left font-mono text-[11px] leading-5 text-down">
            {error.message}
          </pre>
        )}
        <div className="mt-5 flex items-center justify-center gap-2">
          <button
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-[12.5px] font-medium text-ink-950 transition-transform hover:scale-[1.02]"
          >
            Попробовать снова
          </button>
          <button
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.10] px-4 py-2 text-[12.5px] text-ink-100 transition-colors hover:bg-white/[0.05]"
          >
            Обновить страницу
          </button>
        </div>
      </div>
    </div>
  )
}
