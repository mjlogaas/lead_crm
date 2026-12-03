-- Move pg_net out of public (advisor 0014). pg_net cannot ALTER ... SET SCHEMA, so reinstall; nothing uses it yet.
drop extension if exists pg_net;
create extension pg_net with schema extensions;
