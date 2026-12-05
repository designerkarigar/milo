import React from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { ForYou } from "./ForYou";
import { useAuth } from "../../contexts/AuthContext";
import { fetchHome } from "../../utils/Functions/Home/homeApi";
import { getCurrentCoordinates } from "../../utils/Functions/Others/getCurrentCoordinates";
import { renderRoute } from "../../testSupport/renderRoute";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../utils/Functions/Home/homeApi", () => ({ fetchHome: jest.fn() }));
jest.mock("../../utils/Functions/Others/getCurrentCoordinates", () => ({ getCurrentCoordinates: jest.fn() }));
jest.mock("../../utils/Functions/Others/resolveS3Url", () => ({ resolveS3Url: (u) => (u ? `signed:${u}` : "") }));

const sections = [
  {
    key: "vets", title: "Vets near you", more: "/vets",
    cards: [
      { key: "v1", title: "Dr Rao", subtitle: "Pune · 2 km", href: "/vets?open=v1", image: "rao.jpg", verified: true },
      { key: "v2", title: "Dr Sen", subtitle: "", href: "/vets?open=v2" },
    ],
  },
  { key: "adopt", title: "Pets to adopt", more: "/adopt", cards: [{ key: "p1", title: "Bruno", subtitle: "Labrador", href: "/pet/p1" }] },
];
const show = () => renderRoute(<ForYou />, { url: "/home" });
const region = () => within(screen.getByRole("region", { name: "For you" }));
const nearMe = () => region().getByRole("button", { name: /Near me now|Use my saved location/ });

beforeEach(() => {
  useAuth.mockReturnValue({ currentUser: { uid: "u1" } });
  fetchHome.mockResolvedValue(sections);
});

it("is hidden from guests", () => {
  useAuth.mockReturnValue({ currentUser: null });
  show();
  expect(screen.queryByRole("region")).toBeNull();
  expect(fetchHome).not.toHaveBeenCalled();
});

it("shows recommendation rails for the saved location", async () => {
  show();
  expect(region().getByText("Finding recommendations…")).toBeInTheDocument();
  expect(await region().findByRole("heading", { name: "Vets near you" })).toBeInTheDocument();
  expect(fetchHome).toHaveBeenCalledWith(null);
  expect(region().getByRole("link", { name: /Dr Rao ✓/ })).toHaveAttribute("href", "/vets?open=v1");
  expect(region().getByRole("img")).toHaveAttribute("src", "signed:rao.jpg");
  expect(region().getAllByRole("link", { name: "See all" }).map((a) => a.getAttribute("href"))).toEqual(["/vets", "/adopt"]);
  expect(region().getByRole("link", { name: /Bruno/ })).toHaveAttribute("href", "/pet/p1");
});

it("nothing to recommend yet", async () => {
  fetchHome.mockResolvedValue([]);
  show();
  expect(await region().findByText(/Nothing to recommend yet/)).toBeInTheDocument();
});

it("load failures are shown", async () => {
  fetchHome.mockRejectedValueOnce(new Error("Home is down")).mockRejectedValueOnce(new Error(""));
  const { unmount } = show();
  expect(await region().findByRole("alert")).toHaveTextContent("Home is down");
  expect(region().queryByText("Finding recommendations…")).toBeNull();
  unmount();
  show();
  expect(await region().findByRole("alert")).toHaveTextContent("We couldn't load your recommendations.");
});

it("can switch to recommendations around the current position and back", async () => {
  getCurrentCoordinates.mockResolvedValue({ lat: 18.5, long: 73.8 });
  show();
  await region().findByRole("heading", { name: "Vets near you" });
  fireEvent.click(nearMe());
  await waitFor(() => expect(fetchHome).toHaveBeenLastCalledWith({ lat: 18.5, long: 73.8 }));
  expect(await region().findByRole("button", { name: "Use my saved location" })).toHaveAttribute("aria-pressed", "true");
  await waitFor(() => expect(nearMe()).toBeEnabled());
  fireEvent.click(nearMe());
  await waitFor(() => expect(fetchHome).toHaveBeenLastCalledWith(null));
  expect(await region().findByRole("button", { name: "📍 Near me now" })).toHaveAttribute("aria-pressed", "false");
});

it("a location error is shown and the saved recommendations stay", async () => {
  getCurrentCoordinates.mockRejectedValue(new Error("Location permission denied."));
  show();
  await region().findByRole("heading", { name: "Vets near you" });
  await waitFor(() => expect(nearMe()).toBeEnabled());
  fireEvent.click(nearMe());
  expect(await region().findByRole("alert")).toHaveTextContent("Location permission denied.");
  expect(region().getByRole("heading", { name: "Vets near you" })).toBeInTheDocument();
  expect(nearMe()).toHaveAttribute("aria-pressed", "false");
});
