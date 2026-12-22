import { Button } from "@statewalker/ui.view.shadcn";
import { Clock, Link2, X } from "lucide-react";
import { type ReactNode, useMemo, useSyncExternalStore } from "react";
import type { BridgeDiagnosis } from "../model.js";
import { BridgeStatus } from "../peershare/bridge-status.js";
import { GuestJoin, OpenInvite } from "../peershare/guest-join.js";
import { GuestList } from "../peershare/guests.js";
import { InviteDialog } from "../peershare/invite-dialog.js";
import { SharerServices } from "../peershare/sharer-services.js";
import { ViewerFrame } from "../peershare/viewer-frame.js";
import { Choice } from "../vendor/team/team.js";
import { FakeMesh, type FakeMeshInit, type World } from "./fake-mesh.js";

function Pane({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="grid min-w-0 content-start gap-3">
      <h2 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</h2>
      {children}
    </section>
  );
}

/** What happens around the page: whoever clicks through decides it. */
function Around({ mesh, world }: { mesh: FakeMesh; world: World }) {
  const set = (change: Partial<World>) => mesh.call({ id: "scenario:set-world", world: change });
  return (
    <div className="grid gap-3 rounded-md border border-dashed p-4 text-sm">
      <p className="text-muted-foreground">
        What happens on Dirk's computer. PeerShare notices when it tries again.
      </p>
      <div className="flex flex-wrap gap-6">
        <Choice
          label="Local proxy"
          value={world.bridge}
          options={[
            { value: "ok", text: "Runs" },
            { value: "bridge-not-running", text: "Stopped" },
            { value: "permission-needed", text: "Blocked by the browser" },
            { value: "token-rejected", text: "Restarted" },
          ]}
          onChange={(bridge: BridgeDiagnosis) => set({ bridge })}
        />
        <Choice
          label="Dirk's local services"
          value={world.servicesRun ? "run" : "stopped"}
          options={[
            { value: "run", text: "Run" },
            { value: "stopped", text: "Crashed" },
          ]}
          onChange={(v) => set({ servicesRun: v === "run" })}
        />
      </div>
      <div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => mesh.call({ id: "scenario:a-day-passes" })}
        >
          <Clock /> A day passes
        </Button>
      </div>
    </div>
  );
}

/**
 * Dirk's computer and Claudia's phone, side by side, on one fake mesh. Every
 * screen is the real component; only `FakeMesh` stands in for the network.
 */
export function Scenario(props: FakeMeshInit = {}) {
  const mesh = useMemo(() => new FakeMesh(props), []);
  const { sharer, guest, world } = useSyncExternalStore(mesh.subscribe, () => mesh.snapshot);
  const link = mesh.lastLink;
  const from = sharer.name.trim() || "Someone";
  const inside = guest.stage === "viewing" && !guest.revoked;
  // Between visits: nothing opened, or a page that ended one.
  const outside = !inside && !["invite", "joining", "machine-offline"].includes(guest.stage);
  const openLink = (url: string) => mesh.call({ id: "peershare:open-link", url });

  return (
    <div className="grid gap-6 p-4 lg:grid-cols-2">
      <Pane label="Dirk's computer">
        <BridgeStatus
          permission={sharer.bridge == null ? "prompt" : "granted"}
          diagnosis={sharer.bridge}
          onCheck={() => mesh.call({ id: "peershare:check-bridge" })}
        />
        <SharerServices
          sharerName={sharer.name}
          onSharerNameChange={(name) => mesh.call({ id: "peershare:set-name", name })}
          services={sharer.services}
          serverOn={sharer.serverOn}
          onShare={(draft, kind) => mesh.call({ id: "peershare:add-service", draft, kind })}
          onEdit={(serviceId, draft, kind) =>
            mesh.call({ id: "peershare:edit-service", serviceId, draft, kind })
          }
          onProbe={(serviceId) => mesh.call({ id: "peershare:probe", serviceId })}
          onToggle={(serviceId) => mesh.call({ id: "peershare:toggle-service", serviceId })}
          onMakeDefault={(serviceId) => mesh.call({ id: "peershare:set-default", serviceId })}
          onRemove={(serviceId) => mesh.call({ id: "peershare:remove-service", serviceId })}
          onInvite={() => mesh.call({ id: "peershare:new-invite" })}
          onServer={(on) => mesh.call({ id: on ? "peershare:start" : "peershare:stop" })}
        />
        <GuestList
          guests={sharer.guests}
          canRevoke={sharer.serverOn}
          onRevoke={(peerId) => mesh.call({ id: "peershare:revoke-guest", peerId })}
        />
        <InviteDialog
          open={sharer.inviteOpen}
          invite={mesh.shownInvite}
          now={mesh.now()}
          onMake={(guestName) => mesh.call({ id: "peershare:invite", guestName })}
          onAnother={() => mesh.call({ id: "peershare:new-invite" })}
          onClose={() => mesh.call({ id: "peershare:close-invite" })}
        />
        <Around mesh={mesh} world={world} />
      </Pane>

      <Pane label="Claudia's phone">
        {guest.stage === "viewing" ? (
          <ViewerFrame
            sharerName={from}
            services={guest.services}
            selected={guest.selected ?? ""}
            link={mesh.guestLink}
            revoked={guest.revoked}
            onSelect={(serviceId) => mesh.call({ id: "peershare:open", serviceId })}
            onTryAgain={(serviceId) => mesh.call({ id: "peershare:open", serviceId })}
            onCloseSession={() => mesh.call({ id: "peershare:close-session" })}
          />
        ) : guest.stage === "no-link" ? null : (
          <GuestJoin
            sharerName={from}
            stage={guest.stage}
            returning={guest.session != null}
            onJoin={() => mesh.call({ id: "peershare:join" })}
            onDecline={() => mesh.call({ id: "peershare:decline" })}
            onCloseSession={() => mesh.call({ id: "peershare:close-session" })}
          />
        )}
        {outside && <OpenInvite onOpen={openLink} />}
        <div className="grid gap-2 rounded-md border border-dashed p-4 text-sm">
          <p className="text-muted-foreground">
            {inside
              ? "Closing the tab keeps her in: the link opens it again."
              : link
                ? `${from}'s last link is in her chat. In real life it may also be a QR code.`
                : "Waiting for Dirk to invite her."}
          </p>
          <div>
            {inside ? (
              <Button variant="outline" onClick={() => mesh.call({ id: "scenario:close-tab" })}>
                <X /> Close the tab
              </Button>
            ) : (
              <Button
                variant="outline"
                disabled={link == null || !outside}
                onClick={() => link && openLink(link)}
              >
                <Link2 /> Open the link from Dirk
              </Button>
            )}
          </div>
        </div>
      </Pane>
    </div>
  );
}
