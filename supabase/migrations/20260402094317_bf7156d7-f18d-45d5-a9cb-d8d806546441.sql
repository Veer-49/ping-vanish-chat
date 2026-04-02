
-- Drop the overly permissive policy
DROP POLICY "Authenticated users can add participants" ON public.conversation_participants;

-- Replace with a more restrictive policy
CREATE POLICY "Users can add participants to their conversations" ON public.conversation_participants FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.conversations WHERE id = conversation_id AND created_by = auth.uid())
    OR user_id = auth.uid()
  );
