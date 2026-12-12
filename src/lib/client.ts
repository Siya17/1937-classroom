import type { RoomView } from "./view";
export class ServerError extends Error {
  constructor(
    message: string,
    public code = "REQUEST_FAILED",
    public params: Record<string, string | number> = {},
    /** A rejected command still answers with the current room, when it has one. */
    public view?: RoomView,
  ) {
    super(message);
  }
}
export async function api<T>(payload: Record<string, unknown>): Promise<T> {
  const response = await fetch("/api/classroom", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  const data = await response.json();
  if (response.status >= 500) throw new Error("Server unavailable");
  if (!response.ok || data.error)
    throw new ServerError(
      data.error ?? "Request failed",
      data.errorCode,
      data.errorParams,
      data.state ? (data as RoomView) : undefined,
    );
  return data as T;
}
