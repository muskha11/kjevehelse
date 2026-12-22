import type { ErrorEvent } from "@sentry/node";
import { describe, expect, it } from "vitest";

import { scrubEvent } from "./observability";

describe("scrubEvent", () => {
  it("drops user, breadcrumbs, headers, cookies, bodies and query strings", () => {
    const event = scrubEvent({
      type: undefined,
      user: { id: "u1", email: "someone@example.test", ip_address: "10.0.0.1" },
      breadcrumbs: [{ message: "clicked" }],
      request: {
        method: "POST",
        url: "https://kjevehelse.no/tilbakestill-passord?token=secret",
        headers: { cookie: "kh.session=abc", "x-forwarded-for": "10.0.0.1" },
        cookies: { "kh.session": "abc" },
        data: { email: "someone@example.test" },
        query_string: "token=secret",
      },
    } as ErrorEvent);
    expect(event.user).toBeUndefined();
    expect(event.breadcrumbs).toBeUndefined();
    expect(event.request).toEqual({
      method: "POST",
      url: "https://kjevehelse.no/tilbakestill-passord",
    });
  });
});
