import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.101.1';
import webpush from 'npm:web-push@3.6.7';

type MessageType = 'text' | 'image' | 'video' | 'audio' | 'document' | 'voice';

type PushRequest = {
  message_id?: string;
  conversation_id?: string;
  sender_id?: string;
  content?: string | null;
  message_type?: MessageType;
  media_url?: string | null;
};

type SubscriptionRow = {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const mediaPreview: Record<MessageType, string> = {
  text: 'sent you a message',
  image: 'sent you a photo',
  video: 'sent you a video',
  audio: 'sent you an audio file',
  document: 'sent you a document',
  voice: 'sent you a voice message',
};

const cleanText = (value?: string | null) => {
  if (!value) return '';
  try {
    const parsed = JSON.parse(value);
    if (typeof parsed?.caption === 'string' && parsed.caption.trim()) return parsed.caption.trim();
    if (typeof parsed?.name === 'string' && parsed.name.trim()) return parsed.name.trim();
  } catch {
    // Plain text message.
  }
  return value.replace(/\s+/g, ' ').trim();
};

const getBody = (messageType: MessageType, content?: string | null) => {
  if (messageType === 'text') return cleanText(content).slice(0, 140) || 'New message';
  const caption = cleanText(content);
  return caption ? `${mediaPreview[messageType]}: ${caption}`.slice(0, 140) : mediaPreview[messageType];
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY');
    const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY');

    if (!supabaseUrl || !serviceRoleKey || !vapidPublicKey || !vapidPrivateKey) {
      throw new Error('Missing Supabase or VAPID environment variables');
    }

    webpush.setVapidDetails('mailto:support@pingme.app', vapidPublicKey, vapidPrivateKey);

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const payload = (await req.json()) as PushRequest;
    if (!payload.message_id && (!payload.conversation_id || !payload.sender_id)) {
      return new Response(JSON.stringify({ error: 'message_id or conversation_id + sender_id is required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let message = payload;
    if (payload.message_id) {
      const { data, error } = await supabase
        .from('messages')
        .select('id, conversation_id, sender_id, content, message_type, media_url, created_at')
        .eq('id', payload.message_id)
        .maybeSingle();

      if (error) throw error;
      if (data) message = data as PushRequest;
    }

    const messageType = (message.message_type || 'text') as MessageType;

    const { data: senderProfile } = await supabase
      .from('profiles')
      .select('display_name')
      .eq('user_id', message.sender_id)
      .maybeSingle();

    const senderName = senderProfile?.display_name?.trim() || 'Ping Me';

    const { data: participants, error: participantsError } = await supabase
      .from('conversation_participants')
      .select('user_id')
      .eq('conversation_id', message.conversation_id)
      .neq('user_id', message.sender_id);

    if (participantsError) throw participantsError;

    const recipientIds = [...new Set((participants || []).map((participant) => participant.user_id))];
    if (!recipientIds.length) {
      return new Response(JSON.stringify({ sent: 0, reason: 'No recipients' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: subscriptions, error: subscriptionsError } = await supabase
      .from('push_subscriptions')
      .select('id, user_id, endpoint, p256dh, auth')
      .in('user_id', recipientIds);

    if (subscriptionsError) throw subscriptionsError;

    const notificationPayload = JSON.stringify({
      title: senderName,
      body: getBody(messageType, message.content),
      icon: '/logo.png',
      badge: '/favicon.png',
      tag: message.conversation_id || message.message_id || 'ping-me-message',
      renotify: true,
      requireInteraction: false,
      data: {
        url: '/',
        conversationId: message.conversation_id,
        messageId: message.message_id,
        senderId: message.sender_id,
      },
    });

    const staleSubscriptionIds: string[] = [];
    let sent = 0;
    let failed = 0;

    await Promise.all((subscriptions as SubscriptionRow[] || []).map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          notificationPayload,
          {
            TTL: 60 * 60 * 24,
            urgency: 'high',
          },
        );
        sent += 1;
      } catch (error) {
        failed += 1;
        const statusCode = error?.statusCode;
        const body = typeof error?.body === 'string' ? error.body : '';
        console.error('Push send failed', { statusCode, body, endpoint: sub.endpoint.slice(0, 60) });
        if ([400, 404, 410].includes(statusCode) || body.includes('BadJwtToken') || body.includes('ExpiredProviderToken')) {
          staleSubscriptionIds.push(sub.id);
        }
      }
    }));

    if (staleSubscriptionIds.length) {
      await supabase.from('push_subscriptions').delete().in('id', staleSubscriptionIds);
    }

    return new Response(JSON.stringify({
      sent,
      failed,
      removed_stale: staleSubscriptionIds.length,
      recipients: recipientIds.length,
      subscriptions: subscriptions?.length || 0,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('send-push error', error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
