import { getWsBaseUrl } from '@/services/api';

export type WsServerEvent =
  | { type: 'connected'; userId: string }
  | { type: 'staff_message'; message: Record<string, unknown> }
  | { type: 'staff_read'; userId: string; peerId: string }
  | { type: 'patient_message'; message: Record<string, unknown> }
  | { type: 'patient_read'; doctorId: string; patientId: string };

type Listener = (event: WsServerEvent) => void;

export class MessagesSocket {
  private ws: WebSocket | null = null;
  private listeners = new Set<Listener>();
  private userId = '';
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private intentionalClose = false;

  connect(userId: string) {
    if (this.userId !== userId) {
      this.intentionalClose = true;
      this.ws?.close();
      this.intentionalClose = false;
    }
    this.userId = userId;
    this.open();
  }

  isOpen() {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  private open() {
    if (!this.userId) return;
    const url = `${getWsBaseUrl()}/ws/messages?userId=${encodeURIComponent(this.userId)}`;
    try {
      this.ws = new WebSocket(url);
    } catch {
      this.scheduleReconnect();
      return;
    }

    this.ws.onopen = () => {
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      this.listeners.forEach((fn) => fn({ type: 'connected', userId: this.userId }));
    };

    this.ws.onmessage = (evt) => {
      try {
        const data = JSON.parse(String(evt.data)) as WsServerEvent;
        this.listeners.forEach((fn) => fn(data));
      } catch {
        /* ignore malformed */
      }
    };

    this.ws.onclose = () => {
      if (!this.intentionalClose) this.scheduleReconnect();
    };
    this.ws.onerror = () => this.ws?.close();
  }

  private scheduleReconnect() {
    if (this.reconnectTimer || this.intentionalClose) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.open();
    }, 5000);
  }

  subscribe(listener: Listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  send(payload: Record<string, unknown>) {
    if (this.isOpen()) {
      this.ws!.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }

  disconnect() {
    this.intentionalClose = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.ws?.close();
    this.ws = null;
    this.intentionalClose = false;
  }
}

export const messagesSocket = new MessagesSocket();
