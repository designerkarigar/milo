import React, { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { CBadge, CButton, CContainer, CFormInput, CTable, CTableBody, CTableDataCell, CTableHead, CTableHeaderCell, CTableRow } from "@coreui/react";
import { FadeLoader } from "react-spinners";
import { toast } from "react-toastify";
import { ADMIN_DIRECTORIES, fetchDirectory, matchesSearch, setCatalogItemListed, setVerified } from "../../utils/Functions/Admin/directoryAdminApi";
import { CATALOG_CATEGORY_LABELS, CATALOG_STATUS_LABELS, deleteItem, formatPrice, listCatalog } from "../../utils/Functions/Market/marketApi";

/** A shop's full catalog (every status) with admin hide / re-list / delete. */
const ShopCatalog = ({ marketId }) => {
  const [items, setItems] = useState(null);
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    try {
      setItems(await listCatalog(marketId));
    } catch (err) {
      toast.error(err.message);
      setItems([]);
    }
  }, [marketId]);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (item, run, done) => {
    setBusy(item.uid);
    try {
      await run();
      toast.success(done);
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy("");
    }
  };

  if (items === null) return <div className="mt-2">Loading catalog…</div>;
  if (!items.length) return <div className="mt-2">No products in the catalog.</div>;
  return (
    <div className="mt-2">
      <strong>Catalog ({items.length})</strong>
      {items.map((item) => (
        <div key={item.uid} className="d-flex flex-wrap align-items-center gap-2 py-1 border-bottom">
          <span style={{ minWidth: 180 }}>{item.name}</span>
          <span className="text-medium-emphasis">
            {[CATALOG_CATEGORY_LABELS[item.category], item.price !== undefined && item.price !== null ? formatPrice(item.price, item.currency) : ""].filter(Boolean).join(" · ")}
          </span>
          <CBadge color={item.status === "ACTIVE" ? "success" : "secondary"}>{CATALOG_STATUS_LABELS[item.status] || item.status}</CBadge>
          <span className="ms-auto d-flex gap-1">
            <CButton size="sm" color="secondary" variant="outline" disabled={Boolean(busy)} onClick={() => act(item, () => setCatalogItemListed(item, item.status !== "ACTIVE"), item.status === "ACTIVE" ? "Product hidden." : "Product listed.")}>
              {item.status === "ACTIVE" ? "Hide" : "List"}
            </CButton>
            <CButton size="sm" color="danger" variant="outline" disabled={Boolean(busy)} onClick={() => window.confirm(`Delete "${item.name}"?`) && act(item, () => deleteItem(item.uid), "Product deleted.")}>
              Delete
            </CButton>
          </span>
        </div>
      ))}
    </div>
  );
};

const VERIFIED_FILTERS = [
  ["ALL", "All"],
  ["UNVERIFIED", "Awaiting verification"],
  ["VERIFIED", "Verified"],
];

/** /dashboard/all-activists, /dashboard/all-shops — directory table with verification (config: ADMIN_DIRECTORIES). */
const DirectoryAdmin = ({ type }) => {
  const config = ADMIN_DIRECTORIES[type];
  const [rows, setRows] = useState(null);
  const [search, setSearch] = useState("");
  const [verifiedFilter, setVerifiedFilter] = useState("ALL");
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    try {
      setRows(await fetchDirectory(type));
    } catch (err) {
      toast.error(err.message || "We couldn't load this list.");
      setRows([]);
    }
  }, [type]);

  useEffect(() => {
    setRows(null);
    load();
  }, [load]);

  const visible = useMemo(
    () =>
      (rows || []).filter(
        (r) => matchesSearch(type, r, search) && (verifiedFilter === "ALL" || (verifiedFilter === "VERIFIED") === (r.verified === true))
      ),
    [rows, search, verifiedFilter, type]
  );

  const toggle = async (record) => {
    const next = record.verified !== true;
    let reason = "";
    if (!next) {
      const answer = window.prompt("Reason for removing verification (sent to the owner, optional):", "");
      if (answer === null) return;
      reason = answer;
    }
    setBusy(record.uid);
    try {
      await setVerified(type, record.uid, next, reason);
      toast.success(next ? "Verified." : "Verification removed.");
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy("");
    }
  };

  if (rows === null) {
    return (
      <CContainer fluid className="d-flex justify-content-center align-items-center" style={{ height: "60vh" }}>
        <FadeLoader color="#00a3da" />
      </CContainer>
    );
  }

  return (
    <CContainer fluid className="py-3">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h4 className="mb-0">
          {config.title} <span className="text-medium-emphasis small">({rows.length})</span>
        </h4>
        <CFormInput style={{ maxWidth: 280 }} placeholder="Search name, phone, city…" aria-label={`Search ${config.title}`} value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="d-flex gap-2 mb-3" role="group" aria-label="Filter by verification">
        {VERIFIED_FILTERS.map(([key, label]) => (
          <CButton key={key} size="sm" color="secondary" variant={verifiedFilter === key ? undefined : "outline"} aria-pressed={verifiedFilter === key} onClick={() => setVerifiedFilter(key)}>
            {label}
          </CButton>
        ))}
      </div>
      {visible.length === 0 ? (
        <p className="text-medium-emphasis">Nothing here.</p>
      ) : (
        <CTable small responsive hover>
          <CTableHead>
            <CTableRow>
              <CTableHeaderCell>Name</CTableHeaderCell>
              {config.columns.map(([header]) => (
                <CTableHeaderCell key={header}>{header}</CTableHeaderCell>
              ))}
              <CTableHeaderCell>Status</CTableHeaderCell>
              <CTableHeaderCell />
            </CTableRow>
          </CTableHead>
          <CTableBody>
            {visible.map((r) => (
              <Fragment key={r.uid}>
                <CTableRow>
                  <CTableDataCell>
                    <button type="button" className="btn btn-link p-0" aria-expanded={open === r.uid} onClick={() => setOpen(open === r.uid ? null : r.uid)}>
                      {config.name(r)}
                    </button>
                  </CTableDataCell>
                  {config.columns.map(([header, cell]) => (
                    <CTableDataCell key={header} className="small">
                      {cell(r)}
                    </CTableDataCell>
                  ))}
                  <CTableDataCell>
                    <CBadge color={r.verified === true ? "success" : "warning"}>{r.verified === true ? "Verified" : "Unverified"}</CBadge>
                  </CTableDataCell>
                  <CTableDataCell className="text-nowrap">
                    <CButton size="sm" color={r.verified === true ? "danger" : "success"} variant="outline" disabled={Boolean(busy)} onClick={() => toggle(r)} className="me-1">
                      {busy === r.uid ? "Saving…" : r.verified === true ? "Unverify" : "Verify"}
                    </CButton>
                  </CTableDataCell>
                </CTableRow>
                {open === r.uid ? (
                  <CTableRow>
                    <CTableDataCell colSpan={config.columns.length + 3} className="small bg-body-tertiary">
                      {r.email ? <div>Email: {r.email}</div> : null}
                      <div>Owner: {r.userName || "—"}</div>
                      {config.detail(r)
                        .filter(([, value]) => value)
                        .map(([label, value]) => (
                          <div key={label}>
                            {label}: {value}
                          </div>
                        ))}
                      {config.hasCatalog ? <ShopCatalog marketId={r.uid} /> : null}
                    </CTableDataCell>
                  </CTableRow>
                ) : null}
              </Fragment>
            ))}
          </CTableBody>
        </CTable>
      )}
    </CContainer>
  );
};

export default DirectoryAdmin;
