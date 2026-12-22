import type { Meta, StoryObj } from "@storybook/react-vite";
import { Scenario } from "./scenario.js";

/**
 * The whole usage scenario on one page: Dirk's computer on the left, Claudia's
 * phone on the right, joined by a fake mesh. Try: connect to the local proxy,
 * share http://localhost:5173, Invite a guest, then on Claudia's side open the
 * link and Join Dirk; then Pause, Stop sharing, Revoke, and invite her again.
 * The dashed boxes play what happens around the page: a crash, a day passing, a
 * tab closed.
 */
const meta = {
  title: "PeerShare/Scenario",
  component: Scenario,
} satisfies Meta<typeof Scenario>;
export default meta;
type Story = StoryObj<typeof meta>;

export const DirkAndClaudia: Story = { args: { latencyMs: 600 } };
