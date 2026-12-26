import type { MessagesOf, Translator } from "@earendil-works/pi-roam/v1";
import { restartPlugin } from "./plugin.ts";

export const messages = restartPlugin.messages({
  en: {
    wants: "Pi Roam wants to restart.",
    wantsFor: (why: string) => `Pi Roam wants to restart for ${why}.`,
    waits: (count: number) =>
      count === 1
        ? "It waits for a session that is working."
        : `It waits for ${count} sessions that are working.`,
    refused: (why: string) => `Pi Roam cannot restart: ${why}`,
    now: "Restart now",
  },
});

export type Words = Translator<(typeof messages)["namespace"], MessagesOf<typeof messages>>;
