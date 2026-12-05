import React from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import ActivityTable from "./ActivityTable";
import { fetchActivity } from "../../../utils/Functions/Admin/activityApi";
import { currentLocation, renderRoute } from "../../../testSupport/renderRoute";

jest.mock("../../../utils/Functions/Api/apiClient", () => require("../../pages/PetServices/testing/mocks").apiClientMock());
jest.mock("../../../utils/Functions/Admin/activityApi", () => ({
  ...jest.requireActual("../../../utils/Functions/Admin/activityApi"),
  fetchActivity: jest.fn(),
}));

const LOGIN = { uid: "1", time: 1700000005000, loginAt: 1700000000000, userName: "bob", action: "LOGIN", loginProvider: "phone", platform: "app", userAgent: "Dart/3.4", entity: "user", entityReference: "bob", oprStatus: "SUCCESS" };
const LOOKUP = { uid: "2", time: 1700000001000, userName: "bob", action: "FETCH", sandBoxModeOn: true, orgUser: "admin1", entity: "pets", oprStatus: "SUCCESS" };
const EDIT = { uid: "3", time: 1699990000000, userName: "admin1", action: "verify", description: "Verified", entity: "vets", entityReference: "v1", oprStatus: "FAILED" };

const open = (props = {}) => renderRoute(<ActivityTable label="Log" {...props} />, { url: "/dashboard/activity" });
const table = () => within(screen.getByRole("table", { name: "Log" }));

beforeEach(() => fetchActivity.mockResolvedValue({ records: [LOGIN, LOOKUP, EDIT], nextCursor: null }));

it("shows sign-ins with provider and device, support-view lookups, and linked items", async () => {
  open({ filters: { userName: "bob" } });
  await screen.findByRole("table", { name: "Log" });
  expect(fetchActivity).toHaveBeenCalledWith({ userName: "bob", action: "", status: "", from: expect.any(Number) });
  expect(table().getByText("Signed in")).toBeInTheDocument();
  expect(table().getByText("Phone · Mobile app")).toHaveAttribute("title", "Dart/3.4");
  expect(table().getByText(new Date(LOGIN.loginAt).toLocaleString())).toBeInTheDocument();
  expect(table().getByText("viewed by admin admin1")).toBeInTheDocument();
  expect(table().getByText("Verified")).toBeInTheDocument();
  expect(table().getByText("Failed")).toBeInTheDocument();
  expect(table().getByText("pets")).toBeInTheDocument(); // no link for pets
  fireEvent.click(table().getByRole("link", { name: "vets · v1" }));
  expect(currentLocation()).toBe("/dashboard/DetailPage?type=vets&uid=v1");
});

it("filters reload the list; the kind can be fixed and hidden", async () => {
  open({ kind: "LOGIN", showKind: false, showWho: false });
  await screen.findByRole("table", { name: "Log" });
  expect(screen.queryByRole("combobox", { name: "What happened" })).toBeNull();
  expect(screen.queryByRole("columnheader", { name: "Who" })).toBeNull();
  expect(table().getByText("Support view · admin1")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("combobox", { name: "Result" }), { target: { value: "FAILED" } });
  await waitFor(() => expect(fetchActivity).toHaveBeenLastCalledWith({ action: "LOGIN", status: "FAILED", from: expect.any(Number) }));
  fireEvent.change(screen.getByRole("combobox", { name: "Time range" }), { target: { value: "90" } });
  await waitFor(() => expect(fetchActivity).toHaveBeenLastCalledWith({ action: "LOGIN", status: "FAILED", from: undefined }));
});

it("'Admin actions' asks for admin-only entries, which are badged; edits in support view say who did them", async () => {
  const BROADCAST = { uid: "4", time: 1700000009000, userName: "admin1", action: "sendMsgToAll", adminAction: true, description: 'Broadcast "Hi": sent', oprStatus: "SUCCESS" };
  const SUPPORT_EDIT = { uid: "5", time: 1700000008000, userName: "bob", action: "UPDATE", adminAction: true, sandBoxModeOn: true, orgUser: "admin1", entity: "pets", oprStatus: "SUCCESS" };
  fetchActivity.mockResolvedValue({ records: [BROADCAST, SUPPORT_EDIT], nextCursor: null });
  open();
  await screen.findByRole("table", { name: "Log" });
  fireEvent.change(screen.getByRole("combobox", { name: "What happened" }), { target: { value: "ADMIN" } });
  await waitFor(() => expect(fetchActivity).toHaveBeenLastCalledWith({ adminOnly: "true", status: "", from: expect.any(Number) }));
  const [broadcastRow, supportRow] = table().getAllByRole("row").slice(1);
  expect(within(broadcastRow).getByText("Broadcast")).toBeInTheDocument();
  expect(within(broadcastRow).getByText("Admin")).toBeInTheDocument();
  expect(within(supportRow).getByText("done by admin admin1")).toBeInTheDocument();
  expect(within(supportRow).queryByText("Admin")).toBeNull(); // already marked by its admin line
});

it("Load more appends the next page with the cursor, and disappears on the last page", async () => {
  fetchActivity.mockResolvedValueOnce({ records: [LOGIN], nextCursor: "c1" }).mockResolvedValueOnce({ records: [EDIT], nextCursor: null });
  open();
  fireEvent.click(await screen.findByRole("button", { name: "Load more" }));
  await waitFor(() => expect(table().getByText("Verified")).toBeInTheDocument());
  expect(fetchActivity).toHaveBeenLastCalledWith(expect.any(Object), { cursor: "c1" });
  expect(table().getByText("Signed in")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
});

it("a new refreshKey reloads with the filters the admin chose", async () => {
  const Harness = () => {
    const [version, setVersion] = React.useState(0);
    return (
      <>
        <button type="button" onClick={() => setVersion((v) => v + 1)}>
          Bump
        </button>
        <ActivityTable label="Log" filters={{ userName: "bob" }} refreshKey={version} />
      </>
    );
  };
  renderRoute(<Harness />, { url: "/dashboard/activity" });
  await screen.findByRole("table", { name: "Log" });
  fireEvent.change(screen.getByRole("combobox", { name: "Result" }), { target: { value: "SUCCESS" } });
  await waitFor(() => expect(fetchActivity).toHaveBeenLastCalledWith(expect.objectContaining({ status: "SUCCESS" })));
  const calls = fetchActivity.mock.calls.length;
  fireEvent.click(screen.getByRole("button", { name: "Bump" }));
  await waitFor(() => expect(fetchActivity).toHaveBeenCalledTimes(calls + 1));
  expect(fetchActivity).toHaveBeenLastCalledWith({ userName: "bob", action: "", status: "SUCCESS", from: expect.any(Number) });
});

it("empty periods and failures say so", async () => {
  fetchActivity.mockResolvedValueOnce({ records: [], nextCursor: null });
  const { unmount } = open();
  expect(await screen.findByText("No activity in this period.")).toBeInTheDocument();
  unmount();
  fetchActivity.mockRejectedValueOnce(new Error("Unsupported operation."));
  open();
  expect(await screen.findByRole("alert")).toHaveTextContent("Unsupported operation.");
  expect(screen.queryByText("No activity in this period.")).toBeNull();
});
