-- MEDORBITS GLOBAL | database/queries/roles.sql
-- PostgreSQL 14+ | Schema: public

-- 1. Role catalogue
SELECT id, name, display_name, description, is_system, is_active, created_at
FROM public.roles
ORDER BY name;

-- 2. Roles assigned to a user
SELECT r.id, r.name, r.display_name, r.is_active,
       ur.assigned_at, ur.assigned_by
FROM public.user_roles AS ur
JOIN public.roles AS r ON r.id = ur.role_id
WHERE ur.user_id = $1
ORDER BY r.name;

-- 3. Users assigned to a role
SELECT u.id, u.public_id, u.name, u.email, u.status,
       ur.assigned_at, ur.assigned_by
FROM public.user_roles AS ur
JOIN public.users AS u ON u.id = ur.user_id
WHERE ur.role_id = $1 AND u.deleted_at IS NULL
ORDER BY ur.assigned_at DESC, u.id DESC
LIMIT LEAST(GREATEST($2::INTEGER, 1), 100);

-- 4. Role assignment counts
SELECT r.id, r.name, r.display_name, r.is_active,
       COUNT(ur.user_id) AS assigned_user_count
FROM public.roles AS r
LEFT JOIN public.user_roles AS ur ON ur.role_id = r.id
GROUP BY r.id, r.name, r.display_name, r.is_active
ORDER BY assigned_user_count DESC, r.name;

-- 5. Users without role assignments
SELECT u.id, u.public_id, u.name, u.email, u.status, u.created_at
FROM public.users AS u
WHERE u.deleted_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM public.user_roles AS ur WHERE ur.user_id = u.id)
ORDER BY u.created_at DESC, u.id DESC;
