import React from "react";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { LostFoundMatchRequestsHubPage } from "./LostFoundMatchRequestsHub";
import { useAuth } from "../../contexts/AuthContext";
import {
  ClaimsSentUnavailableError,
  acceptMatchRequest,
  fetchIncomingMatchRequests,
  fetchSentMatchRequests,
  rejectMatchRequest,
} from "../../utils/Functions/LostFound/lostFoundMatchRequestApi";
import { toast } from "react-toastify";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("react-toastify", () => ({ toast: { error: jest.fn(), success: jest.fn() } }));
jest.mock("../../utils/Functions/Others/resolveS3Url", () => ({ resolveS3UrlForDisplay: (u) => u, parseAwsS3HttpUrlToObjectKey: () => "" }));
jest.mock("../../utils/Functions/Api/apiClient", () => require("../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../../utils/Functions/LostFound/lostFoundMatchRequestApi", () => {
  const actual = jest.requireActual("../../utils/Functions/LostFound/lostFoundMatchRequestApi");
  return { ...actual, acceptMatchRequest: jest.fn(), fetchIncomingMatchRequests: jest.fn(), fetchSentMatchRequests: jest.fn(), rejectMatchRequest: jest.fn() };
});

const claim = (id, over = {}) => ({ _id: id, status: "PENDING", requester_name: "Asha", message: "That's Bruno", foundReport: { uid: `f-${id}`, name: `Pet ${id}` }, createdAt: Date.now() - 60000, ...over });
const open = () => renderRoute(<LostFoundMatchRequestsHubPage />, { url: "/lost-found/match-requests" });

beforeEach(() => {
  useAuth.mockReturnValue({ currentUser: { uid: "u1" } });
  fetchIncomingMatchRequests.mockResolvedValue([claim("c1"), claim("c2", { status: "ACCEPTED", roomId: "room 2" }), claim("c3", { status: "REJECTED" }), claim("c4", { status: "withdrawn" }), { status: "PENDING" }]);
  fetchSentMatchRequests.mockResolvedValue([claim("s1", { status: "ACCEPTED", roomId: "r9" }), claim("s2", { message: "" })]);
});

it("guests are sent to sign in", () => {
  useAuth.mockReturnValue({ currentUser: null });
  open();
  expect(currentLocation()).toMatch(/^\/home\?signin=1/);
});

it("lists claims on my found pets with their state", async () => {
  open();
  expect(await screen.findByText("Pet c1")).toBeInTheDocument();
  expect(screen.getAllByText("Asha")).toHaveLength(4); // the id-less row is dropped
  expect(screen.getByText("You accepted this request.")).toBeInTheDocument();
  expect(screen.getByText("You declined this request.")).toBeInTheDocument();
  expect(screen.getByText("This claim was withdrawn.")).toBeInTheDocument();
  expect(screen.getAllByRole("button", { name: "Accept" })).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Open chat" }));
  expect(currentLocation()).toBe("/lost-found/match-room/room%202");
});

it("accept opens the chat room returned by the API", async () => {
  acceptMatchRequest.mockResolvedValue({ chatRoomId: "room-1" });
  open();
  fireEvent.click(await screen.findByRole("button", { name: "Accept" }));
  await waitFor(() => expect(currentLocation()).toBe("/lost-found/match-room/room-1"));
  expect(acceptMatchRequest).toHaveBeenCalledWith("c1");
  expect(toast.success).toHaveBeenCalledWith("Request accepted.");
});

it("accept without a room stays and reloads; errors are reported", async () => {
  acceptMatchRequest.mockResolvedValueOnce({}).mockRejectedValueOnce(Object.assign(new Error("x"), { response: { data: { message: "Only the finder can accept" } } }));
  open();
  fireEvent.click(await screen.findByRole("button", { name: "Accept" }));
  await waitFor(() => expect(fetchIncomingMatchRequests).toHaveBeenCalledTimes(2));
  fireEvent.click(await screen.findByRole("button", { name: "Accept" }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Only the finder can accept"));
});

it("reject asks for confirmation; cancel keeps the request", async () => {
  rejectMatchRequest.mockRejectedValueOnce(new Error("Network")).mockResolvedValueOnce({});
  open();
  fireEvent.click(await screen.findByRole("button", { name: "Reject" }));
  expect(screen.getByText("Are you sure you want to reject this request?")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.queryByText("Are you sure you want to reject this request?")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Reject" }));
  fireEvent.click(screen.getByRole("button", { name: "Yes, reject" }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Network"));
  fireEvent.click(screen.getByRole("button", { name: "Yes, reject" }));
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Request rejected."));
  expect(rejectMatchRequest).toHaveBeenCalledWith("c1");
});

it("empty and failing incoming lists", async () => {
  fetchIncomingMatchRequests.mockResolvedValueOnce("not a list");
  open();
  expect(await screen.findByText(/No requests yet/)).toBeInTheDocument();
  cleanup();
  fetchIncomingMatchRequests.mockRejectedValueOnce(new Error("Claims down"));
  open();
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Claims down"));
});

it("claims I sent: status, link to the found pet and chat", async () => {
  open();
  await screen.findByText("Pet c1");
  fireEvent.click(screen.getByRole("tab", { name: "Claims I sent" }));
  expect(await screen.findByText("Pet s1")).toBeInTheDocument();
  expect(screen.getByText("Waiting for the finder")).toBeInTheDocument();
  expect(fetchSentMatchRequests).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("tab", { name: "On pets I found" }));
  fireEvent.click(screen.getByRole("tab", { name: "Claims I sent" }));
  expect(fetchSentMatchRequests).toHaveBeenCalledTimes(1); // loaded once
  fireEvent.click(screen.getAllByRole("button", { name: "View found pet" })[0]);
  expect(currentLocation()).toBe("/lost-found/f-s1");
});

it("sent chat", async () => {
  open();
  fireEvent.click(screen.getByRole("tab", { name: "Claims I sent" }));
  fireEvent.click(await screen.findByRole("button", { name: "Open chat" }));
  expect(currentLocation()).toBe("/lost-found/match-room/r9");
});

it("sent claims: empty, not deployed and failing", async () => {
  fetchSentMatchRequests.mockResolvedValueOnce([]);
  open();
  fireEvent.click(screen.getByRole("tab", { name: "Claims I sent" }));
  expect(await screen.findByText(/You haven.t claimed any found pets/)).toBeInTheDocument();
  cleanup();

  fetchSentMatchRequests.mockRejectedValueOnce(new ClaimsSentUnavailableError());
  open();
  fireEvent.click(screen.getByRole("tab", { name: "Claims I sent" }));
  expect(await screen.findByText(/coming soon/)).toBeInTheDocument();
  cleanup();

  fetchSentMatchRequests.mockRejectedValueOnce(new Error("Sent down"));
  open();
  fireEvent.click(screen.getByRole("tab", { name: "Claims I sent" }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Sent down"));
});

it("back to Lost & Found", () => {
  open();
  fireEvent.click(screen.getByRole("button", { name: "Back to Lost & Found" }));
  expect(currentLocation()).toBe("/lost-found");
});

it("lost-pet link line on a claim", async () => {
  fetchIncomingMatchRequests.mockResolvedValue([claim("c1", { lostReport: { name: "Bruno", location: { city: "Pune" }, reportedAt: Date.now() - 3600000 } })]);
  open();
  expect(await screen.findByText("Lost pet linked:")).toBeInTheDocument();
  expect(screen.getByText(/Bruno · posted .* · Pune/)).toBeInTheDocument();
});
