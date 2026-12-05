import type { DungeonBus } from "../bus";
import type { GraphDriver } from "./queries";

export class WsGraphDriver implements GraphDriver {
  private ws: WebSocket;
  private pending = new Map<string, { resolve: (val: any) => void; reject: (err: Error) => void }>();
  private reqSeq = 0;

  private constructor(ws: WebSocket, private bus: DungeonBus) {
    this.ws = ws;
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(String(ev.data));

      if (msg.reqId && this.pending.has(msg.reqId)) {
        const entry = this.pending.get(msg.reqId)!;
        this.pending.delete(msg.reqId);
        if (msg.type === "ERROR") entry.reject(new Error(msg.message));
        else entry.resolve(msg);
        return;
      }

      // Broadcast from another client (swarm bot or CLI REPL)
      if (msg.type === "EVENT") {
        this.bus.emitStateChanged(msg.reason ?? "remote-event");
      }
    };
  }

  static async connect(wsUrl: string, bus: DungeonBus): Promise<WsGraphDriver> {
    const ws = new WebSocket(wsUrl);
    await new Promise<void>((resolve, reject) => {
      ws.onopen = () => resolve();
      ws.onerror = (err) => reject(err);
    });
    return new WsGraphDriver(ws, bus);
  }

  async sendEnvelope(payload: Record<string, unknown>): Promise<any> {
    const reqId = `browser-${++this.reqSeq}`;
    return new Promise((resolve, reject) => {
      this.pending.set(reqId, { resolve, reject });
      this.ws.send(JSON.stringify({ ...payload, reqId }));
    });
  }

  async query<T = Record<string, unknown>>(
    cypher: string,
    params?: Record<string, unknown>
  ): Promise<T[]> {
    const res = await this.sendEnvelope({ type: "CYPHER", cypher, params });
    return (res.rows ?? []) as T[];
  }
}
