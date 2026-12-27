-- MEDORBITS GLOBAL | database/queries/users.sql
-- PostgreSQL 14+ | Schema: public | BIGINT internal IDs, UUID public IDs
-- Bind parameters using the pg driver. Never concatenate request values.

-- 1. User by internal ID
SELECT id, public_id, name, email, phone, role, status, created_at, updated_at
FROM public.users
WHERE id = $1 AND deleted_at IS NULL;

-- 2. User by public UUID
SELECT id, public_id, name, email, phone, role, status, created_at
FROM public.users
WHERE public_id = $1::UUID AND deleted_at IS NULL;

-- 3. User by email
SELECT id, public_id, name, email, phone, role, status, created_at
FROM public.users
WHERE LOWER(email) = LOWER($1) AND deleted_at IS NULL;

-- 4. Recent users
SELECT id, public_id, name, email, role, status, created_at
FROM public.users
WHERE deleted_at IS NULL
ORDER BY created_at DESC, id DESC
LIMIT LEAST(GREATEST($1::INTEGER, 1), 100);

-- 5. Users by status
SELECT id, public_id, name, email, role, status, created_at
FROM public.users
WHERE status = $1 AND deleted_at IS NULL
ORDER BY created_at DESC, id DESC
LIMIT LEAST(GREATEST($2::INTEGER, 1), 100);

-- 6. User-role assignments
SELECT u.id AS user_id, u.email, r.id AS role_id, r.name AS role_name,
       ur.assigned_at, ur.assigned_by
FROM public.user_roles AS ur
JOIN public.users AS u ON u.id = ur.user_id
JOIN public.roles AS r ON r.id = ur.role_id
WHERE u.id = $1 AND u.deleted_at IS NULL
ORDER BY r.name;

-- 7. Registration totals by day
SELECT DATE_TRUNC('day', created_at)::DATE AS registration_day,
       COUNT(*) AS registration_count
FROM public.users
WHERE created_at >= $1 AND created_at < $2
  AND deleted_at IS NULL
GROUP BY DATE_TRUNC('day', created_at)::DATE
ORDER BY registration_day;

-- 8. Users without role assignments
SELECT u.id, u.public_id, u.name, u.email, u.created_at
FROM public.users AS u
WHERE u.deleted_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM public.user_roles AS ur WHERE ur.user_id = u.id)
ORDER BY u.created_at DESC, u.id DESC;
