import { getMcpInfo, MCP_PATH } from "@/server/mcp/server";

export const dynamic = "force-dynamic";

/** MCP Server Card (SEP-1649): lets agents discover the public read-only server at /mcp. */
export async function GET() {
  const { serverInfo, description, tools } = await getMcpInfo();
  return Response.json(
    {
      version: "1.0",
      protocolVersion: "2025-11-25",
      serverInfo,
      description,
      transport: { type: "streamable-http", endpoint: MCP_PATH },
      capabilities: { tools: {} },
      authentication: { required: false },
      tools: Object.values(tools),
    },
    {
      headers: { "Cache-Control": "public, max-age=600", "Access-Control-Allow-Origin": "*" },
    },
  );
}
