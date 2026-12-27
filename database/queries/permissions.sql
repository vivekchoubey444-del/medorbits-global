-- MEDORBITS GLOBAL | database/queries/permissions.sql
-- PostgreSQL 14+ | Schema: public
-- Canonical permission identifier is permissions.name.

-- 1. Permission catalogue
SELECT id, name, resource, action, description, is_system
FROM public.permissions
ORDER BY name;

-- 2. Permissions assigned to a role
SELECT r.id AS role_id, r.name AS role_name,
       p.id AS permission_id, p.name AS permission_name,
       p.resource, p.action, p.description
FROM public.role_permissions AS rp
JOIN public.roles AS r ON r.id = rp.role_id
JOIN public.permissions AS p ON p.id = rp.permission_id
WHERE r.id = $1
ORDER BY p.name;

-- 3. Effective role-derived permissions for a user
SELECT DISTINCT p.id, p.name, p.resource, p.action, p.description
FROM public.user_roles AS ur
JOIN public.role_permissions AS rp ON rp.role_id = ur.role_id
JOIN public.roles AS r ON r.id = ur.role_id
JOIN public.permissions AS p ON p.id = rp.permission_id
WHERE ur.user_id = $1 AND r.is_active = TRUE
ORDER BY p.name;

-- 4. Users granted a permission through an active role
SELECT DISTINCT u.id, u.public_id, u.name, u.email, u.status
FROM public.users AS u
JOIN public.user_roles AS ur ON ur.user_id = u.id
JOIN public.roles AS r ON r.id = ur.role_id AND r.is_active = TRUE
JOIN public.role_permissions AS rp ON rp.role_id = r.id
JOIN public.permissions AS p ON p.id = rp.permission_id
WHERE p.name = $1 AND u.deleted_at IS NULL
ORDER BY u.email;

-- NOTE: Reporting only. This is not an authorization decision and does not
-- account for application-level policy or explicit deny rules.
