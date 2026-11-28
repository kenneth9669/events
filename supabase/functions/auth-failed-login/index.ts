// Edge Function: auth-failed-login
// Auxiliary server-side integration for recording failed password attempts
// Preserved for legacy API compatibility and audit compliance.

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
    const { email } = await req.json();

    if (!email || typeof email !== "string") {
      return new Response(JSON.stringify({ error: "Email is required." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = getServiceRoleClient();

    // Invoke atomic failure tracker
    const { data: isLocked, error } = await supabaseAdmin.rpc("record_failed_login", {
      p_email: email,
    });

    if (error) {
      return new Response(JSON.stringify({ error: "Internal security failure" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(
      JSON.stringify({
        recorded: true,
        is_locked: isLocked,
        message: isLocked
          ? "Account is locked due to 15 consecutive incorrect password attempts. Please contact a peer administrator to unlock."
          : "Invalid email or password.",
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
