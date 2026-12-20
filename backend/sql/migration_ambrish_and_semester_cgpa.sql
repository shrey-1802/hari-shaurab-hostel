-- ============================================================
-- HARI-SAURABH HOSTEL MANAGEMENT SYSTEM
-- SUPABASE SQL MIGRATION: SON OF AMBRISH & YEAR/SEMESTER CGPA
-- ============================================================
-- Run this script in your Supabase SQL Editor:
-- https://supabase.com/dashboard/project/raytyqftzbutisuruylj/sql/new
--
-- Adds:
-- 1. is_son_of_ambrish (BOOLEAN) - whether the student is a Son of Ambrish
-- 2. study_year (INTEGER, 1..5) - current year of studying
-- 3. semester_cgpas (JSONB) - per-semester CGPA values (e.g. {"sem1": "8.5", "sem2": "8.9"})
-- ============================================================

ALTER TABLE public.students
    ADD COLUMN IF NOT EXISTS is_son_of_ambrish BOOLEAN DEFAULT false;

ALTER TABLE public.students
    ADD COLUMN IF NOT EXISTS study_year INTEGER;

ALTER TABLE public.students
    ADD COLUMN IF NOT EXISTS semester_cgpas JSONB DEFAULT '{}'::jsonb;

-- Safely add constraint for study_year (1 to 5) if not already present
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.table_constraints
        WHERE table_schema = 'public'
          AND table_name = 'students'
          AND constraint_name = 'students_study_year_check'
    ) THEN
        ALTER TABLE public.students
            ADD CONSTRAINT students_study_year_check
            CHECK (study_year IS NULL OR (study_year >= 1 AND study_year <= 5));
    END IF;
END $$;

-- Ensure semester_result can hold longer formatted summaries if needed
DO $$
BEGIN
    ALTER TABLE public.students
        ALTER COLUMN semester_result TYPE VARCHAR(255);
EXCEPTION WHEN OTHERS THEN
    NULL;
END $$;

-- Reload PostgREST schema cache so new columns are immediately available
NOTIFY pgrst, 'reload schema';

-- Verify columns
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'students'
  AND column_name IN ('is_son_of_ambrish', 'study_year', 'semester_cgpas', 'semester_result')
ORDER BY column_name;
