import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const localOrigins = [
  "http://localhost:5500",
  "http://127.0.0.1:5500",
  "http://localhost:8000",
  "http://127.0.0.1:8000",
];

function allowedOrigins() {
  const configured = (Deno.env.get("ACCENTIA_ALLOWED_ORIGINS") || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  return new Set([...localOrigins, ...configured]);
}

export function isAllowedOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return !origin || allowedOrigins().has(origin);
}

export function corsHeaders(request: Request, cacheControl = "no-store") {
  const origin = request.headers.get("origin");
  const allowed = origin && allowedOrigins().has(origin);
  return {
    ...(allowed ? { "Access-Control-Allow-Origin": origin } : {}),
    "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Cache-Control": cacheControl,
    "Content-Type": "application/json; charset=utf-8",
    "Vary": "Origin",
  };
}

export function jsonResponse(
  request: Request,
  status: number,
  payload: Record<string, unknown>,
  cacheControl = "no-store",
) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: corsHeaders(request, cacheControl),
  });
}

export function optionsResponse(request: Request) {
  return new Response(null, {
    status: 204,
    headers: corsHeaders(request),
  });
}

export function createAdminClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceRoleKey) {
    throw new Error("Supabase Edge Function service configuration is missing.");
  }
  return createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function checkRateLimit(
  admin: ReturnType<typeof createAdminClient>,
  request: Request,
  action: string,
  limit: number,
  windowSeconds: number,
) {
  const rateLimitSalt = Deno.env.get("RATE_LIMIT_SALT");
  const ipAddress = request.headers.get("cf-connecting-ip")
    || request.headers.get("x-real-ip")
    || request.headers.get("x-forwarded-for")?.split(",")[0].trim();
  if (!rateLimitSalt || !ipAddress) {
    throw new Error("Rate-limit configuration or client address is unavailable.");
  }

  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${rateLimitSalt}:${ipAddress}`),
  );
  const subjectKey = Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  const { data, error } = await admin.rpc("consume_accentia_rate_limit", {
    p_action: action,
    p_subject_key: subjectKey,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    throw new Error(`Rate limiting failed: ${error.message}`);
  }
  return data === true;
}
