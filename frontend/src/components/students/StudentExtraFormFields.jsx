import React from 'react';
import { Check, X, Award, Sparkles } from 'lucide-react';
import {
  STUDY_YEARS,
  getSemestersForYear,
  calculateYearAverageCgpa,
  parseAmbrishBoolean,
} from '../../utils/academicHelpers';

/**
 * Responsive Yes/No selector for "Son of Ambrish" field.
 * Supports both light (leader forms) and dark (self-registration form) themes.
 */
export const SonOfAmbrishField = ({
  value,
  onChange,
  required = false,
  theme = 'light',
  error = '',
}) => {
  const isDark = theme === 'dark';
  const parsed = parseAmbrishBoolean(value);

  const handleSelect = (boolVal) => {
    onChange(boolVal);
  };

  return (
    <div className="w-full space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <label
          className={`text-xs font-bold ${
            isDark ? 'text-slate-300' : 'text-[#4A4A4A] uppercase tracking-wider font-semibold'
          }`}
        >
          Son of Ambrish? {required && '*'}
        </label>
        <span className={`text-[11px] font-medium ${isDark ? 'text-slate-400' : 'text-gray-500'}`}>
          Select Yes or No
        </span>
      </div>

      <div
        className="grid grid-cols-2 gap-2.5 sm:gap-3"
        role="radiogroup"
        aria-label="Is the student a Son of Ambrish?"
      >
        <button
          type="button"
          role="radio"
          aria-checked={parsed === true}
          onClick={() => handleSelect(true)}
          className={`min-h-[48px] sm:min-h-[52px] px-3 sm:px-4 rounded-[14px] border font-bold text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.98] focus:outline-none focus:ring-4 ${
            parsed === true
              ? isDark
                ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-lg shadow-amber-500/20 focus:ring-amber-500/30'
                : 'bg-gold-500 text-white border-gold-500 shadow-soft-sm focus:ring-gold-200'
              : isDark
              ? 'bg-slate-950 text-slate-300 border-slate-700 hover:border-amber-500/60 hover:text-white focus:ring-amber-500/20'
              : 'bg-white text-[#4A4A4A] border-[#DADADA] hover:border-gold-400 hover:bg-gold-50/40 focus:ring-gold-100'
          }`}
        >
          <span
            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
              parsed === true
                ? isDark
                  ? 'bg-slate-950/20 text-slate-950'
                  : 'bg-white/25 text-white'
                : isDark
                ? 'bg-slate-800 text-slate-400'
                : 'bg-gray-100 text-gray-400'
            }`}
          >
            <Check className="w-3.5 h-3.5" />
          </span>
          <span>Yes</span>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={parsed === false}
          onClick={() => handleSelect(false)}
          className={`min-h-[48px] sm:min-h-[52px] px-3 sm:px-4 rounded-[14px] border font-bold text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.98] focus:outline-none focus:ring-4 ${
            parsed === false
              ? isDark
                ? 'bg-slate-200 text-slate-950 border-white shadow-md focus:ring-slate-400/30'
                : 'bg-[#4A4A4A] text-white border-[#4A4A4A] shadow-soft-sm focus:ring-gray-200'
              : isDark
              ? 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500 hover:text-white focus:ring-slate-500/20'
              : 'bg-white text-[#4A4A4A] border-[#DADADA] hover:border-gray-400 hover:bg-gray-50 focus:ring-gray-100'
          }`}
        >
          <span
            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
              parsed === false
                ? isDark
                  ? 'bg-slate-950/15 text-slate-950'
                  : 'bg-white/20 text-white'
                : isDark
                ? 'bg-slate-800 text-slate-400'
                : 'bg-gray-100 text-gray-400'
            }`}
          >
            <X className="w-3.5 h-3.5" />
          </span>
          <span>No</span>
        </button>
      </div>

      {error && (
        <p className={`text-xs font-medium ${isDark ? 'text-red-400' : 'text-red-500'}`}>{error}</p>
      )}
    </div>
  );
};

/**
 * Responsive Year of Studying selector + dynamic Semester CGPA inputs.
 * - 1st Year -> Sem 1 & Sem 2
 * - 2nd Year -> Sem 3 & Sem 4
 * - 3rd Year -> Sem 5 & Sem 6
 * - 4th Year -> Sem 7 & Sem 8
 * - 5th Year -> Sem 9 & Sem 10
 */
export const YearAndCgpaFields = ({
  studyYear,
  semesterCgpas = {},
  onYearChange,
  onCgpaChange,
  legacyResult = '',
  theme = 'light',
  requiredYear = false,
}) => {
  const isDark = theme === 'dark';
  const semesters = getSemestersForYear(studyYear);
  const yearAvg = calculateYearAverageCgpa(studyYear, semesterCgpas);

  const handleSemInput = (semKey, rawValue) => {
    // Allow empty string or valid decimal typing up to 10
    if (rawValue === '') {
      onCgpaChange(semKey, '');
      return;
    }
    if (!/^\d{0,2}(\.\d{0,2})?$/.test(rawValue)) return;
    onCgpaChange(semKey, rawValue);
  };

  return (
    <div className="w-full space-y-4">
      {/* Year of Studying Selector */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <label
            htmlFor={`study-year-${theme}`}
            className={`text-xs ${
              isDark
                ? 'font-bold text-slate-300'
                : 'font-semibold text-[#4A4A4A] uppercase tracking-wider'
            }`}
          >
            Year of Studying {requiredYear && '*'}
          </label>
          <span className={`text-[11px] font-medium ${isDark ? 'text-slate-400' : 'text-gray-500'}`}>
            Unlocks semester CGPA inputs
          </span>
        </div>

        <select
          id={`study-year-${theme}`}
          name="study_year"
          value={studyYear || ''}
          onChange={(e) => onYearChange(e.target.value ? Number(e.target.value) : '')}
          required={requiredYear}
          className={`w-full h-12 sm:h-[52px] px-3.5 sm:px-4 rounded-[14px] text-base sm:text-sm font-semibold border transition-all focus:outline-none focus:ring-4 ${
            isDark
              ? 'bg-slate-950 border-slate-700 text-white focus:border-amber-500 focus:ring-amber-500/20'
              : 'bg-white border-[#DADADA] text-[#4A4A4A] focus:border-gold-500 focus:ring-gold-100 shadow-sm'
          }`}
        >
          <option value="">-- Select Current Year of Study --</option>
          {STUDY_YEARS.map((y) => (
            <option key={y.value} value={y.value}>
              {y.label} (Sem {y.semesters[0]} & Sem {y.semesters[1]})
            </option>
          ))}
        </select>
      </div>

      {/* Dynamic Semester CGPA Inputs */}
      {semesters.length > 0 && (
        <div
          className={`rounded-2xl p-3.5 sm:p-4 border space-y-3 transition-all ${
            isDark
              ? 'bg-slate-950/70 border-amber-500/30'
              : 'bg-gold-50/50 border-gold-200/80'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                isDark ? 'text-amber-400' : 'text-gold-800'
              }`}
            >
              <Award className="w-4 h-4 shrink-0" />
              <span>
                Enter CGPA for {semesters.map((s) => s.shortLabel).join(' & ')}
              </span>
            </div>

            {yearAvg && (
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border ${
                  isDark
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                    : 'bg-white text-gold-700 border-gold-300 shadow-sm'
                }`}
              >
                <Sparkles className="w-3 h-3" />
                Avg: {yearAvg} CGPA
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            {semesters.map((sem) => {
              const rawVal = semesterCgpas?.[sem.key] ?? '';
              const numVal = rawVal !== '' ? Number(rawVal) : null;
              const isOutOfRange = numVal !== null && (Number.isNaN(numVal) || numVal < 0 || numVal > 10);

              return (
                <div key={sem.key} className="space-y-1.5">
                  <label
                    htmlFor={`cgpa-${theme}-${sem.key}`}
                    className={`block text-xs font-bold ${
                      isDark ? 'text-slate-200' : 'text-[#4A4A4A]'
                    }`}
                  >
                    {sem.label} CGPA
                    <span
                      className={`ml-1.5 font-normal text-[11px] ${
                        isDark ? 'text-slate-400' : 'text-gray-500'
                      }`}
                    >
                      (0 – 10, optional)
                    </span>
                  </label>

                  <input
                    id={`cgpa-${theme}-${sem.key}`}
                    name={`cgpa_${sem.key}`}
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={rawVal}
                    onChange={(e) => handleSemInput(sem.key, e.target.value)}
                    placeholder={`e.g. ${(8 + (sem.number % 2) * 0.45).toFixed(2)}`}
                    className={`w-full h-12 px-3.5 rounded-[12px] text-base sm:text-sm font-semibold border transition-all focus:outline-none focus:ring-4 ${
                      isOutOfRange
                        ? isDark
                          ? 'bg-slate-950 border-red-500 text-red-300 focus:ring-red-500/20'
                          : 'bg-white border-red-400 text-red-600 focus:ring-red-100'
                        : isDark
                        ? 'bg-slate-900 border-slate-700 text-white placeholder-slate-500 focus:border-amber-500 focus:ring-amber-500/20'
                        : 'bg-white border-[#DADADA] text-[#4A4A4A] placeholder-gray-400 focus:border-gold-500 focus:ring-gold-100'
                    }`}
                  />

                  {isOutOfRange && (
                    <p className={`text-[11px] font-medium ${isDark ? 'text-red-400' : 'text-red-500'}`}>
                      Enter a value between 0 and 10
                    </p>
                  )}
                </div>
              );
            })}
          </div>
          <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-gray-500'}`}>
            Leave blank if a semester&apos;s result has not been declared yet.
          </p>
        </div>
      )}

      {/* Helpful note when editing a legacy record that only had text semester_result */}
      {semesters.length === 0 && legacyResult && (
        <div
          className={`text-xs px-3 py-2 rounded-xl border ${
            isDark
              ? 'bg-slate-800/60 border-slate-700 text-slate-300'
              : 'bg-gray-50 border-gray-200 text-gray-600'
          }`}
        >
          Previously saved result:{' '}
          <span className={`font-bold ${isDark ? 'text-amber-300' : 'text-[#4A4A4A]'}`}>
            {legacyResult}
          </span>
          . Select a year above to record individual semester CGPAs.
        </div>
      )}
    </div>
  );
};
