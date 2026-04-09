import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { MCP_TOOLS } from "./tools.js";
import type { UnifiedToolDef } from "../llm/tool-schema.js";

const MCP_CONNECT_TIMEOUT = 15_000;

/**
 * Connect to an MCP server that returns localhost endpoints.
 *
 * The innotekseoai.com MCP server sends `http://localhost:3000/api/mcp/message`
 * as its SSE endpoint URL. The MCP SDK validates this origin matches the
 * connection origin and throws. We work around this by temporarily patching
 * the global URL constructor during the SSE handshake.
 */
async function connectWithOriginFix(
  serverUrl: URL,
  headers: Record<string, string>,
): Promise<{ client: Client; transport: SSEClientTransport }> {
  const connOrigin = serverUrl.origin;
  const RealURL = globalThis.URL;

  // Custom fetch that rewrites localhost origins and injects auth headers
  const customFetch: typeof globalThis.fetch = async (input, init) => {
    let url = typeof input === "string"
      ? input
      : input instanceof RealURL
        ? input.toString()
        : (input as Request).url;
    try {
      const parsed = new RealURL(url);
      if (parsed.origin !== connOrigin) {
        url = new RealURL(parsed.pathname + parsed.search, connOrigin).toString();
      }
    } catch { /* leave as-is */ }
    return globalThis.fetch(url, {
      ...init,
      headers: { ...(init?.headers as Record<string, string> ?? {}), ...headers },
    });
  };

  const transport = new SSEClientTransport(serverUrl, {
    eventSourceInit: { fetch: customFetch },
    requestInit: { headers },
  });

  // Patch URL globally during connect so the SDK's endpoint origin check passes.
  // The SDK does: new URL(endpointEventData, this._url) and then checks origins match.
  // @ts-ignore — intentional global override
  globalThis.URL = function PatchedURL(
    input: string | URL,
    base?: string | URL,
  ) {
    const result = new RealURL(input, base);
    // Rewrite localhost origins to the real server for MCP paths
    if (typeof input === "string" && result.origin !== connOrigin &&
        result.origin.includes("localhost")) {
      return new RealURL(result.pathname + result.search, connOrigin);
    }
    return result;
  } as unknown as typeof URL;
  Object.setPrototypeOf(globalThis.URL, RealURL);
  Object.setPrototypeOf(globalThis.URL.prototype, RealURL.prototype);
  // Copy static properties
  for (const key of Object.getOwnPropertyNames(RealURL)) {
    if (key !== "prototype" && key !== "length" && key !== "name") {
      try {
        Object.defineProperty(globalThis.URL, key,
          Object.getOwnPropertyDescriptor(RealURL, key)!);
      } catch { /* skip non-configurable */ }
    }
  }

  const client = new Client({ name: "innotekseo-console", version: "0.1.0" });

  try {
    // Use a timeout to prevent hanging forever
    await Promise.race([
      client.connect(transport),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("MCP connection timed out")), MCP_CONNECT_TIMEOUT),
      ),
    ]);
  } finally {
    // Always restore the real URL constructor
    globalThis.URL = RealURL;
  }

  return { client, transport };
}

export class McpClientWrapper {
  private client: Client | null = null;
  private connected = false;
  private readonly serverUrl: string;
  private readonly apiKey: string;

  constructor(serverUrl: string, apiKey: string) {
    this.serverUrl = serverUrl;
    this.apiKey = apiKey;
  }

  async connect(): Promise<void> {
    const url = new URL(this.serverUrl);
    const headers = { Authorization: `Bearer ${this.apiKey}` };
    const { client, transport } = await connectWithOriginFix(url, headers);
    this.client = client;
    this.connected = true;
    // Track disconnection so hasMcp() reflects reality
    transport.onclose = () => { this.connected = false; };
    transport.onerror = () => { this.connected = false; };
  }

  async disconnect(): Promise<void> {
    if (this.client) { await this.client.close(); this.client = null; this.connected = false; }
  }

  isConnected(): boolean { return this.connected; }

  getToolDefinitions(): UnifiedToolDef[] { return MCP_TOOLS; }

  async callTool(toolName: string, args: Record<string, unknown>): Promise<unknown> {
    if (!this.client || !this.connected) throw new Error("MCP client not connected. Call connect() first.");
    return this.client.callTool({ name: toolName, arguments: args });
  }

  async listRemoteTools(): Promise<string[]> {
    if (!this.client || !this.connected) throw new Error("MCP client not connected. Call connect() first.");
    const result = await this.client.listTools();
    return result.tools.map((t) => t.name);
  }
}
