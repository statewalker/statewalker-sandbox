/**
 * A FAKE of everything below the screens: the Sharer's tab (hub, router,
 * Bridge) and the Guest's member, in one object, in memory. It implements the
 * commands of `apps/peershare-protos/docs/PLAN.md` §2.2 with the behaviour the
 * rungs settled — one-time 24 h invites, pause vs stop vs revoke, close
 * session forgets, a link reopened by who joined with it lets them back in — so the whole scenario can be clicked through. No network,
 * no persistence, no real probe.
 */

import {
  type BridgeDiagnosis,
  type Guest,
  INVITE_TTL_MS,
  type Invite,
  type Service,
  type ServiceDraft,
  type UpstreamKind,
} from "../model.js";
import type { JoinStage } from "../peershare/guest-join.js";
import type { ViewerService } from "../peershare/viewer-frame.js";
import type { LinkState } from "../vendor/group-status/group-status.js";

export interface SharerState {
  name: string;
  serverOn: boolean;
  services: Service[];
  guests: Guest[];
  /** Every invite made: each one works, whatever is made after it. */
  invites: Invite[];
  inviteOpen: boolean;
  /** The one the dialog shows; none while it asks whom the next is for. */
  shownInvite?: string;
  /** What the page knows of the local proxy; absent until the Sharer connects. */
  bridge?: BridgeDiagnosis | "checking";
}

export interface GuestState {
  peerId: string;
  /** "no-link": nothing opened yet, the tab was closed, or the session was. */
  stage: "no-link" | JoinStage | "viewing";
  /** The link on screen. */
  link?: string;
  /** The link this browser joined with: any link of this Sharer's lets it back in until the
   * session is closed, and none but this one is spent. */
  session?: string;
  selected?: string;
  /** The Services as the Sharer last told them: nothing new is heard while sharing is off. */
  services: ViewerService[];
  revoked: boolean;
}

/** What happens outside the page: the person clicking through decides it. */
export interface World {
  /** What the page finds when it tries the local proxy. */
  bridge: BridgeDiagnosis;
  /** Whether the Sharer's own services run. */
  servicesRun: boolean;
}

export interface MeshState {
  sharer: SharerState;
  guest: GuestState;
  world: World;
}

export type Command =
  | { id: "peershare:set-name"; name: string }
  | { id: "peershare:add-service"; draft: ServiceDraft; kind: UpstreamKind }
  | { id: "peershare:edit-service"; serviceId: string; draft: ServiceDraft; kind: UpstreamKind }
  | { id: "peershare:remove-service"; serviceId: string }
  | { id: "peershare:set-default"; serviceId: string }
  | { id: "peershare:toggle-service"; serviceId: string }
  | { id: "peershare:check-bridge" }
  | { id: "peershare:probe"; serviceId: string }
  /** Opens the dialog, or takes it back to whom the next invite is for. */
  | { id: "peershare:new-invite" }
  | { id: "peershare:invite"; guestName: string }
  | { id: "peershare:close-invite" }
  | { id: "peershare:revoke-guest"; peerId: string }
  | { id: "peershare:start" }
  | { id: "peershare:stop" }
  | { id: "peershare:join" }
  | { id: "peershare:decline" }
  | { id: "peershare:open"; serviceId: string }
  | { id: "peershare:close-session" }
  /** The page opened on an invite link. */
  | { id: "peershare:open-link"; url: string }
  // Not PeerShare commands: what people and computers do around it.
  | { id: "scenario:close-tab" }
  | { id: "scenario:a-day-passes" }
  | { id: "scenario:set-world"; world: Partial<World> };

export interface FakeMeshInit {
  now?: () => Date;
  /** How long a probe or a join takes, in ms. */
  latencyMs?: number;
}

export class FakeMesh {
  private state: MeshState;
  private readonly listeners = new Set<() => void>();
  private readonly clock: () => Date;
  private passedMs = 0;
  private readonly latencyMs: number;
  private nextId = 1;

  constructor(init: FakeMeshInit = {}) {
    this.clock = init.now ?? (() => new Date());
    this.latencyMs = init.latencyMs ?? 10;
    this.state = {
      sharer: {
        name: "Dirk",
        serverOn: true,
        services: [],
        guests: [],
        invites: [],
        inviteOpen: false,
      },
      guest: { peerId: "12D3KooWClaudia", stage: "no-link", services: [], revoked: false },
      world: { bridge: "ok", servicesRun: true },
    };
  }

  get snapshot(): MeshState {
    return this.state;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** What Claudia's link to Dirk looks like. */
  get guestLink(): LinkState {
    return this.state.sharer.serverOn ? "connected" : "offline";
  }

  /** The scenario's time: the clock, and the days that passed. */
  now(): Date {
    return new Date(this.clock().getTime() + this.passedMs);
  }

  /** The invite the dialog shows. */
  get shownInvite(): Invite | undefined {
    const { invites, shownInvite } = this.state.sharer;
    return invites.find((i) => i.url === shownInvite);
  }

  /** The last link the Sharer sent: the Guest finds it in their chat. */
  get lastLink(): string | undefined {
    return this.state.sharer.invites.at(-1)?.url;
  }

  call(command: Command): void {
    const { sharer, guest } = this.state;
    switch (command.id) {
      case "peershare:set-name":
        this.setSharer({ name: command.name });
        break;
      case "peershare:add-service": {
        const id = `svc-${this.nextId++}`;
        const isDefault = command.draft.isDefault || sharer.services.length === 0;
        this.setSharer({
          services: [
            ...sharer.services.map((s) => (isDefault ? { ...s, isDefault: false } : s)),
            {
              id,
              name: command.draft.name,
              kind: command.kind,
              target: command.draft.target,
              enabled: true,
              isDefault,
              health: "checking",
              warnings: [],
            },
          ],
        });
        this.probe(id);
        break;
      }
      case "peershare:edit-service":
        this.updateService(command.serviceId, {
          name: command.draft.name,
          target: command.draft.target,
          kind: command.kind,
        });
        if (command.draft.isDefault) this.setDefault(command.serviceId);
        else if (sharer.services.find((s) => s.id === command.serviceId)?.isDefault) {
          // exactly one is the default: it passes to the first other one, if there is any
          const next = sharer.services.find((s) => s.id !== command.serviceId);
          if (next) this.setDefault(next.id);
        }
        this.probe(command.serviceId);
        break;
      case "peershare:remove-service": {
        const left = sharer.services.filter((s) => s.id !== command.serviceId);
        this.setSharer({ services: left });
        if (left[0] && !left.some((s) => s.isDefault)) this.setDefault(left[0].id);
        break;
      }
      case "peershare:set-default":
        this.setDefault(command.serviceId);
        break;
      case "peershare:check-bridge":
        this.checkBridge();
        break;
      case "peershare:toggle-service": {
        const service = sharer.services.find((s) => s.id === command.serviceId);
        if (service == null) break;
        if (service.enabled) {
          this.updateService(service.id, { enabled: false, health: "disabled" });
          break;
        }
        this.updateService(service.id, { enabled: true });
        this.load(service.id);
        this.probe(service.id);
        break;
      }
      case "peershare:probe":
        this.probe(command.serviceId);
        break;
      case "peershare:new-invite":
        this.setSharer({ inviteOpen: true, shownInvite: undefined });
        break;
      case "peershare:invite": {
        // The shape rung 06 settled: httpeers' join blob in the FRAGMENT, plus the Sharer's name.
        const url = `https://tools.sandclaw.ai/peer-share/invite#join=${randomKey()}&from=${encodeURIComponent(sharer.name)}`;
        const expiresAt = new Date(this.now().getTime() + INVITE_TTL_MS);
        const guestName = command.guestName.trim();
        this.setSharer({
          invites: [...sharer.invites, { url, expiresAt, used: false, guestName }],
          shownInvite: url,
        });
        break;
      }
      case "peershare:close-invite":
        this.setSharer({ inviteOpen: false });
        break;
      case "peershare:revoke-guest":
        this.setSharer({ guests: sharer.guests.filter((g) => g.peerId !== command.peerId) });
        if (command.peerId === guest.peerId && guest.stage === "viewing") this.endAccess();
        break;
      case "peershare:start":
        this.setSharer({ serverOn: true });
        // Back online: who left meanwhile is gone from the list, who is still there is in again.
        this.setGuests((g) => (guest.session == null ? undefined : { ...g, online: this.inside }));
        this.tellServices();
        break;
      case "peershare:stop":
        this.setSharer({ serverOn: false });
        this.setSharer({ guests: sharer.guests.map((g) => ({ ...g, online: false })) });
        break;
      case "peershare:open-link":
        this.setGuest({ link: command.url, stage: "invite", revoked: false });
        // A browser that joined is let back in, without asking again.
        if (guest.session != null) this.join();
        break;
      case "peershare:join":
        this.join();
        break;
      case "peershare:decline":
        this.setGuest({ stage: "declined", link: undefined });
        break;
      case "peershare:open":
        this.setGuest({ selected: command.serviceId });
        this.load(command.serviceId);
        break;
      case "peershare:close-session":
        // Leave and forget: her browser loses the session at once; Dirk's list loses her now, or
        // when he is back.
        this.setGuest({
          stage: "no-link",
          link: undefined,
          session: undefined,
          selected: undefined,
          services: [],
        });
        if (sharer.serverOn) this.setGuests(() => undefined);
        break;
      case "scenario:close-tab":
        this.setGuest({ stage: "no-link", link: undefined });
        this.setGuests((g) => ({ ...g, online: false }));
        break;
      case "scenario:a-day-passes":
        this.passedMs += INVITE_TTL_MS;
        this.emit();
        break;
      case "scenario:set-world":
        // Nothing on screen knows until the page tries again.
        this.state = { ...this.state, world: { ...this.state.world, ...command.world } };
        this.emit();
        break;
    }
  }

  private get inside(): boolean {
    return this.state.guest.stage === "viewing";
  }

  private join(): void {
    this.setGuest({ stage: "joining" });
    setTimeout(() => {
      const { sharer, guest } = this.state;
      if (guest.stage !== "joining") return;
      if (!sharer.serverOn) {
        this.setGuest({ stage: "machine-offline" });
        return;
      }
      if (guest.session != null) {
        if (sharer.guests.some((g) => g.peerId === guest.peerId)) this.enter();
        else if (guest.link === guest.session) this.endAccess();
        // revoked, and invited again: the new invite is hers to answer
        else this.setGuest({ session: undefined, stage: "invite" });
        return;
      }
      const invite = sharer.invites.find((i) => i.url === guest.link);
      if (invite == null || invite.used) {
        this.setGuest({ stage: "invite-used" });
        return;
      }
      if (invite.expiresAt.getTime() <= this.now().getTime()) {
        this.setGuest({ stage: "invite-expired" });
        return;
      }
      this.setSharer({
        invites: sharer.invites.map((i) => (i === invite ? { ...i, used: true } : i)),
        guests: [
          ...sharer.guests.filter((g) => g.peerId !== guest.peerId),
          { peerId: guest.peerId, name: invite.guestName, joinedAt: this.now(), online: true },
        ],
      });
      this.setGuest({ session: invite.url });
      this.enter();
    }, this.latencyMs);
  }

  /** The Guest is in: the Services, the default one first. */
  private enter(): void {
    this.setGuest({ stage: "viewing", services: [] });
    this.setGuests((g) => ({ ...g, online: true }));
    this.tellServices();
  }

  /** Revoked: the browser forgets the session, which nobody takes back. */
  private endAccess(): void {
    this.setGuest({ stage: "viewing", revoked: true, session: undefined, services: [] });
  }

  /** The Sharer's Services as the Guest hears of them, the default first, paused ones too. A new
   * one is asked for its page; when the one on screen is gone, the first takes its place. */
  private tellServices(): void {
    const { sharer, guest } = this.state;
    if (!sharer.serverOn || guest.stage !== "viewing" || guest.revoked) return;
    const services = [...sharer.services]
      .sort((a, b) => Number(b.isDefault) - Number(a.isDefault))
      .map((s) => ({
        id: s.id,
        name: s.name,
        paused: !s.enabled,
        down: guest.services.find((old) => old.id === s.id)?.down ?? false,
      }));
    if (JSON.stringify(services) === JSON.stringify(guest.services)) return;
    const selected = services.find((s) => s.id === guest.selected) ?? services[0];
    this.setGuest({ services, selected: selected?.id });
    for (const s of services) {
      const known = guest.services.some((old) => old.id === s.id);
      if (!known || (s === selected && s.id !== guest.selected)) this.load(s.id);
    }
  }

  /** The Guest's frame asks for a Service's page: it comes, or the Service is down. */
  private load(serviceId: string): void {
    const service = this.state.sharer.services.find((s) => s.id === serviceId);
    if (service == null || !this.state.sharer.serverOn) return;
    const down = !this.answers(service);
    this.setGuest({
      services: this.state.guest.services.map((s) => (s.id === serviceId ? { ...s, down } : s)),
    });
  }

  /** Whether a request to a Service gets an answer; a remote site always does here. One behind the
   * local proxy needs the page connected to it, too. */
  private answers(service: Service): boolean {
    if (service.kind === "direct") return true;
    const { world, sharer } = this.state;
    const connected = sharer.bridge === "ok" || sharer.bridge === "checking";
    return connected && world.bridge === "ok" && world.servicesRun;
  }

  /** Tries the local proxy, then every Service behind it. */
  private checkBridge(): void {
    this.setSharer({ bridge: "checking" });
    setTimeout(() => {
      this.setSharer({ bridge: this.state.world.bridge });
      for (const s of this.state.sharer.services) if (s.kind === "bridged") this.probe(s.id);
    }, this.latencyMs);
  }

  /** A pretend probe. Before the Sharer connects to the local proxy, nothing behind it is tried. */
  private probe(serviceId: string): void {
    const service = this.state.sharer.services.find((s) => s.id === serviceId);
    if (service == null || !service.enabled) return;
    this.updateService(serviceId, { health: "checking" });
    if (service.kind === "bridged" && this.state.sharer.bridge == null) return;
    setTimeout(() => {
      // paused, changed or removed meanwhile: this answer is about something else
      const now = this.state.sharer.services.find((s) => s.id === serviceId);
      if (now == null || !now.enabled || now.target !== service.target) return;
      // the test goes through the local proxy: it tells how that is, too
      if (service.kind === "bridged") this.setSharer({ bridge: this.state.world.bridge });
      this.updateService(serviceId, { health: this.answers(service) ? "ok" : "down" });
    }, this.latencyMs);
  }

  private setDefault(id: string): void {
    this.setSharer({
      services: this.state.sharer.services.map((s) => ({ ...s, isDefault: s.id === id })),
    });
  }

  /** Changes the Guest's row in the Sharer's list; undefined takes it out. */
  private setGuests(change: (guest: Guest) => Guest | undefined): void {
    const { peerId } = this.state.guest;
    this.setSharer({
      guests: this.state.sharer.guests.flatMap((g) =>
        g.peerId === peerId ? (change(g) ?? []) : [g],
      ),
    });
  }

  private updateService(id: string, change: Partial<Service>): void {
    this.setSharer({
      services: this.state.sharer.services.map((s) => (s.id === id ? { ...s, ...change } : s)),
    });
  }

  private setSharer(change: Partial<SharerState>): void {
    this.state = { ...this.state, sharer: { ...this.state.sharer, ...change } };
    if (change.services) this.tellServices();
    this.emit();
  }

  private setGuest(change: Partial<GuestState>): void {
    this.state = { ...this.state, guest: { ...this.state.guest, ...change } };
    this.emit();
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }
}

function randomKey(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
