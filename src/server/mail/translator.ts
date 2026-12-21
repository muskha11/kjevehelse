import { createTranslator } from "next-intl";

import messages from "../../../messages/nb.json";

/** Translator usable outside a request (emails, worker jobs). */
export const tEmail = createTranslator({ locale: "nb", messages, namespace: "email" });
export const tAll = createTranslator({ locale: "nb", messages });
