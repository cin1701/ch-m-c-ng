import { useMemo } from 'react';
import {
  Banknote,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Moon,
  Sun,
} from 'lucide-react';
import { DayRecord, GeneralConfig, LEAVE_CODES, ShiftType } from '../types/attendance';
import {
  calculateMonthTotals,
  getMonthDays,
  MonthDayMeta,
} from '../utils/payroll';
import { EntryFocusField } from './DayEntrySheet';

interface AttendanceGridProps {
  year: number;
  month: number;
  todayIso: string;
  highlightedDate: string | null;
  attendance: Record<string, DayRecord>;
  general: GeneralConfig;
  onChangeMonth: (delta: number) => void;
  onJumpToday: () => void;
  onOpenHolidayModal: () => void;
  onExportCsv: () => void;
  onSelectCell: (dayMeta: MonthDayMeta, field: EntryFocusField) => void;
}

export function AttendanceGrid({
  year,
  month,
  todayIso,
  highlightedDate,
  attendance,
  general,
  onChangeMonth,
  onJumpToday,
  onOpenHolidayModal,
  onExportCsv,
  onSelectCell,
}: AttendanceGridProps) {
  const days = useMemo(() => getMonthDays(year, month), [year, month]);
  const summary = useMemo(
    () => calculateMonthTotals(year, month, attendance),
    [year, month, attendance]
  );

  const renderShiftCell = (
    text: string | null,
    shift: ShiftType,
    emptyText = '—',
    extraTone?: 'paid' | 'unpaid'
  ) => {
    if (!text) {
      return <span className="text-slate-300 text-xs">{emptyText}</span>;
    }
    if (extraTone === 'paid') {
      return (
        <span className="inline-flex items-center justify-center gap-0.5 px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[11px] sm:text-xs font-bold font-mono-num whitespace-nowrap">
          {text}
        </span>
      );
    }
    if (extraTone === 'unpaid') {
      return (
        <span className="inline-flex items-center justify-center gap-0.5 px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200/80 text-[11px] sm:text-xs font-bold font-mono-num whitespace-nowrap">
          {text}
        </span>
      );
    }
    if (shift === 'night') {
      return (
        <span className="inline-flex items-center justify-center gap-0.5 sm:gap-1 px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-lg bg-indigo-900 text-indigo-50 border border-indigo-700 text-[11px] sm:text-xs font-semibold font-mono-num shadow-xs whitespace-nowrap">
          <Moon className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0 text-amber-300" />
          <span>{text}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center justify-center gap-0.5 sm:gap-1 px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-lg bg-amber-50/90 text-amber-900 border border-amber-200/80 text-[11px] sm:text-xs font-semibold font-mono-num whitespace-nowrap">
        <Sun className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0 text-amber-500" />
        <span>{text}</span>
      </span>
    );
  };

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Month Controls Toolbar */}
      <div className="ios-glass rounded-2xl p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex items-center justify-between sm:justify-start gap-2">
          <button
            type="button"
            onClick={() => onChangeMonth(-1)}
            aria-label="Tháng trước"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white/80 border border-slate-200/80 flex items-center justify-center hover:bg-white text-slate-700 transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="px-2 text-center">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 font-mono-num">
              Tháng {String(month).padStart(2, '0')}/{year}
            </h2>
            <p className="text-xs text-slate-500 tabular-nums">
              Công chuẩn: {summary.standardWorkingDaysInMonth} ngày
            </p>
          </div>
          <button
            type="button"
            onClick={() => onChangeMonth(1)}
            aria-label="Tháng sau"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white/80 border border-slate-200/80 flex items-center justify-center hover:bg-white text-slate-700 transition-colors"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-3 sm:flex items-center gap-2">
          <button
            type="button"
            onClick={onJumpToday}
            className="min-h-[44px] px-2.5 sm:px-3.5 rounded-xl bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-800 border border-emerald-200/80 text-xs font-semibold whitespace-nowrap transition-colors"
          >
            Hôm nay
          </button>
          <button
            type="button"
            onClick={onOpenHolidayModal}
            className="min-h-[44px] px-2.5 sm:px-3.5 rounded-xl bg-rose-50/90 hover:bg-rose-100 text-rose-700 border border-rose-200/80 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <CalendarDays className="w-4 h-4 shrink-0" />
            <span>Ngày lễ</span>
          </button>
          <button
            type="button"
            onClick={onExportCsv}
            className="min-h-[44px] px-2.5 sm:px-3.5 rounded-xl bg-white/90 hover:bg-white text-slate-800 border border-slate-200/80 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Xuất CSV</span>
          </button>
        </div>
      </div>

      {/* Legend strip (clean unboxed text) */}
      <div className="px-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] sm:text-xs text-slate-600">
        <span className="inline-flex items-center gap-1">
          <Sun className="w-3.5 h-3.5 text-amber-500" /> Ca ngày
        </span>
        <span className="inline-flex items-center gap-1">
          <Moon className="w-3.5 h-3.5 text-indigo-800" /> Ca đêm
        </span>
        <span className="text-emerald-700 font-medium">· Hôm nay</span>
        <span className="text-rose-600 font-medium">· Lễ / Bù</span>
        <span className="text-sky-700 font-medium">· Lương ngày {general.paydayDay}</span>
      </div>

      {/* 6-Column Vertical Attendance Grid */}
      <div className="ios-glass rounded-3xl overflow-hidden">
        <div className="w-full">
          <table className="w-full table-fixed border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200/80 bg-white/60 text-[11px] sm:text-xs font-semibold text-slate-600">
                <th className="py-3 pl-2.5 sm:pl-4 pr-1 w-[94px] sm:w-[165px]">Ngày</th>
                <th className="py-3 px-0.5 sm:px-2 w-[32px] sm:w-[54px] text-center">Thứ</th>
                <th className="py-3 px-0.5 sm:px-2 text-center">
                  <span className="sm:hidden">Công</span>
                  <span className="hidden sm:inline">Ngày công</span>
                </th>
                <th className="py-3 px-0.5 sm:px-2 text-center">
                  <span className="sm:hidden">T.Ca</span>
                  <span className="hidden sm:inline">Tăng ca</span>
                </th>
                <th className="py-3 px-0.5 sm:px-2 text-center">
                  <span className="sm:hidden">CN</span>
                  <span className="hidden sm:inline">Chủ nhật</span>
                </th>
                <th className="py-3 pl-0.5 pr-2 sm:px-2 sm:pr-4 text-center">
                  <span className="sm:hidden">Lễ</span>
                  <span className="hidden sm:inline">Làm lễ</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60">
              {days.map((d) => {
                const rec = attendance[d.date];
                const isToday = d.date === todayIso;
                const isPayday = d.dayOfMonth === general.paydayDay;
                const isHoliday = Boolean(d.holiday);
                const isSunday = d.dayOfWeek === 0;
                const isHighlighted = highlightedDate === d.date;

                const rowBg = isToday
                  ? 'bg-emerald-50/90'
                  : isHighlighted
                    ? 'bg-sky-50/90'
                    : isHoliday
                      ? 'bg-rose-50/65'
                      : isSunday
                        ? 'bg-slate-100/65'
                        : 'hover:bg-white/60';

                const baseShift: ShiftType = rec?.shift ?? 'day';
                const leaveInfo = rec?.leaveCode ? LEAVE_CODES[rec.leaveCode] : undefined;

                // Format Work cell text
                let workText: string | null = null;
                let workTone: 'paid' | 'unpaid' | undefined = undefined;
                if (rec?.workDays && rec?.leaveCode) {
                  workText = `${rec.workDays}+${rec.leaveCode}`;
                  workTone = leaveInfo?.paid ? 'paid' : 'unpaid';
                } else if (rec?.workDays) {
                  workText = `${rec.workDays}`;
                } else if (rec?.leaveCode) {
                  workText = rec.leaveCode;
                  workTone = leaveInfo?.paid ? 'paid' : 'unpaid';
                }

                const otText = rec?.otHours ? `${rec.otHours}h` : null;
                const sunText = rec?.sundayHours ? `${rec.sundayHours}h` : null;
                const holText = rec?.holidayHours ? `${rec.holidayHours}h` : null;

                return (
                  <tr
                    key={d.date}
                    id={`day-row-${d.date}`}
                    className={`${rowBg} transition-colors`}
                  >
                    {/* Col 1: Ngày (+ Âm lịch + Lễ / Nhận lương / Hôm nay) */}
                    <td className="py-1 pl-2.5 sm:pl-4 pr-1 align-middle">
                      <button
                        type="button"
                        onClick={() => onSelectCell(d, 'work')}
                        aria-label={`Chấm công ngày ${d.dayOfMonth} tháng ${month}`}
                        className="w-full min-h-[44px] text-left flex flex-col justify-center"
                      >
                        <div className="flex items-baseline gap-1">
                          <span
                            className={`font-mono-num text-xs sm:text-sm font-bold ${
                              isHoliday
                                ? 'text-rose-600'
                                : isToday
                                  ? 'text-emerald-700'
                                  : isSunday
                                    ? 'text-rose-500'
                                    : 'text-slate-900'
                            }`}
                          >
                            {String(d.dayOfMonth).padStart(2, '0')}/{String(month).padStart(2, '0')}
                          </span>
                          <span className="font-mono-num text-[10px] sm:text-[11px] text-slate-400">
                            {d.lunar.day}/{d.lunar.month}
                            {d.lunar.leap ? 'n' : ''}
                          </span>
                        </div>
                        {(isToday || isPayday || d.holiday || rec?.note) && (
                          <div className="text-[10px] sm:text-[11px] leading-tight mt-0.5 truncate max-w-[88px] sm:max-w-[150px]">
                            {isToday && (
                              <span className="font-semibold text-emerald-700 mr-1">Hôm nay</span>
                            )}
                            {isPayday && (
                              <span className="font-semibold text-sky-700 inline-flex items-center gap-0.5 mr-1">
                                <Banknote className="w-3 h-3 inline shrink-0" /> Lương
                              </span>
                            )}
                            {d.holiday && (
                              <span className="font-semibold text-rose-600">{d.holiday.name}</span>
                            )}
                            {!d.holiday && rec?.note && (
                              <span className="text-slate-500">{rec.note}</span>
                            )}
                          </div>
                        )}
                      </button>
                    </td>

                    {/* Col 2: Thứ */}
                    <td className="py-1 px-0.5 sm:px-2 text-center align-middle">
                      <span
                        className={`text-[11px] sm:text-xs font-semibold ${
                          isHoliday || isSunday
                            ? 'text-rose-600'
                            : isToday
                              ? 'text-emerald-700'
                              : 'text-slate-600'
                        }`}
                      >
                        {d.weekdayShort}
                      </span>
                    </td>

                    {/* Col 3: Ngày công */}
                    <td className="py-1 px-0.5 sm:px-1.5 text-center align-middle">
                      <button
                        type="button"
                        onClick={() => onSelectCell(d, 'work')}
                        aria-label={`Ngày công ${d.dayOfMonth}/${month}`}
                        className="w-full min-h-[44px] flex items-center justify-center rounded-xl hover:bg-white/80 transition-colors"
                      >
                        {renderShiftCell(workText, baseShift, '—', workTone)}
                      </button>
                    </td>

                    {/* Col 4: Tăng ca */}
                    <td className="py-1 px-0.5 sm:px-1.5 text-center align-middle">
                      <button
                        type="button"
                        onClick={() => onSelectCell(d, 'ot')}
                        aria-label={`Tăng ca ${d.dayOfMonth}/${month}`}
                        className="w-full min-h-[44px] flex items-center justify-center rounded-xl hover:bg-white/80 transition-colors"
                      >
                        {renderShiftCell(otText, rec?.otShift ?? baseShift)}
                      </button>
                    </td>

                    {/* Col 5: Chủ nhật */}
                    <td className="py-1 px-0.5 sm:px-1.5 text-center align-middle">
                      <button
                        type="button"
                        onClick={() => onSelectCell(d, 'sunday')}
                        aria-label={`Chủ nhật ${d.dayOfMonth}/${month}`}
                        className="w-full min-h-[44px] flex items-center justify-center rounded-xl hover:bg-white/80 transition-colors"
                      >
                        {renderShiftCell(sunText, rec?.sundayShift ?? baseShift)}
                      </button>
                    </td>

                    {/* Col 6: Làm lễ */}
                    <td className="py-1 pl-0.5 pr-2 sm:px-1.5 sm:pr-4 text-center align-middle">
                      <button
                        type="button"
                        onClick={() => onSelectCell(d, 'holiday')}
                        aria-label={`Làm lễ ${d.dayOfMonth}/${month}`}
                        className="w-full min-h-[44px] flex items-center justify-center rounded-xl hover:bg-white/80 transition-colors"
                      >
                        {renderShiftCell(holText, rec?.holidayShift ?? baseShift)}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>

            {/* Real-time Totals Row */}
            <tfoot>
              <tr
                data-testid="attendance-totals-row"
                className="border-t-2 border-slate-300/80 bg-white/90 font-semibold text-slate-900"
              >
                <td className="py-3 pl-2.5 sm:pl-4 pr-1 text-xs sm:text-sm font-bold" colSpan={2}>
                  Tổng T{String(month).padStart(2, '0')}
                </td>
                <td className="py-3 px-0.5 sm:px-2 text-center font-mono-num text-[11px] sm:text-sm">
                  <div>{summary.totalWorkDays}c</div>
                  {summary.paidLeaveDays > 0 && (
                    <div className="text-[10px] font-medium text-emerald-700">
                      +{summary.paidLeaveDays}P
                    </div>
                  )}
                </td>
                <td className="py-3 px-0.5 sm:px-2 text-center font-mono-num text-[11px] sm:text-sm">
                  <div>{summary.totalOtHours}h</div>
                  {(summary.otDayHours > 0 || summary.otNightHours > 0) && (
                    <div className="text-[10px] font-medium text-slate-500">
                      {summary.otDayHours}N/{summary.otNightHours}Đ
                    </div>
                  )}
                </td>
                <td className="py-3 px-0.5 sm:px-2 text-center font-mono-num text-[11px] sm:text-sm">
                  <div>{summary.totalSundayHours}h</div>
                  {(summary.sundayDayHours > 0 || summary.sundayNightHours > 0) && (
                    <div className="text-[10px] font-medium text-slate-500">
                      {summary.sundayDayHours}N/{summary.sundayNightHours}Đ
                    </div>
                  )}
                </td>
                <td className="py-3 pl-0.5 pr-2 sm:px-2 sm:pr-4 text-center font-mono-num text-[11px] sm:text-sm">
                  <div>{summary.totalHolidayHours}h</div>
                  {(summary.holidayDayHours > 0 || summary.holidayNightHours > 0) && (
                    <div className="text-[10px] font-medium text-slate-500">
                      {summary.holidayDayHours}N/{summary.holidayNightHours}Đ
                    </div>
                  )}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
