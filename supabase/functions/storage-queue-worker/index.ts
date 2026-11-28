// Edge Function: storage-queue-worker
// Processes pending asset purges from public.storage_deletion_queue.
// Deletes orphaned poster images and logos from Supabase Storage buckets.
// Protected by service_role authorization header check.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

serve(async (req: Request) => {
  try {
    const authHeader = req.headers.get("Authorization");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

    if (!authHeader || !authHeader.includes(serviceKey)) {
      return new Response(JSON.stringify({ error: "Unauthorized: service role required" }), { status: 401 });
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      serviceKey,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    // Fetch batch of up to 50 pending or retryable deletion jobs
    // Exclude jobs currently being processed by another worker
    const { data: queueItems, error: fetchError } = await supabaseAdmin
      .from("storage_deletion_queue")
      .select("*")
      .in("status", ["pending", "failed"])
      .lt("retry_count", 5)
      .limit(50);

    if (fetchError || !queueItems || queueItems.length === 0) {
      return new Response(JSON.stringify({ message: "No items to purge.", processed_count: 0 }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const results = [];

    for (const item of queueItems) {
      // Optimistic concurrency lock: mark as processing only if still pending/failed
      const { data: lockedItem, error: lockError } = await supabaseAdmin
        .from("storage_deletion_queue")
        .update({ status: "processing" })
        .eq("id", item.id)
        .in("status", ["pending", "failed"])
        .select("id")
        .maybeSingle();

      if (lockError || !lockedItem) {
        // Already claimed by a concurrent execution isolate
        continue;
      }

      const { error: removeError } = await supabaseAdmin.storage
        .from(item.bucket_id)
        .remove([item.object_path]);

      if (removeError) {
        await supabaseAdmin
          .from("storage_deletion_queue")
          .update({
            status: "failed",
            retry_count: item.retry_count + 1,
            error_message: removeError.message,
          })
          .eq("id", item.id);
        results.push({ id: item.id, status: "failed", error: removeError.message });
      } else {
        await supabaseAdmin
          .from("storage_deletion_queue")
          .update({
            status: "completed",
            processed_at: new Date().toISOString(),
            error_message: null,
          })
          .eq("id", item.id);
        results.push({ id: item.id, status: "completed" });
      }
    }

    return new Response(JSON.stringify({ processed_count: results.length, details: results }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), { status: 500 });
  }
});
