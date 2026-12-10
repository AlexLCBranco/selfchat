// Cloudflare entry point: the request handler plus the live-update hub.
import { DurableObject } from "cloudflare:workers";
import { handle } from "./app.js";

export default { fetch: handle };

// One Durable Object holds the open WebSockets (hibernation API, so an idle connection costs
// nothing) and tells every signed-in device the new head after each append. The Worker checks
// the session before a WebSocket reaches it.
export class LiveHub extends DurableObject {
  async fetch(request) {
    if (request.headers.get("upgrade") === "websocket") {
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1]);
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    const seq = Number(await request.text());
    for (const socket of this.ctx.getWebSockets()) {
      try { socket.send(JSON.stringify({ seq })); } catch (_) {}
    }
    return new Response("ok");
  }

  webSocketMessage(socket, message) {
    if (message === "ping") socket.send("pong");
  }
}
