import { useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Moon,
  Sun,
} from 'lucide-react';
import { AppState } from '../types/attendance';
import {
  calculateAnnualLeaveUsed,
  calculatePayslip,
  formatVnd,
} from '../utils/payroll';

interface StatsViewProps {
  year: number;
  month: number;
  state: AppState;
  onChangeMonth: (delta: number) => void;
}

export function StatsView({ year, month, state, onChangeMonth }: StatsViewProps) {
  const payslip = useMemo(() => calculatePayslip(year, month, state), [year, month, state]);
  const summary = payslip.summary;

  const annualLeaveUsed = useMemo(
    () => calculateAnnualLeaveUsed(year, state.attendance),
    [year, state.attendance]
  );
  const annualQuota = Math.max(1, state.general.annualLeaveQuota || 12);
  const annualRemaining = Math.max(0, Math.round((annualQuota - annualLeaveUsed) * 100) / 100);
  const leaveProgressPct = Math.min(100, Math.round((annualLeaveUsed / annualQuota) * 100));

  const overviewCards = [
    {
      title: 'Ngày công làm việc',
      total: `${summary.totalWorkDays} công`,
      dayLabel: `${summary.dayWorkDays} công`,
      nightLabel: `${summary.nightWorkDays} công`,
      extra:
        summary.paidLeaveDays > 0 ? `+${summary.paidLeaveDays} ngày phép hưởng lương` : 'Chưa tính phép',
    },
    {
      title: 'Tăng ca ngày thường',
      total: `${summary.totalOtHours} giờ`,
      dayLabel: `${summary.otDayHours} giờ (150%)`,
      nightLabel: `${summary.otNightHours} giờ (210%)`,
      extra: 'Đồng bộ từ cột Tăng ca',
    },
    {
      title: 'Làm Chủ nhật',
      total: `${summary.totalSundayHours} giờ`,
      dayLabel: `${summary.sundayDayHours} giờ (200%)`,
      nightLabel: `${summary.sundayNightHours} giờ (270%)`,
      extra: 'Đồng bộ từ cột Chủ nhật',
    },
    {
      title: 'Làm Ngày lễ',
      total: `${summary.totalHolidayHours} giờ`,
      dayLabel: `${summary.holidayDayHours} giờ (300%)`,
      nightLabel: `${summary.holidayNightHours} giờ (400%)`,
      extra: 'Đồng bộ từ cột Làm lễ',
    },
  ];

  const diligence = payslip.diligenceStatus;

  return (
    <div className="space-y-4">
      {/* Month Bar */}
      <div className="ios-glass rounded-2xl p-3 sm:p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onChangeMonth(-1)}
            aria-label="Thống kê tháng trước"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white/80 border border-slate-200/80 flex items-center justify-center hover:bg-white text-slate-700"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="px-2">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 font-mono-num">
              Thống kê tháng {String(month).padStart(2, '0')}/{year}
            </h2>
            <p className="text-xs text-slate-500">Số liệu khớp 100% với Bảng công &amp; Phiếu lương</p>
          </div>
          <button
            type="button"
            onClick={() => onChangeMonth(1)}
            aria-label="Thống kê tháng sau"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white/80 border border-slate-200/80 flex items-center justify-center hover:bg-white text-slate-700"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* 4 Overview Cards (Day vs Night) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {overviewCards.map((card) => (
          <div key={card.title} className="ios-glass rounded-3xl p-4 sm:p-5 flex flex-col justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500">{card.title}</p>
              <p className="text-2xl font-bold text-slate-900 font-mono-num mt-1">{card.total}</p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-200/70 space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-slate-700">
                <span className="inline-flex items-center gap-1.5">
                  <Sun className="w-3.5 h-3.5 text-amber-500" /> Ca ngày
                </span>
                <span className="font-mono-num font-semibold">{card.dayLabel}</span>
              </div>
              <div className="flex items-center justify-between text-slate-700">
                <span className="inline-flex items-center gap-1.5">
                  <Moon className="w-3.5 h-3.5 text-indigo-800" /> Ca đêm
                </span>
                <span className="font-mono-num font-semibold">{card.nightLabel}</span>
              </div>
              <p className="text-[11px] text-slate-500 pt-1">{card.extra}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Leave Tracker & Attendance Warnings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Annual Leave Card */}
        <div className="ios-glass rounded-3xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">Theo dõi Phép năm {year}</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Hạn mức: {annualQuota} ngày/năm · Đã dùng: {annualLeaveUsed} ngày
              </p>
            </div>
            <div className="text-right">
              <span className="text-xs text-slate-500 block">Còn lại</span>
              <span
                data-testid="stats-annual-leave-remaining"
                className="text-xl font-bold text-emerald-700 font-mono-num"
              >
                {annualRemaining} ngày
              </span>
            </div>
          </div>

          <div className="w-full h-2.5 rounded-full bg-slate-200/80 overflow-hidden">
            <div
              className="h-full bg-emerald-600 rounded-full transition-all duration-300"
              style={{ width: `${leaveProgressPct}%` }}
            />
          </div>

          <div className="grid grid-cols-5 gap-2 pt-2 border-t border-slate-200/70 text-center">
            {[
              { code: 'PN', val: summary.pnDays, note: 'Phép năm' },
              { code: 'PL', val: summary.plDays, note: 'Phép lễ' },
              { code: 'VR', val: summary.vrDays, note: 'Việc riêng' },
              { code: 'PB', val: summary.pbDays, note: 'Phép bệnh' },
              { code: 'KP', val: summary.kpDays, note: 'Không phép' },
            ].map((item) => (
              <div key={item.code}>
                <p className="text-xs font-bold text-slate-800">{item.code}</p>
                <p className="text-base font-bold font-mono-num text-slate-900 mt-0.5">{item.val}</p>
                <p className="text-[10px] text-slate-500 truncate">{item.note}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Diligence & BHYT Warning Card */}
        <div className="ios-glass rounded-3xl p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">Trạng thái Chuyên cần &amp; Bảo hiểm</h3>
            <div className="mt-3 divide-y divide-slate-200/70">
              {diligence.mode === 'lost' ? (
                <div className="py-3 flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  <div className="text-xs text-rose-900 space-y-1">
                    <p className="font-bold">
                      Mất phụ cấp chuyên cần ({formatVnd(diligence.baseAmount)})
                    </p>
                    <p>{diligence.reason}</p>
                    {summary.diligenceDisqualifiedDates.length > 0 && (
                      <p>
                        Ngày nghỉ:{' '}
                        <span className="font-mono-num font-semibold">
                          {summary.diligenceDisqualifiedDates.map((d) => d.slice(8)).join(', ')}
                        </span>
                      </p>
                    )}
                  </div>
                </div>
              ) : diligence.mode === 'partial' ? (
                <div className="py-3 flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="text-xs text-amber-950 space-y-1">
                    <p className="font-bold">
                      Chuyên cần còn {formatVnd(diligence.finalAmount)} (trừ {formatVnd(diligence.deductedAmount)})
                    </p>
                    <p>{diligence.reason}</p>
                  </div>
                </div>
              ) : diligence.mode === 'full' ? (
                <div className="py-3 flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="text-xs text-slate-700">
                    <p className="font-bold text-emerald-800">Đạt đủ điều kiện Chuyên cần</p>
                    <p className="mt-0.5">
                      {diligence.reason} · Cộng đủ {formatVnd(diligence.finalAmount)} vào phiếu lương.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="py-3 text-xs text-slate-600">
                  Chưa có dữ liệu chấm công trong tháng {month}/{year}. Hãy chấm công để xem trạng thái chuyên cần.
                </div>
              )}

              {payslip.bhytArrearsTriggered && (
                <div className="py-3 flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="text-xs text-amber-900">
                    <p className="font-bold">Kích hoạt truy thu BHYT {state.salary.bhytArrearsRate}%</p>
                    <p className="mt-0.5">
                      Tổng ngày nghỉ không lương là {summary.unpaidLeaveDays} ngày (≥{' '}
                      {state.salary.bhytUnpaidThresholdDays} ngày).
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
          <p className="pt-3 border-t border-slate-200/70 text-[11px] text-slate-500">
            Nghỉ PN (Phép năm) và PL (Phép lễ) vẫn được hưởng đủ phụ cấp chuyên cần.
          </p>
        </div>
      </div>

      {/* Income - Deductions - Net Pay Summary */}
      <div className="ios-glass rounded-3xl p-5 sm:p-6 space-y-4">
        <h3 className="text-base font-bold text-slate-900">Tóm tắt Thu nhập · Khấu trừ · Thực lãnh</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          <div>
            <p className="text-xs text-slate-500">Mức lương &amp; Phụ cấp</p>
            <p className="text-lg font-bold text-slate-900 font-mono-num mt-0.5">
              {formatVnd(payslip.totals.salaryGroup)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Tăng ca &amp; Phụ cấp đêm</p>
            <p className="text-lg font-bold text-sky-700 font-mono-num mt-0.5">
              {formatVnd(payslip.totals.overtimeGroup)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Khoản khác</p>
            <p className="text-lg font-bold text-slate-900 font-mono-num mt-0.5">
              {formatVnd(payslip.totals.otherGroup)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Tổng khấu trừ</p>
            <p className="text-lg font-bold text-rose-600 font-mono-num mt-0.5">
              {payslip.totals.totalDeductions > 0 ? '-' : ''}
              {formatVnd(payslip.totals.totalDeductions)}
            </p>
          </div>
          <div className="pt-3 sm:pt-0 border-t sm:border-t-0 border-slate-200/70">
            <p className="text-xs font-semibold text-emerald-700">Thực lãnh</p>
            <p
              data-testid="stats-net-pay"
              className="text-xl font-bold text-emerald-700 font-mono-num mt-0.5"
            >
              {formatVnd(payslip.totals.netPay)}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
