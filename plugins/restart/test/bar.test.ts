import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import {
  DESKTOP,
  type OpenedPage,
  openPage,
  owner,
  type PagePerson,
  person,
  TEST_MODEL_PROVIDER,
  type TestServer,
} from "@earendil-works/pi-roam/v1/testing";
import { work } from "./work.ts";

// `node --test` writes a report at this signal.
process.report.reportOnSignal = false;
// As if systemd runs it.
process.env.SYSTEMD_EXEC_PID = `${process.pid}`;

const PLUGINS = [TEST_MODEL_PROVIDER, join(import.meta.dirname, "..")];
const BAR = 'document.querySelector("[data-restart-bar]")';

async function open(as: (server: TestServer) => Promise<PagePerson>): Promise<OpenedPage> {
  const options = { plugins: PLUGINS, as, viewport: DESKTOP, ownServer: "it gets a signal" };
  const page = await openPage(options, context);
  await page.open("/");
  await page.browser.wait('document.querySelector("[data-account]") !== null');
  return page;
}

it("shows an owner a bar, and restarts at a click", async () => {
  const page = await open((server) => owner(server, context));
  try {
    assert.equal(await page.browser.evaluate(`${BAR} === null`), true);
    await work(page.server, "sleep 20");
    process.kill(process.pid, "SIGUSR2");
    await page.browser.wait(`${BAR}?.textContent.includes("a session that is working")`);
    // The page makes room for it, and does not scroll.
    assert.equal(
      await page.browser.evaluate("document.documentElement.scrollHeight === innerHeight"),
      true,
    );
    // A test server does not really stop.
    const { value: runtime } = await page.server.host.registry(ServerRuntime, context);
    const stopped = new Promise<void>((done) => Object.assign(runtime, { stop: done }));
    await page.browser.click("[data-restart-bar] button");
    await stopped;
  } finally {
    await page.close(context);
  }
});

it("shows nothing to somebody else", async () => {
  const page = await open((server) => person(server, { name: "Guest" }, context));
  try {
    await work(page.server, "sleep 20");
    process.kill(process.pid, "SIGUSR2");
    await new Promise((done) => setTimeout(done, 1000));
    assert.equal(await page.browser.evaluate(`${BAR} === null`), true);
  } finally {
    await page.close(context);
  }
});
