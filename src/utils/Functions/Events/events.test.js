import { deleteEvent, getEventById, getEventByUID, getEvents, updateEvent, uploadEvent } from "./events";
import { apiClient } from "../Api/apiClient";
import { errorResponse, httpError, okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());

beforeEach(() => jest.clearAllMocks());

const form = { name: "Adopt-a-thon", time: "10:00", date: "2026-12-10", place: "Park", ticketPrice: 0, coverImage: "c.png", description: "d", organizer: "o", contactPerson: "p", contactDetails: "99", extra: "dropped" };

it("public reads skip auth", async () => {
  apiClient.get.mockResolvedValueOnce(okResponse([{ uid: "e1" }]));
  await expect(getEvents()).resolves.toEqual([{ uid: "e1" }]);
  expect(apiClient.get).toHaveBeenCalledWith("/web/events", { params: { useQueryFilter: true, pageNo: 0, pageSize: 20 }, skipAuth: true });
  apiClient.get.mockResolvedValueOnce(okResponse({ uid: "e 1" }));
  await expect(getEventByUID("e 1")).resolves.toEqual({ uid: "e 1" });
  expect(apiClient.get).toHaveBeenLastCalledWith("/web/events/e%201", { skipAuth: true });
});

it("admin read by id returns the first record", async () => {
  apiClient.get.mockResolvedValueOnce(okResponse([{ uid: "e1" }]));
  await expect(getEventById("e1")).resolves.toEqual({ uid: "e1" });
  expect(apiClient.get).toHaveBeenCalledWith("/events/e1");
});

it("create/update send only event fields with the cover photo", async () => {
  apiClient.post.mockResolvedValue(okResponse(null));
  apiClient.put.mockResolvedValue(okResponse(null));
  await uploadEvent(form);
  const payload = apiClient.post.mock.calls[0][1];
  expect(payload).not.toHaveProperty("extra");
  expect(payload.photos).toEqual([{ image: "c.png", type: "Cover", contentType: "image/png" }]);
  await updateEvent(form, "e 1");
  expect(apiClient.put).toHaveBeenCalledWith("/events/e%201", payload);
});

it("errors surface for every call", async () => {
  apiClient.get.mockRejectedValue(httpError(500, {}, ""));
  await expect(getEvents()).rejects.toThrow("Something went wrong. Please try again.");
  await expect(getEventByUID("e")).rejects.toThrow("Something went wrong");
  await expect(getEventById("e")).rejects.toThrow("Something went wrong");
  apiClient.post.mockResolvedValue(errorResponse(""));
  await expect(uploadEvent(form)).rejects.toThrow("Could not create event.");
  apiClient.put.mockResolvedValue(errorResponse("Not yours"));
  await expect(updateEvent(form, "e")).rejects.toThrow("Not yours");
  apiClient.delete.mockResolvedValueOnce(errorResponse(""));
  await expect(deleteEvent("e")).rejects.toThrow("Could not delete event.");
  apiClient.delete.mockResolvedValueOnce(okResponse(null));
  await expect(deleteEvent("e 1")).resolves.toBeUndefined();
  expect(apiClient.delete).toHaveBeenLastCalledWith("/events/e%201");
});
