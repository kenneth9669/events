// Shared security and cryptographic utilities for Option 4C Edge Gateway
// Supports ES256 JWT minting & verification, SHA-256 prehashing and token hashing,
// Argon2id verification and hashing via hash-wasm (compatible with Deno Edge Runtime),
// and Password Policy B validation.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { argon2id } from "https://esm.sh/hash-wasm@4.11.0";

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

/**
 * Standard Approved Argon2id Parameters for Magsaysay City System
 * - Memory cost: 65536 KiB (64 MiB)
 * - Iterations (Time cost): 3
 * - Parallelism: 1 thread
 * - Hash length: 32 bytes
 * - Output format: standard modular crypt format ($argon2id$v=19$m=65536,t=3,p=1$...)
 */
export const ARGON2_CONFIG = {
  memorySize: 65536,
  iterations: 3,
  parallelism: 1,
  hashLength: 32,
};

/**
 * Creates authenticated service-role client for internal Gateway operations.
 * Private credentials and schema access are only available through this client.
 */
export function getServiceRoleClient() {
  const url = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/**
 * Deterministic SHA-256 digest in hex encoding.
 * Used for password prehashing and refresh token hashing.
 */
export async function sha256Hex(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Computes standard Argon2id modular crypt format string for a prehashed password.
 * Generates cryptographically secure 16-byte random salt.
 */
export async function hashPasswordArgon2id(prehashedPasswordHex: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);

  const hashResult = await argon2id({
    password: prehashedPasswordHex,
    salt,
    parallelism: ARGON2_CONFIG.parallelism,
    iterations: ARGON2_CONFIG.iterations,
    memorySize: ARGON2_CONFIG.memorySize,
    hashLength: ARGON2_CONFIG.hashLength,
    outputType: "encoded",
  });

  return hashResult;
}

/**
 * Parses modular crypt format and verifies prehashed password against stored Argon2id hash.
 * Fails closed if format is invalid or unsupported.
 */
export async function verifyPasswordArgon2id(
  prehashedPasswordHex: string,
  storedModularHash: string
): Promise<boolean> {
  if (typeof storedModularHash !== "string" || !storedModularHash.startsWith("$argon2id$")) {
    return false;
  }

  try {
    // Format: $argon2id$v=19$m=65536,t=3,p=1$<salt_b64>$<hash_b64>
    const parts = storedModularHash.split("$");
    if (parts.length !== 6) return false;

    // Parse params: m=65536,t=3,p=1
    const paramsStr = parts[3];
    const paramsMap = new Map<string, number>();
    for (const pair of paramsStr.split(",")) {
      const [k, v] = pair.split("=");
      paramsMap.set(k, parseInt(v, 10));
    }

    const memorySize = paramsMap.get("m") || ARGON2_CONFIG.memorySize;
    const iterations = paramsMap.get("t") || ARGON2_CONFIG.iterations;
    const parallelism = paramsMap.get("p") || ARGON2_CONFIG.parallelism;

    // Base64 decode raw salt
    const rawSaltB64 = parts[4];
    const cleanSaltB64 = rawSaltB64.replace(/-/g, "+").replace(/_/g, "/");
    const padLen = (4 - (cleanSaltB64.length % 4)) % 4;
    const paddedSaltB64 = cleanSaltB64 + "=".repeat(padLen);
    const saltBinary = Uint8Array.from(atob(paddedSaltB64), (c) => c.charCodeAt(0));

    const computedEncoded = await argon2id({
      password: prehashedPasswordHex,
      salt: saltBinary,
      parallelism,
      iterations,
      memorySize,
      hashLength: ARGON2_CONFIG.hashLength,
      outputType: "encoded",
    });

    // Constant-time string equality check
    return timingSafeEqual(computedEncoded, storedModularHash);
  } catch {
    return false;
  }
}

/**
 * Constant-time string equality check
 */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Generates 256-bit high-entropy random string (base64url format)
 * Suitable for refresh tokens.
 */
export function generateSecureToken(): string {
  const buffer = new Uint8Array(32);
  crypto.getRandomValues(buffer);
  return btoa(String.fromCharCode(...buffer))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/**
 * Extracts and canonicalizes client IP address from proxy headers.
 * Validates fail-closed: returns null if missing or invalid.
 */
export function extractClientIp(req: Request): string | null {
  const cfConnectingIp = req.headers.get("cf-connecting-ip");
  const trueClientIp = req.headers.get("true-client-ip");
  const xForwardedFor = req.headers.get("x-forwarded-for");

  const rawIp = cfConnectingIp || trueClientIp || (xForwardedFor ? xForwardedFor.split(",")[0].trim() : null);
  if (!rawIp) return null;

  // Validate format (IPv4 or IPv6 simple check)
  const ipv4Regex = /^(\d{1,3}\.){3}\d{1,3}$/;
  const ipv6Regex = /^([a-fA-F0-9:]+)$/;
  if (ipv4Regex.test(rawIp) || ipv6Regex.test(rawIp)) {
    return rawIp;
  }
  return null;
}

/**
 * Password Policy B server-side verification:
 * - Minimum 8 characters.
 * - At least one uppercase Latin letter.
 * - At least one lowercase Latin letter.
 * - At least one decimal digit.
 * - At least one printable ASCII punctuation symbol.
 * Whitespace permitted, but cannot satisfy the punctuation requirement.
 */
export function validatePasswordPolicyB(password: string): { valid: boolean; reason?: string } {
  if (typeof password !== "string" || password.length < 8) {
    return { valid: false, reason: "Password must be at least 8 characters long." };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, reason: "Password must contain at least one uppercase letter." };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, reason: "Password must contain at least one lowercase letter." };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, reason: "Password must contain at least one numeric digit." };
  }
  // Printable ASCII punctuation symbols excluding whitespace:
  // !"#$%&'()*+,-./:;<=>?@[\]^_`{|}~
  const asciiPunctuationRegex = /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/;
  if (!asciiPunctuationRegex.test(password)) {
    return { valid: false, reason: "Password must contain at least one printable ASCII punctuation symbol." };
  }
  return { valid: true };
}

/**
 * Imports PKCS#8 PEM private key for ES256 signing
 */
async function importPrivateKey(pem: string): Promise<CryptoKey> {
  const cleanPem = pem
    .replace(/-----BEGIN PRIVATE KEY-----/, "")
    .replace(/-----END PRIVATE KEY-----/, "")
    .replace(/\s+/g, "");
  const binaryDer = Uint8Array.from(atob(cleanPem), (c) => c.charCodeAt(0));

  return await crypto.subtle.importKey(
    "pkcs8",
    binaryDer.buffer,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  );
}

/**
 * Signs custom native ES256 JWT compatible with Supabase PostgREST
 */
export async function signCustomJwt(claims: Record<string, unknown>, privateKeyPem?: string): Promise<string> {
  const pem = privateKeyPem || Deno.env.get("JWT_PRIVATE_KEY_PEM");
  if (!pem) {
    throw new Error("Missing JWT_PRIVATE_KEY_PEM in Edge Gateway configuration.");
  }

  const key = await importPrivateKey(pem);

  const header = {
    alg: "ES256",
    typ: "JWT",
    kid: "magsaysay-gateway-v1",
  };

  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: "magsaysay-city-auth-gateway",
    aud: "authenticated",
    role: "authenticated",
    iat: now,
    nbf: now,
    exp: now + 900, // 15-minute expiration (REQ-AUTH-04C)
    ...claims,
  };

  const base64UrlEncode = (obj: unknown) => {
    const json = JSON.stringify(obj);
    return btoa(json)
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
  };

  const encodedHeader = base64UrlEncode(header);
  const encodedPayload = base64UrlEncode(payload);
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  const signatureBuffer = await crypto.subtle.sign(
    { name: "ECDSA", hash: { name: "SHA-256" } },
    key,
    new TextEncoder().encode(signingInput)
  );

  const signature = btoa(String.fromCharCode(...new Uint8Array(signatureBuffer)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  return `${signingInput}.${signature}`;
}
