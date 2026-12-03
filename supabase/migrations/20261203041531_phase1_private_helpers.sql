-- Keep RLS helpers out of the REST API (advisor 0029). Policies reference functions by OID, so they keep working.
create schema if not exists private;
grant usage on schema private to authenticated;
alter function public.is_active() set schema private;
alter function public.is_admin() set schema private;
