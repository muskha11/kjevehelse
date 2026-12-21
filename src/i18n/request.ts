import { getRequestConfig } from "next-intl/server";

import messages from "../../messages/nb.json";

export const locale = "nb" as const;
export const timeZone = "Europe/Oslo";

export default getRequestConfig(async () => ({
  locale,
  timeZone,
  messages,
}));
