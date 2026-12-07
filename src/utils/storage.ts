import {
  AppState,
  BuiltInAllowanceKey,
  CustomAllowanceItem,
  DayRecord,
  DEFAULT_ALLOWANCE_LABELS,
  DEFAULT_APP_STATE,
  DEFAULT_GENERAL_CONFIG,
  DEFAULT_OT_HOUR_PRESETS,
  DEFAULT_SALARY_CONFIG,
  LeaveCode,
  MonthPayslipOverrides,
  ShiftType,
  VrDeductionRule,
} from '../types/attendance';
import { formatIsoDate } from './lunarCalendar';
import { sanitizeReminderDays, sanitizeTimeHHMM } from './notifications';
import { getMonthDays, isValidLeaveCode } from './payroll';

export const STORAGE_KEY = 'socong_luong_state_v1';
const LEGACY_KEYS = ['chamcong_data', 'attendance_app_state', 'socong_data', 'salary_attendance_v1'];

function sanitizeShift(val: unknown): ShiftType | undefined {
  if (val === 'day' || val === 'night' || val === 'ngay' || val === 'dem') {
    return val === 'night' || val === 'dem' ? 'night' : 'day';
  }
  return undefined;
}

function sanitizeNumber(val: unknown, fallback = 0): number {
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
}

export function sanitizeOtHourPresets(raw: unknown): number[] {
  if (!Array.isArray(raw)) {
    return [...DEFAULT_OT_HOUR_PRESETS];
  }
  const seen = new Set<number>();
  const cleaned: number[] = [];
  for (const item of raw) {
    const n = Number(item);
    if (!Number.isFinite(n) || n <= 0 || n > 24) continue;
    const rounded = Math.round(n * 100) / 100;
    if (!seen.has(rounded)) {
      seen.add(rounded);
      cleaned.push(rounded);
    }
    if (cleaned.length >= 8) break;
  }
  return cleaned.length > 0 ? cleaned : [...DEFAULT_OT_HOUR_PRESETS];
}

export function migrateLegacyState(raw: unknown): AppState {
  if (!raw || typeof raw !== 'object') {
    return structuredClone(DEFAULT_APP_STATE);
  }

  const obj = raw as Record<string, unknown>;

  const rawGeneral = (obj.general ?? obj.settings ?? obj.config ?? {}) as Record<string, unknown>;
  const rawSalary = (obj.salary ?? obj.salaryConfig ?? {}) as Record<string, unknown>;
  const rawAllowances = (rawSalary.allowances ?? {}) as Record<string, unknown>;
  const rawRates = (rawSalary.overtimeRates ?? {}) as Record<string, unknown>;

  const migratedReminderTime = sanitizeTimeHHMM(
    rawGeneral.reminderTime,
    DEFAULT_GENERAL_CONFIG.reminderTime
  );
  const shiftStartTime = sanitizeTimeHHMM(
    rawGeneral.shiftStartTime,
    DEFAULT_GENERAL_CONFIG.shiftStartTime
  );
  const shiftEndTime = sanitizeTimeHHMM(
    rawGeneral.shiftEndTime ?? rawGeneral.reminderTime,
    DEFAULT_GENERAL_CONFIG.shiftEndTime
  );

  const general = {
    employeeName:
      typeof rawGeneral.employeeName === 'string' && rawGeneral.employeeName.trim()
        ? rawGeneral.employeeName
        : DEFAULT_GENERAL_CONFIG.employeeName,
    companyName:
      typeof rawGeneral.companyName === 'string' && rawGeneral.companyName.trim()
        ? rawGeneral.companyName
        : DEFAULT_GENERAL_CONFIG.companyName,
    annualLeaveQuota: sanitizeNumber(
      rawGeneral.annualLeaveQuota ?? rawGeneral.leaveQuota,
      DEFAULT_GENERAL_CONFIG.annualLeaveQuota
    ),
    paydayDay: Math.min(
      28,
      Math.max(1, sanitizeNumber(rawGeneral.paydayDay, DEFAULT_GENERAL_CONFIG.paydayDay))
    ),
    reminderEnabled: Boolean(rawGeneral.reminderEnabled),
    reminderTime: migratedReminderTime,
    reminderDays: sanitizeReminderDays(rawGeneral.reminderDays),
    shiftStartTime,
    shiftEndTime,
    otHourPresets: sanitizeOtHourPresets(rawGeneral.otHourPresets),
  };

  const rawAllowanceLabels = (rawSalary.allowanceLabels ?? {}) as Record<string, unknown>;
  const allowanceLabels: Record<BuiltInAllowanceKey, string> = {
    diligence:
      typeof rawAllowanceLabels.diligence === 'string' && rawAllowanceLabels.diligence.trim()
        ? rawAllowanceLabels.diligence.trim()
        : DEFAULT_ALLOWANCE_LABELS.diligence,
    position:
      typeof rawAllowanceLabels.position === 'string' && rawAllowanceLabels.position.trim()
        ? rawAllowanceLabels.position.trim()
        : DEFAULT_ALLOWANCE_LABELS.position,
    meal:
      typeof rawAllowanceLabels.meal === 'string' && rawAllowanceLabels.meal.trim()
        ? rawAllowanceLabels.meal.trim()
        : DEFAULT_ALLOWANCE_LABELS.meal,
    transport:
      typeof rawAllowanceLabels.transport === 'string' && rawAllowanceLabels.transport.trim()
        ? rawAllowanceLabels.transport.trim()
        : DEFAULT_ALLOWANCE_LABELS.transport,
    housing:
      typeof rawAllowanceLabels.housing === 'string' && rawAllowanceLabels.housing.trim()
        ? rawAllowanceLabels.housing.trim()
        : DEFAULT_ALLOWANCE_LABELS.housing,
    toxic:
      typeof rawAllowanceLabels.toxic === 'string' && rawAllowanceLabels.toxic.trim()
        ? rawAllowanceLabels.toxic.trim()
        : DEFAULT_ALLOWANCE_LABELS.toxic,
  };

  const customAllowances: CustomAllowanceItem[] = Array.isArray(rawSalary.customAllowances)
    ? rawSalary.customAllowances
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item, idx) => ({
          id:
            typeof item.id === 'string' && item.id.trim()
              ? item.id.trim()
              : `custom_${idx + 1}`,
          name: typeof item.name === 'string' ? item.name.trim() : 'Phụ cấp khác',
          amount: Math.max(0, sanitizeNumber(item.amount, 0)),
        }))
    : [];

  const vrDeductionRules: VrDeductionRule[] = Array.isArray(rawSalary.vrDeductionRules)
    ? rawSalary.vrDeductionRules
        .filter((rule): rule is Record<string, unknown> => Boolean(rule && typeof rule === 'object'))
        .map((rule, idx) => ({
          id:
            typeof rule.id === 'string' && rule.id.trim()
              ? rule.id.trim()
              : `vr_rule_${idx + 1}`,
          days: Math.max(0.5, sanitizeNumber(rule.days, 1)),
          deductAmount: Math.max(0, sanitizeNumber(rule.deductAmount, 0)),
        }))
    : [];

  const salary = {
    baseSalary: sanitizeNumber(rawSalary.baseSalary, DEFAULT_SALARY_CONFIG.baseSalary),
    skillSalary: Math.max(0, sanitizeNumber(rawSalary.skillSalary, DEFAULT_SALARY_CONFIG.skillSalary)),
    insuranceSalary: sanitizeNumber(
      rawSalary.insuranceSalary ?? rawSalary.baseSalary,
      DEFAULT_SALARY_CONFIG.insuranceSalary
    ),
    calculationMode:
      rawSalary.calculationMode === 'fixed' ? ('fixed' as const) : ('standard' as const),
    fixedStandardDays: Math.max(
      1,
      sanitizeNumber(rawSalary.fixedStandardDays, DEFAULT_SALARY_CONFIG.fixedStandardDays)
    ),
    hoursPerDay: Math.max(
      1,
      sanitizeNumber(rawSalary.hoursPerDay, DEFAULT_SALARY_CONFIG.hoursPerDay)
    ),
    allowances: {
      position: sanitizeNumber(rawAllowances.position, DEFAULT_SALARY_CONFIG.allowances.position),
      diligence: sanitizeNumber(rawAllowances.diligence, DEFAULT_SALARY_CONFIG.allowances.diligence),
      transport: sanitizeNumber(rawAllowances.transport, DEFAULT_SALARY_CONFIG.allowances.transport),
      meal: sanitizeNumber(rawAllowances.meal, DEFAULT_SALARY_CONFIG.allowances.meal),
      housing: sanitizeNumber(rawAllowances.housing, DEFAULT_SALARY_CONFIG.allowances.housing),
      toxic: sanitizeNumber(rawAllowances.toxic, DEFAULT_SALARY_CONFIG.allowances.toxic),
    },
    allowanceLabels,
    customAllowances,
    vrDeductionRules,
    mealEnabled:
      rawSalary.mealEnabled !== undefined
        ? Boolean(rawSalary.mealEnabled)
        : DEFAULT_SALARY_CONFIG.mealEnabled,
    mealMode:
      rawSalary.mealMode === 'monthly'
        ? ('monthly' as const)
        : rawSalary.mealMode === 'daily'
          ? ('daily' as const)
          : DEFAULT_SALARY_CONFIG.mealMode,
    mealPerDay: Math.max(0, sanitizeNumber(rawSalary.mealPerDay, DEFAULT_SALARY_CONFIG.mealPerDay)),
    otMealEnabled:
      rawSalary.otMealEnabled !== undefined
        ? Boolean(rawSalary.otMealEnabled)
        : DEFAULT_SALARY_CONFIG.otMealEnabled,
    otMealThresholdHours: Math.max(
      0.5,
      sanitizeNumber(rawSalary.otMealThresholdHours, DEFAULT_SALARY_CONFIG.otMealThresholdHours)
    ),
    otMealCondition: rawSalary.otMealCondition === 'gte' ? ('gte' as const) : ('gt' as const),
    otMealAmountPerDay: Math.max(
      0,
      sanitizeNumber(rawSalary.otMealAmountPerDay, DEFAULT_SALARY_CONFIG.otMealAmountPerDay)
    ),
    overtimeRates: {
      dayNormal: sanitizeNumber(rawRates.dayNormal, DEFAULT_SALARY_CONFIG.overtimeRates.dayNormal),
      daySunday: sanitizeNumber(rawRates.daySunday, DEFAULT_SALARY_CONFIG.overtimeRates.daySunday),
      dayHoliday: sanitizeNumber(rawRates.dayHoliday, DEFAULT_SALARY_CONFIG.overtimeRates.dayHoliday),
      nightAllowance: sanitizeNumber(
        rawRates.nightAllowance,
        DEFAULT_SALARY_CONFIG.overtimeRates.nightAllowance
      ),
      nightNormal: sanitizeNumber(
        rawRates.nightNormal,
        DEFAULT_SALARY_CONFIG.overtimeRates.nightNormal
      ),
      nightSunday: sanitizeNumber(
        rawRates.nightSunday,
        DEFAULT_SALARY_CONFIG.overtimeRates.nightSunday
      ),
      nightHoliday: sanitizeNumber(
        rawRates.nightHoliday,
        DEFAULT_SALARY_CONFIG.overtimeRates.nightHoliday
      ),
      specialRate: sanitizeNumber(
        rawRates.specialRate,
        DEFAULT_SALARY_CONFIG.overtimeRates.specialRate
      ),
    },
    bhxhRate: sanitizeNumber(rawSalary.bhxhRate, DEFAULT_SALARY_CONFIG.bhxhRate),
    bhytArrearsRate: sanitizeNumber(
      rawSalary.bhytArrearsRate,
      DEFAULT_SALARY_CONFIG.bhytArrearsRate
    ),
    bhytUnpaidThresholdDays: Math.max(
      1,
      sanitizeNumber(
        rawSalary.bhytUnpaidThresholdDays,
        DEFAULT_SALARY_CONFIG.bhytUnpaidThresholdDays
      )
    ),
    unionFee: sanitizeNumber(rawSalary.unionFee, DEFAULT_SALARY_CONFIG.unionFee),
    dependents: Math.max(0, sanitizeNumber(rawSalary.dependents, DEFAULT_SALARY_CONFIG.dependents)),
    enablePitTax:
      rawSalary.enablePitTax !== undefined
        ? Boolean(rawSalary.enablePitTax)
        : DEFAULT_SALARY_CONFIG.enablePitTax,
    defaultOtherBonus: sanitizeNumber(
      rawSalary.defaultOtherBonus,
      DEFAULT_SALARY_CONFIG.defaultOtherBonus
    ),
  };

  const attendance: Record<string, DayRecord> = {};
  const rawAttendance = (obj.attendance ?? obj.days ?? obj.records ?? {}) as Record<
    string,
    unknown
  >;

  if (rawAttendance && typeof rawAttendance === 'object') {
    for (const [dateKey, val] of Object.entries(rawAttendance)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !val || typeof val !== 'object') continue;
      const r = val as Record<string, unknown>;
      const record: DayRecord = { date: dateKey };
      const work = sanitizeNumber(r.workDays ?? r.cong, 0);
      const ot = sanitizeNumber(r.otHours ?? r.tangCa, 0);
      const sun = sanitizeNumber(r.sundayHours ?? r.chuNhat, 0);
      const hol = sanitizeNumber(r.holidayHours ?? r.lamLe, 0);

      if (work > 0) record.workDays = work;
      if (ot > 0) record.otHours = ot;
      if (sun > 0) record.sundayHours = sun;
      if (hol > 0) record.holidayHours = hol;

      const shift = sanitizeShift(r.shift ?? r.ca);
      if (shift) record.shift = shift;

      const otShift = sanitizeShift(r.otShift);
      if (otShift) record.otShift = otShift;

      const sundayShift = sanitizeShift(r.sundayShift);
      if (sundayShift) record.sundayShift = sundayShift;

      const holidayShift = sanitizeShift(r.holidayShift);
      if (holidayShift) record.holidayShift = holidayShift;

      const leave = typeof r.leaveCode === 'string' ? r.leaveCode.toUpperCase() : r.phep;
      if (isValidLeaveCode(leave)) {
        record.leaveCode = leave as LeaveCode;
      }
      if (typeof r.note === 'string' && r.note.trim()) {
        record.note = r.note.trim();
      }

      if (
        record.workDays ||
        record.otHours ||
        record.sundayHours ||
        record.holidayHours ||
        record.leaveCode ||
        record.note
      ) {
        attendance[dateKey] = record;
      }
    }
  }

  const payslipOverrides: Record<string, MonthPayslipOverrides> = {};
  const rawOverrides = (obj.payslipOverrides ?? obj.overrides ?? {}) as Record<string, unknown>;
  if (rawOverrides && typeof rawOverrides === 'object') {
    for (const [monthKey, items] of Object.entries(rawOverrides)) {
      if (!/^\d{4}-\d{2}$/.test(monthKey) || !items || typeof items !== 'object') continue;
      const cleaned: MonthPayslipOverrides = {};
      for (const [itemId, ov] of Object.entries(items as Record<string, unknown>)) {
        if (!ov || typeof ov !== 'object') continue;
        const o = ov as Record<string, unknown>;
        const entry: { extraHours?: number; overrideAmount?: number; note?: string } = {};
        if (o.extraHours !== undefined && Number.isFinite(Number(o.extraHours))) {
          entry.extraHours = Number(o.extraHours);
        }
        if (o.overrideAmount !== undefined && Number.isFinite(Number(o.overrideAmount))) {
          entry.overrideAmount = Number(o.overrideAmount);
        }
        if (typeof o.note === 'string' && o.note.trim()) {
          entry.note = o.note.trim();
        }
        if (
          entry.extraHours !== undefined ||
          entry.overrideAmount !== undefined ||
          entry.note !== undefined
        ) {
          cleaned[itemId] = entry;
        }
      }
      if (Object.keys(cleaned).length > 0) {
        payslipOverrides[monthKey] = cleaned;
      }
    }
  }

  return {
    version: 1,
    general,
    salary,
    attendance,
    payslipOverrides,
  };
}

export function loadAppState(): AppState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return structuredClone(DEFAULT_APP_STATE);
  }

  try {
    const primary = window.localStorage.getItem(STORAGE_KEY);
    if (primary) {
      const parsed = JSON.parse(primary);
      return migrateLegacyState(parsed);
    }

    // Attempt legacy key migration
    for (const legacyKey of LEGACY_KEYS) {
      const legacyRaw = window.localStorage.getItem(legacyKey);
      if (legacyRaw) {
        const parsed = JSON.parse(legacyRaw);
        const migrated = migrateLegacyState(parsed);
        saveAppState(migrated);
        return migrated;
      }
    }
  } catch {
    // Fallback cleanly if storage is corrupted
  }

  return structuredClone(DEFAULT_APP_STATE);
}

export function saveAppState(state: AppState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage quota exceeded or unavailable
  }
}

export function validateJsonBackup(text: string): {
  valid: boolean;
  error?: string;
  state?: AppState;
} {
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { valid: false, error: 'File JSON không đúng cấu trúc đối tượng dữ liệu.' };
    }
    const obj = parsed as Record<string, unknown>;
    const hasExpectedShape =
      'attendance' in obj ||
      'salary' in obj ||
      'general' in obj ||
      'days' in obj ||
      'records' in obj ||
      'salaryConfig' in obj;

    if (!hasExpectedShape) {
      return {
        valid: false,
        error: 'File JSON thiếu các trường dữ liệu chấm công hoặc cấu hình lương hợp lệ.',
      };
    }

    const migrated = migrateLegacyState(parsed);
    return { valid: true, state: migrated };
  } catch {
    return { valid: false, error: 'Không thể đọc file JSON. Vui lòng kiểm tra định dạng.' };
  }
}

export function buildAttendanceCsv(
  year: number,
  month: number,
  attendance: Record<string, DayRecord>
): string {
  const days = getMonthDays(year, month);
  const headers = [
    'Ngày dương',
    'Ngày âm',
    'Thứ',
    'Ngày lễ',
    'Ngày công',
    'Ca công',
    'Mã phép',
    'Tăng ca (giờ)',
    'Ca tăng ca',
    'Chủ nhật (giờ)',
    'Ca Chủ nhật',
    'Làm lễ (giờ)',
    'Ca Làm lễ',
    'Ghi chú',
  ];

  const rows = days.map((d) => {
    const rec = attendance[d.date];
    const lunarStr = `${d.lunar.day}/${d.lunar.month}${d.lunar.leap ? ' nhuận' : ''}`;
    const shiftLabel = (s?: ShiftType) => (s === 'night' ? 'Ca đêm' : s === 'day' ? 'Ca ngày' : '');
    const cols = [
      d.date,
      lunarStr,
      d.weekdayShort,
      d.holiday ? d.holiday.name : '',
      rec?.workDays ?? '',
      rec?.workDays ? shiftLabel(rec.shift ?? 'day') : '',
      rec?.leaveCode ?? '',
      rec?.otHours ?? '',
      rec?.otHours ? shiftLabel(rec.otShift ?? rec.shift ?? 'day') : '',
      rec?.sundayHours ?? '',
      rec?.sundayHours ? shiftLabel(rec.sundayShift ?? rec.shift ?? 'day') : '',
      rec?.holidayHours ?? '',
      rec?.holidayHours ? shiftLabel(rec.holidayShift ?? rec.shift ?? 'day') : '',
      rec?.note ?? '',
    ];
    return cols.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',');
  });

  // Add UTF-8 BOM for clean Vietnamese Excel import
  return '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
}

/**
 * Generate realistic sample attendance entries for a month so first-time users can explore
 */
export function buildDemoAttendanceForMonth(year: number, month: number): Record<string, DayRecord> {
  const days = getMonthDays(year, month);
  const records: Record<string, DayRecord> = {};

  for (const d of days) {
    if (d.holiday) continue;
    if (d.dayOfWeek === 0) {
      // One worked Sunday in month
      if (d.dayOfMonth >= 12 && d.dayOfMonth <= 18) {
        records[d.date] = {
          date: d.date,
          sundayHours: 8,
          sundayShift: 'day',
          shift: 'day',
          note: 'Tăng cường Chủ nhật',
        };
      }
      continue;
    }

    if (d.dayOfMonth === 5) {
      records[d.date] = {
        date: d.date,
        leaveCode: 'PN',
        shift: 'day',
        note: 'Nghỉ phép năm có lương',
      };
      continue;
    }

    const isNightWeek = d.dayOfMonth >= 15 && d.dayOfMonth <= 20;
    const ot = d.dayOfMonth % 3 === 0 ? 2 : d.dayOfMonth % 5 === 0 ? 1.5 : 0;

    records[d.date] = {
      date: d.date,
      workDays: 1,
      shift: isNightWeek ? 'night' : 'day',
      ...(ot > 0
        ? {
            otHours: ot,
            otShift: isNightWeek ? 'night' : 'day',
          }
        : {}),
    };
  }

  return records;
}

export function getTodayIsoLocal(): string {
  const now = new Date();
  return formatIsoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}
