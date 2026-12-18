import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { LostFoundSightingsPanel } from "./LostFoundSightingsPanel";
import { containerOf } from "../../testSupport/dom";
import { StaticMediaBaseUrl } from "../../utils/Constants/Url";

const cdnBase = StaticMediaBaseUrl.endsWith("/") ? StaticMediaBaseUrl : `${StaticMediaBaseUrl}/`;

// jsdom has no PointerEvent; without it fireEvent.pointer* drops button/clientX/clientY.
if (!window.PointerEvent) {
  window.PointerEvent = class PointerEvent extends MouseEvent {
    constructor(type, init = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
    }
  };
}

let narrowScreen = false;
const mediaListeners = new Set();

beforeEach(() => {
  narrowScreen = false;
  mediaListeners.clear();
  window.matchMedia = jest.fn(() => ({
    get matches() {
      return narrowScreen;
    },
    addEventListener: (_type, fn) => mediaListeners.add(fn),
    removeEventListener: (_type, fn) => mediaListeners.delete(fn),
  }));
  window.open = jest.fn();
  // The panel slides in on the next animation frame; run it immediately so it is visible to queries.
  jest.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
    cb(0);
    return 1;
  });
});

afterEach(() => jest.restoreAllMocks());

const sighting = (over = {}) => ({
  uid: "s1",
  seenAt: new Date(Date.now() - 5 * 60000).toISOString(),
  notes: "Near the bakery",
  confidence: "high",
  location: { address: "MG Road", lat: 18.5, long: 73.8 },
  userName: "Ravi",
  canHelp: true,
  ...over,
});

const panel = (props = {}) => (
  <LostFoundSightingsPanel open onClose={jest.fn()} reportUidEncoded="r%201" sightings={[sighting()]} petName="Bruno" {...props} />
);

const dialog = () => screen.getByRole("dialog");

it("renders nothing until opened", () => {
  render(panel({ open: false }));
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("shows the loading state and count placeholder", () => {
  render(panel({ loading: true }));
  expect(screen.getByRole("heading", { name: /Live Sightings \(…\)/ })).toBeInTheDocument();
  expect(screen.getByText("Pulling in the latest clues…")).toBeInTheDocument();
});

it("shows the empty state for a pet with no sightings", () => {
  render(panel({ sightings: [], petName: "" }));
  expect(screen.getByRole("heading", { name: /Live Sightings \(0\)/ })).toBeInTheDocument();
  expect(screen.getByText(/Recent community updates for this pet/)).toBeInTheDocument();
  expect(screen.getByText(/No sightings yet/)).toBeInTheDocument();
});

it("lists sightings with place, note and confidence; locks page scroll while open", () => {
  render(
    panel({
      sightings: [
        sighting(),
        sighting({ uid: "s2", notes: "", confidence: "medium", location: {} }),
        sighting({ uid: "s3", confidence: "low" }),
        sighting({ uid: "s4", confidence: "" }),
      ],
    })
  );
  expect(screen.getByText(/“Bruno”/)).toBeInTheDocument();
  expect(screen.getAllByText(/MG Road/)).toHaveLength(3);
  expect(screen.getByText(/Location shared/)).toBeInTheDocument();
  expect(screen.getByText(/No short note for this sighting/)).toBeInTheDocument();
  expect(screen.getByText(/High confidence/)).toBeInTheDocument();
  expect(screen.getByText(/Medium confidence/)).toBeInTheDocument();
  expect(screen.getByText(/Low confidence/)).toBeInTheDocument();
  expect(screen.getByText(/Note confidence/)).toBeInTheDocument();
  expect(document.body.style.overflow).toBe("hidden");
});

it("expanding a card shows details, the map and the detail link; tapping again collapses", () => {
  render(panel({ sightings: [sighting({ photoUrl: "https://img/s1.jpg" })] }));
  const card = screen.getByRole("button", { expanded: false });
  fireEvent.click(card);
  expect(screen.getByRole("img", { name: "Sighting" })).toHaveAttribute("src", "https://img/s1.jpg");
  expect(screen.getByText(/phone\/email not shared/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Contact witness" })).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Open map" }));
  expect(window.open).toHaveBeenCalledWith("https://www.google.com/maps?q=18.5%2C73.8", "_blank");

  fireEvent.click(screen.getByRole("button", { name: "Open details ↗" }));
  expect(window.open).toHaveBeenCalledWith(`${window.location.origin}/lost-found/r%201/sightings/s1`, "_blank", "noopener,noreferrer");

  fireEvent.click(screen.getByRole("button", { expanded: true }));
  expect(screen.queryByRole("button", { name: "Open map" })).toBeNull();
});

it("a raw (private) S3 photoUrl is rewritten to the CDN, not rendered as-is", () => {
  render(panel({ sightings: [sighting({ photoUrl: "https://s3.ap-south-1.amazonaws.com/milo-s3-bucket-25/s1/photo.jpg" })] }));
  fireEvent.click(screen.getByRole("button", { expanded: false }));
  const src = screen.getByRole("img", { name: "Sighting" }).getAttribute("src");
  expect(src).not.toContain("s3.ap-south-1.amazonaws.com");
  expect(src).toBe(`${cdnBase}s1/photo.jpg`);
});

it("no map without coordinates; a witness who opted out is marked", () => {
  render(panel({ sightings: [sighting({ location: { address: "Park" }, canHelp: false })] }));
  fireEvent.click(screen.getByRole("button", { expanded: false }));
  expect(screen.queryByRole("button", { name: "Open map" })).toBeNull();
  expect(screen.getByText(/prefers not to be contacted/)).toBeInTheDocument();
});

it("witness contact sheet shows only the channels the witness shared", () => {
  render(panel({ sightings: [sighting({ contactDetails: "+91 98765 43210", userName: "ravi@x.org", sharePhone: true, shareEmail: true })] }));
  fireEvent.click(screen.getByRole("button", { expanded: false }));
  fireEvent.click(screen.getByRole("button", { name: "Contact witness" }));
  expect(screen.getByRole("link", { name: "+91 98765 43210" })).toHaveAttribute("href", "tel:919876543210");
  expect(screen.getByRole("link", { name: "ravi@x.org" })).toHaveAttribute("href", "mailto:ravi@x.org");
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
  expect(screen.queryByText("Witness contact")).toBeNull();
});

it("an email-only witness gets just the email row", () => {
  render(panel({ sightings: [sighting({ userName: "ravi@x.org", shareEmail: true })] }));
  fireEvent.click(screen.getByRole("button", { expanded: false }));
  fireEvent.click(screen.getByRole("button", { name: "Contact witness" }));
  expect(screen.queryByText("Phone")).toBeNull();
  expect(screen.getByRole("link", { name: "ravi@x.org" })).toBeInTheDocument();
});

it("close button and backdrop close the panel", () => {
  const onClose = jest.fn();
  render(panel({ onClose }));
  fireEvent.click(screen.getByRole("button", { name: "Close sightings" }));
  fireEvent.click(dialog()); // clicks inside the panel don't reach the backdrop
  expect(onClose).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("presentation"));
  expect(onClose).toHaveBeenCalledTimes(2);
});

it("unmounts after the slide-out and restores page scroll", async () => {
  document.body.style.overflow = "auto";
  const { rerender } = render(panel());
  expect(document.body.style.overflow).toBe("hidden");
  rerender(panel({ open: false }));
  expect(screen.getByRole("dialog", { hidden: true })).toBeInTheDocument(); // sliding out, hidden from AT
  await waitFor(() => expect(screen.queryByRole("dialog", { hidden: true })).toBeNull());
  expect(document.body.style.overflow).toBe("auto");
});

describe("drag handle", () => {
  const handle = () => containerOf(within(dialog()).getByRole("heading"), ".hdr-drag");

  it("drags sideways on wide screens and is clamped, then snaps back", () => {
    render(panel());
    const target = handle();
    target.setPointerCapture = jest.fn();
    fireEvent.pointerDown(target, { button: 0, clientX: 100, clientY: 0, pointerId: 1 });
    fireEvent.pointerMove(target, { clientX: 500, clientY: 0 });
    expect(dialog().style.transform).toBe("translate3d(28px, 0, 0)");
    expect(dialog().style.transition).toBe("none");
    fireEvent.pointerUp(target);
    expect(dialog().style.transform).toBe("translate3d(0px, 0, 0)");
  });

  it("drags vertically on narrow screens", () => {
    narrowScreen = true;
    render(panel());
    const target = handle();
    fireEvent.pointerDown(target, { button: 0, clientX: 0, clientY: 0 });
    fireEvent.pointerMove(target, { clientX: 0, clientY: -100 });
    expect(dialog().style.transform).toBe("translate3d(0, -18px, 0)");
    fireEvent.pointerCancel(target);
    expect(dialog().style.transform).toBe("translate3d(0, 0px, 0)");
  });

  it("ignores non-primary buttons and moves without a press", () => {
    render(panel());
    const target = handle();
    fireEvent.pointerMove(target, { clientX: 50 });
    fireEvent.pointerDown(target, { button: 2, clientX: 0 });
    fireEvent.pointerMove(target, { clientX: 50 });
    expect(dialog().style.transform).toBe("translate3d(0px, 0, 0)");
  });

  it("follows the screen-size media query", () => {
    render(panel());
    narrowScreen = true;
    act(() => mediaListeners.forEach((fn) => fn()));
    expect(dialog().style.transform).toBe("translate3d(0, 0px, 0)");
  });
});
