import { Platform } from "react-native";

type ApiFetchOptions = RequestInit & { timeoutMs?: number };

function withTrailingSlashRemoved(url: string) {
  return url.endsWith("/") ? url.slice(0, -1) : url;
}

/**
 * Configure this per environment:
 * - Web: usually http://127.0.0.1:8000
 * - Android emulator: http://10.0.2.2:8000
 * - Physical phone: http://<YOUR_LAN_IP>:8000
 */
export function getApiBaseUrl() {
  const envUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
  if (envUrl) return withTrailingSlashRemoved(envUrl);

  // Sensible defaults for local dev
  if (Platform.OS === "android") return "http://10.0.2.2:8000";
  return "http://127.0.0.1:8000";
}

/** WebSocket base URL matching `getApiBaseUrl()`. */
export function getWsBaseUrl() {
  const http = getApiBaseUrl();
  if (http.startsWith('https://')) return http.replace('https://', 'wss://');
  return http.replace('http://', 'ws://');
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const base = getApiBaseUrl();
  const url = `${base}${path.startsWith("/") ? path : `/${path}`}`;

  const { timeoutMs = 30000, ...init } = options;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const message = errBody?.detail || errBody?.message || `HTTP ${res.status}`;
      const detail =
        typeof message === "string" ? message : Array.isArray(message) ? JSON.stringify(message) : `HTTP ${res.status}`;
      throw new Error(detail);
    }

    return (await res.json()) as T;
  } catch (e: unknown) {
    if (e instanceof Error && e.name === "AbortError") {
      throw new Error("Request timed out — check your connection and API URL.");
    }
    const msg = e instanceof Error ? e.message : String(e);
    if (
      e instanceof TypeError ||
      /network request failed|failed to fetch|networkerror/i.test(msg)
    ) {
      throw new Error(
        `Cannot reach API at ${base}. Run the FastAPI backend (port 8000) or set EXPO_PUBLIC_API_BASE_URL (use your PC LAN IP on a physical device).`
      );
    }
    throw e;
  } finally {
    clearTimeout(timeout);
  }
}

/** Quick connectivity check — same host/port as `getApiBaseUrl()`. */
export async function checkApiHealth(): Promise<{ ok: boolean; database?: string }> {
  const base = getApiBaseUrl();
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${base}/health`, { signal: controller.signal });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; database?: string };
    if (!res.ok) return { ok: false, database: data.database };
    return { ok: !!data.ok, database: data.database };
  } catch {
    return { ok: false };
  } finally {
    clearTimeout(t);
  }
}

