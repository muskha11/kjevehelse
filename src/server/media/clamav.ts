import net from "node:net";

/**
 * Minimal clamd client (INSTREAM over TCP). Streams the file in chunks; clamd answers
 * `stream: OK` or `stream: <signature> FOUND`.
 */
export type ScanResult = { clean: true } | { clean: false; signature: string };

const CHUNK = 64 * 1024;

export function parseClamdReply(reply: string): ScanResult {
  const text = reply.replace(/\0/g, "").trim();
  if (/^stream: OK$/.test(text)) return { clean: true };
  const found = /^stream: (.+) FOUND$/.exec(text);
  if (found?.[1]) return { clean: false, signature: found[1] };
  throw new Error(`Unexpected clamd reply: ${text.slice(0, 200)}`);
}

export async function scanStream(
  source: AsyncIterable<Uint8Array>,
  options: { host: string; port: number; timeoutMs?: number },
): Promise<ScanResult> {
  const socket = net.createConnection({ host: options.host, port: options.port });
  socket.setTimeout(options.timeoutMs ?? 120_000);

  const reply = new Promise<string>((resolve, reject) => {
    const parts: Buffer[] = [];
    socket.on("data", (d: Buffer) => parts.push(d));
    socket.on("end", () => resolve(Buffer.concat(parts).toString("utf8")));
    socket.on("timeout", () => socket.destroy(new Error("clamd timed out")));
    socket.on("error", reject);
  });

  const write = (data: Uint8Array) =>
    new Promise<void>((resolve, reject) =>
      socket.write(data, (err) => (err ? reject(err) : resolve())),
    );

  await new Promise<void>((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("error", reject);
  });
  await write(Buffer.from("zINSTREAM\0"));
  for await (const chunk of source) {
    for (let offset = 0; offset < chunk.byteLength; offset += CHUNK) {
      const part = chunk.subarray(offset, offset + CHUNK);
      const size = Buffer.alloc(4);
      size.writeUInt32BE(part.byteLength);
      await write(size);
      await write(part);
    }
  }
  await write(Buffer.alloc(4)); // zero-length chunk ends the stream
  return parseClamdReply(await reply);
}
