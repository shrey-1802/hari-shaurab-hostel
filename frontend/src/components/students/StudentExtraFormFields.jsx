import React, { useState } from 'react';
import { Check, X, Award, Sparkles, GraduationCap, Plus } from 'lucide-react';
import {
  STUDY_YEARS,
  getSemesterGroupsForYear,
  calculateAverageForSemesters,
  calculateYearAverageCgpa,
  parseAmbrishBoolean,
  parsePujaBoolean,
  parseFoodList,
  formatFoodList,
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
 * Responsive Year of Studying selector + cumulative Semester CGPA inputs grouped by year.
 * - 1st Year -> Year 1 (Sem 1 & Sem 2)
 * - 2nd Year -> Year 1 (Sem 1 & Sem 2) + Year 2 (Sem 3 & Sem 4)
 * - 3rd Year -> Year 1 (Sem 1 & Sem 2) + Year 2 (Sem 3 & Sem 4) + Year 3 (Sem 5 & Sem 6)
 * - 4th Year -> Years 1–4 (Sem 1 to Sem 8)
 * - 5th Year -> Years 1–5 (Sem 1 to Sem 10)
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
  const yearGroups = getSemesterGroupsForYear(studyYear);
  const overallAvg = calculateYearAverageCgpa(studyYear, semesterCgpas);
  const numericYear = Number(studyYear) || 0;

  const handleSemInput = (semKey, rawValue) => {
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
            Includes current &amp; all previous years&apos; CGPAs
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
              {y.label} (Sem 1 – Sem {y.semesters[1]})
            </option>
          ))}
        </select>
      </div>

      {/* Dynamic Cumulative Semester CGPA Inputs grouped by Year */}
      {yearGroups.length > 0 && (
        <div
          className={`rounded-2xl p-3.5 sm:p-4 border space-y-4 transition-all ${
            isDark
              ? 'bg-slate-950/70 border-amber-500/30'
              : 'bg-gold-50/50 border-gold-200/80'
          }`}
        >
          {/* Overall Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-current/10">
            <div className="space-y-0.5">
              <div
                className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                  isDark ? 'text-amber-400' : 'text-gold-800'
                }`}
              >
                <Award className="w-4 h-4 shrink-0" />
                <span>
                  {numericYear > 1
                    ? `Semester CGPAs (All ${numericYear} Years: Sem 1 – Sem ${numericYear * 2})`
                    : 'Semester CGPAs (Sem 1 & Sem 2)'}
                </span>
              </div>
              {numericYear > 1 && (
                <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-gray-600'}`}>
                  Please enter CGPA for the previous {numericYear - 1} {numericYear - 1 === 1 ? 'year' : 'years'} as well as your current year.
                </p>
              )}
            </div>

            {overallAvg && (
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-1 rounded-full border shrink-0 ${
                  isDark
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                    : 'bg-white text-gold-700 border-gold-300 shadow-sm'
                }`}
              >
                <Sparkles className="w-3 h-3" />
                Overall Avg: {overallAvg} CGPA
              </span>
            )}
          </div>

          {/* Year-by-Year Semester Groups */}
          <div className="space-y-3.5">
            {yearGroups.map((group) => {
              const groupAvg = calculateAverageForSemesters(group.semesters, semesterCgpas);
              return (
                <div
                  key={group.year}
                  className={`rounded-xl p-3 sm:p-3.5 border space-y-2.5 ${
                    isDark
                      ? group.isCurrent
                        ? 'bg-slate-900/90 border-amber-500/40'
                        : 'bg-slate-900/50 border-slate-800'
                      : group.isCurrent
                      ? 'bg-white border-gold-300 shadow-sm'
                      : 'bg-white/75 border-gray-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <GraduationCap
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isDark ? 'text-amber-400' : 'text-gold-600'
                        }`}
                      />
                      <span
                        className={`text-xs font-extrabold ${
                          isDark ? 'text-slate-100' : 'text-[#4A4A4A]'
                        }`}
                      >
                        {group.label}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          group.isCurrent
                            ? isDark
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-gold-100 text-gold-800'
                            : isDark
                            ? 'bg-slate-800 text-slate-300'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {group.isCurrent ? 'Current Year' : 'Previous Year'}
                      </span>
                    </div>

                    {groupAvg && (
                      <span
                        className={`text-[11px] font-bold ${
                          isDark ? 'text-amber-300' : 'text-gold-700'
                        }`}
                      >
                        Year Avg: {groupAvg}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {group.semesters.map((sem) => {
                      const rawVal = semesterCgpas?.[sem.key] ?? '';
                      const numVal = rawVal !== '' ? Number(rawVal) : null;
                      const isOutOfRange =
                        numVal !== null && (Number.isNaN(numVal) || numVal < 0 || numVal > 10);
                      const isPreviousYear = !group.isCurrent;

                      return (
                        <div key={sem.key} className="space-y-1">
                          <label
                            htmlFor={`cgpa-${theme}-${sem.key}`}
                            className={`block text-xs font-bold ${
                              isDark ? 'text-slate-200' : 'text-[#4A4A4A]'
                            }`}
                          >
                            {sem.label} CGPA
                            {isPreviousYear && <span className="text-red-500 ml-0.5">*</span>}
                            <span
                              className={`ml-1.5 font-normal text-[11px] ${
                                isDark ? 'text-slate-400' : 'text-gray-500'
                              }`}
                            >
                              {isPreviousYear ? '(0 – 10)' : '(0 – 10, if declared)'}
                            </span>
                          </label>

                          <input
                            id={`cgpa-${theme}-${sem.key}`}
                            name={`cgpa_${sem.key}`}
                            type="text"
                            inputMode="decimal"
                            autoComplete="off"
                            required={isPreviousYear}
                            value={rawVal}
                            onChange={(e) => handleSemInput(sem.key, e.target.value)}
                            placeholder={`e.g. ${(8 + (sem.number % 2) * 0.45).toFixed(2)}`}
                            className={`w-full h-11 sm:h-12 px-3.5 rounded-[12px] text-base sm:text-sm font-semibold border transition-all focus:outline-none focus:ring-4 ${
                              isOutOfRange
                                ? isDark
                                  ? 'bg-slate-950 border-red-500 text-red-300 focus:ring-red-500/20'
                                  : 'bg-white border-red-400 text-red-600 focus:ring-red-100'
                                : isDark
                                ? 'bg-slate-950 border-slate-700 text-white placeholder-slate-500 focus:border-amber-500 focus:ring-amber-500/20'
                                : 'bg-white border-[#DADADA] text-[#4A4A4A] placeholder-gray-400 focus:border-gold-500 focus:ring-gold-100'
                            }`}
                          />

                          {isOutOfRange && (
                            <p
                              className={`text-[11px] font-medium ${
                                isDark ? 'text-red-400' : 'text-red-500'
                              }`}
                            >
                              Enter a value between 0 and 10
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-gray-500'}`}>
            {numericYear > 1
              ? 'Previous years\u2019 semester CGPAs are required. You may leave a current-year semester blank if its result is not declared yet.'
              : 'Leave blank if a semester\u2019s result has not been declared yet.'}
          </p>
        </div>
      )}

      {/* Helpful note when editing a legacy record that only had text semester_result */}
      {yearGroups.length === 0 && legacyResult && (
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

/**
 * Responsive Yes/No selector for "Are you doing Puja?" field.
 */
export const DoesPujaField = ({
  value,
  onChange,
  required = false,
  theme = 'light',
  error = '',
}) => {
  const isDark = theme === 'dark';
  const parsed = parsePujaBoolean(value);

  return (
    <div className="w-full space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <label
          className={`text-xs font-bold ${
            isDark ? 'text-slate-300' : 'text-[#4A4A4A] uppercase tracking-wider font-semibold'
          }`}
        >
          Do you perform Puja? {required && '*'}
        </label>
        <span className={`text-[11px] font-medium ${isDark ? 'text-slate-400' : 'text-gray-500'}`}>
          Select Yes or No
        </span>
      </div>

      <div
        className="grid grid-cols-2 gap-2.5 sm:gap-3"
        role="radiogroup"
        aria-label="Does the student do Puja?"
      >
        <button
          type="button"
          role="radio"
          aria-checked={parsed === true}
          onClick={() => onChange(true)}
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
          onClick={() => onChange(false)}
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
 * Type-to-add Food Preference input (works with comma-separated typing, Enter key, or Add button).
 */
export const FoodPreferenceField = ({
  label,
  value = '',
  onChange,
  placeholder = 'Type food item and tap Add',
  variant = 'like', // 'like' | 'dislike'
  theme = 'light',
}) => {
  const isDark = theme === 'dark';
  const [draft, setDraft] = useState('');
  const items = parseFoodList(value);

  const addItemsFromText = (rawText) => {
    const newEntries = parseFoodList(rawText);
    if (!newEntries.length) return;
    const existingLower = new Set(items.map((i) => i.toLowerCase()));
    const merged = [...items];
    newEntries.forEach((entry) => {
      if (!existingLower.has(entry.toLowerCase())) {
        merged.push(entry);
        existingLower.add(entry.toLowerCase());
      }
    });
    onChange(formatFoodList(merged));
    setDraft('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addItemsFromText(draft);
    }
  };

  const handleBlur = () => {
    if (draft.trim()) {
      addItemsFromText(draft);
    }
  };

  const removeItem = (itemToRemove) => {
    const updated = items.filter((item) => item !== itemToRemove);
    onChange(formatFoodList(updated));
  };

  const chipStyle =
    variant === 'like'
      ? isDark
        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
        : 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : isDark
      ? 'bg-red-500/15 text-red-300 border-red-500/30'
      : 'bg-red-50 text-red-700 border-red-200';

  return (
    <div className="w-full space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <label
          className={`text-xs font-bold ${
            isDark ? 'text-slate-300' : 'text-[#4A4A4A] uppercase tracking-wider font-semibold'
          }`}
        >
          {label}
        </label>
        <span className={`text-[11px] font-medium ${isDark ? 'text-slate-400' : 'text-gray-500'}`}>
          Type &amp; press Enter or Add
        </span>
      </div>

      <div className="flex items-stretch gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
          placeholder={placeholder}
          className={`flex-1 min-w-0 h-12 sm:h-[52px] px-3.5 rounded-[14px] text-base sm:text-sm font-medium border transition-all focus:outline-none focus:ring-4 ${
            isDark
              ? 'bg-slate-950 border-slate-800 text-white placeholder-slate-500 focus:border-amber-500 focus:ring-amber-500/20'
              : 'bg-white border-[#DADADA] text-[#4A4A4A] placeholder-gray-400 focus:border-gold-500 focus:ring-gold-100'
          }`}
        />
        <button
          type="button"
          onClick={() => addItemsFromText(draft)}
          className={`h-12 sm:h-[52px] px-3.5 sm:px-4 rounded-[14px] font-bold text-xs sm:text-sm flex items-center gap-1.5 shrink-0 transition-all active:scale-[0.98] ${
            isDark
              ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
              : 'bg-gold-500 text-white hover:bg-gold-600 shadow-soft-sm'
          }`}
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Add</span>
        </button>
      </div>

      {items.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {items.map((item) => (
            <span
              key={item}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${chipStyle}`}
            >
              <span>{item}</span>
              <button
                type="button"
                onClick={() => removeItem(item)}
                aria-label={`Remove ${item}`}
                className="opacity-70 hover:opacity-100"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
