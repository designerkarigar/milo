import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { StyledProfile } from "../Profile/styledComponent";
import { useRequireLogin } from "../../utils/hooks/useRequireLogin";
import {
  CATALOG_CATEGORY_LABELS,
  CATALOG_STATUS_LABELS,
  EMPTY_ITEM,
  createItem,
  deleteItem,
  formatPrice,
  itemToForm,
  listCatalog,
  updateItem,
  validateItem,
} from "../../utils/Functions/Market/marketApi";
import { uploadPetImageToFirebase } from "../../utils/Functions/Pets/uploadPetImageToFirebase";
import { resolveS3Url } from "../../utils/Functions/Others/resolveS3Url";

const ItemForm = ({ form, onChange, errors, currentUser, onSubmit, onCancel, saving, submitLabel }) => {
  const [uploading, setUploading] = useState(false);
  const set = (k, v) => onChange({ ...form, [k]: v });
  const addPhoto = async (file) => {
    if (!file || !file.type.startsWith("image/")) return;
    setUploading(true);
    try {
      const url = await uploadPetImageToFirebase({ file, currentUser });
      onChange({ ...form, photos: [...form.photos, { url }] });
    } catch (error) {
      toast.error(error.message || "Photo upload failed.");
    } finally {
      setUploading(false);
    }
  };
  return (
    <form className="pf-card" onSubmit={onSubmit} noValidate>
      <div className="pf-grid">
        <label className="pf-field" htmlFor="it-name">
          <span>Product name *</span>
          <input id="it-name" value={form.name} onChange={(e) => set("name", e.target.value)} aria-invalid={Boolean(errors.name)} />
          {errors.name ? <em className="pf-error">{errors.name}</em> : null}
        </label>
        <label className="pf-field" htmlFor="it-brand">
          <span>Brand</span>
          <input id="it-brand" value={form.brand} onChange={(e) => set("brand", e.target.value)} />
        </label>
        <label className="pf-field" htmlFor="it-price">
          <span>Price (₹)</span>
          <input id="it-price" type="number" min="0" value={form.price} onChange={(e) => set("price", e.target.value)} aria-invalid={Boolean(errors.price)} />
          {errors.price ? <em className="pf-error">{errors.price}</em> : null}
        </label>
        <label className="pf-field" htmlFor="it-category">
          <span>Category</span>
          <select id="it-category" value={form.category} onChange={(e) => set("category", e.target.value)}>
            <option value="">Choose…</option>
            {Object.entries(CATALOG_CATEGORY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="pf-field" htmlFor="it-status">
          <span>Visibility</span>
          <select id="it-status" value={form.status} onChange={(e) => set("status", e.target.value)}>
            {Object.entries(CATALOG_STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="pf-field" htmlFor="it-stock" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <input id="it-stock" type="checkbox" checked={form.inStock} onChange={(e) => set("inStock", e.target.checked)} />
          <span>In stock</span>
        </label>
        <label className="pf-field wide" htmlFor="it-desc">
          <span>Description</span>
          <textarea id="it-desc" rows={2} value={form.description} onChange={(e) => set("description", e.target.value)} />
        </label>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
        {form.photos.map((p, i) => (
          <div key={p.url}>
            <img src={resolveS3Url(p.url)} alt={`Product ${i + 1}`} style={{ width: 72, height: 72, objectFit: "cover", borderRadius: 10 }} />
            <button type="button" className="pf-link" style={{ display: "block" }} onClick={() => set("photos", form.photos.filter((_, j) => j !== i))}>
              Remove
            </button>
          </div>
        ))}
        <label className="pf-btn ghost" style={{ alignSelf: "center" }}>
          {uploading ? "Uploading…" : "+ Photo"}
          <input type="file" accept="image/*" hidden disabled={uploading} onChange={(e) => addPhoto(e.target.files?.[0])} />
        </label>
      </div>
      <div className="pf-actions">
        <button type="submit" className="pf-btn primary" disabled={saving || uploading}>
          {saving ? "Saving…" : submitLabel}
        </button>
        <button type="button" className="pf-btn ghost" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
      </div>
    </form>
  );
};

/** /my-listings/catalog/:marketId — a shop owner manages the products shoppers see. */
export const CatalogManager = () => {
  const { marketId } = useParams();
  const navigate = useNavigate();
  const currentUser = useRequireLogin();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null); // { uid | null, form }
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState("");

  // `silent`: refresh after an action — keep the current list on screen instead of "Loading…".
  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      setItems(await listCatalog(marketId));
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, [marketId]);

  useEffect(() => {
    if (currentUser) load();
  }, [currentUser, load]);

  const save = async (e) => {
    e.preventDefault();
    const found = validateItem(editing.form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy("save");
    try {
      if (editing.uid) await updateItem(editing.uid, editing.form);
      else await createItem(marketId, editing.form);
      toast.success(editing.uid ? "Product updated." : "Product added.");
      setEditing(null);
      await load({ silent: true });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy("");
    }
  };

  const remove = async (item) => {
    if (!window.confirm(`Delete "${item.name}"?`)) return;
    setBusy(item.uid);
    try {
      await deleteItem(item.uid);
      toast.success("Product deleted.");
      await load({ silent: true });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy("");
    }
  };

  const formProps = { onChange: (form) => setEditing({ ...editing, form }), errors, currentUser, onSubmit: save, onCancel: () => setEditing(null), saving: busy === "save" };

  return (
    <>
      <StyledProfile>
        <div className="pf-top">
          <Navbar />
          <div className="pf-banner">
            <h1>Shop catalog</h1>
            <p>Products shoppers see on your shop page.</p>
          </div>
        </div>
        <div className="pf-content">
          <div className="pf-section-head">
            <button type="button" className="pf-btn ghost" onClick={() => navigate("/my-listings")}>
              ← My listings
            </button>
            {!editing ? (
              <button type="button" className="pf-btn primary" onClick={() => { setErrors({}); setEditing({ uid: null, form: { ...EMPTY_ITEM } }); }}>
                + Add product
              </button>
            ) : null}
          </div>
          {editing && !editing.uid ? <ItemForm form={editing.form} submitLabel="Add product" {...formProps} /> : null}
          {loading ? (
            <div className="pf-empty">Loading…</div>
          ) : items.length === 0 ? (
            <div className="pf-empty">No products yet.</div>
          ) : (
            items.map((item) =>
              editing?.uid === item.uid ? (
                <ItemForm key={item.uid} form={editing.form} submitLabel="Save product" {...formProps} />
              ) : (
                <div className="pf-card pf-address" key={item.uid}>
                  <div>
                    <h3 className="pf-address-title">{item.name}</h3>
                    <p className="pf-address-text">
                      {[item.brand, CATALOG_CATEGORY_LABELS[item.category], item.price !== undefined && item.price !== null ? formatPrice(item.price, item.currency) : ""].filter(Boolean).join(" · ")}
                    </p>
                    <span className="pf-hint" style={{ fontWeight: 800 }}>
                      {CATALOG_STATUS_LABELS[item.status] || item.status}
                      {item.inStock === false ? " · out of stock" : ""}
                    </span>
                  </div>
                  <div className="pf-address-actions">
                    <button type="button" className="pf-btn ghost" disabled={Boolean(editing) || Boolean(busy)} onClick={() => { setErrors({}); setEditing({ uid: item.uid, form: itemToForm(item) }); }}>
                      Edit
                    </button>
                    <button type="button" className="pf-btn danger" disabled={Boolean(busy)} onClick={() => remove(item)}>
                      {busy === item.uid ? "Deleting…" : "Delete"}
                    </button>
                  </div>
                </div>
              )
            )
          )}
        </div>
      </StyledProfile>
      <Footer />
    </>
  );
};

export default CatalogManager;
