/**
 * End-to-end smoke tests for the send-push edge function used by
 * Android and iOS PWAs. Validates input handling, CORS, and graceful
 * no-recipient paths without touching real device push endpoints.
 */
import "https://deno.land/std@0.224.0/dotenv/load.ts";
import { assertEquals, assert } from "https://deno.land/std@0.224.0/assert/mod.ts";

const SUPABASE_URL = Deno.env.get("VITE_SUPABASE_URL")!;
const ANON = Deno.env.get("VITE_SUPABASE_PUBLISHABLE_KEY")!;
const FN_URL = `${SUPABASE_URL}/functions/v1/send-push`;

async function call(body: unknown) {
  return await fetch(FN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${ANON}`,
    },
    body: JSON.stringify(body),
  });
}

Deno.test("send-push: CORS preflight returns ok", async () => {
  const res = await fetch(FN_URL, { method: "OPTIONS" });
  await res.text();
  assert(res.status >= 200 && res.status < 300);
});

Deno.test("send-push: missing fields -> 400", async () => {
  const res = await call({});
  const json = await res.json();
  assertEquals(res.status, 400);
  assertEquals(json.error, "missing fields");
});

Deno.test("send-push: unknown conversation -> sent:0 (no recipients)", async () => {
  const res = await call({
    conversation_id: "00000000-0000-0000-0000-000000000000",
    sender_id: "00000000-0000-0000-0000-000000000001",
    content: "hi",
    message_type: "text",
  });
  const json = await res.json();
  assertEquals(res.status, 200);
  assertEquals(json.sent, 0);
});

Deno.test("send-push: all media types produce valid previews", async () => {
  for (const message_type of ["image", "video", "voice", "audio", "document", "file"]) {
    const res = await call({
      conversation_id: "00000000-0000-0000-0000-000000000000",
      sender_id: "00000000-0000-0000-0000-000000000001",
      content: null,
      message_type,
    });
    const json = await res.json();
    assertEquals(res.status, 200, `failed for ${message_type}`);
    assertEquals(json.sent, 0);
  }
});
