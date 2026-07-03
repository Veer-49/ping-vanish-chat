import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useEffect } from 'react';

export const useConversations = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['conversations', user?.id],
    queryFn: async () => {
      if (!user) return [];
      
      const { data: participations } = await supabase
        .from('conversation_participants')
        .select('conversation_id')
        .eq('user_id', user.id);

      if (!participations?.length) return [];

      const convIds = participations.map(p => p.conversation_id);

      const { data: conversations, error } = await supabase
        .from('conversations')
        .select('*')
        .in('id', convIds)
        .order('updated_at', { ascending: false });

      if (error) throw error;

      // Get last message and other participant info for each conversation
      const enriched = await Promise.all(
        (conversations || []).map(async (conv) => {
          const { data: lastMsg } = await supabase
            .from('messages')
            .select('*')
            .eq('conversation_id', conv.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

          const { data: participants } = await supabase
            .from('conversation_participants')
            .select('user_id')
            .eq('conversation_id', conv.id);

          const otherUserIds = participants
            ?.filter(p => p.user_id !== user.id)
            .map(p => p.user_id) || [];

          let otherProfile = null;
          if (conv.type === 'direct' && otherUserIds.length > 0) {
            const { data } = await supabase
              .from('profiles')
              .select('*')
              .eq('user_id', otherUserIds[0])
              .single();
            otherProfile = data;
          }

          // Count unread messages
          const { data: participation } = await supabase
            .from('conversation_participants')
            .select('last_read_at')
            .eq('conversation_id', conv.id)
            .eq('user_id', user.id)
            .single();

          const { count: unreadCount } = await supabase
            .from('messages')
            .select('*', { count: 'exact', head: true })
            .eq('conversation_id', conv.id)
            .neq('sender_id', user.id)
            .gt('created_at', participation?.last_read_at || '1970-01-01');

          return {
            ...conv,
            lastMessage: lastMsg,
            otherProfile,
            unreadCount: unreadCount || 0,
          };
        })
      );

      return enriched;
    },
    enabled: !!user,
  });

  // Real-time subscription – refresh the conversation list on any message/conversation change
  useEffect(() => {
    if (!user) return;

    const channelName = `conversations-changes-${user.id}`;
    let channel: ReturnType<typeof supabase.channel>;

    try {
      channel = supabase.channel(channelName, {
        config: {
          broadcast: { self: true }
        }
      });

      channel
        .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => {
          queryClient.invalidateQueries({ queryKey: ['conversations', user.id] });
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations' }, () => {
          queryClient.invalidateQueries({ queryKey: ['conversations', user.id] });
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'conversation_participants' }, () => {
          queryClient.invalidateQueries({ queryKey: ['conversations', user.id] });
        })
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            console.log('Subscribed to conversations changes');
          } else if (status === 'CHANNEL_ERROR') {
            console.error('Channel error:', status);
          }
        });
    } catch (error) {
      console.error('Failed to create realtime subscription:', error);
      return;
    }

    return () => {
      try {
        if (channel) {
          supabase.removeChannel(channel);
        }
      } catch (error) {
        console.error('Error removing channel:', error);
      }
    };
  }, [user, queryClient]);

  return query;
};

export const useCreateConversation = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ otherUserId, type = 'direct' as const, name }: { otherUserId: string; type?: 'direct' | 'group'; name?: string }) => {
      if (!user) throw new Error('Not authenticated');

      // Check if direct conversation already exists
      if (type === 'direct') {
        const { data: myParticipations } = await supabase
          .from('conversation_participants')
          .select('conversation_id')
          .eq('user_id', user.id);

        if (myParticipations) {
          for (const p of myParticipations) {
            const { data: otherP } = await supabase
              .from('conversation_participants')
              .select('user_id')
              .eq('conversation_id', p.conversation_id)
              .eq('user_id', otherUserId)
              .maybeSingle();

            if (otherP) {
              const { data: conv } = await supabase
                .from('conversations')
                .select('*')
                .eq('id', p.conversation_id)
                .eq('type', 'direct')
                .single();
              if (conv) return conv;
            }
          }
        }
      }

      const { data: conv, error } = await supabase
        .from('conversations')
        .insert({ type, name, created_by: user.id })
        .select()
        .single();
      if (error) throw error;

      await supabase.from('conversation_participants').insert([
        { conversation_id: conv.id, user_id: user.id },
        { conversation_id: conv.id, user_id: otherUserId },
      ]);

      return conv;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
  });
};
