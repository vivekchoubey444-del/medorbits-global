-- MEDORBITS GLOBAL | database/queries/audit-log.sql
-- PostgreSQL 14+ | Schema: public | Restricted administrative reporting
-- Canonical audit_logs identifiers are BIGINT.

-- 1. Recent audit events
SELECT id, actor_user_id, action, resource_type, resource_id,
       outcome, request_id, ip_address, created_at
FROM public.audit_logs
ORDER BY created_at DESC, id DESC
LIMIT LEAST(GREATEST($1::INTEGER, 1), 200);

-- 2. Events for an actor
SELECT id, action, resource_type, resource_id, outcome, created_at
FROM public.audit_logs
WHERE actor_user_id = $1
ORDER BY created_at DESC, id DESC
LIMIT LEAST(GREATEST($2::INTEGER, 1), 200);

-- 3. Events for a resource
SELECT id, actor_user_id, action, outcome, request_id, created_at
FROM public.audit_logs
WHERE resource_type = $1 AND resource_id = $2
ORDER BY created_at DESC, id DESC
LIMIT LEAST(GREATEST($3::INTEGER, 1), 200);

-- 4. Outcome totals over a time range
SELECT outcome, COUNT(*) AS event_count
FROM public.audit_logs
WHERE created_at >= $1 AND created_at < $2
GROUP BY outcome
ORDER BY outcome;

-- 5. Failed and denied events
SELECT id, actor_user_id, action, resource_type, resource_id,
       outcome, created_at
FROM public.audit_logs
WHERE outcome IN ('failure', 'denied')
  AND created_at >= $1 AND created_at < $2
ORDER BY created_at DESC, id DESC
LIMIT LEAST(GREATEST($3::INTEGER, 1), 200);
