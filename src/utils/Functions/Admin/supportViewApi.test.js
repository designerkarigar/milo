import { loadSupportView } from "./supportViewApi";
import { apiClient } from "../Api/apiClient";
import { errorResponse, okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());

beforeEach(() => jest.clearAllMocks());

const SANDBOX = { "enable-sandbox-mode": "true", "sandbox-username": "bob" };

const routeGets = (routes) =>
  apiClient.get.mockImplementation((path) => {
    const r = routes[path];
    if (r instanceof Error) return Promise.reject(r);
    return Promise.resolve(r || errorResponse("No record found"));
  });

it("unknown user: only the profile is requested", async () => {
  routeGets({ "/loggedInUser": okResponse([{ userName: "someone-else" }]) });
  const view = await loadSupportView("bob");
  expect(view).toMatchObject({ notFound: true, profile: { rows: [{ userName: "someone-else" }] } });
  expect(apiClient.get).toHaveBeenCalledTimes(1);
  expect(apiClient.post).not.toHaveBeenCalled();
});

it("profile failure is notFound with the error kept", async () => {
  routeGets({ "/loggedInUser": errorResponse("Not authorized") });
  await expect(loadSupportView("bob")).resolves.toEqual({ notFound: true, profile: { rows: [], error: "Not authorized" } });
});

it("loads every section with sandbox headers on each request and only reads", async () => {
  routeGets({
    "/loggedInUser": okResponse({ userName: "bob" }),
    "/pets": okResponse([{ uid: "p1" }]),
    "/bookings": okResponse([{ uid: "b1", userName: "bob" }, { uid: "b2", userName: "carol" }]),
    "/lostAndFound": errorResponse("No record found"),
    "/vets": okResponse([{ uid: "v1", clinicName: "Clinic", verified: true }, { uid: "v2", removed: true }, { name: "no uid" }]),
    "/creches": okResponse([{ uid: "c1" }]),
    "/ngo": new Error("down"),
    "/services": okResponse([{ uid: "s1", ownerName: "Bob" }]),
    "/market": okResponse([{ uid: "m1", name: "Paws" }]),
  });
  apiClient.post.mockResolvedValue(okResponse([{ id: "n1" }]));

  const view = await loadSupportView("bob");

  expect(view.profile.rows).toEqual([{ userName: "bob" }]);
  expect(view.pets.rows).toEqual([{ uid: "p1" }]);
  expect(view.bookingsMade.rows).toEqual([{ uid: "b1", userName: "bob" }]);
  expect(view.bookingsReceived.rows).toEqual([{ uid: "b2", userName: "carol" }]);
  expect(view.lostFound).toEqual({ rows: [] });
  expect(view.listings.rows).toEqual([
    { type: "Vet clinic", name: "Clinic", verified: true, uid: "v1" },
    { type: "Day care", name: "—", verified: false, uid: "c1" },
    { type: "Pet service", name: "Bob", verified: false, uid: "s1" },
    { type: "Pet shop", name: "Paws", verified: false, uid: "m1" },
  ]);
  expect(view.inbox.rows).toEqual([{ id: "n1" }]);

  apiClient.get.mock.calls.forEach(([, config]) => expect(config.headers).toEqual(SANDBOX));
  expect(apiClient.get).toHaveBeenCalledWith("/pets", { params: { pageSize: 100, useQueryFilter: false }, headers: SANDBOX });
  expect(apiClient.post).toHaveBeenCalledWith("/notifications/inbox", { pageSize: 20 }, { headers: SANDBOX });
  expect(apiClient.put).not.toHaveBeenCalled();
  expect(apiClient.delete).not.toHaveBeenCalled();
});

it("a failing section reports its error without breaking the others", async () => {
  routeGets({
    "/loggedInUser": okResponse([{ userName: "bob" }]),
    "/pets": errorResponse("Pets down"),
    "/bookings": errorResponse(""),
  });
  apiClient.post.mockResolvedValueOnce(errorResponse("")).mockResolvedValueOnce(okResponse({ not: "a list" }));
  const view = await loadSupportView("bob");
  expect(view.pets).toEqual({ rows: [], error: "Pets down" });
  expect(view.bookingsMade).toEqual({ rows: [], error: "Request failed." });
  expect(view.inbox).toEqual({ rows: [], error: "Inbox unavailable." });
  expect(view.listings.rows).toEqual([]);
  await expect(loadSupportView("bob")).resolves.toMatchObject({ inbox: { rows: [] } });
});
