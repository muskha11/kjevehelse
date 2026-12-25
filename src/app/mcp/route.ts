import { createMcpHandler } from "@modelcontextprotocol/server";

import { createPublicMcpServer } from "@/server/mcp/server";
import { limitRequest } from "@/server/rate-limit";

export const dynamic = "force-dynamic";

// Anonymous and stateless. The tool list never changes, so long-lived subscription streams, which
// would only tie up connections, are refused.
const handler = createMcpHandler(createPublicMcpServer, {
  maxRequestBodySize: 64 * 1024,
  maxSubscriptions: 0,
});

async function handle(request: Request): Promise<Response> {
  const limit = await limitRequest("mcp");
  if (!limit.ok) {
    const retry = Math.max(1, Math.ceil((limit.resetAt.getTime() - Date.now()) / 1000));
    return Response.json(
      { error: "rate_limited" },
      { status: 429, headers: { "Retry-After": String(retry) } },
    );
  }
  return handler.fetch(request);
}

export { handle as DELETE, handle as GET, handle as POST };
