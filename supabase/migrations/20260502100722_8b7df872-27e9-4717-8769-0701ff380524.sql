-- Helper function to check membership without triggering recursive RLS
CREATE OR REPLACE FUNCTION public.is_conversation_member(_conversation_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conversation_participants
    WHERE conversation_id = _conversation_id
      AND user_id = _user_id
  )
$$;

DROP POLICY IF EXISTS "Users can see their participations" ON public.conversation_participants;
DROP POLICY IF EXISTS "Users can see participants of their conversations" ON public.conversation_participants;

CREATE POLICY "Users can see participants of their conversations"
  ON public.conversation_participants
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_conversation_member(conversation_id, auth.uid())
  );