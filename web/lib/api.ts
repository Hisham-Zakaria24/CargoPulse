const BASE = process.env.NEXT_PUBLIC_GATEWAY_URL ?? "http://localhost:4000";
let token = "";

export function setToken(t: string) {
  token = t;
  if (typeof window === "undefined") return;
  if (t) localStorage.setItem("cp_token", t);
  else localStorage.removeItem("cp_token");
}

export function getToken() {
  if (!token && typeof window !== "undefined") token = localStorage.getItem("cp_token") ?? "";
  return token;
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(BASE + path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}) },
  });
  if (res.status === 401 && path !== "/auth/login") {
    setToken("");
    throw new Error("unauthorized");
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? body.detail ?? res.statusText);
  }
  return res.json();
}
