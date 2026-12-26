// A bar at the top of every page of an owner, while Pi Roam wants to restart.
import { Button } from "@earendil-works/elanor-react";
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { pageHold, useAction, useHeld, useMe, useMessages } from "@earendil-works/pi-roam/v1/web";
import styles from "./bar.module.css";
import { RestartBar, type Status } from "./contract.ts";
import { messages, type Words } from "./messages.ts";

const READ = ["status"] as const;

export default defineFacet((_host, self) => {
  pageHold(self, Bar);
  self.contribute(Translations, messages.translations);
});

function Bar() {
  const me = useMe();
  const isOwner = me?.kind === "person" && me.owner;
  const hold = useHeld(RestartBar, isOwner ? {} : undefined, READ);
  const held = hold.kind === "ready" ? hold.held : undefined;
  const action = useAction(held);
  const { t } = useMessages(messages);
  if (held === undefined || held.data.status.kind === "running") return null;
  return (
    <div className={styles.bar} data-restart-bar role="status">
      <span>{action.error ?? textOf(held.data.status, t)}</span>
      {held.data.status.kind === "waiting" && (
        <Button
          className={styles.now}
          density="compact"
          semantic="negative"
          pending={action.pending}
          onClick={() => action.run((ctx) => held.plain.now(ctx))}
        >
          {t("now")}
        </Button>
      )}
    </div>
  );
}

function textOf(status: Exclude<Status, { kind: "running" }>, t: Words): string {
  if (status.kind === "refused") return t("refused", status.why);
  const wants = status.why === null ? t("wants") : t("wantsFor", status.why);
  return status.working === 0 ? wants : `${wants} ${t("waits", status.working)}`;
}
