// Edge Function: admin-logout (Option 4C Implementation)
// Implements:
// 1. Session revocation using Level 3 session row lock
// 2. Cascade invalidation of all child refresh tokens for the session (Level 4)
// 3. Locked administrator restriction check (prevents locked admin from privileged operations)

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

    const { session_id, admin_id } = await req.json();

    if (!session_id || !admin_id) {
      return new Response(JSON.stringify({ error: "Session ID and Admin ID are required." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = getServiceRoleClient();

    // Revoke session in database
    const { data: revoked, error: revokeError } = await supabaseAdmin.rpc("gateway_revoke_session", {
      p_session_id: session_id,
      p_caller_admin_id: admin_id,
    });

    if (revokeError || revoked === false) {
      return new Response(JSON.stringify({ error: "Failed to revoke session or unauthorized." }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ success: true, message: "Logged out successfully." }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: "Logout service error." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
