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

let audioCtx: AudioContext | null = null;
function playNotificationSound() {
  try {
    const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    const ctx = audioCtx!;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    const tones = [880, 1320];
    tones.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = now + i * 0.18;
      const end = start + 0.16;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.25, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(end + 0.02);
    });
  } catch {}
}

async function showSystemNotification(title: string, body: string, tag?: string) {
  try {
    if (typeof Notification === 'undefined') return;
    if (Notification.permission !== 'granted') return;
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, {
          body,
          tag: tag || 'ping-me-msg',
          icon: '/icon-192.png',
          badge: '/favicon.png',
          renotify: true,
          vibrate: [120, 60, 120],
        } as NotificationOptions);
        return;
      }
    }
    new Notification(title, { body, tag: tag || 'ping-me-msg', icon: '/icon-192.png' });
  } catch {}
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

    // Unlock audio on first user interaction (browsers block autoplay otherwise)
    const unlock = () => {
      try {
        const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
        if (!Ctx) return;
        if (!audioCtx) audioCtx = new Ctx();
        audioCtx?.resume().catch(() => {});
      } catch {}
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });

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

          // Sound + system pop-up notification
          playNotificationSound();
          showSystemNotification(title, body, msg.conversation_id);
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