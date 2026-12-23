-- ============================================================
-- HARI-SAURABH HOSTEL MANAGEMENT SYSTEM
-- STAGED RLS LOCKDOWN MIGRATION (RUN AFTER BACKEND JWT CUTOVER!)
-- ============================================================
-- WARNING: Do NOT run this script until your deployed Vercel frontend
-- authenticates against the FastAPI backend / Supabase Auth JWTs instead
-- of relying on anonymous Supabase REST writes.
--
-- Once cut over, running this script removes all wide-open `Allow public ...`
-- policies so anonymous callers can NO LONGER read/edit/delete students,
-- profiles, notifications, or push subscriptions.
-- ============================================================

-- 1. Students: remove wide-open public policies
DROP POLICY IF EXISTS "Allow public read access to students" ON public.students;
DROP POLICY IF EXISTS "Allow public insert access to students" ON public.students;
DROP POLICY IF EXISTS "Allow public update access to students" ON public.students;
DROP POLICY IF EXISTS "Allow public delete access to students" ON public.students;

-- Allow authenticated leaders only (backend uses service role for public self-registration)
CREATE POLICY "students_auth_main_all" ON public.students
    FOR ALL TO authenticated
    USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND upper(p.role) = 'MAIN_LEADER'))
    WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND upper(p.role) = 'MAIN_LEADER'));

CREATE POLICY "students_auth_wing_scoped" ON public.students
    FOR ALL TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid()
              AND upper(p.role) = 'WING_LEADER'
              AND students.floor_number = COALESCE(p.floor_number, p.assigned_floor)
              AND (
                  (students.room_number >= p.room_start AND students.room_number <= p.room_end)
                  OR (students.floor_number = 4 AND p.room_start = '410' AND p.room_end = '418' AND students.room_number = '4000')
                  OR (students.floor_number = 6 AND p.room_start = '610' AND p.room_end = '618' AND students.room_number = '6000')
              )
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid()
              AND upper(p.role) = 'WING_LEADER'
              AND students.floor_number = COALESCE(p.floor_number, p.assigned_floor)
              AND (
                  (students.room_number >= p.room_start AND students.room_number <= p.room_end)
                  OR (students.floor_number = 4 AND p.room_start = '410' AND p.room_end = '418' AND students.room_number = '4000')
                  OR (students.floor_number = 6 AND p.room_start = '610' AND p.room_end = '618' AND students.room_number = '6000')
              )
        )
    );

-- 2. Profiles: remove public access (users read/update own; Main Leader reads all)
DROP POLICY IF EXISTS "Allow public read access to profiles" ON public.profiles;
DROP POLICY IF EXISTS "Allow public insert access to profiles" ON public.profiles;
DROP POLICY IF EXISTS "Allow public update access to profiles" ON public.profiles;
DROP POLICY IF EXISTS "Allow public delete access to profiles" ON public.profiles;

-- 3. Notifications: remove public access
DROP POLICY IF EXISTS "Allow public read access to notifications" ON public.notifications;
DROP POLICY IF EXISTS "Allow public insert access to notifications" ON public.notifications;
DROP POLICY IF EXISTS "Allow public update access to notifications" ON public.notifications;
DROP POLICY IF EXISTS "Allow public delete access to notifications" ON public.notifications;

-- 4. Push subscriptions: remove public access
DROP POLICY IF EXISTS "Allow public all access" ON public.push_subscriptions;
DROP POLICY IF EXISTS "Allow public read access to push_subscriptions" ON public.push_subscriptions;
DROP POLICY IF EXISTS "Allow public insert access to push_subscriptions" ON public.push_subscriptions;
DROP POLICY IF EXISTS "Allow public update access to push_subscriptions" ON public.push_subscriptions;

-- 5. Registration links: public READ only for active links; mutations locked
DROP POLICY IF EXISTS "Allow leaders full access to registration links" ON public.registration_links;
DROP POLICY IF EXISTS "Allow public insert access to registration_links" ON public.registration_links;
DROP POLICY IF EXISTS "Allow public update access to registration_links" ON public.registration_links;

NOTIFY pgrst, 'reload schema';
