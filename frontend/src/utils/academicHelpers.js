/**
 * Helpers for Study Year, Cumulative Semester CGPA mapping, and Son of Ambrish status.
 *
 * Cumulative rule:
 * - 1st Year -> Sem 1, 2
 * - 2nd Year -> Sem 1, 2 (1st Year) + Sem 3, 4 (2nd Year)
 * - 3rd Year -> Sem 1–4 (Last 2 Years) + Sem 5, 6 (3rd Year)
 * - 4th Year -> Sem 1–6 (Last 3 Years) + Sem 7, 8 (4th Year)
 * - 5th Year -> Sem 1–8 (Last 4 Years) + Sem 9, 10 (5th Year)
 */

export const STUDY_YEARS = [
  { value: 1, label: '1st Year', shortLabel: 'Year 1', semesters: [1, 2] },
  { value: 2, label: '2nd Year', shortLabel: 'Year 2', semesters: [3, 4] },
  { value: 3, label: '3rd Year', shortLabel: 'Year 3', semesters: [5, 6] },
  { value: 4, label: '4th Year', shortLabel: 'Year 4', semesters: [7, 8] },
  { value: 5, label: '5th Year', shortLabel: 'Year 5', semesters: [9, 10] },
];

const formatSemesterMeta = (num) => ({
  key: `sem${num}`,
  number: num,
  label: `Semester ${num}`,
  shortLabel: `Sem ${num}`,
});

/**
 * Returns ALL semester metadata objects up to and including the selected study year.
 * e.g., Year 3 -> Sem 1, Sem 2, Sem 3, Sem 4, Sem 5, Sem 6
 */
export const getSemestersForYear = (year) => {
  const numericYear = Number(year);
  if (!numericYear || numericYear < 1) return [];
  const eligibleYears = STUDY_YEARS.filter((y) => y.value <= numericYear);
  return eligibleYears.flatMap((y) => y.semesters.map(formatSemesterMeta));
};

/**
 * Returns semester metadata grouped by year up to the selected study year.
 * e.g., Year 3 -> [
 *   { year: 1, label: '1st Year', isCurrent: false, semesters: [Sem 1, Sem 2] },
 *   { year: 2, label: '2nd Year', isCurrent: false, semesters: [Sem 3, Sem 4] },
 *   { year: 3, label: '3rd Year', isCurrent: true,  semesters: [Sem 5, Sem 6] },
 * ]
 */
export const getSemesterGroupsForYear = (year) => {
  const numericYear = Number(year);
  if (!numericYear || numericYear < 1) return [];
  return STUDY_YEARS.filter((y) => y.value <= numericYear).map((y) => ({
    year: y.value,
    label: y.label,
    shortLabel: y.shortLabel,
    isCurrent: y.value === numericYear,
    semesters: y.semesters.map(formatSemesterMeta),
  }));
};

export const getStudyYearLabel = (year) => {
  const numericYear = Number(year);
  const match = STUDY_YEARS.find((y) => y.value === numericYear);
  return match ? match.label : '';
};

/**
 * Safely parse semester_cgpas which may arrive as an object, JSON string, or null.
 */
export const parseSemesterCgpas = (value) => {
  if (!value) return {};
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof value === 'object' && !Array.isArray(value) ? { ...value } : {};
};

/**
 * Filter semester CGPAs to keep non-empty values for all semesters up to the active study year.
 */
export const cleanSemesterCgpasForYear = (studyYear, semesterCgpas = {}) => {
  const parsed = parseSemesterCgpas(semesterCgpas);
  const sems = getSemestersForYear(studyYear);
  if (!sems.length) return {};

  const cleaned = {};
  sems.forEach(({ key }) => {
    const raw = parsed[key];
    if (raw !== undefined && raw !== null && String(raw).trim() !== '') {
      cleaned[key] = String(raw).trim();
    }
  });
  return cleaned;
};

/**
 * Validate semester CGPA values for all semesters up to the selected study year.
 * - Previous years' semesters are marked as recommended/required for record completeness;
 *   Wait: keep optional? Let's validate numeric range 0..10 for all entered values.
 *   We also check completeness separately via getMissingPreviousYearSemesters().
 */
export const validateSemesterCgpas = (studyYear, semesterCgpas = {}) => {
  const sems = getSemestersForYear(studyYear);
  if (!sems.length) return null;

  const parsed = parseSemesterCgpas(semesterCgpas);
  for (const sem of sems) {
    const raw = parsed[sem.key];
    if (raw === undefined || raw === null || String(raw).trim() === '') continue;
    const num = Number(raw);
    if (Number.isNaN(num) || num < 0 || num > 10) {
      return `${sem.label} CGPA must be a number between 0 and 10.`;
    }
  }
  return null;
};

/**
 * Compute average CGPA for a specific list of semester keys.
 */
export const calculateAverageForSemesters = (semesters = [], semesterCgpas = {}) => {
  const parsed = parseSemesterCgpas(semesterCgpas);
  const validValues = semesters
    .map((sem) => parsed[sem.key])
    .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
    .map((v) => Number(v))
    .filter((n) => !Number.isNaN(n) && n >= 0 && n <= 10);

  if (!validValues.length) return null;
  const avg = validValues.reduce((sum, n) => sum + n, 0) / validValues.length;
  return avg.toFixed(2);
};

/**
 * Compute cumulative average CGPA across all entered semesters up to the selected year.
 */
export const calculateYearAverageCgpa = (studyYear, semesterCgpas = {}) => {
  const sems = getSemestersForYear(studyYear);
  if (!sems.length) return null;
  return calculateAverageForSemesters(sems, semesterCgpas);
};

/**
 * Build a readable summary string for the legacy `semester_result` column.
 * e.g. "3rd Year | Sem 1: 8.1, Sem 2: 8.4, Sem 3: 8.5, Sem 4: 8.8"
 */
export const formatSemesterResultSummary = (studyYear, semesterCgpas = {}, fallback = '') => {
  const yearLabel = getStudyYearLabel(studyYear);
  const sems = getSemestersForYear(studyYear);
  const parsed = parseSemesterCgpas(semesterCgpas);

  const semParts = sems
    .map((sem) => {
      const val = parsed[sem.key];
      if (val === undefined || val === null || String(val).trim() === '') return null;
      return `${sem.shortLabel}: ${String(val).trim()}`;
    })
    .filter(Boolean);

  if (yearLabel && semParts.length > 0) {
    return `${yearLabel} | ${semParts.join(', ')}`;
  }
  if (yearLabel) {
    return yearLabel;
  }
  return fallback || '';
};

/**
 * Normalize is_son_of_ambrish into boolean or null (when unset on legacy records).
 */
export const parseAmbrishBoolean = (value) => {
  if (value === true || value === 'true' || value === 'yes' || value === 'Yes' || value === 1) {
    return true;
  }
  if (value === false || value === 'false' || value === 'no' || value === 'No' || value === 0) {
    return false;
  }
  return null;
};

export const formatAmbrishLabel = (value) => {
  const parsed = parseAmbrishBoolean(value);
  if (parsed === true) return 'Yes';
  if (parsed === false) return 'No';
  return 'Not Specified';
};

/**
 * Split a full_name string into { first_name, middle_name, last_name }.
 */
export const splitFullName = (fullName = '') => {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first_name: '', middle_name: '', last_name: '' };
  if (parts.length === 1) return { first_name: parts[0], middle_name: '', last_name: '' };
  if (parts.length === 2) return { first_name: parts[0], middle_name: '', last_name: parts[1] };
  return {
    first_name: parts[0],
    middle_name: parts.slice(1, -1).join(' '),
    last_name: parts[parts.length - 1],
  };
};

/**
 * Compose full_name from first, middle, and last name parts.
 */
export const composeFullName = (firstName = '', middleName = '', lastName = '') => {
  return [firstName, middleName, lastName]
    .map((p) => String(p || '').trim())
    .filter(Boolean)
    .join(' ');
};

/**
 * Normalize does_puja into boolean or null.
 */
export const parsePujaBoolean = (value) => parseAmbrishBoolean(value);

export const formatPujaLabel = (value) => {
  const parsed = parsePujaBoolean(value);
  if (parsed === true) return 'Yes';
  if (parsed === false) return 'No';
  return 'Not Specified';
};

/**
 * Parse comma-separated food string into trimmed unique list.
 */
export const parseFoodList = (value) => {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.map((v) => String(v || '').trim()).filter(Boolean);
  }
  return String(value)
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
};

export const formatFoodList = (items = []) => {
  return parseFoodList(items).join(', ');
};

