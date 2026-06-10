import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import webpush from "npm:web-push@3.6.7";

const VAPID_PUBLIC = Deno.env.get("VAPID_PUBLIC_KEY")!;
const VAPID_PRIVATE = Deno.env.get("VAPID_PRIVATE_KEY")!;
const VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT") || "mailto:admin@example.com";

webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

function previewFor(type: string, content: string | null): string {
  if (!type || type === "text") return content || "";
  const labels: Record<string, string> = {
    image: "📷 Photo",
    video: "🎥 Video",
    voice: "🎤 Voice message",
    audio: "🎵 Audio",
    document: "📄 Document",
    file: "📎 File",
  };
  return labels[type] || "New message";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  if (req.method === "GET") {
    return new Response(JSON.stringify({ publicKey: VAPID_PUBLIC }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const { conversation_id, sender_id, content, message_type } = await req.json();
    if (!conversation_id || !sender_id) {
      return new Response(JSON.stringify({ error: "missing fields" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Recipients = all participants except sender
    const { data: parts, error: partsErr } = await supabase
      .from("conversation_participants")
      .select("user_id")
      .eq("conversation_id", conversation_id)
      .neq("user_id", sender_id);
    if (partsErr) throw partsErr;
    const recipientIds = (parts || []).map((p) => p.user_id);
    if (!recipientIds.length) {
      return new Response(JSON.stringify({ sent: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Sender display name
    const { data: senderProfile } = await supabase
      .from("profiles")
      .select("display_name, avatar_url")
      .eq("user_id", sender_id)
      .maybeSingle();

    // Conversation name (for group)
    const { data: conv } = await supabase
      .from("conversations")
      .select("name, type")
      .eq("id", conversation_id)
      .maybeSingle();

    const senderName = senderProfile?.display_name || "Someone";
    const title = conv?.type === "group" && conv?.name
      ? `${conv.name} — ${senderName}`
      : senderName;
    const body = previewFor(message_type, content);

    // Get all subscriptions for recipients
    const { data: subs, error: subsErr } = await supabase
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .in("user_id", recipientIds);
    if (subsErr) throw subsErr;

    const payload = JSON.stringify({
      title,
      body,
      icon: "/favicon.png",
      badge: "/favicon.png",
      tag: `conv-${conversation_id}`,
      sound: "/notification.mp3",
      data: { conversation_id, url: "/" },
    });

    const staleIds: string[] = [];
    let sent = 0;
    await Promise.all(
      (subs || []).map(async (s) => {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            payload,
          );
          sent++;
        } catch (err: any) {
          const code = err?.statusCode;
          const reason = typeof err?.body === "string" ? err.body : "";
          if (code === 404 || code === 410 || (code === 403 && reason.includes("BadJwtToken"))) {
            staleIds.push(s.id);
          }
          console.error("push failed", code, err?.body || err?.message);
        }
      }),
    );

    if (staleIds.length) {
      await supabase.from("push_subscriptions").delete().in("id", staleIds);
    }

    return new Response(JSON.stringify({ sent, removed: staleIds.length }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    console.error("send-push error", e);
    return new Response(JSON.stringify({ error: e?.message || "error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});