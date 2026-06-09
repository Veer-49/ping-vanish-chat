
-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Function to delete messages older than 24h
CREATE OR REPLACE FUNCTION public.delete_old_messages()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.messages WHERE created_at < now() - interval '24 hours';
END;
$$;

-- Unschedule prior job if exists, then schedule hourly
DO $$
BEGIN
  PERFORM cron.unschedule('delete-old-messages-hourly');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

SELECT cron.schedule(
  'delete-old-messages-hourly',
  '0 * * * *',
  $$ SELECT public.delete_old_messages(); $$
);

-- Run once now to clear backlog
SELECT public.delete_old_messages();
