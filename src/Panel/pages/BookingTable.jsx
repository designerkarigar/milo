import React from "react";
import { useState, useEffect, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getAllBookings } from "../../utils/Functions/Bookings/getAllBookings";
import { bookingColumn } from "./utils/Column.js";
import { bookingFilter } from "./utils/Filters";
import { CContainer } from "@coreui/react";
import { FadeLoader } from "react-spinners";
import { toast } from "react-toastify";
import { AdminDataTable } from "../components/AdminDataTable/AdminDataTable";
import { initialFilters } from "../components/AdminDataTable/filterRows";
import BookingRowActions from "../components/BookingRowActions/BookingRowActions";

const rowKey = (row) => row.uid || row.id;

/** /dashboard/BookingTable?type&uid — one listing's bookings. */
const BookingTable = () => {
  const location = useLocation();
  const queryParams = new URLSearchParams(location.search);
  const type = queryParams.get("type");
  const uid = queryParams.get("uid");

  const [filters, setFilters] = useState(() => initialFilters(bookingFilter));
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const res = await getAllBookings(type, uid);
        if (active) setData(res);
      } catch (err) {
        if (active) {
          setData([]);
          toast.error(err?.message || "We couldn't load bookings.");
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [type, uid]);

  const onRowClick = useCallback(
    (row) => {
      navigate(`/dashboard/bookingDetail?type=${encodeURIComponent(type)}&uid=${encodeURIComponent(row.uid)}`);
    },
    [navigate, type]
  );

  const rowActions = useCallback(
    (row) => <BookingRowActions booking={row} onChanged={(patch) => setData((prev) => prev.map((r) => (rowKey(r) === rowKey(row) ? { ...r, ...patch } : r)))} />,
    [],
  );

  if (loading) {
    return (
      <CContainer
        fluid
        className="d-flex justify-content-center align-items-center"
        style={{ height: "80vh" }}
      >
        <FadeLoader color="#00a3da" />
      </CContainer>
    );
  } else {
    return (
      <div className="d-flex flex-column container-fluid" style={{ width: "100%" }}>
        <AdminDataTable
          caption="Bookings for this listing"
          columns={bookingColumn}
          rows={data}
          rowKey={rowKey}
          filters={filters}
          onFiltersChange={setFilters}
          onRowClick={onRowClick}
          rowActions={rowActions}
          emptyText="No bookings for this listing."
        />
      </div>
    );
  }
};
export default BookingTable;
