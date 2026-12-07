import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_APP_STATE, AppState } from '../types/attendance';
import { calculateAnnualLeaveUsed, calculateMonthTotals, calculatePayslip } from './payroll';
import { buildAttendanceCsv, migrateLegacyState, validateJsonBackup } from './storage';

test('calculateMonthTotals distinguishes day vs night shifts and leave codes accurately', () => {
  const state: AppState = {
    ...structuredClone(DEFAULT_APP_STATE),
    attendance: {
      '2026-11-02': { date: '2026-11-02', workDays: 1, shift: 'day', otHours: 2, otShift: 'day' },
      '2026-11-03': { date: '2026-11-03', workDays: 1, shift: 'night', otHours: 3, otShift: 'night' },
      '2026-11-04': { date: '2026-11-04', leaveCode: 'PN' },
      '2026-11-05': { date: '2026-11-05', leaveCode: 'VR' },
      '2026-11-08': { date: '2026-11-08', sundayHours: 8, sundayShift: 'day' },
      '2026-11-24': { date: '2026-11-24', holidayHours: 8, holidayShift: 'night' },
    },
  };

  const summary = calculateMonthTotals(2026, 11, state.attendance);
  assert.equal(summary.dayWorkDays, 1);
  assert.equal(summary.nightWorkDays, 1);
  assert.equal(summary.totalWorkDays, 2);
  assert.equal(summary.pnDays, 1);
  assert.equal(summary.vrDays, 1);
  assert.equal(summary.paidLeaveDays, 1);
  assert.equal(summary.unpaidLeaveDays, 1);
  assert.deepEqual(summary.diligenceDisqualifiedDates, ['2026-11-05']);
  assert.equal(summary.otDayHours, 2);
  assert.equal(summary.otNightHours, 3);
  assert.equal(summary.sundayDayHours, 8);
  assert.equal(summary.holidayNightHours, 8);
  assert.equal(calculateAnnualLeaveUsed(2026, state.attendance), 1);
});

test('calculatePayslip computes 8 OT tiers, diligence loss, BHXH 10.5%, BHYT 4.5% arrears, and line overrides', () => {
  const state: AppState = {
    ...structuredClone(DEFAULT_APP_STATE),
    salary: {
      ...structuredClone(DEFAULT_APP_STATE.salary),
      baseSalary: 5_200_000,
      insuranceSalary: 5_000_000,
      calculationMode: 'fixed',
      fixedStandardDays: 26,
      hoursPerDay: 8,
      allowances: {
        position: 0,
        diligence: 500_000,
        transport: 0,
        meal: 0,
        housing: 0,
        toxic: 0,
      },
      unionFee: 25_000,
      enablePitTax: false,
    },
    attendance: {
      '2026-11-02': { date: '2026-11-02', workDays: 1, shift: 'night', otHours: 2, otShift: 'day' },
    },
    payslipOverrides: {
      '2026-11': {
        ot_day_normal: { extraHours: 2 },
        other_bonus: { overrideAmount: 300_000 },
      },
    },
  };

  // dailyRate = 5,200,000 / 26 = 200,000; hourlyRate = 25,000
  const payslip = calculatePayslip(2026, 11, state);
  assert.equal(payslip.groups.overtime.length, 8);

  const workItem = payslip.groups.salary.find((i) => i.id === 'salary_work');
  assert.equal(workItem?.amount, 200_000);

  const diligenceItem = payslip.groups.salary.find((i) => i.id === 'allowance_diligence');
  assert.equal(diligenceItem?.amount, 500_000);

  // OT Day Normal: 2 base + 2 extra = 4h * 25,000 * 150% = 150,000
  const otDayNormal = payslip.groups.overtime.find((i) => i.id === 'ot_day_normal');
  assert.equal(otDayNormal?.effectiveHours, 4);
  assert.equal(otDayNormal?.amount, 150_000);
  assert.equal(otDayNormal?.isOverridden, true);

  // Night shift allowance: 1 night day = 8h * 25,000 * 30% = 60,000
  const nightAllowance = payslip.groups.overtime.find((i) => i.id === 'ot_night_allowance');
  assert.equal(nightAllowance?.amount, 60_000);

  // Bonus overridden to 300,000
  const bonus = payslip.groups.other.find((i) => i.id === 'other_bonus');
  assert.equal(bonus?.amount, 300_000);

  // BHXH 10.5% of 5,000,000 = 525,000
  const bhxh = payslip.groups.deductions.find((i) => i.id === 'ded_bhxh');
  assert.equal(bhxh?.amount, 525_000);

  // VR/PB/KP >= 14 days triggers BHYT 4.5% arrears (225,000) & cancels diligence (0)
  for (let d = 3; d <= 16; d++) {
    const iso = `2026-11-${String(d).padStart(2, '0')}`;
    state.attendance[iso] = { date: iso, leaveCode: 'VR' };
  }
  const payslipWithArrears = calculatePayslip(2026, 11, state);
  assert.equal(payslipWithArrears.bhytArrearsTriggered, true);
  assert.equal(
    payslipWithArrears.groups.salary.find((i) => i.id === 'allowance_diligence')?.amount,
    0
  );
  assert.equal(
    payslipWithArrears.groups.deductions.find((i) => i.id === 'ded_bhyt_arrears')?.amount,
    225_000
  );
});

test('validateJsonBackup & buildAttendanceCsv handle valid and invalid inputs safely', () => {
  const bad = validateJsonBackup('{"foo": 123}');
  assert.equal(bad.valid, false);

  const valid = validateJsonBackup(JSON.stringify(DEFAULT_APP_STATE));
  assert.equal(valid.valid, true);
  assert.equal(valid.state?.general.annualLeaveQuota, 12);

  const csv = buildAttendanceCsv(2026, 11, {
    '2026-11-02': { date: '2026-11-02', workDays: 1, shift: 'day', otHours: 2 },
  });
  assert.match(csv, /2026-11-02/);
  assert.match(csv, /Ngày công/);
});

test('skillSalary combines with baseSalary, vrDeductionRules deducts tiered VR amounts, and custom/renamed allowances apply', () => {
  const state: AppState = {
    ...structuredClone(DEFAULT_APP_STATE),
    salary: {
      ...structuredClone(DEFAULT_APP_STATE.salary),
      baseSalary: 6_000_000,
      skillSalary: 1_800_000, // Combined = 7,800,000 -> daily = 300,000, hourly = 37,500
      calculationMode: 'fixed',
      fixedStandardDays: 26,
      hoursPerDay: 8,
      allowances: {
        position: 0,
        diligence: 500_000,
        transport: 0,
        meal: 0,
        housing: 0,
        toxic: 0,
      },
      allowanceLabels: {
        ...DEFAULT_APP_STATE.salary.allowanceLabels,
        position: 'Phụ cấp tổ trưởng',
      },
      customAllowances: [
        { id: 'al_1', name: 'Phụ cấp con nhỏ', amount: 250_000 },
      ],
      vrDeductionRules: [
        { id: 'vr_1', days: 1, deductAmount: 200_000 },
        { id: 'vr_2', days: 2, deductAmount: 500_000 },
      ],
      enablePitTax: false,
    },
    attendance: {
      '2026-11-02': { date: '2026-11-02', workDays: 1, shift: 'day', otHours: 2, otShift: 'day' },
      '2026-11-03': { date: '2026-11-03', leaveCode: 'VR' },
    },
  };

  const payslip = calculatePayslip(2026, 11, state);
  assert.equal(payslip.effectiveBaseSalary, 7_800_000);
  assert.equal(payslip.dailyRate, 300_000);
  assert.equal(payslip.hourlyRate, 37_500);

  // 1 work day = 230,769 (CB) + 69,231 (Tay nghề) = 300,000
  assert.equal(payslip.groups.salary.find((i) => i.id === 'salary_work')?.amount, 230_769);
  assert.equal(payslip.groups.salary.find((i) => i.id === 'salary_skill')?.amount, 69_231);
  // 2h day OT @ 150% of 37,500 = 112,500
  assert.equal(payslip.groups.overtime.find((i) => i.id === 'ot_day_normal')?.amount, 112_500);
  // 1 day VR -> deducted 200,000 from 500,000 = 300,000
  assert.equal(payslip.diligenceStatus.mode, 'partial');
  assert.equal(payslip.diligenceStatus.deductedAmount, 200_000);
  assert.equal(payslip.groups.salary.find((i) => i.id === 'allowance_diligence')?.amount, 300_000);
  // Renamed allowance & custom allowance
  assert.equal(
    payslip.groups.salary.find((i) => i.id === 'allowance_position')?.label,
    'Phụ cấp tổ trưởng'
  );
  const customItem = payslip.groups.salary.find((i) => i.id === 'allowance_custom_al_1');
  assert.equal(customItem?.label, 'Phụ cấp con nhỏ');
  assert.equal(customItem?.amount, 250_000);

  // Adding a 2nd VR day triggers tier 2 (deducts 500,000 -> 0 remaining)
  state.attendance['2026-11-04'] = { date: '2026-11-04', leaveCode: 'VR' };
  const payslip2 = calculatePayslip(2026, 11, state);
  assert.equal(payslip2.diligenceStatus.mode, 'lost');
  assert.equal(payslip2.groups.salary.find((i) => i.id === 'allowance_diligence')?.amount, 0);

  // JSON roundtrip preserves all new fields
  const roundtrip = validateJsonBackup(JSON.stringify(state));
  assert.equal(roundtrip.valid, true);
  assert.equal(roundtrip.state?.salary.skillSalary, 1_800_000);
  assert.equal(roundtrip.state?.salary.customAllowances.length, 1);
  assert.equal(roundtrip.state?.salary.vrDeductionRules.length, 2);
});

test('mealEnabled/mealMode and otMealEnabled (> 2h and >= 2h) compute accurately', () => {
  const state: AppState = {
    ...structuredClone(DEFAULT_APP_STATE),
    salary: {
      ...structuredClone(DEFAULT_APP_STATE.salary),
      mealEnabled: false,
      mealMode: 'daily',
      mealPerDay: 30_000,
      otMealEnabled: true,
      otMealThresholdHours: 2,
      otMealCondition: 'gt',
      otMealAmountPerDay: 25_000,
      enablePitTax: false,
    },
    attendance: {
      '2026-11-02': { date: '2026-11-02', workDays: 1, otHours: 2 },
      '2026-11-03': { date: '2026-11-03', workDays: 1, otHours: 3 },
      '2026-11-04': { date: '2026-11-04', workDays: 1, otHours: 2.5 },
    },
  };

  // mealEnabled = false -> 0 meal, otMealCondition = 'gt' -> 2 qualifying days (3h & 2.5h) = 50,000
  const p1 = calculatePayslip(2026, 11, state);
  assert.equal(p1.groups.salary.find((i) => i.id === 'allowance_meal'), undefined);
  assert.equal(p1.groups.other.find((i) => i.id === 'allowance_meal')?.amount, 0);
  assert.equal(p1.groups.other.find((i) => i.id === 'allowance_ot_meal')?.amount, 50_000);

  // Enable daily meal (3 work days * 30,000 = 90,000) and switch OT condition to 'gte' (3 days * 25,000 = 75,000)
  state.salary.mealEnabled = true;
  state.salary.otMealCondition = 'gte';
  const p2 = calculatePayslip(2026, 11, state);
  assert.equal(p2.groups.other.find((i) => i.id === 'allowance_meal')?.amount, 90_000);
  assert.equal(p2.groups.other.find((i) => i.id === 'allowance_ot_meal')?.amount, 75_000);

  const roundtrip = validateJsonBackup(JSON.stringify(state));
  assert.equal(roundtrip.valid, true);
  assert.equal(roundtrip.state?.salary.mealMode, 'daily');
  assert.equal(roundtrip.state?.salary.otMealEnabled, true);
  assert.equal(roundtrip.state?.salary.otMealCondition, 'gte');
});

test('default mealMode is daily, counts only actual worked days, preserves explicit monthly on migration, and sets table display fields', () => {
  assert.equal(DEFAULT_APP_STATE.salary.mealMode, 'daily');

  const state: AppState = {
    ...structuredClone(DEFAULT_APP_STATE),
    salary: {
      ...structuredClone(DEFAULT_APP_STATE.salary),
      enablePitTax: false,
    },
    attendance: {
      '2026-11-02': { date: '2026-11-02', workDays: 1, otHours: 2 },
      '2026-11-03': { date: '2026-11-03', workDays: 0.5, leaveCode: 'PN' },
      '2026-11-04': { date: '2026-11-04', leaveCode: 'PL' },
      '2026-11-08': { date: '2026-11-08', sundayHours: 8 },
    },
    payslipOverrides: {
      '2026-11': {
        ot_day_normal: { extraHours: 1.5 },
      },
    },
  };

  // Actual worked days = 1 + 0.5 = 1.5 (PN, PL, and Sunday-only hours do NOT count toward meal allowance)
  const payslip = calculatePayslip(2026, 11, state);
  const mealItem = payslip.groups.other.find((i) => i.id === 'allowance_meal');
  assert.equal(mealItem?.amount, 45_000);
  assert.equal(mealItem?.quantityText, '1.5 công');
  assert.match(mealItem?.unitPriceText ?? '', /30\.000/);

  // Overridden OT hours reflected in print table quantityText
  const otItem = payslip.groups.overtime.find((i) => i.id === 'ot_day_normal');
  assert.equal(otItem?.quantityText, '3.5 giờ');

  // Legacy migration defaults missing mealMode to 'daily', keeps explicit 'monthly'
  const migratedMissing = migrateLegacyState({ salary: { baseSalary: 6_000_000 } });
  assert.equal(migratedMissing.salary.mealMode, 'daily');

  const migratedMonthly = migrateLegacyState({ salary: { mealMode: 'monthly' } });
  assert.equal(migratedMonthly.salary.mealMode, 'monthly');
});

test('otHourPresets defaults, sanitization, and JSON backup roundtrip work cleanly', () => {
  assert.deepEqual(DEFAULT_APP_STATE.general.otHourPresets, [1, 2, 3, 4, 8]);

  const migratedDefault = migrateLegacyState({ general: { employeeName: 'Test' } });
  assert.deepEqual(migratedDefault.general.otHourPresets, [1, 2, 3, 4, 8]);

  const sanitized = migrateLegacyState({
    general: { otHourPresets: [1.5, -2, 0, 2, 1.5, 3.255, 30, 6] },
  });
  assert.deepEqual(sanitized.general.otHourPresets, [1.5, 2, 3.26, 6]);

  const roundtrip = validateJsonBackup(JSON.stringify(sanitized));
  assert.equal(roundtrip.valid, true);
  assert.deepEqual(roundtrip.state?.general.otHourPresets, [1.5, 2, 3.26, 6]);
});


