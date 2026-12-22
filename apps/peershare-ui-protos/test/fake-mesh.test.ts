/** What the scenario's fake mesh must not contradict, where clicking through does not show it. */

import { describe, expect, it, vi } from "vitest";
import { FakeMesh } from "../src/scenario/fake-mesh.js";

const LOCAL = "http://localhost:5173";

/** Dirk, sharing one local service through a connected local proxy unless told otherwise. */
async function sharing({ connected = true } = {}) {
  const mesh = new FakeMesh({ latencyMs: 0 });
  if (connected) {
    mesh.call({ id: "peershare:check-bridge" });
    await vi.waitFor(() => expect(mesh.snapshot.sharer.bridge).toBe("ok"));
  }
  add(mesh, "fooService", LOCAL);
  return mesh;
}

function add(mesh: FakeMesh, name: string, target: string) {
  const kind = target.startsWith("https:") ? "direct" : "bridged";
  mesh.call({ id: "peershare:add-service", draft: { name, target, isDefault: false }, kind });
  return mesh.snapshot.sharer.services.at(-1)?.id as string;
}

function invite(mesh: FakeMesh, guestName = "Claudia") {
  mesh.call({ id: "peershare:invite", guestName });
  return mesh.lastLink as string;
}

const stage = (mesh: FakeMesh) => mesh.snapshot.guest.stage;

async function joinWith(mesh: FakeMesh, url: string) {
  mesh.call({ id: "peershare:open-link", url });
  mesh.call({ id: "peershare:join" });
  await vi.waitFor(() => expect(stage(mesh)).toBe("viewing"));
}

describe("the local proxy", () => {
  it("a service's test tells how the proxy is, too", async () => {
    const mesh = await sharing();
    const id = mesh.snapshot.sharer.services[0]?.id as string;
    const sharer = () => [
      mesh.snapshot.sharer.bridge,
      mesh.snapshot.sharer.services.find((s) => s.id === id)?.health,
    ];
    await vi.waitFor(() => expect(sharer()).toEqual(["ok", "ok"]));
    mesh.call({ id: "scenario:set-world", world: { bridge: "bridge-not-running" } });
    mesh.call({ id: "peershare:probe", serviceId: id });
    await vi.waitFor(() => expect(sharer()).toEqual(["bridge-not-running", "down"]));
    mesh.call({ id: "scenario:set-world", world: { bridge: "ok" } });
    mesh.call({ id: "peershare:probe", serviceId: id });
    await vi.waitFor(() => expect(sharer()).toEqual(["ok", "ok"]));
  });

  it("before Dirk connects to it, his guest gets no local service either", async () => {
    const mesh = await sharing({ connected: false });
    await joinWith(mesh, invite(mesh));
    expect(mesh.snapshot.guest.services[0]?.down).toBe(true);
  });
});

describe("a guest who is in already", () => {
  it("opens somebody else's link: she is back in, and the link stays good", async () => {
    const mesh = await sharing();
    await joinWith(mesh, invite(mesh));
    const marc = invite(mesh, "Marc");
    mesh.call({ id: "scenario:close-tab" });
    mesh.call({ id: "peershare:open-link", url: marc });
    await vi.waitFor(() => expect(stage(mesh)).toBe("viewing"));
    expect(mesh.snapshot.sharer.guests.map((g) => g.name)).toEqual(["Claudia"]);
    expect(mesh.snapshot.sharer.invites.map((i) => i.used)).toEqual([true, false]);
  });

  it("revoked meanwhile, a new invite asks her again", async () => {
    const mesh = await sharing();
    await joinWith(mesh, invite(mesh));
    mesh.call({ id: "scenario:close-tab" });
    mesh.call({ id: "peershare:revoke-guest", peerId: mesh.snapshot.guest.peerId });
    const again = invite(mesh, "Claudia again");
    mesh.call({ id: "peershare:open-link", url: again });
    await vi.waitFor(() => expect(stage(mesh)).toBe("invite"));
    await joinWith(mesh, again);
    expect(mesh.snapshot.guest.revoked).toBe(false);
    expect(mesh.snapshot.sharer.guests.map((g) => g.name)).toEqual(["Claudia again"]);
  });
});

describe("the services a guest hears of", () => {
  it("the one she looks at is removed: the next one is shown, and asked for", async () => {
    const mesh = await sharing();
    const docs = add(mesh, "Docs", "https://docs.example.com");
    await joinWith(mesh, invite(mesh));
    const [first] = mesh.snapshot.sharer.services;
    expect(mesh.snapshot.guest.selected).toBe(first?.id);
    mesh.call({ id: "peershare:remove-service", serviceId: first?.id as string });
    expect(mesh.snapshot.guest.selected).toBe(docs);
  });

  it("one shared while she watches is asked for: it may be down", async () => {
    const mesh = new FakeMesh({ latencyMs: 0 });
    await joinWith(mesh, invite(mesh));
    expect(mesh.snapshot.guest.services).toEqual([]);
    mesh.call({ id: "scenario:set-world", world: { servicesRun: false } });
    const id = add(mesh, "fooService", LOCAL);
    expect(mesh.snapshot.guest).toMatchObject({ selected: id, services: [{ id, down: true }] });
  });
});
