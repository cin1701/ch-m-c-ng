import {
  AppState,
  DayRecord,
  DEFAULT_ALLOWANCE_LABELS,
  LeaveCode,
  MonthPayslipOverrides,
  SalaryConfig,
} from '../types/attendance';
import {
  formatIsoDate,
  getDayOfWeek,
  getHolidayForDate,
  HolidayInfo,
  LunarDate,
  solarToLunar,
} from './lunarCalendar';

export interface MonthDayMeta {
  date: string; // YYYY-MM-DD
  dayOfMonth: number;
  dayOfWeek: number; // 0 = Sun
  weekdayShort: string; // CN, T2..T7
  lunar: LunarDate;
  holiday?: HolidayInfo;
}

export interface MonthAttendanceSummary {
  year: number;
  month: number;
  daysInMonth: number;
  standardWorkingDaysInMonth: number;
  dayWorkDays: number;
  nightWorkDays: number;
  totalWorkDays: number;
  pnDays: number;
  plDays: number;
  vrDays: number;
  pbDays: number;
  kpDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  diligenceDisqualifiedDates: string[];
  otDayHours: number;
  otNightHours: number;
  totalOtHours: number;
  sundayDayHours: number;
  sundayNightHours: number;
  totalSundayHours: number;
  holidayDayHours: number;
  holidayNightHours: number;
  totalHolidayHours: number;
  hasAnyEntries: boolean;
}

export type PayslipGroupKey = 'salary' | 'overtime' | 'other' | 'deductions';

export interface PayslipLineItem {
  id: string;
  group: PayslipGroupKey;
  label: string;
  sublabel?: string;
  ratePercent?: number;
  baseHours?: number;
  extraHours?: number;
  effectiveHours?: number;
  unitLabel?: string;
  quantityText?: string;
  unitPriceText?: string;
  autoAmount: number;
  amount: number;
  isOverridden: boolean;
  supportsHours: boolean;
  note?: string;
}

export interface DiligenceStatus {
  mode: 'none' | 'full' | 'partial' | 'lost';
  baseAmount: number;
  deductedAmount: number;
  finalAmount: number;
  reason: string;
}

export interface PayslipResult {
  monthKey: string;
  standardDays: number;
  effectiveBaseSalary: number;
  dailyRate: number;
  hourlyRate: number;
  summary: MonthAttendanceSummary;
  diligenceStatus: DiligenceStatus;
  groups: {
    salary: PayslipLineItem[];
    overtime: PayslipLineItem[];
    other: PayslipLineItem[];
    deductions: PayslipLineItem[];
  };
  totals: {
    salaryGroup: number;
    overtimeGroup: number;
    otherGroup: number;
    grossIncome: number;
    totalDeductions: number;
    netPay: number;
    taxableIncome: number;
    exemptOtAmount: number;
  };
  bhytArrearsTriggered: boolean;
}

const WEEKDAY_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

export function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function countWorkingDaysInMonth(year: number, month: number): number {
  const days = getDaysInMonth(year, month);
  let count = 0;
  for (let d = 1; d <= days; d++) {
    const dow = new Date(year, month - 1, d).getDay();
    if (dow !== 0) count++;
  }
  return count;
}

export function getMonthDays(year: number, month: number): MonthDayMeta[] {
  const days = getDaysInMonth(year, month);
  const result: MonthDayMeta[] = [];
  for (let d = 1; d <= days; d++) {
    const date = formatIsoDate(year, month, d);
    const dow = getDayOfWeek(date);
    result.push({
      date,
      dayOfMonth: d,
      dayOfWeek: dow,
      weekdayShort: WEEKDAY_SHORT[dow],
      lunar: solarToLunar(d, month, year),
      holiday: getHolidayForDate(date),
    });
  }
  return result;
}

export function getMonthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function calculateMonthTotals(
  year: number,
  month: number,
  attendance: Record<string, DayRecord>
): MonthAttendanceSummary {
  const daysInMonth = getDaysInMonth(year, month);
  const standardWorkingDaysInMonth = countWorkingDaysInMonth(year, month);
  const prefix = `${getMonthKey(year, month)}-`;

  let dayWorkDays = 0;
  let nightWorkDays = 0;
  let pnDays = 0;
  let plDays = 0;
  let vrDays = 0;
  let pbDays = 0;
  let kpDays = 0;
  const diligenceDisqualifiedDates: string[] = [];

  let otDayHours = 0;
  let otNightHours = 0;
  let sundayDayHours = 0;
  let sundayNightHours = 0;
  let holidayDayHours = 0;
  let holidayNightHours = 0;
  let hasAnyEntries = false;

  for (const [date, rec] of Object.entries(attendance)) {
    if (!date.startsWith(prefix)) continue;

    const work = rec.workDays ?? 0;
    const ot = rec.otHours ?? 0;
    const sun = rec.sundayHours ?? 0;
    const hol = rec.holidayHours ?? 0;
    const leave = rec.leaveCode;

    if (work > 0 || ot > 0 || sun > 0 || hol > 0 || leave) {
      hasAnyEntries = true;
    }

    const baseShift = rec.shift ?? 'day';
    if (work > 0) {
      if (baseShift === 'night') nightWorkDays += work;
      else dayWorkDays += work;
    }

    if (leave) {
      // If user worked 0.5 day and took 0.5 leave, leave portion is 0.5; otherwise 1 full day
      const leavePortion = work > 0 && work < 1 ? round2(1 - work) : 1;
      if (leave === 'PN') pnDays += leavePortion;
      else if (leave === 'PL') plDays += leavePortion;
      else if (leave === 'VR') {
        vrDays += leavePortion;
        diligenceDisqualifiedDates.push(date);
      } else if (leave === 'PB') {
        pbDays += leavePortion;
        diligenceDisqualifiedDates.push(date);
      } else if (leave === 'KP') {
        kpDays += leavePortion;
        diligenceDisqualifiedDates.push(date);
      }
    }

    const otShift = rec.otShift ?? baseShift;
    if (ot > 0) {
      if (otShift === 'night') otNightHours += ot;
      else otDayHours += ot;
    }

    const sunShift = rec.sundayShift ?? baseShift;
    if (sun > 0) {
      if (sunShift === 'night') sundayNightHours += sun;
      else sundayDayHours += sun;
    }

    const holShift = rec.holidayShift ?? baseShift;
    if (hol > 0) {
      if (holShift === 'night') holidayNightHours += hol;
      else holidayDayHours += hol;
    }
  }

  diligenceDisqualifiedDates.sort();

  return {
    year,
    month,
    daysInMonth,
    standardWorkingDaysInMonth,
    dayWorkDays: round2(dayWorkDays),
    nightWorkDays: round2(nightWorkDays),
    totalWorkDays: round2(dayWorkDays + nightWorkDays),
    pnDays: round2(pnDays),
    plDays: round2(plDays),
    vrDays: round2(vrDays),
    pbDays: round2(pbDays),
    kpDays: round2(kpDays),
    paidLeaveDays: round2(pnDays + plDays),
    unpaidLeaveDays: round2(vrDays + pbDays + kpDays),
    diligenceDisqualifiedDates,
    otDayHours: round2(otDayHours),
    otNightHours: round2(otNightHours),
    totalOtHours: round2(otDayHours + otNightHours),
    sundayDayHours: round2(sundayDayHours),
    sundayNightHours: round2(sundayNightHours),
    totalSundayHours: round2(sundayDayHours + sundayNightHours),
    holidayDayHours: round2(holidayDayHours),
    holidayNightHours: round2(holidayNightHours),
    totalHolidayHours: round2(holidayDayHours + holidayNightHours),
    hasAnyEntries,
  };
}

export function calculateAnnualLeaveUsed(
  year: number,
  attendance: Record<string, DayRecord>
): number {
  const prefix = `${year}-`;
  let total = 0;
  for (const [date, rec] of Object.entries(attendance)) {
    if (!date.startsWith(prefix)) continue;
    if (rec.leaveCode === 'PN') {
      const work = rec.workDays ?? 0;
      total += work > 0 && work < 1 ? round2(1 - work) : 1;
    }
  }
  return round2(total);
}

/**
 * Standard Vietnamese progressive Personal Income Tax (7 brackets)
 */
export function calculateVietnamesePIT(taxableAssessableIncome: number): number {
  if (taxableAssessableIncome <= 0) return 0;

  const brackets: Array<{ limit: number; rate: number }> = [
    { limit: 5_000_000, rate: 0.05 },
    { limit: 10_000_000, rate: 0.1 },
    { limit: 18_000_000, rate: 0.15 },
    { limit: 32_000_000, rate: 0.2 },
    { limit: 52_000_000, rate: 0.25 },
    { limit: 80_000_000, rate: 0.3 },
    { limit: Infinity, rate: 0.35 },
  ];

  let tax = 0;
  let prevLimit = 0;
  for (const b of brackets) {
    if (taxableAssessableIncome <= prevLimit) break;
    const taxableInBracket = Math.min(taxableAssessableIncome, b.limit) - prevLimit;
    tax += taxableInBracket * b.rate;
    prevLimit = b.limit;
  }
  return Math.round(tax);
}

function applyOverride(
  item: Omit<PayslipLineItem, 'amount' | 'isOverridden' | 'effectiveHours'>,
  overrides: MonthPayslipOverrides,
  hourlyRate: number
): PayslipLineItem {
  const ov = overrides[item.id];
  const extraHours = ov?.extraHours ?? 0;
  const effectiveHours =
    item.baseHours !== undefined ? round2(item.baseHours + extraHours) : undefined;

  let recalculatedAuto = item.autoAmount;
  if (item.supportsHours && item.ratePercent !== undefined && effectiveHours !== undefined) {
    recalculatedAuto = Math.round(effectiveHours * hourlyRate * (item.ratePercent / 100));
  }

  const hasManualAmount = ov?.overrideAmount !== undefined && Number.isFinite(ov.overrideAmount);
  const finalAmount = hasManualAmount ? Math.round(ov!.overrideAmount!) : recalculatedAuto;

  let quantityText = item.quantityText;
  let unitPriceText = item.unitPriceText;
  if (item.supportsHours && effectiveHours !== undefined) {
    quantityText = `${effectiveHours} ${item.unitLabel ?? 'giờ'}`;
    if (item.ratePercent !== undefined) {
      unitPriceText = `${formatVnd(Math.round(hourlyRate))} × ${item.ratePercent}%`;
    }
  }
  if (hasManualAmount && unitPriceText) {
    unitPriceText = `${unitPriceText} (ghi đè)`;
  } else if (hasManualAmount) {
    unitPriceText = 'Ghi đè tay';
  }

  return {
    ...item,
    quantityText,
    unitPriceText,
    extraHours: extraHours !== 0 ? extraHours : undefined,
    effectiveHours,
    autoAmount: recalculatedAuto,
    amount: finalAmount,
    isOverridden: hasManualAmount || extraHours !== 0,
    note: ov?.note,
  };
}

export function calculatePayslip(
  year: number,
  month: number,
  state: AppState
): PayslipResult {
  const config: SalaryConfig = state.salary;
  const monthKey = getMonthKey(year, month);
  const overrides: MonthPayslipOverrides = state.payslipOverrides[monthKey] ?? {};
  const summary = calculateMonthTotals(year, month, state.attendance);

  const standardDays =
    config.calculationMode === 'standard'
      ? summary.standardWorkingDaysInMonth
      : Math.max(1, config.fixedStandardDays || 26);

  const hoursPerDay = Math.max(1, config.hoursPerDay || 8);
  const baseSalary = Math.max(0, config.baseSalary);
  const skillSalary = Math.max(0, config.skillSalary || 0);
  const effectiveBaseSalary = baseSalary + skillSalary;
  const baseDailyRate = baseSalary / standardDays;
  const skillDailyRate = skillSalary / standardDays;
  const dailyRate = effectiveBaseSalary / standardDays;
  const hourlyRate = dailyRate / hoursPerDay;

  const hasWorkedOrPaidLeave = summary.totalWorkDays + summary.paidLeaveDays > 0;
  const baseDiligence = Math.max(0, Math.round(config.allowances.diligence));

  let diligenceStatus: DiligenceStatus;
  if (!hasWorkedOrPaidLeave) {
    diligenceStatus = {
      mode: 'none',
      baseAmount: baseDiligence,
      deductedAmount: 0,
      finalAmount: 0,
      reason: 'Chưa phát sinh công',
    };
  } else if (summary.pbDays > 0 || summary.kpDays > 0) {
    diligenceStatus = {
      mode: 'lost',
      baseAmount: baseDiligence,
      deductedAmount: baseDiligence,
      finalAmount: 0,
      reason: `Mất chuyên cần (${summary.diligenceDisqualifiedDates.length} ngày nghỉ trừ chuyên cần)`,
    };
  } else if (summary.vrDays > 0) {
    const validRules = (config.vrDeductionRules ?? [])
      .filter((r) => r.days > 0)
      .slice()
      .sort((a, b) => a.days - b.days);

    if (validRules.length === 0) {
      diligenceStatus = {
        mode: 'lost',
        baseAmount: baseDiligence,
        deductedAmount: baseDiligence,
        finalAmount: 0,
        reason: `Mất chuyên cần (${summary.vrDays} ngày VR)`,
      };
    } else {
      let matchedRule = null as (typeof validRules)[number] | null;
      for (const rule of validRules) {
        if (summary.vrDays >= rule.days) {
          matchedRule = rule;
        }
      }
      if (!matchedRule) {
        diligenceStatus = {
          mode: 'full',
          baseAmount: baseDiligence,
          deductedAmount: 0,
          finalAmount: baseDiligence,
          reason: `Nghỉ ${summary.vrDays} ngày VR (chưa tới mức trừ)`,
        };
      } else {
        const deducted = Math.min(baseDiligence, Math.max(0, Math.round(matchedRule.deductAmount)));
        const finalAmount = Math.max(0, baseDiligence - deducted);
        diligenceStatus = {
          mode: finalAmount === 0 ? 'lost' : deducted > 0 ? 'partial' : 'full',
          baseAmount: baseDiligence,
          deductedAmount: deducted,
          finalAmount,
          reason:
            deducted === 0
              ? `Nghỉ ${summary.vrDays} ngày VR (không bị trừ)`
              : finalAmount === 0
                ? `Nghỉ ${summary.vrDays} ngày VR · Trừ hết ${formatVnd(deducted)}`
                : `Nghỉ ${summary.vrDays} ngày VR · Trừ ${formatVnd(deducted)}`,
        };
      }
    }
  } else {
    diligenceStatus = {
      mode: 'full',
      baseAmount: baseDiligence,
      deductedAmount: 0,
      finalAmount: baseDiligence,
      reason: 'Đạt đủ điều kiện chuyên cần',
    };
  }

  const labels = {
    ...DEFAULT_ALLOWANCE_LABELS,
    ...(config.allowanceLabels ?? {}),
  };

  const mealEnabled = config.mealEnabled ?? true;
  const mealMode = config.mealMode ?? 'daily';
  const mealPerDay = Math.max(0, config.mealPerDay ?? 30000);

  const mealAutoAmount = !mealEnabled
    ? 0
    : mealMode === 'daily'
      ? Math.round(summary.totalWorkDays * mealPerDay)
      : hasWorkedOrPaidLeave
        ? Math.round(config.allowances.meal)
        : 0;

  const mealSublabel = !mealEnabled
    ? 'Công ty không trả tiền cơm'
    : mealMode === 'daily'
      ? summary.totalWorkDays > 0
        ? `${summary.totalWorkDays} ngày công đi làm × ${formatVnd(mealPerDay)}`
        : 'Chưa có ngày công đi làm thực tế'
      : hasWorkedOrPaidLeave
        ? 'Trả cố định theo tháng'
        : 'Chưa phát sinh công';

  const otMealEnabled = Boolean(config.otMealEnabled);
  const otThreshold = Math.max(0.5, config.otMealThresholdHours ?? 2);
  const otCondition = config.otMealCondition ?? 'gt';
  const otMealPerDay = Math.max(0, config.otMealAmountPerDay ?? 0);
  const monthPrefix = `${monthKey}-`;
  let otMealQualifyingDays = 0;
  for (const [date, rec] of Object.entries(state.attendance)) {
    if (!date.startsWith(monthPrefix)) continue;
    const ot = rec.otHours ?? 0;
    if (otCondition === 'gte' ? ot >= otThreshold : ot > otThreshold) {
      otMealQualifyingDays++;
    }
  }
  const otMealAutoAmount = otMealEnabled ? Math.round(otMealQualifyingDays * otMealPerDay) : 0;
  const otCondSymbol = otCondition === 'gte' ? '≥' : '>';
  const otMealSublabel = otMealEnabled
    ? `${otMealQualifyingDays} ngày tăng ca ${otCondSymbol} ${otThreshold}h × ${formatVnd(otMealPerDay)}`
    : 'Không trả thêm khi tăng ca';

  const totalPaidUnits = round2(summary.totalWorkDays + summary.paidLeaveDays);

  // Group 1: Mức lương
  const salaryRaw: Array<Omit<PayslipLineItem, 'amount' | 'isOverridden' | 'effectiveHours'>> = [
    {
      id: 'salary_work',
      group: 'salary',
      label: skillSalary > 0 ? 'Lương ngày công thực tế (CB)' : 'Lương ngày công thực tế',
      sublabel: `${summary.totalWorkDays} công · ${formatVnd(Math.round(baseDailyRate))}/ngày`,
      quantityText: `${summary.totalWorkDays} công`,
      unitPriceText: `${formatVnd(Math.round(baseDailyRate))}/công`,
      autoAmount: Math.round(summary.totalWorkDays * baseDailyRate),
      supportsHours: false,
    },
    {
      id: 'salary_skill',
      group: 'salary',
      label: 'Lương tay nghề',
      sublabel:
        skillSalary > 0
          ? `Mức ${formatVnd(skillSalary)} · ${totalPaidUnits} công (cộng CB tính tăng ca)`
          : 'Chưa thiết lập lương tay nghề',
      quantityText: skillSalary > 0 ? `${totalPaidUnits} công` : '-',
      unitPriceText: skillSalary > 0 ? `${formatVnd(Math.round(skillDailyRate))}/công` : '0 ₫',
      autoAmount: Math.round(totalPaidUnits * skillDailyRate),
      supportsHours: false,
    },
    {
      id: 'salary_paid_leave',
      group: 'salary',
      label: 'Lương phép năm & phép lễ',
      sublabel: `PN: ${summary.pnDays} · PL: ${summary.plDays} ngày`,
      quantityText: `${summary.paidLeaveDays} ngày`,
      unitPriceText: `${formatVnd(Math.round(baseDailyRate))}/ngày`,
      autoAmount: Math.round(summary.paidLeaveDays * baseDailyRate),
      supportsHours: false,
    },
    {
      id: 'allowance_diligence',
      group: 'salary',
      label: labels.diligence,
      sublabel: diligenceStatus.reason,
      quantityText: hasWorkedOrPaidLeave ? '1 tháng' : '-',
      unitPriceText:
        diligenceStatus.deductedAmount > 0
          ? `${formatVnd(diligenceStatus.baseAmount)} (-${formatVnd(diligenceStatus.deductedAmount)})`
          : formatVnd(diligenceStatus.baseAmount),
      autoAmount: diligenceStatus.finalAmount,
      supportsHours: false,
    },
    {
      id: 'allowance_position',
      group: 'salary',
      label: labels.position,
      quantityText: hasWorkedOrPaidLeave && config.allowances.position > 0 ? '1 tháng' : '-',
      unitPriceText: formatVnd(config.allowances.position),
      autoAmount: hasWorkedOrPaidLeave ? Math.round(config.allowances.position) : 0,
      supportsHours: false,
    },
    {
      id: 'allowance_transport',
      group: 'salary',
      label: labels.transport,
      quantityText: hasWorkedOrPaidLeave && config.allowances.transport > 0 ? '1 tháng' : '-',
      unitPriceText: formatVnd(config.allowances.transport),
      autoAmount: hasWorkedOrPaidLeave ? Math.round(config.allowances.transport) : 0,
      supportsHours: false,
    },
    {
      id: 'allowance_housing',
      group: 'salary',
      label: labels.housing,
      quantityText: hasWorkedOrPaidLeave && config.allowances.housing > 0 ? '1 tháng' : '-',
      unitPriceText: formatVnd(config.allowances.housing),
      autoAmount: hasWorkedOrPaidLeave ? Math.round(config.allowances.housing) : 0,
      supportsHours: false,
    },
    {
      id: 'allowance_toxic',
      group: 'salary',
      label: labels.toxic,
      quantityText: hasWorkedOrPaidLeave && config.allowances.toxic > 0 ? '1 tháng' : '-',
      unitPriceText: formatVnd(config.allowances.toxic),
      autoAmount: hasWorkedOrPaidLeave ? Math.round(config.allowances.toxic) : 0,
      supportsHours: false,
    },
    ...(config.customAllowances ?? []).map((item) => ({
      id: `allowance_custom_${item.id}`,
      group: 'salary' as const,
      label: item.name.trim() || 'Phụ cấp khác',
      quantityText: hasWorkedOrPaidLeave && item.amount > 0 ? '1 tháng' : '-',
      unitPriceText: formatVnd(item.amount),
      autoAmount: hasWorkedOrPaidLeave ? Math.round(item.amount) : 0,
      supportsHours: false,
    })),
  ];

  // Group 2: Tăng ca (8 mức %)
  const rates = config.overtimeRates;
  const nightWorkHours = round2(summary.nightWorkDays * hoursPerDay);

  const overtimeRaw: Array<Omit<PayslipLineItem, 'amount' | 'isOverridden' | 'effectiveHours'>> = [
    {
      id: 'ot_day_normal',
      group: 'overtime',
      label: 'Tăng ca ngày thường (Ca ngày)',
      ratePercent: rates.dayNormal,
      baseHours: summary.otDayHours,
      unitLabel: 'giờ',
      autoAmount: Math.round(summary.otDayHours * hourlyRate * (rates.dayNormal / 100)),
      supportsHours: true,
    },
    {
      id: 'ot_day_sunday',
      group: 'overtime',
      label: 'Làm Chủ nhật (Ca ngày)',
      ratePercent: rates.daySunday,
      baseHours: summary.sundayDayHours,
      unitLabel: 'giờ',
      autoAmount: Math.round(summary.sundayDayHours * hourlyRate * (rates.daySunday / 100)),
      supportsHours: true,
    },
    {
      id: 'ot_day_holiday',
      group: 'overtime',
      label: 'Làm Ngày lễ (Ca ngày)',
      ratePercent: rates.dayHoliday,
      baseHours: summary.holidayDayHours,
      unitLabel: 'giờ',
      autoAmount: Math.round(summary.holidayDayHours * hourlyRate * (rates.dayHoliday / 100)),
      supportsHours: true,
    },
    {
      id: 'ot_night_allowance',
      group: 'overtime',
      label: 'Phụ cấp ca đêm thường',
      ratePercent: rates.nightAllowance,
      baseHours: nightWorkHours,
      unitLabel: 'giờ',
      autoAmount: Math.round(nightWorkHours * hourlyRate * (rates.nightAllowance / 100)),
      supportsHours: true,
    },
    {
      id: 'ot_night_normal',
      group: 'overtime',
      label: 'Tăng ca ngày thường (Ca đêm)',
      ratePercent: rates.nightNormal,
      baseHours: summary.otNightHours,
      unitLabel: 'giờ',
      autoAmount: Math.round(summary.otNightHours * hourlyRate * (rates.nightNormal / 100)),
      supportsHours: true,
    },
    {
      id: 'ot_night_sunday',
      group: 'overtime',
      label: 'Làm Chủ nhật (Ca đêm)',
      ratePercent: rates.nightSunday,
      baseHours: summary.sundayNightHours,
      unitLabel: 'giờ',
      autoAmount: Math.round(summary.sundayNightHours * hourlyRate * (rates.nightSunday / 100)),
      supportsHours: true,
    },
    {
      id: 'ot_night_holiday',
      group: 'overtime',
      label: 'Làm Ngày lễ (Ca đêm)',
      ratePercent: rates.nightHoliday,
      baseHours: summary.holidayNightHours,
      unitLabel: 'giờ',
      autoAmount: Math.round(summary.holidayNightHours * hourlyRate * (rates.nightHoliday / 100)),
      supportsHours: true,
    },
    {
      id: 'ot_special',
      group: 'overtime',
      label: 'Tăng ca đặc biệt / Mức bổ sung',
      ratePercent: rates.specialRate,
      baseHours: 0,
      unitLabel: 'giờ',
      autoAmount: 0,
      supportsHours: true,
    },
  ];

  // Group 3: Khoản khác
  const otherRaw: Array<Omit<PayslipLineItem, 'amount' | 'isOverridden' | 'effectiveHours'>> = [
    {
      id: 'allowance_meal',
      group: 'other',
      label: labels.meal,
      sublabel: mealSublabel,
      quantityText: !mealEnabled
        ? '-'
        : mealMode === 'daily'
          ? `${summary.totalWorkDays} công`
          : hasWorkedOrPaidLeave
            ? '1 tháng'
            : '-',
      unitPriceText: !mealEnabled
        ? 'Tắt'
        : mealMode === 'daily'
          ? `${formatVnd(mealPerDay)}/công`
          : `${formatVnd(config.allowances.meal)}/tháng`,
      autoAmount: mealAutoAmount,
      supportsHours: false,
    },
    {
      id: 'allowance_ot_meal',
      group: 'other',
      label: `Hỗ trợ tăng ca (${otCondSymbol} ${otThreshold}h)`,
      sublabel: otMealSublabel,
      quantityText: otMealEnabled ? `${otMealQualifyingDays} ngày` : '-',
      unitPriceText: otMealEnabled ? `${formatVnd(otMealPerDay)}/ngày` : 'Tắt',
      autoAmount: otMealAutoAmount,
      supportsHours: false,
    },
    {
      id: 'other_bonus',
      group: 'other',
      label: 'Thưởng tháng / Năng suất',
      quantityText: hasWorkedOrPaidLeave && config.defaultOtherBonus > 0 ? '1 tháng' : '-',
      unitPriceText: formatVnd(config.defaultOtherBonus),
      autoAmount: hasWorkedOrPaidLeave ? Math.round(config.defaultOtherBonus) : 0,
      supportsHours: false,
    },
    {
      id: 'other_extra',
      group: 'other',
      label: 'Khoản cộng bổ sung tháng',
      sublabel: 'Bấm để nhập thưởng hoặc điều chỉnh',
      quantityText: '-',
      unitPriceText: 'Bổ sung',
      autoAmount: 0,
      supportsHours: false,
    },
  ];

  const salaryItems = salaryRaw.map((item) => applyOverride(item, overrides, hourlyRate));
  const overtimeItems = overtimeRaw.map((item) => applyOverride(item, overrides, hourlyRate));
  const otherItems = otherRaw.map((item) => applyOverride(item, overrides, hourlyRate));

  const salaryGroupTotal = salaryItems.reduce((acc, i) => acc + i.amount, 0);
  const overtimeGroupTotal = overtimeItems.reduce((acc, i) => acc + i.amount, 0);
  const otherGroupTotal = otherItems.reduce((acc, i) => acc + i.amount, 0);
  const grossIncome = salaryGroupTotal + overtimeGroupTotal + otherGroupTotal;

  // Exempt OT premium (portion above 100% regular hourly rate for OT hours, plus 30% night premium)
  let exemptOtAmount = 0;
  for (const item of overtimeItems) {
    if (item.id === 'ot_night_allowance') {
      exemptOtAmount += item.amount;
    } else if (item.ratePercent && item.ratePercent > 100 && item.amount > 0) {
      const exemptRatio = (item.ratePercent - 100) / item.ratePercent;
      exemptOtAmount += Math.round(item.amount * exemptRatio);
    }
  }

  // Group 4: Khấu trừ
  const bhxhAuto = hasWorkedOrPaidLeave
    ? Math.round(config.insuranceSalary * (config.bhxhRate / 100))
    : 0;
  const bhytArrearsTriggered =
    summary.unpaidLeaveDays >= (config.bhytUnpaidThresholdDays || 14);
  const bhytArrearsAuto = bhytArrearsTriggered
    ? Math.round(config.insuranceSalary * (config.bhytArrearsRate / 100))
    : 0;
  const unionAuto = hasWorkedOrPaidLeave ? Math.round(config.unionFee) : 0;

  const bhxhItem = applyOverride(
    {
      id: 'ded_bhxh',
      group: 'deductions',
      label: `BHXH · BHYT · BHTN (${config.bhxhRate}%)`,
      sublabel: `Trên mức đóng ${formatVnd(config.insuranceSalary)}`,
      quantityText: hasWorkedOrPaidLeave ? `${config.bhxhRate}%` : '-',
      unitPriceText: formatVnd(config.insuranceSalary),
      autoAmount: bhxhAuto,
      supportsHours: false,
    },
    overrides,
    hourlyRate
  );

  const bhytArrearsItem = applyOverride(
    {
      id: 'ded_bhyt_arrears',
      group: 'deductions',
      label: `Truy thu BHYT (${config.bhytArrearsRate}%)`,
      sublabel: bhytArrearsTriggered
        ? `Nghỉ không lương ${summary.unpaidLeaveDays} ngày (≥ ${config.bhytUnpaidThresholdDays} ngày)`
        : `Chỉ áp dụng khi nghỉ không lương ≥ ${config.bhytUnpaidThresholdDays} ngày`,
      quantityText: bhytArrearsTriggered ? `${config.bhytArrearsRate}%` : '-',
      unitPriceText: formatVnd(config.insuranceSalary),
      autoAmount: bhytArrearsAuto,
      supportsHours: false,
    },
    overrides,
    hourlyRate
  );

  const unionItem = applyOverride(
    {
      id: 'ded_union',
      group: 'deductions',
      label: 'Kinh phí Công đoàn',
      quantityText: hasWorkedOrPaidLeave && config.unionFee > 0 ? '1 tháng' : '-',
      unitPriceText: formatVnd(config.unionFee),
      autoAmount: unionAuto,
      supportsHours: false,
    },
    overrides,
    hourlyRate
  );

  // Taxable income calculation (Vietnamese PIT rules)
  const personalDeduction = 11_000_000;
  const dependentDeduction = (config.dependents || 0) * 4_400_000;
  const mealExempt = Math.min(
    (otherItems.find((i) => i.id === 'allowance_meal')?.amount ?? 0) +
      (otherItems.find((i) => i.id === 'allowance_ot_meal')?.amount ?? 0),
    730_000
  );
  const assessableIncome = Math.max(
    0,
    grossIncome -
      exemptOtAmount -
      mealExempt -
      bhxhItem.amount -
      personalDeduction -
      dependentDeduction
  );
  const pitAuto =
    config.enablePitTax && hasWorkedOrPaidLeave ? calculateVietnamesePIT(assessableIncome) : 0;

  const pitItem = applyOverride(
    {
      id: 'ded_pit',
      group: 'deductions',
      label: 'Thuế TNCN (tạm tính)',
      sublabel: config.enablePitTax
        ? `Giảm trừ bản thân 11tr + ${config.dependents} NPT`
        : 'Đang tắt tính thuế TNCN',
      quantityText: config.enablePitTax ? 'Biểu lũy tiến' : 'Tắt',
      unitPriceText: assessableIncome > 0 ? `TNTT ${formatVnd(assessableIncome)}` : '0 ₫',
      autoAmount: pitAuto,
      supportsHours: false,
    },
    overrides,
    hourlyRate
  );

  const advanceItem = applyOverride(
    {
      id: 'ded_advance',
      group: 'deductions',
      label: 'Tạm ứng / Khấu trừ khác',
      sublabel: 'Bấm để nhập số tiền tạm ứng trong tháng',
      quantityText: '-',
      unitPriceText: 'Khấu trừ',
      autoAmount: 0,
      supportsHours: false,
    },
    overrides,
    hourlyRate
  );

  const deductionItems = [bhxhItem, bhytArrearsItem, unionItem, pitItem, advanceItem];
  const totalDeductions = deductionItems.reduce((acc, i) => acc + i.amount, 0);
  const netPay = grossIncome - totalDeductions;

  return {
    monthKey,
    standardDays,
    effectiveBaseSalary,
    dailyRate,
    hourlyRate,
    summary,
    diligenceStatus,
    groups: {
      salary: salaryItems,
      overtime: overtimeItems,
      other: otherItems,
      deductions: deductionItems,
    },
    totals: {
      salaryGroup: salaryGroupTotal,
      overtimeGroup: overtimeGroupTotal,
      otherGroup: otherGroupTotal,
      grossIncome,
      totalDeductions,
      netPay,
      taxableIncome: assessableIncome,
      exemptOtAmount,
    },
    bhytArrearsTriggered,
  };
}

export function formatVnd(value: number): string {
  const rounded = Math.round(value || 0);
  return new Intl.NumberFormat('vi-VN').format(rounded) + ' ₫';
}

export function formatNumberVN(value: number): string {
  return new Intl.NumberFormat('vi-VN').format(Math.round(value || 0));
}

export function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export function isValidLeaveCode(val: unknown): val is LeaveCode {
  return val === 'PN' || val === 'PL' || val === 'VR' || val === 'PB' || val === 'KP';
}
