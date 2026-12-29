export default {
  async fetch(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url);

    // A small endpoint to confirm that the backend is running.
    if (request.method === "GET" && pathname === "/api/health") {
      return Response.json({
        status: "ok",
        service: "incidentpilot-ai",
      });
    }

    return Response.json({ error: "Not found" }, { status: 404 });
  },
};