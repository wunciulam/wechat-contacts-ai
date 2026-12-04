const ORIGIN = "https://insurance-rose-seven.vercel.app";

export default {
  async fetch(request, env) {
    const incoming = new URL(request.url);
    if (incoming.pathname === "/__baobao_connection") {
      return Response.json(
        { service: "baobao", version: "2026-12-02", origin: ORIGIN },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    if (!incoming.pathname.startsWith("/api/")) {
      return env.ASSETS.fetch(request);
    }

    const target = new URL(incoming.pathname + incoming.search, ORIGIN);
    const forwarded = new Request(target, request);
    forwarded.headers.delete("host");
    const upstream = await fetch(forwarded, { redirect: "manual" });
    const response = new Response(upstream.body, upstream);
    response.headers.set("X-Baobao-Gateway", "cloudflare-test");
    const location = response.headers.get("Location");
    if (location) {
      const destination = new URL(location, target);
      if (destination.origin === ORIGIN) {
        destination.protocol = incoming.protocol;
        destination.host = incoming.host;
        response.headers.set("Location", destination.href);
      }
    }
    return response;
  },
};
