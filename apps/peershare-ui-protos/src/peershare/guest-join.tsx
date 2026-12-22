import {
  Button,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Input,
} from "@statewalker/ui.view.shadcn";
import { Loader2, Lock } from "lucide-react";
import { useState } from "react";
import type { JoinOutcome } from "../model.js";
import { EndPage, Frame } from "../vendor/join-invite/join-invite.js";
import { Field } from "../vendor/services/services.js";
import { CloseSession } from "./viewer-frame.js";

/** Where the Guest is: the invite, waiting for the Sharer, or one of the Sharer's answers. */
export type JoinStage = "invite" | "joining" | Exclude<JoinOutcome, "joined">;

export interface GuestJoinProps {
  sharerName: string;
  stage: JoinStage;
  /** This browser joined before: it is let back in, and has nothing to answer. */
  returning?: boolean;
  onJoin: () => void;
  onDecline: () => void;
  onCloseSession?: () => void;
}

/**
 * The page a Guest lands on from the invite link (camera or chat). Same frame
 * and end pages as ui-protos' JoinFlow; the stage comes from outside, because
 * it is the Sharer's tab that answers.
 */
export function GuestJoin({
  sharerName,
  stage,
  returning = false,
  onJoin,
  onDecline,
  onCloseSession,
}: GuestJoinProps) {
  if (stage === "invite-used") {
    return (
      <EndPage title="This invite link has already been used">
        <span>Each link works once, for one person. Ask {sharerName} for a new link.</span>
      </EndPage>
    );
  }
  if (stage === "invite-expired") {
    return (
      <EndPage title="This invite has expired">
        <span>Invite links work for 24 hours. Ask {sharerName} for a new link.</span>
      </EndPage>
    );
  }
  if (stage === "declined") {
    return (
      <EndPage title={`You declined ${sharerName}'s invite`}>
        <span>
          Nothing was stored in this browser. You can close this tab, or open the link again.
        </span>
      </EndPage>
    );
  }

  const joining = stage === "joining";
  const offline = stage === "machine-offline";
  return (
    <Frame>
      <CardHeader>
        <CardTitle>
          {returning
            ? `You joined ${sharerName}'s services before`
            : `${sharerName} invited you to see their services`}
        </CardTitle>
        <CardDescription>
          Nothing to install: they open right here, in this browser.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {offline && (
          <p className="border-warning/60 rounded-md border p-3 text-sm">
            {sharerName}'s computer isn't answering. Ask {sharerName} to check that PeerShare is
            open there, then try again.
          </p>
        )}
        <p className="text-muted-foreground flex items-center gap-2 text-xs">
          <Lock className="size-3.5" /> It is end-to-end encrypted, even on public Wi-Fi.
        </p>
        {!returning && (
          <p className="text-muted-foreground text-xs">
            Once you joined, this link lets this browser back in until you close the session.
          </p>
        )}
      </CardContent>
      <CardFooter className="grid gap-1">
        <Button className="w-full" disabled={joining} onClick={onJoin}>
          {joining ? (
            <>
              <Loader2 className="animate-spin" /> Joining {sharerName}…
            </>
          ) : offline ? (
            "Try again"
          ) : (
            `Join ${sharerName}`
          )}
        </Button>
        {returning ? (
          !joining && <CloseSession sharerName={sharerName} onClose={() => onCloseSession?.()} />
        ) : (
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            disabled={joining}
            onClick={onDecline}
          >
            Decline
          </Button>
        )}
      </CardFooter>
    </Frame>
  );
}

/**
 * The way back in from every page that ends a visit (declined, used, expired,
 * revoked, session closed): an invite link, the same one or a new one.
 */
export function OpenInvite({ onOpen }: { onOpen: (url: string) => void }) {
  const [link, setLink] = useState("");
  const [error, setError] = useState<string>();
  return (
    <form
      className="mx-auto grid w-full max-w-md gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const url = link.trim();
        if (!url.includes("#join=")) return setError("Paste the whole invite link.");
        setError(undefined);
        setLink("");
        onOpen(url);
      }}
    >
      <Field
        id="open-invite"
        label="Invite link"
        hint="Open an invite link to join someone's services."
        error={error}
      >
        <Input
          id="open-invite"
          value={link}
          aria-invalid={Boolean(error)}
          onChange={(e) => setLink(e.target.value)}
        />
      </Field>
      <div>
        <Button type="submit" variant="outline" disabled={link.trim() === ""}>
          Open
        </Button>
      </div>
    </form>
  );
}
