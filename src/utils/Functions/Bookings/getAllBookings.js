import axios from "axios";
import { BaseUrl } from "../../Constants/Url";
import { apiErrorMessage } from "../Api/apiClient";
import { fetchEntireCollection } from "../Api/fetchEntireCollection";

/**
 * Admin: every booking of a service type, optionally for one listing (serviceUID). Both read scopes are merged —
 * `useQueryFilter=true` alone leaves out bookings on the admin's own listings.
 */
export const getAllBookings = async (serviceType, serviceUID) => {
  const params = { serviceType };
  if (serviceUID) params.serviceUID = serviceUID;
  try {
    const records = await fetchEntireCollection("/bookings", { params });
    return records.map((data) => ({
      name: data.serviceUID,
      status: data.bookingStatus,
      amount: data.expBillAmount,
      bookingDate: data.bookingDate,
      time: data.bookingTime,
      uid: data.uid,
      date: data.date,
      verified: data.verified === true,
    }));
  } catch (err) {
    throw new Error(apiErrorMessage(err, "We couldn't load bookings."));
  }
};

const mapBookingRow = (data) => ({
  name: data.userName || data.serviceUID,
  serviceType: data.serviceType,
  status: data.bookingStatus,
  amount: data.expBillAmount,
  bookingDate: data.bookingDate,
  time: data.bookingTime,
  uid: data.uid,
  date: data.date,
  verified: data.verified === true,
});

export const getAllBookingsPaginated = async (pageNo = 0, pageSize = 50) => {
  const idToken = localStorage.getItem("idToken");

  const config = {
    headers: {
      token: idToken,
    },
  };
  try {
    const bookings = await axios.get(
      BaseUrl +
        `/bookings?pageSize=${pageSize}&pageNo=${pageNo}&useQueryFilter=true`,
      config
    );
    const records = bookings.data?.response?.record || [];
    return records.map(mapBookingRow);
  } catch (err) {
    throw new Error("Bookings");
  }
};
