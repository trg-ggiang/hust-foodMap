import type { DataEnvelope, Restaurant } from "@hust-foodmap/contracts";
import type { SessionEnvelope, StudentCredentials, StudentRegistration, ReviewEnvelope, ReviewInput } from "@hust-foodmap/contracts";
const base = (process.env.NEXT_PUBLIC_API_URL || "/api").replace(/\/$/, "");
export async function loadRestaurants(
  signal?: AbortSignal,
): Promise<DataEnvelope<Restaurant[]>> {
  const response = await fetch(`${base}/restaurants`, {
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(10000)])
      : AbortSignal.timeout(10000),
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`Restaurant API: ${response.status}`);
  const envelope: DataEnvelope<Restaurant[]> = await response.json();
  if (!Array.isArray(envelope.data))
    throw new Error("Invalid restaurant response");
  return envelope;
}

export class ApiError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

async function communityRequest<T>(path: string, method = "GET", body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`${base}${path}`, {
    method, credentials: "same-origin", cache: "no-store",
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000),
    headers: { Accept: "application/json", ...(method !== "GET" ? { "Content-Type": "application/json", "X-Foodmap-Client": "web" } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    const message = Array.isArray(error?.message) ? error.message.join(" ") : error?.message;
    throw new ApiError(response.status, typeof message === "string" ? message : "Chưa thực hiện được. Hãy thử lại.");
  }
  return response.json();
}

export const loadSession = (signal?: AbortSignal) => communityRequest<SessionEnvelope>("/auth/session", "GET", undefined, signal);
export const loginStudent = (input: StudentCredentials) => communityRequest<SessionEnvelope>("/auth/login", "POST", input);
export const registerStudent = (input: StudentRegistration) => communityRequest<SessionEnvelope>("/auth/register", "POST", input);
export const logoutStudent = () => communityRequest<SessionEnvelope>("/auth/logout", "POST");
export const loadReviews = (id: string, signal?: AbortSignal) => communityRequest<ReviewEnvelope>(`/restaurants/${encodeURIComponent(id)}/reviews`, "GET", undefined, signal);
export const saveReview = (id: string, input: ReviewInput) => communityRequest<ReviewEnvelope>(`/restaurants/${encodeURIComponent(id)}/reviews/mine`, "PUT", input);
