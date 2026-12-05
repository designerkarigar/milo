import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CButton, CContainer } from "@coreui/react";
import { FadeLoader } from "react-spinners";
import { useNavigate } from "react-router-dom";
import { AdminDataTable } from "../components/AdminDataTable/AdminDataTable";
import { initialFilters } from "../components/AdminDataTable/filterRows";
import { vetColumn, chrecheColumn, usersColumn, ngoColumn, serviceProviderColumn, placesColumn } from "./utils/Column.js";
import { userFilter, vetFilter, crecheFilter, ngoFilter, serviceProviderFilter, placesFilter, placesPendingFilter } from "./utils/Filters";
import { useScrollPagedRows } from "./utils/useScrollPagedRows";
import { getVetsPage } from "../../utils/Functions/Vets/getAllVets";
import { getCrechesPage } from "../../utils/Functions/creche/getAllCreches";
import { getUsersPage } from "../../utils/Functions/Users/getAllUsers";
import { getNGOsPage } from "../../utils/Functions/ngo/getNGOs";
import { getServicesPage } from "../../utils/Functions/services/getServices";
import { getPlaces } from "../../utils/Functions/places/getPlaces";
import { hasRecordActions } from "../../utils/Functions/Admin/adminRecordActions";
import RecordActions from "../components/RecordActions/RecordActions";
import SuspendUserControl from "../components/SuspendUser/SuspendUserControl";

const PAGE_SIZE = 50;
// Start the next page when the table is within this many px of its bottom (or isn't scrollable yet).
const LOAD_AHEAD_PX = 240;

// GET /managePlaces/list isn't paged: one read, no more pages.
const loadAllPlaces = async () => ({ items: await getPlaces(), hasMore: false });
const byUserName = (row) => (row?.userName && row.userName !== "N/A" ? row.userName : row?.uid);
const byUid = (row) => row?.uid;
const rowName = (row) => row?.name || row?.crecheName || row?.fullName || row?.clinicName || "";

// Clicks, Enter/Space and the dialog's own events (React bubbles them out of the portal) must not open the row.
const stopRowEvents = (e) => e.stopPropagation();
const UserRowActions = ({ row, onChanged }) => {
  const userName = byUserName(row);
  if (!userName || userName === "N/A") return null;
  return (
    <span className="d-inline-flex text-nowrap" onClick={stopRowEvents} onKeyDown={stopRowEvents} role="group" aria-label={`Actions for ${row.name || userName}`}>
      <SuspendUserControl size="sm" userName={userName} displayName={row.name !== "N/A" ? row.name : undefined} suspended={row.suspended === true} isAdminAccount={row.isAdmin === true} onChanged={onChanged} />
    </span>
  );
};

const TABLES = {
  vets: { title: "Vets", loadPage: getVetsPage, columns: vetColumn, filter: () => vetFilter, detail: (row) => `/dashboard/DetailPage?type=vets&uid=${row.uid}` },
  creche: { title: "Creches", loadPage: getCrechesPage, columns: chrecheColumn, filter: () => crecheFilter, detail: (row) => `/dashboard/DetailPage?type=creches&uid=${row.uid}` },
  serviceProviders: { title: "Service providers", loadPage: getServicesPage, columns: serviceProviderColumn, filter: () => serviceProviderFilter, detail: (row) => `/dashboard/DetailPage?type=serviceProviders&uid=${row.uid}` },
  ngo: { title: "NGOs", loadPage: getNGOsPage, columns: ngoColumn, filter: () => ngoFilter, detail: (row) => `/dashboard/DetailPage?type=ngo&uid=${row.uid}` },
  places: { title: "Places", loadPage: loadAllPlaces, columns: placesColumn, filter: () => placesFilter, detail: (row) => `/dashboard/DetailPage?type=places&uid=${row.uid}` },
  placesPending: { title: "Places to review", loadPage: loadAllPlaces, columns: placesColumn, filter: placesPendingFilter, detail: (row) => `/dashboard/DetailPage?type=places&uid=${row.uid}` },
  users: { title: "Users", loadPage: getUsersPage, columns: usersColumn, filter: () => userFilter, keyOf: byUserName, detail: (row) => `/dashboard/manage_user?username=${row.userName}` },
};

/** Admin listing tables. Rows load page by page as the table scrolls; filters apply to the rows loaded so far. */
const MasterTable = ({ type }) => {
  const navigate = useNavigate();
  const table = TABLES[type] || TABLES.vets;
  const [filters, setFilters] = useState(() => initialFilters(table.filter()));
  const { rows, hasMore, loading, loadingMore, error, loadMore, loadAll, retry, updateRow, removeRow } = useScrollPagedRows(table.loadPage, {
    pageSize: PAGE_SIZE,
    keyOf: table.keyOf,
  });
  const scrollRef = useRef(null);

  // Another table type mounts with its own filters.
  useEffect(() => setFilters(initialFilters(table.filter())), [table]);

  const loadIfNearBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < LOAD_AHEAD_PX) loadMore();
  }, [loadMore]);

  // Keep filling until the table can scroll (also after a filter hides most rows).
  useEffect(() => {
    if (loading || loadingMore || !hasMore) return undefined;
    const frame = window.requestAnimationFrame(loadIfNearBottom);
    return () => window.cancelAnimationFrame(frame);
  }, [rows, filters, loading, loadingMore, hasMore, loadIfNearBottom]);

  const onRowClick = useCallback((row) => navigate(table.detail(row)), [navigate, table]);

  // Verify / Unverify / Delete per record row; Suspend… / Lift suspension per user row (the rest is on Manage user).
  const keyOf = table.keyOf || byUid;
  const rowActions = useMemo(() => {
    if (type === "users") {
      return (row) => (
        <UserRowActions row={row} onChanged={(record) => updateRow(keyOf(row), { suspended: record?.suspended === true })} />
      );
    }
    return hasRecordActions(type)
      ? (row) => (
          <RecordActions type={type} row={row} name={rowName(row)} onChanged={(patch) => updateRow(keyOf(row), patch)} onRemoved={() => removeRow(keyOf(row))} />
        )
      : undefined;
  }, [type, keyOf, updateRow, removeRow]);

  if (loading) {
    return (
      <CContainer fluid className="d-flex justify-content-center align-items-center" style={{ height: "80vh" }}>
        <FadeLoader color="#00a3da" />
      </CContainer>
    );
  }

  return (
    <div className="d-flex flex-column container-fluid" style={{ width: "100%" }}>
      <AdminDataTable
        key={type}
        ref={scrollRef}
        caption={table.title}
        columns={table.columns}
        rows={rows}
        rowKey={keyOf}
        filters={filters}
        onFiltersChange={setFilters}
        onScroll={loadIfNearBottom}
        onRowClick={onRowClick}
        rowActions={rowActions}
      />
      <div className="d-flex align-items-center gap-3 py-2 small text-medium-emphasis" role="status">
        <span>
          {rows.length} loaded{loadingMore ? " · loading more…" : hasMore ? " · scroll for more" : " · all loaded"}
        </span>
        {error ? (
          <>
            <span className="text-danger">{error}</span>
            <CButton size="sm" color="secondary" variant="outline" onClick={retry}>Retry</CButton>
          </>
        ) : hasMore ? (
          <CButton size="sm" color="secondary" variant="outline" onClick={loadAll} disabled={loadingMore}>
            Load all (for filtering)
          </CButton>
        ) : null}
      </div>
    </div>
  );
};

export default MasterTable;
