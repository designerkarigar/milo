import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CButton, CContainer } from "@coreui/react";
import { FadeLoader } from "react-spinners";
import { toast } from "react-toastify";
import { getAllBookingsPaginated } from "../../utils/Functions/Bookings/getAllBookings";
import { allBookingColumn } from "./utils/Column.js";
import { allBookingFilter } from "./utils/Filters";
import { AdminDataTable } from "../components/AdminDataTable/AdminDataTable";
import { initialFilters } from "../components/AdminDataTable/filterRows";
import BookingRowActions from "../components/BookingRowActions/BookingRowActions";

const PAGE_SIZE = 50;

const AllBookingsTable = () => {
  const [filters, setFilters] = useState(() => initialFilters(allBookingFilter));
  const [data, setData] = useState([]);
  const [pageNo, setPageNo] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [initialLoad, setInitialLoad] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const res = await getAllBookingsPaginated(pageNo, PAGE_SIZE);
        setData(res);
        setHasMore(res.length === PAGE_SIZE);
        setInitialLoad(false);
        setLoading(false);
      } catch (err) {
        setLoading(false);
        setInitialLoad(false);
        setData([]);
        setHasMore(false);
        toast.error(err?.message || "We couldn't load bookings.");
      }
    })();
  }, [pageNo]);

  const onRowClick = useCallback((row) => {
    const type = row.serviceType;
    if (!type) {
      toast.error("This booking has no service type, so its details cannot be opened.");
      return;
    }
    navigate(`/dashboard/bookingDetail?type=${encodeURIComponent(type)}&uid=${encodeURIComponent(row.uid)}`);
  }, [navigate]);

  const rowActions = useCallback(
    (row) => <BookingRowActions booking={row} onChanged={(patch) => setData((prev) => prev.map((r) => (r.uid === row.uid ? { ...r, ...patch } : r)))} />,
    [],
  );

  if (initialLoad) {
    return (
      <CContainer
        fluid
        className="d-flex justify-content-center align-items-center"
        style={{ height: "80vh" }}
      >
        <FadeLoader color="#00a3da" />
      </CContainer>
    );
  }

  return (
    <div className="d-flex flex-column container-fluid" style={{ width: "100%" }}>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 py-2">
        <h5 className="mb-0">All Bookings</h5>
        <div className="d-flex align-items-center gap-2">
          <CButton
            color="primary"
            variant="outline"
            disabled={pageNo === 0 || loading}
            onClick={() => setPageNo((prev) => Math.max(prev - 1, 0))}
          >
            Previous
          </CButton>
          <span>Page {pageNo + 1}</span>
          <CButton
            color="primary"
            variant="outline"
            disabled={!hasMore || loading}
            onClick={() => setPageNo((prev) => prev + 1)}
          >
            Next
          </CButton>
        </div>
      </div>
      <AdminDataTable
        caption={`All bookings, page ${pageNo + 1}`}
        columns={allBookingColumn}
        rows={loading ? [] : data}
        filters={filters}
        onFiltersChange={setFilters}
        onRowClick={onRowClick}
        rowActions={rowActions}
        loading={loading}
        emptyText="No bookings on this page."
      />
    </div>
  );
};

export default AllBookingsTable;
