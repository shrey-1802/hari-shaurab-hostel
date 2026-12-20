/**
 * Helpers for Study Year, Semester CGPA mapping, and Son of Ambrish status.
 */

export const STUDY_YEARS = [
  { value: 1, label: '1st Year', shortLabel: 'Year 1', semesters: [1, 2] },
  { value: 2, label: '2nd Year', shortLabel: 'Year 2', semesters: [3, 4] },
  { value: 3, label: '3rd Year', shortLabel: 'Year 3', semesters: [5, 6] },
  { value: 4, label: '4th Year', shortLabel: 'Year 4', semesters: [7, 8] },
  { value: 5, label: '5th Year', shortLabel: 'Year 5', semesters: [9, 10] },
];

/**
 * Returns semester metadata objects for the selected study year.
 * e.g., Year 1 -> [{ key: 'sem1', number: 1, label: 'Semester 1' }, { key: 'sem2', number: 2, label: 'Semester 2' }]
 */
export const getSemestersForYear = (year) => {
  const numericYear = Number(year);
  const match = STUDY_YEARS.find((y) => y.value === numericYear);
  if (!match) return [];
  return match.semesters.map((num) => ({
    key: `sem${num}`,
    number: num,
    label: `Semester ${num}`,
    shortLabel: `Sem ${num}`,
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
 * Filter semester CGPAs to only keep non-empty values for the active study year.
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
 * Validate semester CGPA values (optional; if entered, must be numeric between 0 and 10).
 * Returns an error message string, or null if valid.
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
 * Compute average CGPA across entered semesters for the selected year.
 * Returns formatted string (e.g. "8.65") or null if none entered.
 */
export const calculateYearAverageCgpa = (studyYear, semesterCgpas = {}) => {
  const sems = getSemestersForYear(studyYear);
  if (!sems.length) return null;

  const parsed = parseSemesterCgpas(semesterCgpas);
  const validValues = sems
    .map((sem) => parsed[sem.key])
    .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
    .map((v) => Number(v))
    .filter((n) => !Number.isNaN(n) && n >= 0 && n <= 10);

  if (!validValues.length) return null;
  const avg = validValues.reduce((sum, n) => sum + n, 0) / validValues.length;
  return avg.toFixed(2);
};

/**
 * Build a readable summary string for the legacy `semester_result` column.
 * e.g. "2nd Year | Sem 3: 8.5, Sem 4: 8.9"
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
