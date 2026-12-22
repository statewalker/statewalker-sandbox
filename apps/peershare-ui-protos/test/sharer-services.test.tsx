import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Service } from "../src/model.js";
import { SharerServices, type SharerServicesProps } from "../src/peershare/sharer-services.js";

afterEach(cleanup);

const noop = () => {};
function renderPanel(props: Partial<SharerServicesProps> = {}) {
  return render(
    <SharerServices
      sharerName="Dirk"
      services={[]}
      onShare={noop}
      onProbe={noop}
      onToggle={noop}
      onMakeDefault={noop}
      onRemove={noop}
      onInvite={noop}
      {...props}
    />,
  );
}

describe("U1 — the Sharer's services", () => {
  it("'Share service' is disabled until a URL is given", () => {
    renderPanel();
    const expose = screen.getByRole("button", { name: "Share service" });
    expect(expose).toHaveProperty("disabled", true);

    fireEvent.change(screen.getByLabelText("Address"), {
      target: { value: "http://localhost:5173" },
    });
    expect(expose).toHaveProperty("disabled", false);
  });

  it("sharing a local URL reports it as Bridged, with the name and default flag", () => {
    const onShare = vi.fn();
    renderPanel({ onShare });
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "fooService" } });
    fireEvent.change(screen.getByLabelText("Address"), {
      target: { value: "http://localhost:5173" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Share service" }));

    expect(onShare).toHaveBeenCalledWith(
      { name: "fooService", target: "http://localhost:5173", isDefault: true },
      "bridged",
    );
  });

  it("a remote address that is not https is refused, with the reason, and nothing is shared", () => {
    const onShare = vi.fn();
    renderPanel({ onShare });
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "docs" } });
    fireEvent.change(screen.getByLabelText("Address"), {
      target: { value: "http://docs.example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Share service" }));

    expect(screen.getByText("A remote service must use https://.")).toBeTruthy();
    expect(onShare).not.toHaveBeenCalled();
  });

  const foo: Service = {
    id: "foo",
    name: "fooService",
    kind: "bridged",
    target: "http://localhost:5173",
    enabled: true,
    isDefault: true,
    health: "ok",
    warnings: [],
  };

  it("a shared service says what it is, and its buttons call back", () => {
    const onProbe = vi.fn();
    const onToggle = vi.fn();
    renderPanel({ services: [foo], onProbe, onToggle });

    expect(screen.getByText("http://localhost:5173")).toBeTruthy();
    expect(screen.getByText(/through the local proxy on/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Test again" }));
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(onProbe).toHaveBeenCalledWith("foo");
    expect(onToggle).toHaveBeenCalledWith("foo");
  });

  it("a service that is down says what to check", () => {
    renderPanel({ services: [{ ...foo, health: "down" }] });
    expect(screen.getByText(/Check that it is running on this computer/)).toBeTruthy();
  });

  it("invites only while a service is on and the server is on", () => {
    const onInvite = vi.fn();
    const { rerender } = renderPanel({ services: [{ ...foo, enabled: false }], onInvite });
    const invite = () => screen.getByRole("button", { name: "Invite a guest" });
    expect(invite()).toHaveProperty("disabled", true);

    const props = {
      sharerName: "Dirk",
      onShare: noop,
      onProbe: noop,
      onToggle: noop,
      onMakeDefault: noop,
      onRemove: noop,
      onInvite,
    };
    rerender(<SharerServices {...props} services={[foo]} serverOn={false} />);
    expect(invite()).toHaveProperty("disabled", true);

    rerender(<SharerServices {...props} services={[foo]} />);
    fireEvent.click(invite());
    expect(onInvite).toHaveBeenCalled();
  });

  it("a sharer with no name cannot invite, and is told why", () => {
    renderPanel({ services: [foo], sharerName: " " });
    expect(screen.getByRole("button", { name: "Invite a guest" })).toHaveProperty("disabled", true);
    expect(screen.getByText(/Enter your name first/)).toBeTruthy();
  });

  it("Remove asks first; Make default is offered to the others only", async () => {
    const onRemove = vi.fn();
    const onMakeDefault = vi.fn();
    const wiki = { ...foo, id: "wiki", name: "Wiki", isDefault: false };
    renderPanel({ services: [foo, wiki], onRemove, onMakeDefault });
    fireEvent.click(screen.getByRole("button", { name: "Make default" }));
    expect(onMakeDefault).toHaveBeenCalledExactlyOnceWith("wiki");
    fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[1] as HTMLElement);
    expect(onRemove).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Remove Wiki" }));
    expect(onRemove).toHaveBeenCalledExactlyOnceWith("wiki");
  });
});
