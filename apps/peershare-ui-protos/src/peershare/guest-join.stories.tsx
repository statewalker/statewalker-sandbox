import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { GuestJoin, type JoinStage, OpenInvite } from "./guest-join.js";

/** Join leads to `answer` after a moment, as the Sharer's tab would answer. */
function Live({
  start = "invite",
  answer,
  returning,
}: {
  start?: JoinStage;
  answer: JoinStage | "joined";
  returning?: boolean;
}) {
  const [stage, setStage] = useState<JoinStage | "joined">(start);
  if (stage === "joined") {
    return <p className="p-6 text-sm">Joined: the viewer opens (see PeerShare/Guest/Viewer).</p>;
  }
  return (
    <div className="p-6">
      <GuestJoin
        sharerName="Dirk"
        stage={stage}
        returning={returning}
        onJoin={() => {
          setStage("joining");
          setTimeout(() => setStage(answer), 900);
        }}
        onDecline={() => setStage("declined")}
        onCloseSession={() => setStage("invite")}
      />
    </div>
  );
}

const meta = {
  title: "PeerShare/Guest/Join",
  component: Live,
} satisfies Meta<typeof Live>;
export default meta;
type Story = StoryObj<typeof meta>;

/** "Dirk invited you to see their services" Join Dirk / Decline. */
export const Invite: Story = { args: { answer: "joined" } };

export const Joining: Story = { args: { start: "joining", answer: "joined" } };

/** Dirk's tab is closed: try again later. */
export const MachineOffline: Story = { args: { answer: "machine-offline" } };

/** She joined before, and reopens the link while Dirk is away: nothing to answer. */
export const BackWhileOffline: Story = {
  args: { start: "machine-offline", answer: "joined", returning: true },
};

export const AlreadyUsed: Story = { args: { start: "invite-used", answer: "invite-used" } };

export const Expired: Story = { args: { start: "invite-expired", answer: "invite-expired" } };

export const Declined: Story = { args: { start: "declined", answer: "declined" } };

/** Under every page that ends a visit: the way back in. */
export const OpenAnotherLink: Story = {
  args: { answer: "joined" },
  render: () => (
    <div className="p-6">
      <OpenInvite onOpen={() => {}} />
    </div>
  ),
};
