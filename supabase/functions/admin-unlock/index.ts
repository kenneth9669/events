// Edge Function: admin-unlock (Option 4C Implementation)
// Implements:
// 1. Peer administrator unlocking (REQ-AUTH-02)
// 2. Strict prohibition of self-unlocking (fails closed with MUNICIPAL SECURITY VIOLATION)
// 3. Inactive/locked caller verification
// 4. Global lock order: Level 1 (admin_profiles in ascending UUID order) -> Level 2 (admin_credentials)
// 5. Atomic reset of failed login counter and lockout timestamps
// 6. Audit logging into public.admin_activity_logs

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import {
  corsHeaders,
  getServiceRoleClient,
} from "../_shared/gateway-auth.ts";

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Missing authorization token." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { caller_admin_id, target_admin_id } = await req.json();

    if (!caller_admin_id || !target_admin_id) {
      return new Response(
        JSON.stringify({ error: "Caller admin ID and target admin ID are required." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Prohibit self-unlocking before database call
    if (caller_admin_id === target_admin_id) {
      return new Response(
        JSON.stringify({ error: "MUNICIPAL SECURITY VIOLATION: Self-unlocking is strictly prohibited." }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseAdmin = getServiceRoleClient();

    // Execute peer unlock with deterministic multi-row locking
    const { data: result, error: unlockError } = await supabaseAdmin.rpc("gateway_unlock_peer_admin", {
      p_caller_id: caller_admin_id,
      p_target_id: target_admin_id,
    });

    if (unlockError) {
      return new Response(JSON.stringify({ error: unlockError.message }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(
      JSON.stringify({ success: true, message: "Administrator account unlocked successfully.", details: result }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: "Peer unlock service error." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
