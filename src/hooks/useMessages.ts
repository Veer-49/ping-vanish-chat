import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useEffect } from 'react';

export const useMessages = (conversationId: string | undefined) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['messages', conversationId],
    queryFn: async () => {
      if (!conversationId) return [];
      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data || [];
    },
    enabled: !!conversationId && !!user,
  });

  // Real-time messages – push new rows directly into the cache for instant delivery
  useEffect(() => {
    if (!conversationId || !user) return;

    const channelName = `messages-${conversationId}-${Date.now()}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const newMsg = payload.new as any;
          queryClient.setQueryData(['messages', conversationId], (old: any[] = []) => {
            if (old.some((m) => m.id === newMsg.id)) return old;
            return [...old, newMsg];
          });
          queryClient.invalidateQueries({ queryKey: ['conversations'] });
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const updated = payload.new as any;
          queryClient.setQueryData(['messages', conversationId], (old: any[] = []) =>
            old.map((m) => (m.id === updated.id ? updated : m))
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [conversationId, user, queryClient]);

  return query;
};

export const useSendMessage = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ conversationId, content, messageType = 'text' }: {
      conversationId: string;
      content: string;
      messageType?: 'text' | 'image' | 'video' | 'audio' | 'document' | 'voice';
    }) => {
      if (!user) throw new Error('Not authenticated');
      const { data, error } = await supabase
        .from('messages')
        .insert({
          conversation_id: conversationId,
          sender_id: user.id,
          content,
          message_type: messageType,
          expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        })
        .select()
        .single();
      if (error) throw error;

      // Update conversation updated_at (fire and forget – don't block send)
      supabase
        .from('conversations')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', conversationId)
        .then(() => {});

      return data;
    },
    onMutate: async ({ conversationId, content, messageType = 'text' }) => {
      // Optimistic insert so the sender sees the message instantly
      const optimistic = {
        id: `optimistic-${Date.now()}`,
        conversation_id: conversationId,
        sender_id: user?.id,
        content,
        message_type: messageType,
        created_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        _optimistic: true,
      };
      queryClient.setQueryData(['messages', conversationId], (old: any[] = []) => [
        ...old,
        optimistic,
      ]);
      return { optimisticId: optimistic.id };
    },
    onSuccess: (data, _vars, ctx) => {
      // Replace optimistic row with the real one (realtime may also arrive; dedup by id)
      queryClient.setQueryData(['messages', data.conversation_id], (old: any[] = []) => {
        const withoutOptimistic = old.filter((m) => m.id !== ctx?.optimisticId);
        if (withoutOptimistic.some((m) => m.id === data.id)) return withoutOptimistic;
        return [...withoutOptimistic, data];
      });
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
    onError: (_err, vars, ctx) => {
      queryClient.setQueryData(['messages', vars.conversationId], (old: any[] = []) =>
        old.filter((m) => m.id !== ctx?.optimisticId)
      );
    },
  });
};

export const useMarkAsRead = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (conversationId: string) => {
      if (!user) throw new Error('Not authenticated');
      await supabase
        .from('conversation_participants')
        .update({ last_read_at: new Date().toISOString() })
        .eq('conversation_id', conversationId)
        .eq('user_id', user.id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
  });
};
