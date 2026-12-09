-- Toutes les écritures de tickets passent par les endpoints serveur (rate limit + ownership check).
revoke insert,update on public.support_tickets from authenticated;
revoke insert on public.support_ticket_messages from authenticated;
drop policy if exists support_ticket_candidate_insert on public.support_tickets;
drop policy if exists support_ticket_candidate_update on public.support_tickets;
drop policy if exists support_ticket_candidate_reply on public.support_ticket_messages;
grant select on public.support_tickets,public.support_ticket_messages to authenticated;
