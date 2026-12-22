import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { INVITE_TTL_MS } from "../src/model.js";
import { InviteDialog } from "../src/peershare/invite-dialog.js";

afterEach(cleanup);

const now = new Date("2026-10-30T10:00:00Z");
const invite = {
  url: "https://tools.sandclaw.ai/peer-share/invite#join=eyJyZWxheUFkZHJzIjpb&from=Dirk",
  expiresAt: new Date(now.getTime() + INVITE_TTL_MS),
  used: false,
  guestName: "Claudia",
};

const on = { onMake: vi.fn(), onAnother: vi.fn(), onClose: vi.fn() };

describe("U2 — the invite modal", () => {
  it("Copy puts the exact link on the clipboard; it says the link works once, and until when", () => {
    const writeText = vi.fn(async () => {});
    Object.assign(navigator, { clipboard: { writeText } });
    render(<InviteDialog open invite={invite} now={now} {...on} />);

    fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
    expect(writeText).toHaveBeenCalledWith(invite.url);
    expect(screen.getByText("The link works once. It expires in 24 h.")).toBeTruthy();
  });

  it("shows the link as a QR code a phone camera can open", () => {
    render(<InviteDialog open invite={invite} now={now} {...on} />);
    expect(screen.getByRole("img", { name: "QR code of the invite link" })).toBeTruthy();
  });

  it("a used link says so, instead of offering it again", () => {
    render(<InviteDialog open invite={{ ...invite, used: true }} now={now} {...on} />);
    expect(screen.getByText(/Claudia joined with this link/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Copy link" })).toBeNull();
  });

  it("asks whom it is for before it makes the link", () => {
    render(<InviteDialog open now={now} {...on} />);
    fireEvent.click(screen.getByRole("button", { name: "Make the link" }));
    expect(on.onMake).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Who is it for?"), { target: { value: " Claudia " } });
    fireEvent.click(screen.getByRole("button", { name: "Make the link" }));
    expect(on.onMake).toHaveBeenCalledExactlyOnceWith("Claudia");
  });

  it("an expired link is not offered, and a new one is a click away", () => {
    render(<InviteDialog open invite={invite} now={invite.expiresAt} {...on} />);
    expect(screen.getByText("This link has expired. Make a new one.")).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "New link" }));
    expect(on.onAnother).toHaveBeenCalledOnce();
  });
});
