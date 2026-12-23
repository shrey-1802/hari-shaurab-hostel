-- ============================================================
-- HARI-SAURABH HOSTEL MANAGEMENT SYSTEM
-- SUPABASE SQL MIGRATION: SPLIT NAME, FOOD PREFERENCES & PUJA
-- ============================================================
-- Non-destructive migration adding:
-- 1. first_name, middle_name, last_name (keeps full_name synced)
-- 2. liked_food, disliked_food (free-text / comma-separated foods)
-- 3. does_puja (BOOLEAN - whether student performs daily puja)
-- ============================================================

ALTER TABLE public.students ADD COLUMN IF NOT EXISTS first_name VARCHAR(120);
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS middle_name VARCHAR(120);
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS last_name VARCHAR(120);
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS liked_food TEXT;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS disliked_food TEXT;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS does_puja BOOLEAN;

-- Backfill first/middle/last name for existing records that only have full_name
UPDATE public.students
SET
    first_name = COALESCE(first_name, split_part(trim(full_name), ' ', 1)),
    last_name = COALESCE(
        last_name,
        CASE
            WHEN array_length(regexp_split_to_array(trim(full_name), '\s+'), 1) >= 2
            THEN (regexp_split_to_array(trim(full_name), '\s+'))[array_length(regexp_split_to_array(trim(full_name), '\s+'), 1)]
            ELSE ''
        END
    ),
    middle_name = COALESCE(
        middle_name,
        CASE
            WHEN array_length(regexp_split_to_array(trim(full_name), '\s+'), 1) >= 3
            THEN array_to_string(
                (regexp_split_to_array(trim(full_name), '\s+'))[2 : array_length(regexp_split_to_array(trim(full_name), '\s+'), 1) - 1],
                ' '
            )
            ELSE ''
        END
    )
WHERE (first_name IS NULL OR last_name IS NULL) AND full_name IS NOT NULL AND trim(full_name) <> '';

NOTIFY pgrst, 'reload schema';
