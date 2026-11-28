// Edge Function: admin-refresh (Option 4C Implementation)
// Implements:
// 1. Refresh token validation via SHA-256 hash comparison
// 2. Strict single-use token rotation
// 3. Replay attack detection: invalidates entire session family if reused
// 4. Session serialization (Level 3 lock) before bulk token lock (Level 4)
// 5. Issuance of new 15-minute ES256 access token and new rotated refresh token

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import {
  corsHeaders,
  getServiceRoleClient,
  sha256Hex,
  generateSecureToken,
  signCustomJwt,
} from "../_shared/gateway-auth.ts";

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { refresh_token } = await req.json();

    if (!refresh_token || typeof refresh_token !== "string") {
      return new Response(JSON.stringify({ error: "Invalid refresh token." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = getServiceRoleClient();

    // 1. Compute SHA-256 hash of presented refresh token
    const presentedHash = await sha256Hex(refresh_token);

    // 2. Generate new refresh token and compute its hash
    const newRawRefreshToken = generateSecureToken();
    const newHash = await sha256Hex(newRawRefreshToken);

    // 3. Execute atomic rotation in database with session serialization
    const { data: rotatedRecords, error: rotateError } = await supabaseAdmin.rpc("gateway_rotate_refresh_token", {
      p_presented_token_hash: presentedHash,
      p_new_token_hash: newHash,
    });

    if (rotateError || !rotatedRecords || rotatedRecords.length === 0) {
      return new Response(
        JSON.stringify({ error: "Invalid or expired session. Please log in again." }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const rotated = rotatedRecords[0];

    // 4. Mint fresh 15-minute ES256 access token
    const accessToken = await signCustomJwt({
      sub: rotated.admin_id,
      session_id: rotated.session_id,
      email: rotated.email,
      app_metadata: {
        provider: "custom_gateway",
        roles: ["admin"],
      },
      user_metadata: {
        full_name: rotated.full_name,
      },
    });

    return new Response(
      JSON.stringify({
        access_token: accessToken,
        token_type: "bearer",
        expires_in: 900,
        refresh_token: newRawRefreshToken,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: "Failed to refresh authentication session." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
