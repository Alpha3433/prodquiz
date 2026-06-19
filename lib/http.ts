import { NextResponse } from "next/server";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export function json<T>(data: T, init?: ResponseInit): NextResponse {
  return NextResponse.json(data, {
    ...init,
    headers: { ...CORS, ...(init?.headers ?? {}) },
  });
}

export function error(message: string, status = 400): NextResponse {
  return json({ error: message }, { status });
}

/** CORS preflight handler — re-export as `OPTIONS` from a route. */
export function preflight(): Response {
  return new Response(null, { status: 204, headers: CORS });
}
