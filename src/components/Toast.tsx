import { AlertCircle, Check, Info } from 'lucide-react'
import type { usePlanner } from '../context/PlannerContext'

export function Toast({
  toast,
}: {
  toast: ReturnType<typeof usePlanner>['toast']
}) {
  if (!toast) return null
  const Icon = toast.tone === 'success' ? Check : toast.tone === 'error' ? AlertCircle : Info
  return (
    <div className={`toast toast-${toast.tone}`} role="status" aria-live="polite" key={toast.id}>
      <span className="toast-icon">
        <Icon size={14} strokeWidth={2.4} />
      </span>
      <span>{toast.message}</span>
    </div>
  )
}
