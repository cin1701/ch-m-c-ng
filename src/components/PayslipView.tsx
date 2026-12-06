import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Edit3,
  Printer,
  RotateCcw,
  X,
} from 'lucide-react';
import { AppState, PayslipItemOverride } from '../types/attendance';
import {
  calculatePayslip,
  formatVnd,
  PayslipLineItem,
} from '../utils/payroll';

import { PayslipPrintModal } from './PayslipPrintModal';

interface PayslipViewProps {
  year: number;
  month: number;
  state: AppState;
  onChangeMonth: (delta: number) => void;
  onUpdateOverride: (
    monthKey: string,
    itemId: string,
    override: PayslipItemOverride | null
  ) => void;
  onNotify?: (type: 'success' | 'info' | 'error', text: string) => void;
}

export function PayslipView({
  year,
  month,
  state,
  onChangeMonth,
  onUpdateOverride,
  onNotify,
}: PayslipViewProps) {
  const payslip = useMemo(() => calculatePayslip(year, month, state), [year, month, state]);

  const [showPrintPreview, setShowPrintPreview] = useState(false);
  const [editingItem, setEditingItem] = useState<PayslipLineItem | null>(null);
  const [extraHoursInput, setExtraHoursInput] = useState('');
  const [overrideAmountInput, setOverrideAmountInput] = useState('');
  const [noteInput, setNoteInput] = useState('');

  const handlePrintAction = (mode: 'print' | 'pdf') => {
    const prevTitle = document.title;
    const monthLabel = `${String(month).padStart(2, '0')}_${year}`;
    document.title = `Phieu_luong_${monthLabel}`;
    if (mode === 'pdf') {
      onNotify?.('info', 'Chọn "Lưu dưới dạng PDF" (Save as PDF) trong hộp thoại in để lưu file.');
    }
    const restoreTitle = () => {
      document.title = prevTitle;
    };
    window.addEventListener('afterprint', restoreTitle, { once: true });
    window.setTimeout(() => {
      window.print();
      window.setTimeout(restoreTitle, 1000);
    }, 50);
  };

  const openEditor = (item: PayslipLineItem) => {
    const existing = state.payslipOverrides[payslip.monthKey]?.[item.id];
    setEditingItem(item);
    setExtraHoursInput(existing?.extraHours !== undefined ? String(existing.extraHours) : '');
    setOverrideAmountInput(
      existing?.overrideAmount !== undefined ? String(existing.overrideAmount) : ''
    );
    setNoteInput(existing?.note ?? '');
  };

  const handleSaveOverride = () => {
    if (!editingItem) return;
    const eh = extraHoursInput.trim() === '' ? undefined : Number(extraHoursInput.replace(',', '.'));
    const oa =
      overrideAmountInput.trim() === ''
        ? undefined
        : Number(overrideAmountInput.replace(/[^\d-]/g, ''));
    const n = noteInput.trim() || undefined;

    if (
      (eh === undefined || !Number.isFinite(eh) || eh === 0) &&
      (oa === undefined || !Number.isFinite(oa)) &&
      !n
    ) {
      onUpdateOverride(payslip.monthKey, editingItem.id, null);
    } else {
      onUpdateOverride(payslip.monthKey, editingItem.id, {
        ...(eh !== undefined && Number.isFinite(eh) && eh !== 0 ? { extraHours: eh } : {}),
        ...(oa !== undefined && Number.isFinite(oa) ? { overrideAmount: oa } : {}),
        ...(n ? { note: n } : {}),
      });
    }
    setEditingItem(null);
  };

  const renderGroupSection = (
    title: string,
    groupTotal: number,
    items: PayslipLineItem[],
    isDeduction = false
  ) => (
    <section className="ios-glass print-surface rounded-3xl overflow-hidden">
      <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200/70 bg-white/50 flex items-center justify-between gap-3">
        <h3 className="text-sm sm:text-base font-bold text-slate-900">{title}</h3>
        <span
          className={`font-mono-num text-sm sm:text-base font-bold ${
            isDeduction ? 'text-rose-600' : 'text-slate-900'
          }`}
        >
          {isDeduction && groupTotal > 0 ? '-' : ''}
          {formatVnd(groupTotal)}
        </span>
      </div>
      <div className="divide-y divide-slate-200/60">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => openEditor(item)}
            className="w-full min-h-[54px] px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-white/70 transition-colors group"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-medium text-slate-900">{item.label}</span>
                {item.ratePercent !== undefined && (
                  <span className="text-xs font-mono-num font-semibold text-sky-700">
                    {item.ratePercent}%
                  </span>
                )}
                {item.isOverridden && (
                  <span className="text-[11px] font-semibold text-amber-700">· Đã chỉnh</span>
                )}
              </div>
              <div className="mt-0.5 text-xs text-slate-500 flex items-center gap-2 flex-wrap">
                {item.effectiveHours !== undefined && (
                  <span className="font-mono-num">
                    {item.effectiveHours} {item.unitLabel}
                    {item.extraHours
                      ? ` (${item.baseHours} + ${item.extraHours > 0 ? '+' : ''}${item.extraHours})`
                      : ''}
                  </span>
                )}
                {item.sublabel && <span>{item.sublabel}</span>}
                {item.note && <span className="text-slate-600 italic">· {item.note}</span>}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`font-mono-num text-sm font-semibold ${
                  item.amount === 0
                    ? 'text-slate-400'
                    : isDeduction
                      ? 'text-rose-600'
                      : 'text-slate-900'
                }`}
              >
                {isDeduction && item.amount > 0 ? '-' : ''}
                {formatVnd(item.amount)}
              </span>
              <Edit3 className="no-print w-3.5 h-3.5 text-slate-300 group-hover:text-slate-600 transition-colors" />
            </div>
          </button>
        ))}
      </div>
    </section>
  );

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <div className="no-print ios-glass rounded-2xl p-3 sm:p-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <button
            type="button"
            onClick={() => onChangeMonth(-1)}
            aria-label="Phiếu lương tháng trước"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white/80 border border-slate-200/80 flex items-center justify-center hover:bg-white text-slate-700 shrink-0"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="px-1.5 sm:px-2 min-w-0">
            <h2 className="text-sm sm:text-lg font-bold text-slate-900 font-mono-num truncate">
              Phiếu lương {String(month).padStart(2, '0')}/{year}
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-500 truncate">
              Chạm từng dòng để chỉnh giờ / tiền
            </p>
          </div>
          <button
            type="button"
            onClick={() => onChangeMonth(1)}
            aria-label="Phiếu lương tháng sau"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white/80 border border-slate-200/80 flex items-center justify-center hover:bg-white text-slate-700 shrink-0"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowPrintPreview(true)}
          aria-label="In phiếu lương"
          className="min-h-[44px] px-3 sm:px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Printer className="w-4 h-4" />
          <span className="hidden sm:inline">In phiếu lương</span>
          <span className="sm:hidden">In</span>
        </button>
      </div>

      {/* Print Only Document Title (when printing directly without modal) */}
      <div className={showPrintPreview ? 'hidden' : 'hidden print-only border-b border-slate-300 pb-3 mb-4'}>
        <h1 className="text-xl font-bold text-slate-900">
          PHIẾU LƯƠNG THÁNG {String(month).padStart(2, '0')}/{year}
        </h1>
      </div>

      <div className={showPrintPreview ? 'no-print space-y-4' : 'space-y-4'}>
      {/* Hero Net Pay Card */}
      <div className="ios-glass print-surface rounded-3xl p-4 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs sm:text-sm font-medium text-slate-600">
              Thực lãnh tháng {String(month).padStart(2, '0')}/{year}
            </p>
            <p
              data-testid="payslip-net-pay"
              className="text-3xl sm:text-4xl font-bold text-slate-900 font-mono-num tracking-tight mt-1"
            >
              {formatVnd(payslip.totals.netPay)}
            </p>
            {state.salary.skillSalary > 0 && (
              <p className="text-[11px] sm:text-xs text-slate-600 font-mono-num mt-1.5">
                CB: {formatVnd(state.salary.baseSalary)} + Tay nghề: {formatVnd(state.salary.skillSalary)}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-3 md:pt-0 border-t md:border-t-0 border-slate-200/70">
            <div>
              <p className="text-xs text-slate-500">Tổng thu nhập</p>
              <p
                data-testid="payslip-gross-income"
                className="text-sm sm:text-base font-bold text-emerald-700 font-mono-num mt-0.5"
              >
                {formatVnd(payslip.totals.grossIncome)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Tổng khấu trừ</p>
              <p
                data-testid="payslip-total-deductions"
                className="text-sm sm:text-base font-bold text-rose-600 font-mono-num mt-0.5"
              >
                {payslip.totals.totalDeductions > 0 ? '-' : ''}
                {formatVnd(payslip.totals.totalDeductions)}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <p className="text-xs text-slate-500">
                Đơn giá công / giờ
                {state.salary.skillSalary > 0 ? ' (CB + Tay nghề)' : ''}
              </p>
              <p className="text-xs sm:text-sm font-semibold text-slate-800 font-mono-num mt-0.5">
                {formatVnd(Math.round(payslip.dailyRate))} · {formatVnd(Math.round(payslip.hourlyRate))}/h
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 4 Structured Groups */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-4">
          {renderGroupSection('1. Mức lương & Phụ cấp', payslip.totals.salaryGroup, payslip.groups.salary)}
          {renderGroupSection('3. Khoản khác', payslip.totals.otherGroup, payslip.groups.other)}
        </div>
        <div className="space-y-4">
          {renderGroupSection(
            '2. Tăng ca (8 mức %)',
            payslip.totals.overtimeGroup,
            payslip.groups.overtime
          )}
          {renderGroupSection(
            '4. Khấu trừ',
            payslip.totals.totalDeductions,
            payslip.groups.deductions,
            true
          )}
        </div>
      </div>
      </div>

      {/* Detailed Print Preview Modal */}
      <PayslipPrintModal
        open={showPrintPreview}
        year={year}
        month={month}
        state={state}
        payslip={payslip}
        onClose={() => setShowPrintPreview(false)}
        onPrintAction={handlePrintAction}
      />

      {/* Line Item Override Bottom Sheet / Modal */}
      {editingItem && (
        <div
          className="no-print fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-900/40 backdrop-blur-sm p-0 md:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="override-modal-title"
        >
          <div className="fixed inset-0" onClick={() => setEditingItem(null)} aria-hidden="true" />
          <div className="relative z-10 w-full md:max-w-md ios-glass rounded-t-3xl md:rounded-3xl bg-white/95 overflow-hidden animate-sheet-up">
            <div className="md:hidden pt-3 pb-1 flex justify-center">
              <div className="w-10 h-1.5 rounded-full bg-slate-300" />
            </div>

            <div className="px-5 pt-3 md:pt-5 pb-3 border-b border-slate-200/70 flex items-center justify-between">
              <div>
                <h3 id="override-modal-title" className="text-base font-bold text-slate-900">
                  {editingItem.label}
                </h3>
                <p className="text-xs text-slate-500">
                  Tự động: {formatVnd(editingItem.autoAmount)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                aria-label="Đóng chỉnh sửa dòng lương"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {editingItem.supportsHours && (
                <div>
                  <label
                    htmlFor="override-extra-hours"
                    className="block text-xs font-semibold text-slate-600 mb-1.5"
                  >
                    Nhập thêm giờ tháng này (hiện từ bảng công: {editingItem.baseHours ?? 0}h)
                  </label>
                  <input
                    id="override-extra-hours"
                    type="number"
                    step="0.5"
                    inputMode="decimal"
                    value={extraHoursInput}
                    onChange={(e) => setExtraHoursInput(e.target.value)}
                    placeholder="Ví dụ: 2 hoặc -1"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-slate-200 font-mono-num text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="override-amount"
                  className="block text-xs font-semibold text-slate-600 mb-1.5"
                >
                  Ghi đè số tiền (₫) — để trống nếu tính tự động
                </label>
                <input
                  id="override-amount"
                  type="number"
                  inputMode="numeric"
                  value={overrideAmountInput}
                  onChange={(e) => setOverrideAmountInput(e.target.value)}
                  placeholder="Nhập số tiền VNĐ..."
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-slate-200 font-mono-num text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label
                  htmlFor="override-note"
                  className="block text-xs font-semibold text-slate-600 mb-1.5"
                >
                  Ghi chú điều chỉnh
                </label>
                <input
                  id="override-note"
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Ví dụ: Bổ sung giờ máy..."
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>

            <div className="p-4 border-t border-slate-200/70 bg-white/80 flex items-center gap-3 pb-safe">
              <button
                type="button"
                onClick={() => {
                  onUpdateOverride(payslip.monthKey, editingItem.id, null);
                  setEditingItem(null);
                }}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-sm inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Mặc định</span>
              </button>
              <button
                type="button"
                onClick={handleSaveOverride}
                className="flex-1 min-h-[44px] px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm"
              >
                Áp dụng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
