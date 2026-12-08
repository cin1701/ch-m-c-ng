import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  if (!toast) return null;

  const Icon =
    toast.type === 'success' ? CheckCircle2 : toast.type === 'error' ? AlertCircle : Info;
  const iconColor =
    toast.type === 'success'
      ? 'text-emerald-600'
      : toast.type === 'error'
        ? 'text-rose-600'
        : 'text-sky-600';

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed top-safe-toast left-1/2 -translate-x-1/2 z-50 w-[min(92vw,420px)] animate-sheet-up"
    >
      <div className="ios-glass rounded-2xl px-4 py-3 flex items-center gap-3 shadow-lg">
        <Icon className={`w-5 h-5 shrink-0 ${iconColor}`} />
        <p className="text-sm font-medium text-slate-800 flex-1 leading-snug">{toast.text}</p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Đóng thông báo"
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100/70 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
