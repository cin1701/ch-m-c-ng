import { useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, X, ArrowUpRight } from 'lucide-react';
import { getHolidaysForYear, HolidayInfo } from '../utils/lunarCalendar';

interface HolidayModalProps {
  open: boolean;
  initialYear: number;
  onClose: () => void;
  onSelectHoliday: (holiday: HolidayInfo) => void;
}

export function HolidayModal({
  open,
  initialYear,
  onClose,
  onSelectHoliday,
}: HolidayModalProps) {
  const [year, setYear] = useState(initialYear);

  if (!open) return null;

  const holidays = getHolidaysForYear(year);

  const formatSolarShort = (iso: string) => {
    const [, m, d] = iso.split('-');
    return `${d}/${m}`;
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-900/40 backdrop-blur-sm p-0 md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="holiday-modal-title"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full md:max-w-xl ios-glass rounded-t-3xl md:rounded-3xl max-h-[88dvh] flex flex-col overflow-hidden animate-sheet-up bg-white/92">
        <div className="md:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-300" />
        </div>

        <div className="px-5 pt-3 md:pt-5 pb-3 border-b border-slate-200/70 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CalendarDays className="w-5 h-5 text-rose-600" />
            <div>
              <h2 id="holiday-modal-title" className="text-lg font-bold text-slate-900">
                Ngày lễ Việt Nam &amp; Nghỉ bù
              </h2>
              <p className="text-xs text-slate-500">
                Bấm vào ngày lễ để nhảy tới tháng tương ứng
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng tra cứu ngày lễ"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Year Switcher */}
        <div className="px-5 py-3 border-b border-slate-200/60 flex items-center justify-between bg-slate-50/70">
          <button
            type="button"
            onClick={() => setYear((y) => y - 1)}
            aria-label="Năm trước"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-50 text-slate-700"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <span className="text-base font-bold text-slate-900 font-mono-num">Năm {year}</span>
          <button
            type="button"
            onClick={() => setYear((y) => y + 1)}
            aria-label="Năm sau"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-50 text-slate-700"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto flex-1 divide-y divide-slate-200/70 pb-safe">
          {holidays.map((h) => (
            <button
              key={h.date}
              type="button"
              onClick={() => onSelectHoliday(h)}
              className="w-full min-h-[56px] py-3 px-3 flex items-center justify-between gap-3 text-left hover:bg-rose-50/60 rounded-xl transition-colors group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="font-mono-num text-sm font-bold text-rose-600 w-12 shrink-0">
                  {formatSolarShort(h.date)}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">{h.name}</p>
                  <p className="text-xs text-slate-500">
                    {h.lunarLabel}
                    {h.isCompensatory ? ' · Nghỉ bù Chủ nhật' : ''}
                    {h.isLunar ? ' · Lịch Âm' : ' · Lịch Dương'}
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-rose-600 shrink-0" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
