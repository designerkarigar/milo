import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "react-toastify";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import EntityReviews from "../../components/EntityReviews";
import { StyledPlaceModal, StyledPlaces } from "../Places/styledComponent";
import { useRequireLogin } from "../../utils/hooks/useRequireLogin";
import { CATALOG_CATEGORY_LABELS, fetchShop, fetchShops, formatPrice, searchProducts, searchShopsByItems } from "../../utils/Functions/Market/marketApi";
import { getCurrentCoordinates } from "../../utils/Functions/Others/getCurrentCoordinates";
import { resolveS3Url } from "../../utils/Functions/Others/resolveS3Url";
import { SafeImage } from "../../components/SafeImage/SafeImage";

const photoOf = (rec) => {
  const p = typeof rec?.profilePhoto === "string" ? rec.profilePhoto : rec?.profilePhoto?.url || (Array.isArray(rec?.photos) ? rec.photos.find((x) => x && x.url && !x.isIdProof)?.url : "");
  return p ? resolveS3Url(p) : "";
};
const list = (v) => (Array.isArray(v) ? v.filter(Boolean) : []);

export const matchesShop = (shop, text) => {
  const needle = String(text || "").trim().toLowerCase();
  if (!needle) return true;
  return [shop.name, shop.location?.city, ...list(shop.productCategories), ...list(shop.brands), ...list(shop.products)].some((v) => String(v || "").toLowerCase().includes(needle));
};

const ShopModal = ({ shopId, onClose }) => {
  const [shop, setShop] = useState(null); // null = loading, false = not found
  useEffect(() => {
    if (!shopId) return undefined;
    let active = true;
    setShop(null);
    fetchShop(shopId)
      .then((s) => active && setShop(s || false))
      .catch(() => {
        if (!active) return;
        setShop(false);
        toast.error("We couldn't open this shop.");
      });
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      active = false;
      window.removeEventListener("keydown", onKey);
    };
  }, [shopId, onClose]);
  if (!shopId || typeof document === "undefined") return null;
  const catalog = list(shop?.catalog);
  const loc = shop?.location || {};
  return createPortal(
    <StyledPlaceModal>
      <div className="pm-overlay" role="presentation" onClick={onClose}>
        <div className="pm-content" role="dialog" aria-modal="true" aria-labelledby="shop-title" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="pm-close" aria-label="Close" onClick={onClose}>
            ×
          </button>
          {shop === null ? (
            <p className="pm-row">Loading…</p>
          ) : shop === false ? (
            <p className="pm-row">This shop isn't available any more.</p>
          ) : (
            <>
              <div className="pm-sub">Pet shop{shop.verified ? " · ✓ Verified" : ""}</div>
              <h2 id="shop-title">{shop.name}</h2>
              <SafeImage className="pm-photo" src={photoOf(shop)} alt="" hideOnError />
              <div className="pm-section">
                <h3>Visit</h3>
                {[loc.address, loc.city, loc.state].filter(Boolean).length ? <p className="pm-row">{[loc.address, loc.city, loc.state].filter(Boolean).join(", ")}</p> : null}
                {shop.mobile ? <p className="pm-row">Phone: {shop.mobile}</p> : null}
                {list(shop.daysOfOperation).length ? <p className="pm-row">Open: {list(shop.daysOfOperation).join(", ")}</p> : null}
                {list(shop.acceptedPayment).length ? <p className="pm-row">Payments: {list(shop.acceptedPayment).join(", ")}</p> : null}
                {list(shop.storeType).includes("ONLINE") ? <p className="pm-row">Also sells online</p> : null}
              </div>
              <div className="pm-section">
                <h3>Products {catalog.length ? `(${catalog.length})` : ""}</h3>
                {catalog.length === 0 ? (
                  <p className="pm-row">{list(shop.productCategories).length ? `Sells: ${list(shop.productCategories).join(", ")}` : "No products listed yet."}</p>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 10 }}>
                    {catalog.map((item) => (
                      <div key={item.uid} style={{ border: "1px solid #ececf4", borderRadius: 12, padding: 8 }}>
                        {photoOf(item) ? <img src={photoOf(item)} alt="" style={{ width: "100%", height: 90, objectFit: "cover", borderRadius: 8 }} /> : null}
                        <strong style={{ display: "block", marginTop: 4 }}>{item.name}</strong>
                        <span className="pm-row" style={{ fontSize: "0.85rem" }}>
                          {[item.brand, CATALOG_CATEGORY_LABELS[item.category]].filter(Boolean).join(" · ")}
                        </span>
                        {item.price !== undefined && item.price !== null ? <div style={{ fontWeight: 800 }}>{formatPrice(item.price, item.currency)}</div> : null}
                        {item.inStock === false ? <div className="pm-row" style={{ color: "#b91c1c" }}>Out of stock</div> : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="pm-section">
                <EntityReviews serviceType="market" serviceUID={shop.uid} />
              </div>
            </>
          )}
        </div>
      </div>
    </StyledPlaceModal>,
    document.body
  );
};

/** /marketplace — pet shops, their products, and product search ("who sells X near me"). */
export const Marketplace = () => {
  const currentUser = useRequireLogin();
  const [tab, setTab] = useState("shops");
  const [shops, setShops] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");
  const [openShop, setOpenShop] = useState("");
  // Stable identity: ShopModal (re)loads the shop when its props change.
  const closeShop = useCallback(() => setOpenShop(""), []);
  const [query, setQuery] = useState({ text: "", category: "" });
  const [found, setFound] = useState({ products: [], shops: [], searched: false, loading: false });

  useEffect(() => {
    if (!currentUser) return;
    fetchShops()
      .then(setShops)
      .catch(() => toast.error("We couldn't load shops."))
      .finally(() => setLoading(false));
  }, [currentUser]);

  // Verified shops first (records may omit `verified`, so compare as booleans — Number(undefined) is NaN), then by name.
  const visibleShops = useMemo(
    () => shops.filter((s) => matchesShop(s, filter)).sort((a, b) => Number(b.verified === true) - Number(a.verified === true) || String(a.name).localeCompare(String(b.name))),
    [shops, filter]
  );

  const searchItems = async (e) => {
    e.preventDefault();
    if (query.text.trim().length < 2) {
      toast.info("Type at least 2 characters.");
      return;
    }
    setFound((f) => ({ ...f, loading: true }));
    const coords = await getCurrentCoordinates().catch(() => null);
    try {
      const [products, shopsWith] = await Promise.all([searchProducts(query.text, { category: query.category }), searchShopsByItems(query.text, coords)]);
      setFound({ products, shops: shopsWith, searched: true, loading: false });
    } catch {
      toast.error("Search isn't available right now.");
      setFound((f) => ({ ...f, loading: false }));
    }
  };

  return (
    <>
      <StyledPlaces>
        <div className="pl-top">
          <Navbar />
          <div className="pl-banner">
            <h1>Marketplace</h1>
            <p>Pet shops near you and what they stock.</p>
          </div>
        </div>
        <div className="pl-content">
          <div className="pl-row" role="tablist" style={{ marginTop: 0, marginBottom: 14 }}>
            {[
              ["shops", "Shops"],
              ["products", "Find a product"],
            ].map(([key, label]) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} className={`pl-btn ${tab === key ? "primary" : ""}`} onClick={() => setTab(key)}>
                {label}
              </button>
            ))}
          </div>

          {tab === "shops" ? (
            <>
              <div className="pl-filters" style={{ "--pl-filter-cols": "1fr" }}>
                <label htmlFor="mk-filter">
                  Filter shops
                  <input id="mk-filter" value={filter} placeholder="Shop name, city, brand, category…" onChange={(e) => setFilter(e.target.value)} />
                </label>
              </div>
              {loading ? (
                <div className="pl-empty">Loading…</div>
              ) : visibleShops.length === 0 ? (
                <div className="pl-empty">No shops found.</div>
              ) : (
                <div className="pl-grid">
                  {visibleShops.map((s) => (
                    <button type="button" className="pl-card" key={s.uid} onClick={() => setOpenShop(s.uid)}>
                      <SafeImage className="pl-photo" src={photoOf(s)} alt="" />
                      <div className="pl-body">
                        <span className="pl-type">Pet shop</span>
                        <h3 className="pl-name">{s.name}</h3>
                        <span className="pl-meta">{[s.location?.city, s.catalogCount ? `${s.catalogCount} products` : ""].filter(Boolean).join(" · ")}</span>
                        {list(s.productCategories).length ? <span className="pl-meta">{list(s.productCategories).slice(0, 3).join(" · ")}</span> : null}
                        {s.verified ? <span className="pl-badge">✓ Verified</span> : null}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              <form className="pl-filters" style={{ "--pl-filter-cols": "2fr 1fr auto" }} onSubmit={searchItems} role="search">
                <label htmlFor="mk-q">
                  Product
                  <input id="mk-q" value={query.text} placeholder="e.g. puppy food, harness" onChange={(e) => setQuery({ ...query, text: e.target.value })} />
                </label>
                <label htmlFor="mk-cat">
                  Category
                  <select id="mk-cat" value={query.category} onChange={(e) => setQuery({ ...query, category: e.target.value })}>
                    <option value="">Any</option>
                    {Object.entries(CATALOG_CATEGORY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="submit" className="pl-btn primary" disabled={found.loading}>
                  {found.loading ? "Searching…" : "Search"}
                </button>
              </form>
              {!found.searched ? (
                <div className="pl-empty">Search products across every shop on Milo.</div>
              ) : found.products.length === 0 && found.shops.length === 0 ? (
                <div className="pl-empty">No shop lists that product yet.</div>
              ) : (
                <>
                  {found.shops.length ? (
                    <section aria-label="Shops that carry it">
                      <h2 style={{ fontSize: "1.15rem", margin: "18px 0 8px" }}>Shops that carry it</h2>
                      <div className="pl-grid" style={{ marginTop: 0 }}>
                        {found.shops.map((s) => (
                          <button type="button" className="pl-card" key={s.uid} onClick={() => setOpenShop(s.uid)}>
                            <div className="pl-body">
                              <span className="pl-type">{s.matchCount ? `${s.matchCount} matching products` : "Pet shop"}</span>
                              <h3 className="pl-name">{s.name}</h3>
                              <span className="pl-meta">{[s.city || s.location?.city, s.distanceM ? `${(s.distanceM / 1000).toFixed(1)} km` : ""].filter(Boolean).join(" · ")}</span>
                              {list(s.matchedItems).length ? <span className="pl-meta">{list(s.matchedItems).slice(0, 3).map((i) => [i.name, i.price !== undefined ? formatPrice(i.price) : ""].filter(Boolean).join(" ")).join(" · ")}</span> : null}
                            </div>
                          </button>
                        ))}
                      </div>
                    </section>
                  ) : null}
                  {found.products.length ? (
                    <section aria-label="Products">
                      <h2 style={{ fontSize: "1.15rem", margin: "18px 0 8px" }}>Products</h2>
                      <div className="pl-grid" style={{ marginTop: 0 }}>
                        {found.products.map((p) => {
                          const shopId = p.marketId || p.filters?.marketId;
                          return (
                            <button type="button" className="pl-card" key={p.uid} onClick={() => shopId && setOpenShop(shopId)} disabled={!shopId}>
                              <SafeImage className="pl-photo" src={photoOf(p)} alt="" hideOnError />
                              <div className="pl-body">
                                <span className="pl-type">{CATALOG_CATEGORY_LABELS[p.category || p.filters?.category] || "Product"}</span>
                                <h3 className="pl-name">{p.name}</h3>
                                {p.price !== undefined ? <span className="pl-meta">{formatPrice(p.price, p.currency)}</span> : null}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  ) : null}
                </>
              )}
            </>
          )}
        </div>
      </StyledPlaces>
      <ShopModal shopId={openShop} onClose={closeShop} />
      <Footer />
    </>
  );
};

export default Marketplace;
