import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react'
import { AlertTriangle, CheckCircle2, Loader2, XCircle } from 'lucide-react'
import type { AppErrorInfo } from '@shared/result'

type Variant = 'primary' | 'secondary' | 'ghost'

export function Button({ variant = 'secondary', busy, children, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  const styles: Record<Variant, string> = {
    primary: 'bg-primary text-white hover:bg-accent',
    secondary: 'bg-surface border border-line text-fg hover:border-accent',
    ghost: 'text-muted hover:text-fg hover:bg-surface'
  }
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 rounded-[9px] px-4 py-2 text-sm font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${styles[variant]} ${className}`}
      disabled={busy || rest.disabled}
      {...rest}
    >
      {busy && <Loader2 size={16} className="animate-spin" aria-hidden />}
      {children}
    </button>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-[14px] border border-line bg-surface p-5 ${className}`}>{children}</section>
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  )
}

const control = 'rounded-[9px] border border-line bg-bg px-3 py-2 text-sm text-fg placeholder:text-zinc-500 focus:border-accent focus:outline-none'

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={control} {...props} />
}

export function TextArea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${control} min-h-24 resize-y`} {...props} />
}

export function ErrorBox({ error }: { error: AppErrorInfo | null }) {
  if (!error) return null
  return (
    <div role="alert" className="rounded-[9px] border border-danger/40 bg-danger/10 p-3 text-sm">
      <p className="flex items-start gap-2 font-medium text-danger">
        <XCircle size={18} className="mt-0.5 shrink-0" aria-hidden />
        {error.message}
      </p>
      <p className="mt-1 text-muted">Conservé : {error.kept}</p>
      <p className="text-muted">À faire : {error.action}</p>
    </div>
  )
}

export function StatusLine({ state, children }: { state: 'ok' | 'warn' | 'error'; children: ReactNode }) {
  const icon = state === 'ok' ? <CheckCircle2 size={18} className="text-success" aria-hidden /> : state === 'warn' ? <AlertTriangle size={18} className="text-warn" aria-hidden /> : <XCircle size={18} className="text-danger" aria-hidden />
  const label = state === 'ok' ? 'OK' : state === 'warn' ? 'Attention' : 'Erreur'
  return (
    <div className="flex items-start gap-2">
      <span className="mt-0.5 shrink-0" title={label}>
        {icon}
        <span className="sr-only">{label}</span>
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

export function PageTitle({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[30px] font-semibold leading-9">{title}</h1>
        {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
      </div>
      {actions}
    </header>
  )
}
