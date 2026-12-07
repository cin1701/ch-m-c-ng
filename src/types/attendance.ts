export type ShiftType = 'day' | 'night';

export type LeaveCode = 'PN' | 'PL' | 'VR' | 'PB' | 'KP';

export interface LeaveCodeInfo {
  code: LeaveCode;
  label: string;
  paid: boolean;
  affectsDiligence: boolean;
  description: string;
}

export const LEAVE_CODES: Record<LeaveCode, LeaveCodeInfo> = {
  PN: {
    code: 'PN',
    label: 'Phép năm',
    paid: true,
    affectsDiligence: false,
    description: 'Hưởng 100% lương · Không trừ chuyên cần',
  },
  PL: {
    code: 'PL',
    label: 'Phép lễ / Hiếu hỉ',
    paid: true,
    affectsDiligence: false,
    description: 'Hưởng 100% lương · Không trừ chuyên cần',
  },
  VR: {
    code: 'VR',
    label: 'Việc riêng',
    paid: false,
    affectsDiligence: true,
    description: 'Không lương · Trừ chuyên cần',
  },
  PB: {
    code: 'PB',
    label: 'Phép bệnh',
    paid: false,
    affectsDiligence: true,
    description: 'Nghỉ ốm · Trừ chuyên cần',
  },
  KP: {
    code: 'KP',
    label: 'Không phép',
    paid: false,
    affectsDiligence: true,
    description: 'Nghỉ không phép · Trừ công & chuyên cần',
  },
};

export interface DayRecord {
  date: string; // YYYY-MM-DD
  workDays?: number; // 0.5, 1, or custom
  otHours?: number; // Tăng ca ngày thường (giờ)
  sundayHours?: number; // Giờ làm Chủ nhật
  holidayHours?: number; // Giờ làm Ngày lễ
  shift?: ShiftType; // Ca mặc định của ngày công ('day' | 'night')
  otShift?: ShiftType; // Ca tăng ca (nếu khác ca ngày công)
  sundayShift?: ShiftType; // Ca làm Chủ nhật
  holidayShift?: ShiftType; // Ca làm Ngày lễ
  leaveCode?: LeaveCode;
  note?: string;
}

export type CalculationMode = 'standard' | 'fixed';

export interface AllowanceConfig {
  position: number; // Phụ cấp chức vụ / trách nhiệm
  diligence: number; // Phụ cấp chuyên cần
  transport: number; // Xăng xe / đi lại
  meal: number; // Ăn trưa / cơm ca
  housing: number; // Nhà ở / điện thoại
  toxic: number; // Độc hại / kỹ năng
}

export type BuiltInAllowanceKey = keyof AllowanceConfig;

export interface CustomAllowanceItem {
  id: string;
  name: string;
  amount: number;
}

export interface VrDeductionRule {
  id: string;
  days: number;
  deductAmount: number;
}

export const DEFAULT_ALLOWANCE_LABELS: Record<BuiltInAllowanceKey, string> = {
  diligence: 'Phụ cấp chuyên cần',
  position: 'Phụ cấp chức vụ / Trách nhiệm',
  meal: 'Phụ cấp ăn trưa / Cơm ca',
  transport: 'Phụ cấp xăng xe / Đi lại',
  housing: 'Phụ cấp nhà ở / Điện thoại',
  toxic: 'Phụ cấp độc hại / Kỹ năng',
};

export interface OvertimeRatesConfig {
  dayNormal: number; // 150
  daySunday: number; // 200
  dayHoliday: number; // 300
  nightAllowance: number; // 30
  nightNormal: number; // 210
  nightSunday: number; // 270
  nightHoliday: number; // 400
  specialRate: number; // 130 (Mức 8 - tùy chỉnh)
}

export type MealMode = 'monthly' | 'daily';
export type OtMealCondition = 'gt' | 'gte';

export interface SalaryConfig {
  baseSalary: number;
  skillSalary: number; // Lương tay nghề (cộng với lương cơ bản để tính công & tăng ca)
  insuranceSalary: number;
  calculationMode: CalculationMode;
  fixedStandardDays: number;
  hoursPerDay: number;
  allowances: AllowanceConfig;
  allowanceLabels: Record<BuiltInAllowanceKey, string>;
  customAllowances: CustomAllowanceItem[];
  vrDeductionRules: VrDeductionRule[];
  mealEnabled: boolean; // Công ty có trả tiền cơm hay không
  mealMode: MealMode; // Theo tháng cố định hay theo ngày đi làm
  mealPerDay: number; // Số tiền cơm / ngày công nếu chọn 'daily'
  otMealEnabled: boolean; // Tăng ca trên 2h có trả tiền hay không
  otMealThresholdHours: number; // Ngưỡng giờ tăng ca (mặc định 2h)
  otMealCondition: OtMealCondition; // 'gt' (> 2h) | 'gte' (>= 2h)
  otMealAmountPerDay: number; // Số tiền trả cho mỗi ngày đạt ngưỡng tăng ca
  overtimeRates: OvertimeRatesConfig;
  bhxhRate: number; // 10.5%
  bhytArrearsRate: number; // 4.5%
  bhytUnpaidThresholdDays: number; // 14 ngày
  unionFee: number; // Công đoàn
  dependents: number; // Số người phụ thuộc giảm trừ gia cảnh
  enablePitTax: boolean;
  defaultOtherBonus: number;
}

export const DEFAULT_OT_HOUR_PRESETS = [1, 2, 3, 4, 8];

export const APP_VERSION_LABEL = 'v1';

export const DEFAULT_REMINDER_DAYS = [1, 2, 3, 4, 5, 6]; // T2 - T7

export interface GeneralConfig {
  employeeName: string;
  companyName: string;
  annualLeaveQuota: number; // Hạn mức phép năm (mặc định 12)
  paydayDay: number; // Ngày nhận lương hàng tháng (mặc định 10)
  reminderEnabled: boolean;
  reminderTime: string; // HH:mm (tương thích ngược)
  reminderDays: number[]; // Các thứ nhắc trong tuần (0 = CN, 1 = T2 ... 6 = T7)
  shiftStartTime: string; // Giờ bắt đầu ca (HH:mm)
  shiftEndTime: string; // Giờ tan ca (HH:mm)
  otHourPresets: number[]; // Các mức chọn nhanh giờ tăng ca ngày thường
}

export interface PayslipItemOverride {
  extraHours?: number;
  overrideAmount?: number;
  note?: string;
}

export type MonthPayslipOverrides = Record<string, PayslipItemOverride>;

export interface AppState {
  version: number;
  general: GeneralConfig;
  salary: SalaryConfig;
  attendance: Record<string, DayRecord>;
  payslipOverrides: Record<string, MonthPayslipOverrides>;
}

export type AppTab = 'attendance' | 'payslip' | 'stats' | 'settings';

export const DEFAULT_GENERAL_CONFIG: GeneralConfig = {
  employeeName: 'Nhân viên',
  companyName: 'Công ty sản xuất',
  annualLeaveQuota: 12,
  paydayDay: 10,
  reminderEnabled: false,
  reminderTime: '17:00',
  reminderDays: [...DEFAULT_REMINDER_DAYS],
  shiftStartTime: '08:00',
  shiftEndTime: '17:00',
  otHourPresets: [...DEFAULT_OT_HOUR_PRESETS],
};

export const DEFAULT_SALARY_CONFIG: SalaryConfig = {
  baseSalary: 7500000,
  skillSalary: 0,
  insuranceSalary: 5500000,
  calculationMode: 'standard',
  fixedStandardDays: 26,
  hoursPerDay: 8,
  allowances: {
    position: 500000,
    diligence: 500000,
    transport: 400000,
    meal: 780000,
    housing: 300000,
    toxic: 0,
  },
  allowanceLabels: { ...DEFAULT_ALLOWANCE_LABELS },
  customAllowances: [],
  vrDeductionRules: [],
  mealEnabled: true,
  mealMode: 'daily',
  mealPerDay: 30000,
  otMealEnabled: false,
  otMealThresholdHours: 2,
  otMealCondition: 'gt',
  otMealAmountPerDay: 25000,
  overtimeRates: {
    dayNormal: 150,
    daySunday: 200,
    dayHoliday: 300,
    nightAllowance: 30,
    nightNormal: 210,
    nightSunday: 270,
    nightHoliday: 400,
    specialRate: 130,
  },
  bhxhRate: 10.5,
  bhytArrearsRate: 4.5,
  bhytUnpaidThresholdDays: 14,
  unionFee: 30000,
  dependents: 0,
  enablePitTax: true,
  defaultOtherBonus: 0,
};

export const DEFAULT_APP_STATE: AppState = {
  version: 1,
  general: DEFAULT_GENERAL_CONFIG,
  salary: DEFAULT_SALARY_CONFIG,
  attendance: {},
  payslipOverrides: {},
};
