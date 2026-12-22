import type { Instrumentation } from "next";

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { initErrorReporting } = await import("./server/observability");
    initErrorReporting("app");
  }
}

export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { reportError } = await import("./server/observability");
  reportError(err, {
    where: context.routeType,
    route: context.routePath,
    method: request.method,
    path: request.path,
    digest:
      typeof err === "object" && err !== null && "digest" in err ? String(err.digest) : undefined,
  });
};
