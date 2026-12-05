import React, { forwardRef, useMemo } from "react";
import { cellText, filterRows } from "./filterRows";
import "./AdminDataTable.css";

const OPERATOR_HINT = { contains: "contains", eq: "equals", gte: "at least", lte: "at most" };

/**
 * Admin listing table (replaces the unmaintained Inovua data grid): sticky header, one labelled filter per
 * filtered column, keyboard-openable rows, and its own scroll box (the ref points at it, for scroll paging).
 *
 * columns: [{ name, header, render?: ({ value, data }) => text, minWidth? }]
 * filters / onFiltersChange: controlled list of { name, type, operator, value } (see filterRows.js)
 * rowActions: optional (row) => node, shown in a trailing "Actions" column (the node must stop its own click
 *   propagation if the row is clickable — see RecordActions).
 */
export const AdminDataTable = forwardRef(function AdminDataTable(
  { columns, rows, rowKey = (r) => r.uid, filters = [], onFiltersChange, onRowClick, onScroll, loading = false, emptyText = "Nothing to show.", caption, height = "72vh", rowActions },
  scrollRef
) {
  const visible = useMemo(() => filterRows(rows, columns, filters), [rows, columns, filters]);
  const filterFor = (name) => filters.find((f) => f.name === name);
  const setFilter = (name, value) => onFiltersChange?.(filters.map((f) => (f.name === name ? { ...f, value } : f)));
  const open = (row) => onRowClick?.(row);

  return (
    <div className="admin-data-table">
      <div ref={scrollRef} className="adt-scroll" style={{ maxHeight: height }} onScroll={onScroll} tabIndex={0} aria-label={caption ? `${caption} table` : "Table"}>
        <table className="table table-hover table-sm mb-0">
          {caption ? <caption className="visually-hidden">{caption}</caption> : null}
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.name} scope="col" style={{ minWidth: c.minWidth || 120 }}>
                  {c.header}
                </th>
              ))}
              {rowActions ? (
                <th scope="col" className="adt-actions">
                  Actions
                </th>
              ) : null}
            </tr>
            {filters.length ? (
              <tr className="adt-filters">
                {columns.map((c) => {
                  const f = filterFor(c.name);
                  if (!f) return <td key={c.name} />;
                  return (
                    <td key={c.name}>
                      <input
                        type={f.type === "number" ? "number" : "search"}
                        className="form-control form-control-sm"
                        aria-label={`Filter ${c.header} (${OPERATOR_HINT[f.operator] || f.operator})`}
                        placeholder={OPERATOR_HINT[f.operator] || ""}
                        value={f.value ?? ""}
                        onChange={(e) => setFilter(c.name, e.target.value)}
                      />
                    </td>
                  );
                })}
                {rowActions ? <td className="adt-actions" /> : null}
              </tr>
            ) : null}
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr
                key={rowKey(row)}
                className={onRowClick ? "adt-clickable" : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                onClick={onRowClick ? () => open(row) : undefined}
                onKeyDown={
                  onRowClick
                    ? (e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          open(row);
                        }
                      }
                    : undefined
                }
              >
                {columns.map((c) => (
                  <td key={c.name}>{cellText(c, row)}</td>
                ))}
                {rowActions ? <td className="adt-actions">{rowActions(row)}</td> : null}
              </tr>
            ))}
            {!visible.length ? (
              <tr>
                <td colSpan={columns.length + (rowActions ? 1 : 0)} className="text-center text-medium-emphasis py-4">
                  {loading ? "Loading…" : rows.length ? "No rows match the filters." : emptyText}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      <div className="small text-medium-emphasis pt-1" aria-live="polite">
        {visible.length === rows.length ? `${rows.length} row${rows.length === 1 ? "" : "s"}` : `${visible.length} of ${rows.length} rows match`}
      </div>
    </div>
  );
});

export default AdminDataTable;
