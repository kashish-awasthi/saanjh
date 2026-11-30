"use client";

// Browser-side calls. Same origin (/api is proxied to Express), so the httpOnly
// login cookie is sent automatically and JavaScript never touches the token.
export class ApiError extends Error {
  status: number;
  details?: { field?: string; message: string; sku?: string }[];
  constructor(status: number, message: string, details?: ApiError["details"]) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export async function api<T = unknown>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: options.method || (options.body ? "POST" : "GET"),
    headers: options.body instanceof FormData ? undefined : { "Content-Type": "application/json" },
    body: options.body instanceof FormData ? options.body : options.body ? JSON.stringify(options.body) : undefined,
    credentials: "same-origin",
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error || `Request failed (${res.status})`, data.details);
  return data as T;
}

export const errorText = (err: unknown) => {
  if (err instanceof ApiError) {
    const extra = err.details?.map((d) => d.message).join(". ");
    return extra ? `${err.message}: ${extra}` : err.message;
  }
  return "Something went wrong. Please try again.";
};
