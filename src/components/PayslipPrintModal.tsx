import { useEffect, useState } from 'react';
import { FileDown, Printer, X } from 'lucide-react';
import { AppState } from '../types/attendance';
import { formatVnd, PayslipLineItem, PayslipResult } from '../utils/payroll';

interface PayslipPrintModalProps {
  open: boolean;
  year: number;
  month: number;
  state: AppState;
  payslip: PayslipResult;
  onClose: () => void;
  onPrintAction: (mode: 'print' | 'pdf') => void;
}

interface GroupBlock {
  key: string;
  title: string;
  total: number;
  isDeduction?: boolean;
  items: PayslipLineItem[];
}

export function PayslipPrintModal({
  open,
  year,
  month,
  state,
  payslip,
  onClose,
  onPrintAction,
}: PayslipPrintModalProps) {
  const [hideZeroRows, setHideZeroRows] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const monthLabel = `${String(month).padStart(2, '0')}/${year}`;
  const groups: GroupBlock[] = [
    {
      key: 'salary',
      title: '1. Mức lương & Phụ cấp',
      total: payslip.totals.salaryGroup,
      items: payslip.groups.salary,
    },
    {
      key: 'overtime',
      title: '2. Tăng ca & Phụ cấp ca đêm',
      total: payslip.totals.overtimeGroup,
      items: payslip.groups.overtime,
    },
    {
      key: 'other',
      title: '3. Khoản khác',
      total: payslip.totals.otherGroup,
      items: payslip.groups.other,
    },
    {
      key: 'deductions',
      title: '4. Các khoản khấu trừ',
      total: payslip.totals.totalDeductions,
      isDeduction: true,
      items: payslip.groups.deductions,
    },
  ];

  let runningIndex = 0;

  return (
    <div
      className="print-modal-root fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-900/50 backdrop-blur-sm p-0 md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="print-preview-title"
    >
      <div
        className="no-print fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="print-modal-card relative z-10 w-full md:max-w-4xl max-h-[calc(100dvh-max(2rem,env(safe-area-inset-top,0px)+0.75rem))] md:max-h-[92dvh] flex flex-col bg-slate-50 rounded-t-3xl md:rounded-3xl shadow-2xl border border-white/80 overflow-hidden animate-sheet-up">
        {/* Mobile grab handle */}
        <div className="no-print md:hidden pt-2.5 pb-0.5 flex justify-center bg-white">
          <div className="w-10 h-1.5 rounded-full bg-slate-300" />
        </div>

        {/* Preview Toolbar */}
        <div className="no-print px-3.5 sm:px-5 py-3 bg-white border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2
              id="print-preview-title"
              className="text-sm sm:text-base font-bold text-slate-900 truncate"
            >
              Bảng kê phiếu lương · {monthLabel}
            </h2>
            <p className="text-[11px] text-slate-500 truncate">
              Kiểm tra chi tiết trước khi In hoặc Lưu PDF
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setHideZeroRows((prev) => !prev)}
              aria-pressed={hideZeroRows}
              aria-label={hideZeroRows ? 'Hiện cả dòng 0 đồng' : 'Ẩn các dòng 0 đồng'}
              className={`min-h-[40px] px-2.5 sm:px-3 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                hideZeroRows
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {hideZeroRows ? 'Hiện đủ' : 'Ẩn 0 ₫'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng xem trước phiếu lương"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Printable Sheet */}
        <div className="print-modal-scroll flex-1 overflow-y-auto p-2.5 sm:p-5">
          <div
            id="payslip-print-sheet"
            className="print-sheet-paper bg-white border border-slate-200 rounded-2xl p-3 sm:p-6 space-y-4 text-slate-900"
          >
            {/* Document Title & Net Pay Header */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3.5 border-b border-slate-300">
              <div>
                <h1 className="text-base sm:text-xl font-bold tracking-tight text-slate-900">
                  PHIẾU LƯƠNG CHI TIẾT THÁNG {monthLabel}
                </h1>
                <p className="text-xs text-slate-600 mt-1">
                  Công chuẩn tháng: <span className="font-mono-num font-semibold">{payslip.standardDays}</span> ngày
                  {' · '}
                  <span className="font-mono-num font-semibold">{state.salary.hoursPerDay}</span> giờ/công
                  {' · '}
                  Ngày nhận lương: Ngày <span className="font-mono-num font-semibold">{state.general.paydayDay}</span>
                </p>
              </div>
              <div className="sm:text-right">
                <p className="text-[11px] font-semibold text-slate-500">Thực lãnh tháng {monthLabel}</p>
                <p
                  data-testid="print-preview-net-pay"
                  className="text-xl sm:text-2xl font-bold font-mono-num text-slate-900"
                >
                  {formatVnd(payslip.totals.netPay)}
                </p>
              </div>
            </div>

            {/* Base Salary, Skill Salary, BHXH & Attendance Summary Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-px bg-slate-200 border border-slate-200 rounded-xl overflow-hidden text-xs">
              <div className="bg-white px-3 py-2">
                <span className="block text-[11px] text-slate-500">Lương cơ bản</span>
                <span className="font-mono-num font-bold text-slate-900">
                  {formatVnd(state.salary.baseSalary)}
                </span>
              </div>
              <div className="bg-white px-3 py-2">
                <span className="block text-[11px] text-slate-500">Lương tay nghề</span>
                <span className="font-mono-num font-bold text-slate-900">
                  {formatVnd(state.salary.skillSalary || 0)}
                </span>
              </div>
              <div className="bg-white px-3 py-2">
                <span className="block text-[11px] text-slate-500">Mức đóng BHXH</span>
                <span className="font-mono-num font-bold text-slate-900">
                  {formatVnd(state.salary.insuranceSalary)}
                </span>
              </div>
              <div className="bg-white px-3 py-2">
                <span className="block text-[11px] text-slate-500">Tổng lương tính công</span>
                <span className="font-mono-num font-bold text-slate-900">
                  {formatVnd(payslip.effectiveBaseSalary)}
                </span>
              </div>
              <div className="bg-white px-3 py-2">
                <span className="block text-[11px] text-slate-500">Đơn giá ngày / giờ</span>
                <span className="font-mono-num font-semibold text-slate-900">
                  {formatVnd(Math.round(payslip.dailyRate))} · {formatVnd(Math.round(payslip.hourlyRate))}/h
                </span>
              </div>
              <div className="bg-white px-3 py-2">
                <span className="block text-[11px] text-slate-500">Chấm công thực tế</span>
                <span className="font-mono-num font-semibold text-slate-900">
                  {payslip.summary.totalWorkDays} công · {payslip.summary.paidLeaveDays} phép · {payslip.summary.totalOtHours}h TC
                </span>
              </div>
            </div>

            {/* Detailed 5-Column Accounting Table (compact 3-col on <640px, full 5-col on sm+ & print) */}
            <div className="print-table-wrap overflow-x-auto border border-slate-300 rounded-xl">
              <table
                data-testid="payslip-detail-table"
                className="w-full border-collapse text-xs"
              >
                <thead>
                  <tr className="bg-slate-100 text-slate-700 border-b border-slate-300">
                    <th scope="col" className="py-2.5 px-1.5 sm:px-2 text-center font-bold w-8 sm:w-10 border-r border-slate-200">
                      STT
                    </th>
                    <th scope="col" className="py-2.5 px-2.5 sm:px-3 text-left font-bold border-r border-slate-200">
                      Khoản mục
                    </th>
                    <th scope="col" className="hidden sm:table-cell print:table-cell py-2.5 px-2.5 text-right font-bold whitespace-nowrap border-r border-slate-200">
                      Số lượng
                    </th>
                    <th scope="col" className="hidden sm:table-cell print:table-cell py-2.5 px-2.5 text-right font-bold whitespace-nowrap border-r border-slate-200">
                      Đơn giá
                    </th>
                    <th scope="col" className="py-2.5 px-2.5 sm:px-3 text-right font-bold whitespace-nowrap">
                      Thành tiền
                    </th>
                  </tr>
                </thead>

                {groups.map((group) => {
                  const visibleItems = hideZeroRows
                    ? group.items.filter((i) => i.amount !== 0 || i.isOverridden)
                    : group.items;

                  return (
                    <tbody key={group.key} className="divide-y divide-slate-200">
                      {/* Group Header */}
                      <tr className="bg-slate-50/90 border-t border-slate-300 break-inside-avoid">
                        <td
                          colSpan={2}
                          className="sm:hidden print:hidden py-2 px-2.5 font-bold text-slate-900 border-r border-slate-200"
                        >
                          {group.title}
                        </td>
                        <td
                          colSpan={4}
                          className="hidden sm:table-cell print:table-cell py-2 px-3 font-bold text-slate-900 border-r border-slate-200"
                        >
                          {group.title}
                        </td>
                        <td
                          className={`py-2 px-2.5 sm:px-3 text-right font-mono-num font-bold whitespace-nowrap ${
                            group.isDeduction ? 'text-rose-700' : 'text-slate-900'
                          }`}
                        >
                          {group.isDeduction && group.total > 0 ? '-' : ''}
                          {formatVnd(group.total)}
                        </td>
                      </tr>

                      {visibleItems.length === 0 ? (
                        <tr className="break-inside-avoid">
                          <td
                            colSpan={3}
                            className="sm:hidden print:hidden py-2 px-3 text-center text-[11px] text-slate-400 italic"
                          >
                            Không có khoản phát sinh trong nhóm này
                          </td>
                          <td
                            colSpan={5}
                            className="hidden sm:table-cell print:table-cell py-2 px-3 text-center text-[11px] text-slate-400 italic"
                          >
                            Không có khoản phát sinh trong nhóm này
                          </td>
                        </tr>
                      ) : (
                        visibleItems.map((item) => {
                          runningIndex += 1;
                          return (
                            <tr
                              key={item.id}
                              className="hover:bg-slate-50/60 break-inside-avoid"
                            >
                              <td className="py-2 px-1.5 sm:px-2 text-center font-mono-num text-slate-500 border-r border-slate-200 align-top">
                                {runningIndex}
                              </td>
                              <td className="py-2 px-2.5 sm:px-3 border-r border-slate-200 align-top">
                                <div className="font-medium text-slate-900 leading-snug">
                                  {item.label}
                                  {item.ratePercent !== undefined && (
                                    <span className="ml-1 font-mono-num text-[11px] font-semibold text-sky-700">
                                      ({item.ratePercent}%)
                                    </span>
                                  )}
                                  {item.isOverridden && (
                                    <span className="ml-1 text-[11px] font-semibold text-amber-700">
                                      · Đã chỉnh
                                    </span>
                                  )}
                                </div>
                                <div className="sm:hidden print:hidden text-[11px] font-mono-num text-slate-600 mt-0.5">
                                  {item.quantityText && item.quantityText !== '-'
                                    ? `${item.quantityText} × ${item.unitPriceText ?? '-'}`
                                    : item.unitPriceText && item.unitPriceText !== '-'
                                      ? item.unitPriceText
                                      : ''}
                                </div>
                                {(item.sublabel || item.note) && (
                                  <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                                    {item.sublabel}
                                    {item.note ? `${item.sublabel ? ' · ' : ''}${item.note}` : ''}
                                  </div>
                                )}
                              </td>
                              <td className="hidden sm:table-cell print:table-cell py-2 px-2.5 text-right font-mono-num text-slate-700 whitespace-nowrap border-r border-slate-200 align-top">
                                {item.quantityText ?? '-'}
                              </td>
                              <td className="hidden sm:table-cell print:table-cell py-2 px-2.5 text-right font-mono-num text-slate-700 whitespace-nowrap border-r border-slate-200 align-top">
                                {item.unitPriceText ?? '-'}
                              </td>
                              <td
                                className={`py-2 px-2.5 sm:px-3 text-right font-mono-num font-semibold whitespace-nowrap align-top ${
                                  item.amount === 0
                                    ? 'text-slate-400'
                                    : group.isDeduction
                                      ? 'text-rose-700'
                                      : 'text-slate-900'
                                }`}
                              >
                                {group.isDeduction && item.amount > 0 ? '-' : ''}
                                {formatVnd(item.amount)}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  );
                })}

                <tfoot className="border-t-2 border-slate-400">
                  <tr className="bg-white break-inside-avoid">
                    <td
                      colSpan={2}
                      className="sm:hidden print:hidden py-2 px-2.5 text-right font-semibold text-slate-700 border-r border-slate-200"
                    >
                      Tổng thu nhập (1 + 2 + 3)
                    </td>
                    <td
                      colSpan={4}
                      className="hidden sm:table-cell print:table-cell py-2 px-3 text-right font-semibold text-slate-700 border-r border-slate-200"
                    >
                      Tổng thu nhập (1 + 2 + 3)
                    </td>
                    <td className="py-2 px-2.5 sm:px-3 text-right font-mono-num font-bold text-emerald-700 whitespace-nowrap">
                      {formatVnd(payslip.totals.grossIncome)}
                    </td>
                  </tr>
                  <tr className="bg-white border-t border-slate-200 break-inside-avoid">
                    <td
                      colSpan={2}
                      className="sm:hidden print:hidden py-2 px-2.5 text-right font-semibold text-slate-700 border-r border-slate-200"
                    >
                      Tổng các khoản khấu trừ (4)
                    </td>
                    <td
                      colSpan={4}
                      className="hidden sm:table-cell print:table-cell py-2 px-3 text-right font-semibold text-slate-700 border-r border-slate-200"
                    >
                      Tổng các khoản khấu trừ (4)
                    </td>
                    <td className="py-2 px-2.5 sm:px-3 text-right font-mono-num font-bold text-rose-700 whitespace-nowrap">
                      {payslip.totals.totalDeductions > 0 ? '-' : ''}
                      {formatVnd(payslip.totals.totalDeductions)}
                    </td>
                  </tr>
                  <tr className="bg-slate-100 border-t border-slate-300 break-inside-avoid">
                    <td
                      colSpan={2}
                      className="sm:hidden print:hidden py-2.5 px-2.5 text-right text-sm font-bold text-slate-900 border-r border-slate-200"
                    >
                      THỰC LÃNH
                    </td>
                    <td
                      colSpan={4}
                      className="hidden sm:table-cell print:table-cell py-2.5 px-3 text-right text-sm font-bold text-slate-900 border-r border-slate-200"
                    >
                      THỰC LÃNH
                    </td>
                    <td className="py-2.5 px-2.5 sm:px-3 text-right text-sm font-mono-num font-bold text-slate-900 whitespace-nowrap">
                      {formatVnd(payslip.totals.netPay)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>

        {/* Bottom Action Bar */}
        <div className="no-print px-4 py-3 bg-white border-t border-slate-200 flex items-center gap-2.5 pb-safe shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={() => onPrintAction('pdf')}
            className="flex-1 min-h-[44px] px-4 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-900 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <FileDown className="w-4 h-4 shrink-0" />
            <span>Lưu PDF</span>
          </button>
          <button
            type="button"
            onClick={() => onPrintAction('print')}
            className="flex-1 min-h-[44px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Printer className="w-4 h-4 shrink-0" />
            <span>In</span>
          </button>
        </div>
      </div>
    </div>
  );
}
