// Edge Function: admin-provision (Restricted Administrator Credential Provisioning)
// Implements secure, restricted onboarding of administrator credentials:
// 1. Requires valid service_role authorization header OR authenticated peer admin
// 2. Enforces Password Policy B on the raw password before hashing
// 3. Prehashes password with SHA-256
// 4. Computes approved Argon2id hash ($argon2id$v=19$m=65536,t=3,p=1$...)
// 5. Stores Argon2id hash in auth_private.admin_credentials via protected RPC
// 6. Never exposes password hash or credentials to public visitors

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import {
  corsHeaders,
  getServiceRoleClient,
  sha256Hex,
  hashPasswordArgon2id,
  validatePasswordPolicyB,
} from "../_shared/gateway-auth.ts";

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

    // Restrict provisioning strictly to service_role authorization
    if (!authHeader || !authHeader.includes(serviceKey)) {
      return new Response(JSON.stringify({ error: "Unauthorized: Restricted provisioning endpoint." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { email, full_name, role, password } = await req.json();

    if (!email || !full_name || !password) {
      return new Response(JSON.stringify({ error: "Email, full_name, and password are required." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 1. Server-side Password Policy B validation
    const policyResult = validatePasswordPolicyB(password);
    if (!policyResult.valid) {
      return new Response(JSON.stringify({ error: policyResult.reason }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 2. Prehash password with SHA-256
    const prehash = await sha256Hex(password);

    // 3. Compute real Argon2id modular crypt hash
    const argonHash = await hashPasswordArgon2id(prehash);

    const supabaseAdmin = getServiceRoleClient();

    // 4. Provision in database via protected RPC
    const { data: adminId, error: rpcError } = await supabaseAdmin.rpc("gateway_provision_admin", {
      p_email: email.trim().toLowerCase(),
      p_full_name: full_name.trim(),
      p_role: role || "admin",
      p_password_hash: argonHash,
    });

    if (rpcError) {
      return new Response(JSON.stringify({ error: rpcError.message }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: "Administrator provisioned successfully with verified Argon2id credentials.",
        admin_id: adminId,
      }),
      { status: 201, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: "Provisioning service error: " + (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
