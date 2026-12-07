import { useEffect, useState } from 'react';
import { Bell, CheckCircle2, Clock, Moon, Sun, X } from 'lucide-react';
import { APP_VERSION_LABEL, ShiftType } from '../types/attendance';
import { ShiftNotificationKind } from '../utils/notifications';

interface ShiftNotificationModalProps {
  kind: ShiftNotificationKind | null;
  todayIso: string;
  shiftStartTime: string;
  shiftEndTime: string;
  otHourPresets: number[];
  isSunday: boolean;
  isHoliday: boolean;
  onAutoCheckIn: (shift: ShiftType) => void;
  onSelectOvertimeHours: (hours: number) => void;
  onOpenManualEntry: () => void;
  onDismiss: () => void;
}

export function ShiftNotificationModal({
  kind,
  todayIso,
  shiftStartTime,
  shiftEndTime,
  otHourPresets,
  isSunday,
  isHoliday,
  onAutoCheckIn,
  onSelectOvertimeHours,
  onOpenManualEntry,
  onDismiss,
}: ShiftNotificationModalProps) {
  const [selectedShift, setSelectedShift] = useState<ShiftType>('day');
  const [customHours, setCustomHours] = useState('');

  useEffect(() => {
    if (!kind) return;
    setSelectedShift('day');
    setCustomHours('');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [kind, onDismiss]);

  if (!kind) return null;

  const [y, m, d] = todayIso.split('-');
  const displayDate = `${d}/${m}/${y}`;
  const otTargetLabel = isHoliday
    ? 'giờ làm Lễ hôm nay'
    : isSunday
      ? 'giờ làm Chủ nhật hôm nay'
      : 'giờ tăng ca hôm nay';

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-900/45 backdrop-blur-sm p-0 md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shift-notif-title"
    >
      <div className="fixed inset-0" onClick={onDismiss} aria-hidden="true" />

      <div className="relative z-10 w-full md:max-w-md ios-glass rounded-t-3xl md:rounded-3xl bg-white/95 overflow-hidden shadow-2xl animate-sheet-up">
        <div className="md:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-300" />
        </div>

        {/* Device-notification header */}
        <div className="px-5 pt-3 md:pt-5 pb-3 border-b border-slate-200/70 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                kind === 'start' ? 'bg-sky-600/12 text-sky-600' : 'bg-amber-500/15 text-amber-600'
              }`}
            >
              {kind === 'start' ? <Bell className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-slate-500">
                Sổ Chấm Công · {APP_VERSION_LABEL} · {displayDate}
              </p>
              <h3 id="shift-notif-title" className="text-base font-bold text-slate-900 truncate">
                {kind === 'start'
                  ? `Bắt đầu ca lúc ${shiftStartTime}`
                  : `Đã tan ca lúc ${shiftEndTime}`}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Đóng thông báo"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl text-slate-500 hover:bg-slate-100 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 pb-safe space-y-4">
          {kind === 'start' ? (
            <>
              <p className="text-sm text-slate-700 leading-relaxed">
                Đến giờ vào ca ngày <strong className="font-semibold text-slate-900">{displayDate}</strong>. Ấn nút bên dưới để tự động chấm công ngày hôm nay.
              </p>

              {/* Shift selector */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100">
                <button
                  type="button"
                  onClick={() => setSelectedShift('day')}
                  className={`min-h-[42px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    selectedShift === 'day'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  <Sun className="w-4 h-4 text-amber-500" />
                  <span>Ca ngày</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedShift('night')}
                  className={`min-h-[42px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    selectedShift === 'night'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  <Moon className="w-4 h-4 text-sky-400" />
                  <span>Ca đêm</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => onAutoCheckIn(selectedShift)}
                className="w-full min-h-[50px] px-4 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
              >
                <CheckCircle2 className="w-5 h-5" />
                <span>Chấm công hôm nay (1 công)</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onOpenManualEntry}
                  className="min-h-[44px] px-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold"
                >
                  Mở bảng nhập chi tiết
                </button>
                <button
                  type="button"
                  onClick={onDismiss}
                  className="min-h-[44px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
                >
                  Để sau
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-900">
                  Hôm nay bạn tăng ca mấy giờ?
                </p>
                <p className="text-xs text-slate-500">
                  Chọn nhanh số {otTargetLabel} để tự động cộng vào bảng công ngày {displayDate}.
                </p>
              </div>

              {/* Quick-select OT hour buttons */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => onSelectOvertimeHours(0)}
                  className="min-h-[48px] px-2 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors"
                >
                  Không TC (0h)
                </button>
                {otHourPresets.map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => onSelectOvertimeHours(h)}
                    className="min-h-[48px] px-2 rounded-2xl bg-sky-50 hover:bg-sky-100 hover:border-sky-300 active:bg-sky-600 active:text-white border border-sky-200 text-sky-900 font-mono-num text-sm font-bold transition-colors"
                  >
                    +{h} giờ
                  </button>
                ))}
              </div>

              {/* Custom OT hour entry */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsed = Number(customHours);
                  if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 24) {
                    onSelectOvertimeHours(parsed);
                  }
                }}
                className="flex items-center gap-2 pt-1"
              >
                <input
                  type="number"
                  min={0}
                  max={24}
                  step="0.5"
                  inputMode="decimal"
                  value={customHours}
                  onChange={(e) => setCustomHours(e.target.value)}
                  placeholder="Nhập giờ khác (VD: 2.5)"
                  aria-label="Nhập số giờ tăng ca khác"
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-white border border-slate-200 font-mono-num text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
                <button
                  type="submit"
                  disabled={customHours.trim() === ''}
                  className="min-h-[44px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  Lưu giờ
                </button>
              </form>

              <button
                type="button"
                onClick={onOpenManualEntry}
                className="w-full min-h-[42px] px-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold"
              >
                Mở bảng chấm công ngày {displayDate}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
