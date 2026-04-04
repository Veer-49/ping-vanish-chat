
-- Fix conversation_participants SELECT policy (infinite recursion)
DROP POLICY IF EXISTS "Users can see their participations" ON public.conversation_participants;
CREATE POLICY "Users can see their participations"
  ON public.conversation_participants
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- Fix conversations SELECT policy (references conversation_participants which causes recursion)
DROP POLICY IF EXISTS "Participants can view conversations" ON public.conversations;
CREATE POLICY "Participants can view conversations"
  ON public.conversations
  FOR SELECT
  TO authenticated
  USING (
    id IN (
      SELECT conversation_id FROM public.conversation_participants WHERE user_id = auth.uid()
    )
  );

-- Fix conversations UPDATE policy to also allow participants to update (for updated_at)
DROP POLICY IF EXISTS "Creators can update conversations" ON public.conversations;
CREATE POLICY "Participants can update conversations"
  ON public.conversations
  FOR UPDATE
  TO authenticated
  USING (
    id IN (
      SELECT conversation_id FROM public.conversation_participants WHERE user_id = auth.uid()
    )
  );
