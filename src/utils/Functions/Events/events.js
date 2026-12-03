import { apiClient, assertOk, unwrapFirst, unwrapList, unwrapRecord, apiErrorMessage } from "../Api/apiClient";

const toEventPayload = (data) => ({
  name: data.name,
  time: data.time,
  date: data.date,
  place: data.place,
  ticketPrice: data.ticketPrice,
  photos: [
    {
      image: data.coverImage,
      type: "Cover",
      contentType: "image/png",
    },
  ],
  description: data.description,
  organizer: data.organizer,
  contactPerson: data.contactPerson,
  contactDetails: data.contactDetails,
});

// Public API - no authentication required
export const getEvents = async (pageNo = 0, pageSize = 20) => {
  try {
    const response = await apiClient.get("/web/events", {
      params: { useQueryFilter: true, pageNo, pageSize },
      skipAuth: true,
    });
    return unwrapList(response);
  } catch (err) {
    throw new Error(apiErrorMessage(err, "Something went wrong. Please try again."));
  }
};

// Public API - no authentication required
export const getEventByUID = async (eventUID) => {
  try {
    const response = await apiClient.get(`/web/events/${encodeURIComponent(eventUID)}`, {
      skipAuth: true,
    });
    return unwrapRecord(response);
  } catch (err) {
    throw new Error(apiErrorMessage(err, "Something went wrong. Please try again."));
  }
};

// Admin API - requires authentication
export const getEventById = async (eventId) => {
  try {
    const response = await apiClient.get(`/events/${encodeURIComponent(eventId)}`);
    return unwrapFirst(response);
  } catch (err) {
    throw new Error(apiErrorMessage(err, "Something went wrong. Please try again."));
  }
};

export const uploadEvent = async (data) => {
  try {
    const response = await apiClient.post("/events", toEventPayload(data));
    assertOk(response, "Could not create event.");
  } catch (err) {
    throw new Error(apiErrorMessage(err, "Something went wrong. Please try again."));
  }
};

export const updateEvent = async (data, eventId) => {
  try {
    const response = await apiClient.put(`/events/${encodeURIComponent(eventId)}`, toEventPayload(data));
    assertOk(response, "Could not update event.");
  } catch (err) {
    throw new Error(apiErrorMessage(err, "Something went wrong. Please try again."));
  }
};

export const deleteEvent = async (eventId) => {
  try {
    const response = await apiClient.delete(`/events/${encodeURIComponent(eventId)}`);
    assertOk(response, "Could not delete event.");
  } catch (err) {
    throw new Error(apiErrorMessage(err, "Something went wrong. Please try again."));
  }
};
