/**
 * The whole usage scenario, clicked through on both sides, and each way it can
 * go wrong or start again. Only the mesh is fake (`src/scenario/fake-mesh.ts`).
 */

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Scenario } from "../src/scenario/scenario.js";

beforeEach(() => void render(<Scenario />));
afterEach(cleanup);

// the panes stay under an open dialog, which hides them from the accessibility tree
const pane = (name: string) => within(screen.getByRole("region", { name, hidden: true }));
const dirk = () => pane("Dirk's computer");
const claudia = () => pane("Claudia's phone");
type Pane = ReturnType<typeof pane>;
const click = (where: Pane, name: string) =>
  fireEvent.click(where.getByRole("button", { name, hidden: true }));
/** A click in the dialog that asks first. */
const confirm = async (name: string) =>
  fireEvent.click(await screen.findByRole("button", { name }));

async function share(name = "fooService", address = "http://localhost:5173") {
  fireEvent.change(dirk().getByLabelText("Name"), { target: { value: name } });
  fireEvent.change(dirk().getByLabelText("Address"), { target: { value: address } });
  click(dirk(), "Share service");
}

async function shareFooService() {
  click(dirk(), "Connect to the local proxy");
  await dirk().findByText("Local proxy connected");
  await share();
  await dirk().findByText("Working");
}

/** Dirk makes an invite; answers its link. */
async function invite(name = "Claudia") {
  click(dirk(), "Invite a guest");
  const dialog = within(await screen.findByRole("dialog"));
  fireEvent.change(dialog.getByLabelText("Who is it for?"), { target: { value: name } });
  fireEvent.click(dialog.getByRole("button", { name: "Make the link" }));
  const link = (dialog.getByLabelText("Link") as HTMLInputElement).value;
  fireEvent.click(dialog.getByRole("button", { name: "Done" }));
  return link;
}

const frame = () => claudia().findByTitle("fooService, shared by Dirk");

async function join() {
  click(claudia(), "Open the link from Dirk");
  expect(claudia().getByText("Dirk invited you to see their services")).toBeTruthy();
  click(claudia(), "Join Dirk");
  await frame();
}

async function inviteAndJoin() {
  await invite();
  await join();
}

const openLink = (link: string) => {
  fireEvent.change(claudia().getByLabelText("Invite link"), { target: { value: link } });
  click(claudia(), "Open");
};

describe("PeerShare — the full scenario", () => {
  it("share → probe → invite → join → view → pause → revoke → invited again", async () => {
    await shareFooService();
    await inviteAndJoin();
    expect(dirk().getByText("Claudia")).toBeTruthy();

    click(dirk(), "Pause");
    await claudia().findByText("Dirk paused fooService");
    click(dirk(), "Resume");
    await frame();

    click(dirk(), "Revoke");
    await confirm("Revoke Claudia");
    await claudia().findByText("Dirk ended your access");
    expect(dirk().queryByText("Claudia")).toBeNull();

    await inviteAndJoin();
    expect(dirk().getByText("Claudia")).toBeTruthy();
  });

  it("nothing behind the local proxy is tried before Dirk connects to it", async () => {
    await share();
    await new Promise((r) => setTimeout(r, 30));
    expect(dirk().getByText("Testing…")).toBeTruthy();
    click(dirk(), "Connect to the local proxy");
    await dirk().findByText("Working");
  });

  it("the local proxy stops: Dirk sees it when he checks, and again when it is back", async () => {
    click(dirk(), "Stopped");
    click(dirk(), "Connect to the local proxy");
    await dirk().findByText("The local proxy isn't running");
    await share();
    await dirk().findByText("Not reachable");
    click(dirk(), "Runs");
    click(dirk(), "Check again");
    await dirk().findByText("Working");
  });

  it("reopening the link she joined with lets her back in; after Close session it is used", async () => {
    await shareFooService();
    await inviteAndJoin();
    click(claudia(), "Close the tab");
    expect(dirk().getByTitle("Offline")).toBeTruthy();
    click(claudia(), "Open the link from Dirk");
    await frame();
    expect(dirk().getByTitle("Online")).toBeTruthy();

    click(claudia(), "Close session");
    await confirm("Close and forget");
    expect(dirk().queryByText("Claudia")).toBeNull();
    click(claudia(), "Open the link from Dirk");
    click(claudia(), "Join Dirk");
    await claudia().findByText("This invite link has already been used");
    await inviteAndJoin();
  });

  it("revoked while her tab was closed: the link tells her", async () => {
    await shareFooService();
    await inviteAndJoin();
    click(claudia(), "Close the tab");
    click(dirk(), "Revoke");
    await confirm("Revoke Claudia");
    click(claudia(), "Open the link from Dirk");
    await claudia().findByText("Dirk ended your access");
  });

  it("a second invite leaves the first one good", async () => {
    await shareFooService();
    const first = await invite("Claudia");
    await invite("Marc");
    openLink(first);
    click(claudia(), "Join Dirk");
    await frame();
    expect(dirk().getByText("Claudia")).toBeTruthy();
  });

  it("she declines, then changes her mind", async () => {
    await shareFooService();
    await invite();
    click(claudia(), "Open the link from Dirk");
    click(claudia(), "Decline");
    expect(claudia().getByText("You declined Dirk's invite")).toBeTruthy();
    await join();
  });

  it("a day passes: the link has expired, and a new one works", async () => {
    await shareFooService();
    await invite();
    click(dirk(), "A day passes");
    click(claudia(), "Open the link from Dirk");
    click(claudia(), "Join Dirk");
    await claudia().findByText("This invite has expired");
    await inviteAndJoin();
  });

  it("Dirk stops sharing: she is offline to him and he to her; what he changes shows once he is back", async () => {
    await shareFooService();
    await inviteAndJoin();
    click(dirk(), "Stop sharing");
    await claudia().findByText(/Dirk's computer isn't answering/);
    expect(dirk().getByTitle("Offline")).toBeTruthy();
    expect(dirk().getByRole("button", { name: "Revoke" })).toHaveProperty("disabled", true);
    click(dirk(), "Pause");
    expect(claudia().queryByText("Dirk paused fooService")).toBeNull();

    click(dirk(), "Start sharing");
    await claudia().findByText("Dirk paused fooService");
    expect(claudia().queryByText(/Dirk's computer isn't answering/)).toBeNull();
    expect(dirk().getByTitle("Online")).toBeTruthy();
  });

  it("she leaves while Dirk is away: his list loses her once he is back", async () => {
    await shareFooService();
    await inviteAndJoin();
    click(dirk(), "Stop sharing");
    click(claudia(), "Close session");
    await confirm("Close and forget");
    expect(dirk().getByText("Claudia")).toBeTruthy();
    click(dirk(), "Start sharing");
    expect(dirk().queryByText("Claudia")).toBeNull();
  });

  it("she joins while Dirk is away: told so, and Try again works once he is back", async () => {
    await shareFooService();
    await invite();
    click(dirk(), "Stop sharing");
    click(claudia(), "Open the link from Dirk");
    click(claudia(), "Join Dirk");
    await claudia().findByText(/Ask Dirk to check that PeerShare is/);
    click(dirk(), "Start sharing");
    click(claudia(), "Try again");
    await frame();
  });

  it("several services: one crashes, the other stays; the default is one, and moves", async () => {
    await shareFooService();
    click(dirk(), "Share another service");
    await share("Product docs", "https://docs.example.com");
    await inviteAndJoin();
    click(dirk(), "Crashed");
    click(claudia(), "fooService");
    await claudia().findByText("fooService isn't answering");
    click(claudia(), "Product docs");
    await claudia().findByTitle("Product docs, shared by Dirk");
    click(claudia(), "fooService");
    click(dirk(), "Run");
    click(claudia(), "Try again");
    await frame();

    expect(dirk().getAllByText("default")).toHaveLength(1);
    // taking the default off a service in its form hands it to the other one
    fireEvent.click(dirk().getAllByRole("button", { name: "Edit" })[0] as HTMLElement);
    fireEvent.click(dirk().getByRole("checkbox"));
    click(dirk(), "Save");
    expect(dirk().getAllByText("default")).toHaveLength(1);
    const names = () =>
      claudia()
        .getAllByRole("button", { name: /fooService|Product docs/ })
        .map((b) => b.textContent);
    expect(names()).toEqual(["Product docs", "fooService"]);
    fireEvent.click(dirk().getAllByRole("button", { name: "Remove" })[1] as HTMLElement);
    await confirm("Remove Product docs");
    expect(dirk().getAllByText("default")).toHaveLength(1);
    await frame();
  });
});
