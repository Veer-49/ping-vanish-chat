import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

function previewFor(type: string | null, content: string | null): string {
  if (!type || type === 'text') return content || '';
  const labels: Record<string, string> = {
    image: '📷 Photo',
    video: '🎥 Video',
    voice: '🎤 Voice message',
    audio: '🎵 Audio',
    document: '📄 Document',
    file: '📎 File',
  };
  return labels[type] || 'New message';
}

/**
 * Global subscription: shows an in-app toast for any incoming message
 * (from any conversation the user belongs to) while the app is foregrounded.
 * Also invalidates conversation/message queries so UI updates instantly.
 */
export const useMessageNotifications = (activeConversationId?: string) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const activeRef = useRef(activeConversationId);

  useEffect(() => {
    activeRef.current = activeConversationId;
  }, [activeConversationId]);

  useEffect(() => {
    if (!user) return;

    const channel = supabase
      .channel(`global-messages-${user.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        async (payload) => {
          const msg: any = payload.new;
          if (!msg) return;

          // Refresh lists
          queryClient.invalidateQueries({ queryKey: ['conversations'] });
          queryClient.invalidateQueries({ queryKey: ['messages', msg.conversation_id] });

          // Skip own messages and the currently open conversation
          if (msg.sender_id === user.id) return;
          if (activeRef.current === msg.conversation_id) return;

          // Confirm membership (realtime may deliver broadly)
          const { data: member } = await supabase
            .from('conversation_participants')
            .select('conversation_id')
            .eq('conversation_id', msg.conversation_id)
            .eq('user_id', user.id)
            .maybeSingle();
          if (!member) return;

          // Sender display name
          const { data: sender } = await supabase
            .from('profiles')
            .select('display_name')
            .eq('user_id', msg.sender_id)
            .maybeSingle();

          const title = sender?.display_name || 'New message';
          const body = previewFor(msg.message_type, msg.content);

          toast(title, {
            description: body,
            duration: 5000,
          });

          // Audible/vibration nudge if available
          try {
            if ('vibrate' in navigator) navigator.vibrate?.([120, 60, 120]);
          } catch {}
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, queryClient]);
};