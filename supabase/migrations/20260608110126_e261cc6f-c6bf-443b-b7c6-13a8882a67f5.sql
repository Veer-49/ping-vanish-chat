CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION public.notify_new_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  fn_url text := 'https://xouzuzjdfxvzjimzcukn.supabase.co/functions/v1/send-push';
  anon_key text := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJIUzI1NiIsInJlZiI6InhvdXp1empkZnh2emppbXpjdWtuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUxMTk1ODIsImV4cCI6MjA5MDY5NTU4Mn0.BCLcvcKQ6SGYdCrnJxVN5AU-MSUxeyW3fwkDbre2rcs';
BEGIN
  PERFORM net.http_post(
    url := fn_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || anon_key
    ),
    body := jsonb_build_object(
      'message_id', NEW.id,
      'conversation_id', NEW.conversation_id,
      'sender_id', NEW.sender_id,
      'content', NEW.content,
      'message_type', NEW.message_type
    )
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_message_inserted_notify ON public.messages;
CREATE TRIGGER on_message_inserted_notify
  AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.notify_new_message();