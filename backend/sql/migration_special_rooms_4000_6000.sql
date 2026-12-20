-- ============================================================
-- HARI-SAURABH HOSTEL MANAGEMENT SYSTEM
-- SUPABASE SQL MIGRATION: ADD SPECIAL ROOMS 4000 & 6000 (CAPACITY 6)
-- ============================================================
-- Adds:
-- - Floor 4: Rooms 401–418 (capacity 2) + Room 4000 (capacity 6, ShreemadBhai wing)
-- - Floor 6: Rooms 601–618 (capacity 2) + Room 6000 (capacity 6, ParamBhai wing)
-- - Links public.registration_links.wing_leader_id to public.profiles UUIDs
-- - Updates default student registration_status to 'APPROVED' (no approval step)
-- ============================================================

-- 1. Allow room capacity up to 6 (for rooms 4000 and 6000)
ALTER TABLE public.rooms DROP CONSTRAINT IF EXISTS rooms_capacity_check;
ALTER TABLE public.rooms
    ADD CONSTRAINT rooms_capacity_check CHECK (capacity > 0 AND capacity <= 6);

-- 2. Ensure default hostel wing exists
INSERT INTO public.hostel_wings (name, description)
VALUES ('Hari-Saurabh Hostel', 'Main residential wing covering Floor 4 and Floor 6')
ON CONFLICT (name) DO NOTHING;

-- 3. Ensure Floor 4 and Floor 6 exist
INSERT INTO public.floors (wing_id, floor_number, name)
SELECT w.id, f.floor_number, f.name
FROM public.hostel_wings w
CROSS JOIN (
    VALUES (4, 'Floor 4 Wing'), (6, 'Floor 6 Wing')
) AS f(floor_number, name)
WHERE w.name = 'Hari-Saurabh Hostel'
ON CONFLICT (wing_id, floor_number) DO NOTHING;

-- 4. Seed Floor 4 rooms: 401-418 (cap 2) + 4000 (cap 6)
INSERT INTO public.rooms (floor_id, room_number, capacity)
SELECT fl.id, gs::text, 2
FROM public.floors fl
CROSS JOIN generate_series(401, 418) AS gs
WHERE fl.floor_number = 4
ON CONFLICT (floor_id, room_number) DO UPDATE SET capacity = EXCLUDED.capacity;

INSERT INTO public.rooms (floor_id, room_number, capacity)
SELECT fl.id, '4000', 6
FROM public.floors fl
WHERE fl.floor_number = 4
ON CONFLICT (floor_id, room_number) DO UPDATE SET capacity = 6;

-- 5. Seed Floor 6 rooms: 601-618 (cap 2) + 6000 (cap 6)
INSERT INTO public.rooms (floor_id, room_number, capacity)
SELECT fl.id, gs::text, 2
FROM public.floors fl
CROSS JOIN generate_series(601, 618) AS gs
WHERE fl.floor_number = 6
ON CONFLICT (floor_id, room_number) DO UPDATE SET capacity = EXCLUDED.capacity;

INSERT INTO public.rooms (floor_id, room_number, capacity)
SELECT fl.id, '6000', 6
FROM public.floors fl
WHERE fl.floor_number = 6
ON CONFLICT (floor_id, room_number) DO UPDATE SET capacity = 6;

-- 6. Link registration_links to their matching Wing Leader profiles and clarify names
UPDATE public.registration_links rl
SET wing_leader_id = p.id
FROM public.profiles p
WHERE rl.registration_token = 'wl-a' AND lower(p.email) = 'aryansinhc673@gmail.com';

UPDATE public.registration_links rl
SET wing_leader_id = p.id,
    wing_leader_name = 'Wing Leader B (ShreemadBhai • 410-418 & 4000)'
FROM public.profiles p
WHERE rl.registration_token = 'wl-b' AND lower(p.email) = 'shreemadgandhi369@gmail.com';

UPDATE public.registration_links rl
SET wing_leader_id = p.id
FROM public.profiles p
WHERE rl.registration_token = 'wl-c' AND lower(p.email) = 'jeetsinhsolanki749@gmail.com';

UPDATE public.registration_links rl
SET wing_leader_id = p.id,
    wing_leader_name = 'Wing Leader D (ParamBhai • 610-618 & 6000)'
FROM public.profiles p
WHERE rl.registration_token = 'wl-d' AND lower(p.email) = 'patelparam2111@gmail.com';

-- 7. Auto-approve any previously pending registrations since approval workflow is removed
UPDATE public.students
SET registration_status = 'APPROVED',
    approved_at = COALESCE(approved_at, NOW())
WHERE registration_status = 'PENDING';

-- 8. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
