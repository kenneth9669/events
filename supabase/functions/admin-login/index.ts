// Edge Function: admin-login (Option 4C Implementation)
// Implements:
// 1. Client IP rate limiting via auth_private.ip_rate_limits
// 2. Prehashing password using SHA-256 before verification
// 3. Verified Argon2id password verification using hash-wasm (fails closed on malformed or invalid hash)
// 4. 15-attempt consecutive failure tracking and 30-minute lockout
// 5. Privacy-preserving generic HTTP 401 response for bad credentials and locked accounts
// 6. Native ES256 Access Token minting (15-min TTL) and SHA-256 hashed refresh token generation (30-day TTL)

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import {
  corsHeaders,
  getServiceRoleClient,
  sha256Hex,
  verifyPasswordArgon2id,
  generateSecureToken,
  extractClientIp,
  signCustomJwt,
} from "../_shared/gateway-auth.ts";

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { email, password } = await req.json();

    if (!email || !password || typeof email !== "string" || typeof password !== "string") {
      return new Response(JSON.stringify({ error: "Invalid credentials or account inaccessible." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = getServiceRoleClient();
    const clientIp = extractClientIp(req);

    // 1. Rate limiting check
    if (clientIp) {
      const { data: allowed, error: rateLimitError } = await supabaseAdmin.rpc("gateway_check_rate_limit", {
        p_ip: clientIp,
        p_endpoint: "admin-login",
        p_max_requests: 10,
        p_window_seconds: 60,
      });

      if (rateLimitError || allowed === false) {
        return new Response(
          JSON.stringify({ error: "Too many login attempts. Please wait a moment and try again." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // 2. Fetch admin authentication record (Level 1 FOR SHARE -> Level 2 FOR UPDATE)
    const { data: authRecords, error: fetchError } = await supabaseAdmin.rpc("gateway_get_admin_for_auth", {
      p_email: email.trim(),
    });

    if (fetchError || !authRecords || authRecords.length === 0) {
      // Return privacy-preserving generic 401 (REQ-AUTH-05)
      return new Response(JSON.stringify({ error: "Invalid credentials or account inaccessible." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = authRecords[0];

    // If account inactive, fail closed with generic 401
    if (!admin.is_active) {
      return new Response(JSON.stringify({ error: "Invalid credentials or account inaccessible." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check if account currently locked
    if (admin.is_locked) {
      const isStillLocked = admin.locked_until && new Date(admin.locked_until).getTime() > Date.now();
      if (isStillLocked) {
        // Enforce generic HTTP 401 privacy default as specified in directive
        return new Response(JSON.stringify({ error: "Invalid credentials or account inaccessible." }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // 3. Prehash password using SHA-256
    const prehash = await sha256Hex(password);

    // 4. Verify password with real Argon2id implementation (FAIL-CLOSED on invalid/malformed hash)
    let passwordValid = false;
    if (admin.password_hash && typeof admin.password_hash === "string" && admin.password_hash.startsWith("$argon2id$")) {
      passwordValid = await verifyPasswordArgon2id(prehash, admin.password_hash);
    } else {
      // Reject any non-Argon2id format or missing hash
      passwordValid = false;
    }

    if (!passwordValid) {
      // Record failed login atomically
      await supabaseAdmin.rpc("gateway_record_failed_login", {
        p_admin_id: admin.admin_id,
      });

      return new Response(JSON.stringify({ error: "Invalid credentials or account inaccessible." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 5. Successful login: Generate high-entropy refresh token & compute SHA-256 hash
    const rawRefreshToken = generateSecureToken();
    const refreshTokenHash = await sha256Hex(rawRefreshToken);

    // Create session & store refresh token hash (Level 1 -> Level 2 -> Level 3 -> Level 4)
    const { data: sessionData, error: sessionError } = await supabaseAdmin.rpc("gateway_create_session", {
      p_admin_id: admin.admin_id,
      p_refresh_token_hash: refreshTokenHash,
      p_ip: clientIp,
      p_user_agent: req.headers.get("user-agent"),
    });

    if (sessionError || !sessionData || sessionData.length === 0) {
      return new Response(JSON.stringify({ error: "Failed to establish administrative session." }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const session = sessionData[0];

    // 6. Mint custom ES256 JWT access token with session_id claim
    const accessToken = await signCustomJwt({
      sub: admin.admin_id,
      session_id: session.session_id,
      email: admin.email,
      app_metadata: {
        provider: "custom_gateway",
        roles: ["admin"],
      },
      user_metadata: {
        full_name: admin.full_name,
      },
    });

    return new Response(
      JSON.stringify({
        access_token: accessToken,
        token_type: "bearer",
        expires_in: 900, // 15 minutes
        refresh_token: rawRefreshToken,
        user: {
          id: admin.admin_id,
          email: admin.email,
          full_name: admin.full_name,
          role: "admin",
        },
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: "Authentication service error." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
