import { BellRing, ShieldCheck, X } from 'lucide-react';

interface DevicePermissionBannerProps {
  busy?: boolean;
  onGrantAll: () => void;
  onDismiss: () => void;
}

export function DevicePermissionBanner({
  busy = false,
  onGrantAll,
  onDismiss,
}: DevicePermissionBannerProps) {
  return (
    <section
      aria-label="Xin quyền thông báo và lưu trữ ổn định"
      className="no-print mb-3.5 ios-glass rounded-2xl p-3.5 sm:px-4 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <div className="flex items-start gap-3 min-w-0">
        <div className="w-10 h-10 rounded-2xl bg-sky-600/12 text-sky-600 flex items-center justify-center shrink-0">
          <BellRing className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-slate-900">
            Cấp quyền thông báo &amp; chạy ổn định
          </h2>
          <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
            Cho phép gửi thông báo vào ca, hỏi tăng ca sau hết ca và bảo vệ dữ liệu chấm công ngoại tuyến trên máy.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 sm:pl-2">
        <button
          type="button"
          disabled={busy}
          onClick={onGrantAll}
          className="flex-1 sm:flex-initial min-h-[44px] px-4 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
        >
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>{busy ? 'Đang xin quyền...' : 'Cấp quyền ngay'}</span>
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Để sau"
          className="min-h-[44px] px-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 text-xs font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors"
        >
          <X className="w-4 h-4 shrink-0 sm:hidden" />
          <span>Để sau</span>
        </button>
      </div>
    </section>
  );
}
