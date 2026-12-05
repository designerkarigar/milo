import React from "react";
import { useState, useEffect } from "react";
import {
  CCard,
  CCardBody,
  CCardHeader,
  CButton,
  CModal,
  CModalHeader,
  CModalFooter,
  CModalTitle,
  CModalBody,
  CContainer,
} from "@coreui/react";
import { FadeLoader } from "react-spinners";
import { toast } from "react-toastify";
import { getSingleBookings } from "../../utils/Functions/Bookings/getSingleBooking";
import { getStatusColor } from "../../utils/Functions/Others/getColor";
import { manageBookings } from "../../utils/Functions/Bookings/ManageBookings/manageBookings";
import { bookingVerificationText, setBookingVerified } from "../../utils/Functions/Admin/bookingVerificationApi";
import { useLocation } from "react-router-dom";

const AllBookings = () => {
  const [visible, setVisible] = useState(false);
  const [allBooking, setAllBookings] = useState();
  const [bookinguid, setBookingUid] = useState();
  const [verifying, setVerifying] = useState(false);
  const [loadError, setLoadError] = useState("");

  const location = useLocation();
  const queryParams = new URLSearchParams(location.search);
  const type = queryParams.get("type");
  const uid = queryParams.get("uid");

  useEffect(() => {
    let active = true;
    setLoadError("");
    (async () => {
      try {
        const res = await getSingleBookings(type, uid);
        if (!active) return;
        if (res) setAllBookings(res);
        else setLoadError("Booking not found.");
      } catch (err) {
        if (active) setLoadError(err?.message || "We couldn't load this booking.");
      }
    })();
    return () => {
      active = false;
    };
  }, [type, uid]);

  const updateStatus = async (status, uid) => {
    try {
      setVisible(false);
      await manageBookings(status, uid);
      // just changing the status to become a visble change
      if (allBooking && allBooking.uid === uid) {
        setAllBookings((prevBooking) => ({
          ...prevBooking,
          bookingStatus: status,
        }));
      }
      toast.success(`Booking ${status.toLowerCase()}.`);
    } catch (err) {
      toast.error(err?.message || "We couldn't update this booking.");
    }
  };

  const toggleVerified = async () => {
    if (!allBooking?.uid) return;
    const next = allBooking.verified !== true;
    setVerifying(true);
    try {
      await setBookingVerified(allBooking.uid, next);
      // Reload so verifiedAt / verifiedBy come from the server.
      const fresh = await getSingleBookings(type, uid);
      setAllBookings(fresh || { ...allBooking, verified: next });
    } catch (err) {
      toast.error(err?.message || "We couldn't update verification.");
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div
      className="d-flex flex-column vh-100  container-fluid overflow-y-auto  "
      style={{ width: "100%" }}
    >
      <CModal
        backdrop="static"
        visible={visible}
        onClose={() => setVisible(false)}
        alignment="center"
      >
        <CModalHeader>
          <CModalTitle>Booking Status</CModalTitle>
        </CModalHeader>
        <CModalBody>Are you sure that you want to edit this booking</CModalBody>
        <CModalFooter>
          <CButton
            color="success"
            onClick={() => updateStatus("CONFIRMED", bookinguid)}
          >
            Confirm
          </CButton>
          <CButton
            color="danger"
            onClick={() => updateStatus("REJECTED", bookinguid)}
          >
            Reject
          </CButton>
          <CButton
            color="secondary"
            onClick={() => updateStatus("COMPLETED", bookinguid)}
          >
            Completed
          </CButton>
          <CButton
            color="danger"
            onClick={() => updateStatus("CANCELED", bookinguid)}
          >
            Cancel booking
          </CButton>
          <CButton color="secondary" variant="outline" onClick={() => setVisible(false)}>
            Keep current status
          </CButton>
        </CModalFooter>
      </CModal>

      {allBooking ? (
        <CCard>
          <CCardHeader>Booking</CCardHeader>
          <CCardBody>
            <p>Customer Name : {allBooking.userName}</p>
            <p> Amount : {allBooking.expBillAmount}</p>

            <p>Time : {allBooking.bookingTime}</p>
            <p>BookingDate : {allBooking.bookingDate}</p>
            <p>Date : {allBooking.date}</p>
            <p>Type : {allBooking.serviceType}</p>
            <p>
              Status:{" "}
              <span style={{ color: getStatusColor(allBooking.bookingStatus) }}>
                {allBooking.bookingStatus}
              </span>
            </p>
            <p>
              Verification:{" "}
              <span style={{ color: allBooking.verified === true ? "#166534" : "#92400e", fontWeight: 600 }}>
                {bookingVerificationText(allBooking) || "Not verified"}
              </span>
            </p>
            <div className="d-flex gap-2">
              <CButton
                color="primary"
                onClick={() => {
                  setVisible(!visible);
                  setBookingUid(allBooking.uid);
                }}
              >
                Edit Status
              </CButton>
              <CButton color={allBooking.verified === true ? "secondary" : "success"} variant="outline" onClick={toggleVerified} disabled={verifying}>
                {verifying ? "Saving…" : allBooking.verified === true ? "Remove verification" : "Mark verified"}
              </CButton>
            </div>
          </CCardBody>
        </CCard>
      ) : loadError ? (
        <p className="text-danger py-3" role="alert">
          {loadError}
        </p>
      ) : (
        <CContainer
          fluid
          className="d-flex justify-content-center align-items-center"
          style={{ height: "80vh" }}
        >
          <FadeLoader color="#00a3da" />
        </CContainer>
      )}
    </div>
  );
};

export default AllBookings;
