import { useEffect, useState } from 'react';
import {
  Banknote,
  Calendar,
  Check,
  Moon,
  Pencil,
  Plus,
  RotateCcw,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import {
  DayRecord,
  DEFAULT_OT_HOUR_PRESETS,
  LEAVE_CODES,
  LeaveCode,
  ShiftType,
} from '../types/attendance';
import { MonthDayMeta } from '../utils/payroll';
import { sanitizeOtHourPresets } from '../utils/storage';

export type EntryFocusField = 'work' | 'ot' | 'sunday' | 'holiday';

interface DayEntrySheetProps {
  dayMeta: MonthDayMeta | null;
  record?: DayRecord;
  initialField: EntryFocusField;
  isPayday: boolean;
  isToday: boolean;
  otHourPresets?: number[];
  onUpdateOtPresets?: (presets: number[]) => void;
  onClose: () => void;
  onSave: (date: string, nextRecord: DayRecord | null) => void;
}

const LEAVE_LIST: LeaveCode[] = ['PN', 'PL', 'VR', 'PB', 'KP'];
const HOUR_PRESETS = [1, 2, 3, 4, 8];

export function DayEntrySheet({
  dayMeta,
  record,
  initialField,
  isPayday,
  isToday,
  otHourPresets = DEFAULT_OT_HOUR_PRESETS,
  onUpdateOtPresets,
  onClose,
  onSave,
}: DayEntrySheetProps) {
  const [activeTab, setActiveTab] = useState<EntryFocusField>(initialField);
  const [workDays, setWorkDays] = useState<string>('');
  const [workShift, setWorkShift] = useState<ShiftType>('day');
  const [leaveCode, setLeaveCode] = useState<LeaveCode | undefined>(undefined);

  const [otHours, setOtHours] = useState<string>('');
  const [otShift, setOtShift] = useState<ShiftType>('day');

  const [sundayHours, setSundayHours] = useState<string>('');
  const [sundayShift, setSundayShift] = useState<ShiftType>('day');

  const [holidayHours, setHolidayHours] = useState<string>('');
  const [holidayShift, setHolidayShift] = useState<ShiftType>('day');

  const [note, setNote] = useState<string>('');
  const [editingPresets, setEditingPresets] = useState(false);
  const [presetDrafts, setPresetDrafts] = useState<string[]>(() =>
    otHourPresets.map(String)
  );
  const [presetError, setPresetError] = useState<string | null>(null);

  useEffect(() => {
    if (!dayMeta) return;
    setActiveTab(initialField);
    setEditingPresets(false);
    setPresetError(null);
    setPresetDrafts(otHourPresets.map(String));
    const baseShift = record?.shift ?? 'day';
    setWorkDays(record?.workDays ? String(record.workDays) : '');
    setWorkShift(baseShift);
    setLeaveCode(record?.leaveCode);

    setOtHours(record?.otHours ? String(record.otHours) : '');
    setOtShift(record?.otShift ?? baseShift);

    setSundayHours(record?.sundayHours ? String(record.sundayHours) : '');
    setSundayShift(record?.sundayShift ?? baseShift);

    setHolidayHours(record?.holidayHours ? String(record.holidayHours) : '');
    setHolidayShift(record?.holidayShift ?? baseShift);

    setNote(record?.note ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayMeta, record, initialField]);

  if (!dayMeta) return null;

  const parseNum = (v: string): number | undefined => {
    const cleaned = v.replace(',', '.').trim();
    if (!cleaned) return undefined;
    const n = Number(cleaned);
    return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : undefined;
  };

  const handleSave = () => {
    const w = parseNum(workDays);
    const ot = parseNum(otHours);
    const sun = parseNum(sundayHours);
    const hol = parseNum(holidayHours);
    const trimmedNote = note.trim();

    if (!w && !ot && !sun && !hol && !leaveCode && !trimmedNote) {
      onSave(dayMeta.date, null);
      return;
    }

    const next: DayRecord = {
      date: dayMeta.date,
      shift: workShift,
    };
    if (w) next.workDays = w;
    if (leaveCode) next.leaveCode = leaveCode;
    if (ot) {
      next.otHours = ot;
      next.otShift = otShift;
    }
    if (sun) {
      next.sundayHours = sun;
      next.sundayShift = sundayShift;
    }
    if (hol) {
      next.holidayHours = hol;
      next.holidayShift = holidayShift;
    }
    if (trimmedNote) next.note = trimmedNote;

    onSave(dayMeta.date, next);
  };

  const handleQuickWork = (val: number) => {
    setWorkDays(String(val));
    if (val >= 1) {
      setLeaveCode(undefined);
    }
  };

  const handleQuickSaveWork = (val: number | null) => {
    if (val === null) {
      setWorkDays('');
      setLeaveCode(undefined);
      return;
    }
    const ot = parseNum(otHours);
    const sun = parseNum(sundayHours);
    const hol = parseNum(holidayHours);
    const trimmedNote = note.trim();

    const next: DayRecord = {
      date: dayMeta.date,
      shift: workShift,
      workDays: val,
    };
    if (val < 1 && leaveCode) next.leaveCode = leaveCode;
    if (ot) {
      next.otHours = ot;
      next.otShift = otShift;
    }
    if (sun) {
      next.sundayHours = sun;
      next.sundayShift = sundayShift;
    }
    if (hol) {
      next.holidayHours = hol;
      next.holidayShift = holidayShift;
    }
    if (trimmedNote) next.note = trimmedNote;
    onSave(dayMeta.date, next);
  };

  const openPresetEditor = () => {
    setPresetDrafts(otHourPresets.map(String));
    setPresetError(null);
    setEditingPresets(true);
  };

  const handleSavePresets = () => {
    const parsedNums: number[] = [];
    for (const draft of presetDrafts) {
      const n = parseNum(draft);
      if (n !== undefined && n > 0 && n <= 24) {
        parsedNums.push(n);
      }
    }
    if (parsedNums.length === 0) {
      setPresetError('Nhập ít nhất 1 mức giờ hợp lệ (lớn hơn 0 và tối đa 24 giờ).');
      return;
    }
    const cleaned = sanitizeOtHourPresets(parsedNums);
    onUpdateOtPresets?.(cleaned);
    setEditingPresets(false);
    setPresetError(null);
  };

  const renderShiftToggle = (
    value: ShiftType,
    onChange: (s: ShiftType) => void,
    labelPrefix: string
  ) => (
    <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-200/70">
      <button
        type="button"
        onClick={() => onChange('day')}
        aria-label={`${labelPrefix} Ca ngày`}
        className={`min-h-[44px] rounded-xl px-3 flex items-center justify-center gap-2 text-sm font-semibold transition-all ${
          value === 'day'
            ? 'bg-white text-amber-800 shadow-sm'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <Sun className="w-4 h-4 text-amber-500" />
        <span>Ca ngày</span>
      </button>
      <button
        type="button"
        onClick={() => onChange('night')}
        aria-label={`${labelPrefix} Ca đêm`}
        className={`min-h-[44px] rounded-xl px-3 flex items-center justify-center gap-2 text-sm font-semibold transition-all ${
          value === 'night'
            ? 'bg-indigo-900 text-white shadow-sm'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <Moon className="w-4 h-4" />
        <span>Ca đêm</span>
      </button>
    </div>
  );

  const [y, m, d] = dayMeta.date.split('-');

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-900/40 backdrop-blur-sm p-0 md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="day-sheet-title"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full md:max-w-lg ios-glass rounded-t-3xl md:rounded-3xl max-h-[90dvh] flex flex-col overflow-hidden animate-sheet-up bg-white/90">
        {/* Drag Handle (Mobile) */}
        <div className="md:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-300" />
        </div>

        {/* Header */}
        <div className="px-5 pt-3 md:pt-5 pb-3 border-b border-slate-200/70 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 id="day-sheet-title" className="text-lg font-bold text-slate-900 tabular-nums">
                {dayMeta.weekdayShort}, {d}/{m}/{y}
              </h2>
              {isToday && (
                <span className="text-xs font-semibold text-emerald-700">· Hôm nay</span>
              )}
              {isPayday && (
                <span className="text-xs font-semibold text-sky-700 inline-flex items-center gap-1">
                  · <Banknote className="w-3.5 h-3.5" /> Ngày nhận lương
                </span>
              )}
            </div>
            <div className="mt-1 flex items-center gap-2 text-xs text-slate-500 flex-wrap">
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                Âm lịch: {dayMeta.lunar.day}/{dayMeta.lunar.month}
                {dayMeta.lunar.leap ? ' (nhuận)' : ''}
              </span>
              {dayMeta.holiday && (
                <span className="text-rose-600 font-semibold">· {dayMeta.holiday.name}</span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ chấm công"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Field Switcher Tabs */}
        <div className="px-5 pt-3">
          <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-slate-100">
            {(
              [
                { id: 'work', label: 'Ngày công' },
                { id: 'ot', label: 'Tăng ca' },
                { id: 'sunday', label: 'Chủ nhật' },
                { id: 'holiday', label: 'Làm lễ' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[44px] rounded-xl text-xs font-semibold transition-all whitespace-nowrap px-2 ${
                  activeTab === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {activeTab === 'work' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2">
                  Chấm nhanh ngày công
                </label>
                <div className="grid grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => handleQuickWork(1)}
                    className={`min-h-[44px] rounded-xl font-semibold text-sm border transition-all ${
                      workDays === '1'
                        ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                        : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    1 công
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickWork(0.5)}
                    className={`min-h-[44px] rounded-xl font-semibold text-sm border transition-all ${
                      workDays === '0.5'
                        ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                        : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    0.5 công
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickSaveWork(1)}
                    className="min-h-[44px] rounded-xl font-semibold text-sm bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
                  >
                    Lưu 1
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWorkDays('');
                      setLeaveCode(undefined);
                    }}
                    className="min-h-[44px] rounded-xl font-semibold text-sm border border-rose-200 text-rose-600 bg-rose-50/70 hover:bg-rose-100 transition-colors"
                  >
                    Xóa công
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="custom-work-input" className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Số công tùy chỉnh
                </label>
                <input
                  id="custom-work-input"
                  type="number"
                  step="0.1"
                  min="0"
                  max="3"
                  inputMode="decimal"
                  value={workDays}
                  onChange={(e) => setWorkDays(e.target.value)}
                  placeholder="Ví dụ: 1, 0.5, 0.75"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-slate-200 text-slate-900 font-mono-num text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2">
                  Ca làm việc
                </label>
                {renderShiftToggle(workShift, setWorkShift, 'Ngày công')}
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-600">
                    Mã phép nghỉ (5 loại)
                  </span>
                  {leaveCode && (
                    <button
                      type="button"
                      onClick={() => setLeaveCode(undefined)}
                      className="text-xs font-medium text-rose-600 hover:underline min-h-[32px] px-2"
                    >
                      Bỏ chọn phép
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {LEAVE_LIST.map((code) => {
                    const info = LEAVE_CODES[code];
                    const selected = leaveCode === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => {
                          setLeaveCode(selected ? undefined : code);
                          if (!selected && parseNum(workDays) === 1) {
                            setWorkDays('');
                          }
                        }}
                        className={`min-h-[48px] rounded-xl border px-1 py-1.5 flex flex-col items-center justify-center transition-all ${
                          selected
                            ? info.paid
                              ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                              : 'bg-rose-600 text-white border-rose-600 shadow-sm'
                            : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <span className="text-sm font-bold">{code}</span>
                        <span
                          className={`text-[10px] leading-tight truncate max-w-full ${
                            selected ? 'text-white/90' : 'text-slate-500'
                          }`}
                        >
                          {info.paid ? 'Hưởng lương' : 'Trừ CC'}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {leaveCode && (
                  <p className="mt-2 text-xs text-slate-600">
                    <span className="font-semibold text-slate-800">
                      {LEAVE_CODES[leaveCode].label}:
                    </span>{' '}
                    {LEAVE_CODES[leaveCode].description}
                  </p>
                )}
              </div>
            </div>
          )}

          {activeTab === 'ot' && (
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-semibold text-slate-600">
                    Chọn nhanh giờ tăng ca (Ngày thường)
                  </span>
                  {onUpdateOtPresets && (
                    <button
                      type="button"
                      data-testid="edit-ot-presets-btn"
                      onClick={() => {
                        if (editingPresets) {
                          setEditingPresets(false);
                          setPresetError(null);
                        } else {
                          openPresetEditor();
                        }
                      }}
                      aria-label="Sửa giờ chọn nhanh tăng ca"
                      aria-expanded={editingPresets}
                      className={`min-h-[36px] px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0 ${
                        editingPresets
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{editingPresets ? 'Đang sửa' : 'Sửa'}</span>
                    </button>
                  )}
                </div>

                {editingPresets ? (
                  <div
                    data-testid="ot-presets-editor"
                    className="p-3 rounded-2xl bg-slate-100/80 border border-slate-200 space-y-3"
                  >
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {presetDrafts.map((val, idx) => (
                        <div key={idx} className="flex items-center gap-1">
                          <div className="relative flex-1">
                            <input
                              type="number"
                              step="0.5"
                              min="0.25"
                              max="24"
                              inputMode="decimal"
                              aria-label={`Mức giờ chọn nhanh ${idx + 1}`}
                              value={val}
                              onChange={(e) => {
                                const next = [...presetDrafts];
                                next[idx] = e.target.value;
                                setPresetDrafts(next);
                                setPresetError(null);
                              }}
                              className="w-full min-h-[42px] pl-2.5 pr-7 rounded-xl bg-white border border-slate-200 font-mono-num text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                            />
                            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-medium text-slate-400">
                              h
                            </span>
                          </div>
                          {presetDrafts.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setPresetDrafts((prev) => prev.filter((_, i) => i !== idx))
                              }
                              aria-label={`Xóa mức giờ ${idx + 1}`}
                              className="min-h-[42px] min-w-[36px] rounded-xl border border-rose-200 bg-white text-rose-500 hover:bg-rose-50 flex items-center justify-center shrink-0"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      ))}

                      {presetDrafts.length < 8 && (
                        <button
                          type="button"
                          onClick={() => setPresetDrafts((prev) => [...prev, ''])}
                          className="min-h-[42px] rounded-xl border border-dashed border-slate-300 bg-white/80 hover:bg-white text-slate-600 text-xs font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Thêm mức</span>
                        </button>
                      )}
                    </div>

                    {presetError && (
                      <p className="text-xs font-medium text-rose-600">{presetError}</p>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setPresetDrafts(DEFAULT_OT_HOUR_PRESETS.map(String));
                          setPresetError(null);
                        }}
                        className="min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Mặc định</span>
                      </button>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPresets(false);
                            setPresetError(null);
                          }}
                          className="min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          data-testid="save-ot-presets-btn"
                          onClick={handleSavePresets}
                          className="min-h-[38px] px-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Lưu</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {otHourPresets.map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => setOtHours(String(h))}
                        className={`min-h-[44px] rounded-xl font-semibold text-sm border transition-all font-mono-num ${
                          otHours === String(h)
                            ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                            : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {h} giờ
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setOtHours('')}
                      className="min-h-[44px] rounded-xl font-semibold text-sm border border-rose-200 text-rose-600 bg-rose-50/70 hover:bg-rose-100 transition-colors"
                    >
                      Xóa
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="custom-ot-input" className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Số giờ tăng ca tùy chỉnh
                </label>
                <input
                  id="custom-ot-input"
                  type="number"
                  step="0.5"
                  min="0"
                  max="24"
                  inputMode="decimal"
                  value={otHours}
                  onChange={(e) => setOtHours(e.target.value)}
                  placeholder="Ví dụ: 1.5, 2, 3.5"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-slate-200 text-slate-900 font-mono-num text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2">
                  Ca tăng ca (150% Ngày / 210% Đêm)
                </label>
                {renderShiftToggle(otShift, setOtShift, 'Tăng ca')}
              </div>
            </div>
          )}

          {activeTab === 'sunday' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2">
                  Chọn nhanh giờ làm Chủ nhật
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {HOUR_PRESETS.map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => setSundayHours(String(h))}
                      className={`min-h-[44px] rounded-xl font-semibold text-sm border transition-all font-mono-num ${
                        sundayHours === String(h)
                          ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                          : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {h} giờ
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setSundayHours('')}
                    className="min-h-[44px] rounded-xl font-semibold text-sm border border-rose-200 text-rose-600 bg-rose-50/70 hover:bg-rose-100 transition-colors"
                  >
                    Xóa
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="custom-sun-input" className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Số giờ làm Chủ nhật tùy chỉnh
                </label>
                <input
                  id="custom-sun-input"
                  type="number"
                  step="0.5"
                  min="0"
                  max="24"
                  inputMode="decimal"
                  value={sundayHours}
                  onChange={(e) => setSundayHours(e.target.value)}
                  placeholder="Ví dụ: 4, 8, 10"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-slate-200 text-slate-900 font-mono-num text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2">
                  Ca làm Chủ nhật (200% Ngày / 270% Đêm)
                </label>
                {renderShiftToggle(sundayShift, setSundayShift, 'Chủ nhật')}
              </div>
            </div>
          )}

          {activeTab === 'holiday' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2">
                  Chọn nhanh giờ làm Ngày lễ
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {HOUR_PRESETS.map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => setHolidayHours(String(h))}
                      className={`min-h-[44px] rounded-xl font-semibold text-sm border transition-all font-mono-num ${
                        holidayHours === String(h)
                          ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                          : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {h} giờ
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setHolidayHours('')}
                    className="min-h-[44px] rounded-xl font-semibold text-sm border border-rose-200 text-rose-600 bg-rose-50/70 hover:bg-rose-100 transition-colors"
                  >
                    Xóa
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="custom-hol-input" className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Số giờ làm Ngày lễ tùy chỉnh
                </label>
                <input
                  id="custom-hol-input"
                  type="number"
                  step="0.5"
                  min="0"
                  max="24"
                  inputMode="decimal"
                  value={holidayHours}
                  onChange={(e) => setHolidayHours(e.target.value)}
                  placeholder="Ví dụ: 8, 12"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-slate-200 text-slate-900 font-mono-num text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2">
                  Ca làm Ngày lễ (300% Ngày / 400% Đêm)
                </label>
                {renderShiftToggle(holidayShift, setHolidayShift, 'Làm lễ')}
              </div>
            </div>
          )}

          {/* Note input */}
          <div>
            <label htmlFor="day-note-input" className="block text-xs font-semibold text-slate-600 mb-1.5">
              Ghi chú (tùy chọn)
            </label>
            <input
              id="day-note-input"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ví dụ: Làm chuyền 2, đổi ca..."
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-slate-200 text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="p-4 border-t border-slate-200/70 bg-white/80 flex items-center gap-3 pb-safe">
          <button
            type="button"
            onClick={() => onSave(dayMeta.date, null)}
            aria-label="Xóa toàn bộ chấm công ngày này"
            className="min-h-[44px] px-4 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 font-semibold text-sm inline-flex items-center gap-1.5 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            <span>Xóa ngày</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="flex-1 min-h-[44px] px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm transition-colors shadow-sm"
          >
            Lưu chấm công
          </button>
        </div>
      </div>
    </div>
  );
}
