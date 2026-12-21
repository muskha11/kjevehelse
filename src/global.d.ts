import type messages from "../messages/nb.json";
import type { locale } from "./i18n/request";

declare module "next-intl" {
  interface AppConfig {
    Locale: typeof locale;
    Messages: typeof messages;
  }
}
