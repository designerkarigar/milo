import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CBadge, CButton, CFormSelect, CTable, CTableBody, CTableDataCell, CTableHead, CTableHeaderCell, CTableRow } from "@coreui/react";
import {
  ACTIVITY_KINDS,
  ACTIVITY_RANGES,
  ACTIVITY_STATUSES,
  activityActionLabel,
  activityItemLink,
  activityKindFilters,
  activityStatusBadge,
  fetchActivity,
  loginPlatformLabel,
  loginProviderLabel,
  rangeStart,
} from "../../../utils/Functions/Admin/activityApi";

const formatTime = (ms) => (Number(ms) ? new Date(Number(ms)).toLocaleString() : "—");

const Item = ({ row }) => {
  if (!row.entity) return "—";
  const label = `${row.entity}${row.entityReference ? ` · ${row.entityReference}` : ""}`;
  const link = activityItemLink(row.entity, row.entityReference);
  return link ? <Link to={link}>{label}</Link> : label;
};

/**
 * Activity log table (GET /admin/activity), newest first, with range / kind / result filters and "Load more".
 * `filters`: fixed criteria for this view (e.g. { userName } or { entity, entityReference }); `kind` preselects an
 * action (e.g. "LOGIN") and `showKind=false` hides that choice; `showWho=false` drops the "Who" column when every row is
 * the same person. `label` names the table for screen readers. Changing `refreshKey` reloads it (e.g. after an admin
 * action on the page) while keeping the chosen range / kind / result.
 */
const ActivityTable = ({ filters = {}, kind: initialKind = "", showKind = true, showWho = true, label = "Activity", refreshKey = 0 }) => {
  const [range, setRange] = useState("30");
  const [kind, setKind] = useState(initialKind);
  const [status, setStatus] = useState("");
  const [rows, setRows] = useState(null);
  const [cursor, setCursor] = useState(null);
  const [error, setError] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const request = useRef(0);
  const filterKey = JSON.stringify(filters);

  const query = useCallback(
    () => ({ ...JSON.parse(filterKey), ...activityKindFilters(kind), status, from: rangeStart(range) }),
    [filterKey, kind, status, range]
  );

  useEffect(() => {
    const mine = ++request.current;
    setRows(null);
    setError("");
    fetchActivity(query())
      .then(({ records, nextCursor }) => {
        if (mine !== request.current) return;
        setRows(records);
        setCursor(nextCursor);
      })
      .catch((err) => {
        if (mine !== request.current) return;
        setRows([]);
        setCursor(null);
        setError(err.message);
      });
    return () => {
      request.current += 1;
    };
  }, [query, refreshKey]);

  const loadMore = async () => {
    const mine = request.current;
    setLoadingMore(true);
    try {
      const { records, nextCursor } = await fetchActivity(query(), { cursor });
      if (mine !== request.current) return;
      setRows((current) => [...(current || []), ...records]);
      setCursor(nextCursor);
    } catch (err) {
      if (mine === request.current) setError(err.message);
    } finally {
      if (mine === request.current) setLoadingMore(false);
    }
  };

  return (
    <div>
      <div className="d-flex flex-wrap gap-2 mb-2">
        <CFormSelect size="sm" style={{ maxWidth: 180 }} aria-label="Time range" value={range} onChange={(e) => setRange(e.target.value)}>
          {ACTIVITY_RANGES.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </CFormSelect>
        {showKind ? (
          <CFormSelect size="sm" style={{ maxWidth: 200 }} aria-label="What happened" value={kind} onChange={(e) => setKind(e.target.value)}>
            {ACTIVITY_KINDS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </CFormSelect>
        ) : null}
        <CFormSelect size="sm" style={{ maxWidth: 160 }} aria-label="Result" value={status} onChange={(e) => setStatus(e.target.value)}>
          {ACTIVITY_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </CFormSelect>
      </div>
      {error ? (
        <p className="text-danger small" role="alert">
          {error}
        </p>
      ) : null}
      {rows === null ? <p className="text-medium-emphasis small">Loading activity…</p> : null}
      {rows && rows.length === 0 && !error ? <p className="text-medium-emphasis small">No activity in this period.</p> : null}
      {rows && rows.length > 0 ? (
        <CTable small responsive aria-label={label}>
          <CTableHead>
            <CTableRow>
              <CTableHeaderCell>When</CTableHeaderCell>
              {showWho ? <CTableHeaderCell>Who</CTableHeaderCell> : null}
              <CTableHeaderCell>What</CTableHeaderCell>
              <CTableHeaderCell>Item</CTableHeaderCell>
              <CTableHeaderCell>Result</CTableHeaderCell>
            </CTableRow>
          </CTableHead>
          <CTableBody>
            {rows.map((row) => {
              const [color, statusLabel] = activityStatusBadge(row.oprStatus);
              const isLogin = row.action === "LOGIN";
              return (
                <CTableRow key={row.uid || `${row.time}-${row.action}`}>
                  <CTableDataCell className="small text-nowrap">{formatTime(isLogin && row.loginAt ? row.loginAt : row.time)}</CTableDataCell>
                  {showWho ? (
                    <CTableDataCell className="small text-break">
                      {row.userName ? <Link to={`/dashboard/manage_user?username=${encodeURIComponent(row.userName)}`}>{row.userName}</Link> : "—"}
                      {row.sandBoxModeOn ? (
                        <div className="text-medium-emphasis">
                          {row.adminAction ? "done" : "viewed"} by admin {row.orgUser || "?"}
                        </div>
                      ) : null}
                    </CTableDataCell>
                  ) : null}
                  <CTableDataCell className="small text-break">
                    <strong>{activityActionLabel(row)}</strong>
                    {row.adminAction && !row.sandBoxModeOn ? (
                      <CBadge color="dark" className="ms-1">
                        Admin
                      </CBadge>
                    ) : null}
                    {row.sandBoxModeOn && !showWho ? <CBadge color="info" className="ms-1">Support view · {row.orgUser || "admin"}</CBadge> : null}
                    {isLogin ? (
                      <div title={row.userAgent || undefined}>
                        {loginProviderLabel(row.loginProvider)} · {loginPlatformLabel(row.platform)}
                      </div>
                    ) : row.description ? (
                      <div>{row.description}</div>
                    ) : null}
                  </CTableDataCell>
                  <CTableDataCell className="small text-break">
                    <Item row={row} />
                  </CTableDataCell>
                  <CTableDataCell>
                    <CBadge color={color}>{statusLabel}</CBadge>
                  </CTableDataCell>
                </CTableRow>
              );
            })}
          </CTableBody>
        </CTable>
      ) : null}
      {cursor ? (
        <CButton size="sm" color="secondary" variant="outline" disabled={loadingMore} onClick={loadMore}>
          {loadingMore ? "Loading…" : "Load more"}
        </CButton>
      ) : null}
    </div>
  );
};

export default ActivityTable;
