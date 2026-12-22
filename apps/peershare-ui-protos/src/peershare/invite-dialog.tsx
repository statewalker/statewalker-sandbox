import { qrSvg } from "@statewalker/httpeers-qr";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
} from "@statewalker/ui.view.shadcn";
import { useMemo, useState } from "react";
import type { Invite } from "../model.js";
import { CopyLink } from "../vendor/link-device/link-device.js";
import { Field } from "../vendor/services/services.js";

export interface InviteDialogProps {
  open: boolean;
  /** The link just made; none while the dialog asks whom it is for. */
  invite?: Invite;
  onMake: (guestName: string) => void;
  /** Back to whom the next one is for. The links already made stay good. */
  onAnother: () => void;
  onClose: () => void;
  /** "Now", for the time left; the clock by default. */
  now?: Date;
}

/** "in 24 h", "in 3 h", "in 12 min". */
function timeLeft(expiresAt: Date, now: Date) {
  const min = Math.max(1, Math.round((expiresAt.getTime() - now.getTime()) / 60_000));
  return min >= 60 ? `in ${Math.round(min / 60)} h` : `in ${min} min`;
}

/**
 * The link as a real QR code (httpeers-qr): what a phone camera opens. The
 * SVG is generated here from the link, never from outside input, so it is
 * safe to insert.
 */
function InviteQr({ url }: { url: string }) {
  const svg = useMemo(() => qrSvg(url), [url]);
  return (
    <div
      role="img"
      aria-label="QR code of the invite link"
      className="mx-auto size-44 [&>svg]:size-full"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

/** Whom it is for, as the Sharer will see it in the guests list. */
function WhoFor({ onMake }: { onMake: (guestName: string) => void }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim() === "") return setError("Say whom it is for.");
        onMake(name.trim());
      }}
    >
      <Field
        id="invite-name"
        label="Who is it for?"
        hint="The name you will see in your guests list. The guest doesn't see it."
        error={error}
      >
        <Input
          id="invite-name"
          value={name}
          aria-invalid={Boolean(error)}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <DialogFooter>
        <Button type="submit">Make the link</Button>
      </DialogFooter>
    </form>
  );
}

export function InviteDialog({
  open,
  invite,
  onMake,
  onAnother,
  onClose,
  now = new Date(),
}: InviteDialogProps) {
  const ended = invite?.used
    ? `${invite.guestName} joined with this link, so it no longer works. Make a new one for the next person.`
    : invite && invite.expiresAt.getTime() <= now.getTime()
      ? "This link has expired. Make a new one."
      : undefined;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{invite ? `Invite ${invite.guestName}` : "Invite a guest"}</DialogTitle>
          <DialogDescription>
            Send it only to the person you mean: whoever joins with it first sees what you share.
          </DialogDescription>
        </DialogHeader>
        {invite == null ? (
          <WhoFor onMake={onMake} />
        ) : (
          <>
            {ended ? (
              <p className="text-sm">{ended}</p>
            ) : (
              <div className="grid gap-4">
                <InviteQr url={invite.url} />
                <CopyLink link={invite.url} />
                <p className="text-muted-foreground text-sm">
                  The link works once. It expires {timeLeft(invite.expiresAt, now)}.
                </p>
              </div>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={onAnother}>
                New link
              </Button>
              <Button onClick={onClose}>Done</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
