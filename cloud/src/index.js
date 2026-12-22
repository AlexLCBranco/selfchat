// Cloudflare entry point: the request handler plus the live-update hub.
import { DurableObject } from "cloudflare:workers";
import { handle } from "./app.js";
import { Reminders } from "./reminders.js";

export default { fetch: handle };

// One Durable Object holds the open WebSockets (hibernation API, so an idle connection costs
// nothing) and tells every signed-in device the new head after each append. The Worker checks
// the session before a request reaches it. It also keeps the to-do reminders and rings them (SC-54).
export class LiveHub extends DurableObject {
  reminders() { return new Reminders({ storage: this.ctx.storage, env: this.env }); }

  async alarm() { await this.reminders().alarm(); }

  async fetch(request) {
    const { pathname, origin } = new URL(request.url);
    if (pathname.startsWith("/reminders/")) {
      try {
        return Response.json(await this.reminders().handle(pathname.slice(11), await request.json(), origin));
      } catch (error) {
        if (!error.invalid) throw error;
        return Response.json({ message: error.message }, { status: 400 });
      }
    }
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
