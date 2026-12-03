import React, { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { StyledFavourites } from "./styledComponent";
import { useRequireLogin } from "../../utils/hooks/useRequireLogin";
import { FAVOURITE_TYPES, fetchListing, fetchMyFavourites, removeFavourite } from "../../utils/Functions/Metadata/metadataApi";
import { forEachWithConcurrency } from "../../utils/Functions/Others/forEachWithConcurrency";
import { resolveS3Url } from "../../utils/Functions/Others/resolveS3Url";

const typeInfo = (serviceType) => FAVOURITE_TYPES.find((t) => t.serviceType === serviceType) || { label: serviceType, page: null };

const listingPhoto = (listing) => {
  const photo = listing?.profilePhoto || listing?.photos?.find((p) => !p?.isIdProof)?.url || "";
  return photo ? resolveS3Url(photo) : "";
};

/** /favourites — everything I've saved, across listing types. */
export const Favourites = () => {
  const currentUser = useRequireLogin();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const favs = await fetchMyFavourites();
      const rows = favs.map((fav) => ({ ...fav, key: `${fav.serviceType}:${fav.serviceUID}`, listing: undefined }));
      setItems(rows);
      await forEachWithConcurrency(rows, 4, async (row) => {
        const listing = await fetchListing(row.serviceType, row.serviceUID);
        setItems((prev) => prev.map((r) => (r.key === row.key ? { ...r, listing } : r)));
      });
    } catch {
      toast.error("We couldn't load your favourites.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (currentUser) load();
  }, [currentUser, load]);

  const remove = async (row) => {
    setBusyKey(row.key);
    try {
      await removeFavourite(row.serviceType, row.serviceUID);
      setItems((prev) => prev.filter((r) => r.key !== row.key));
      toast.success("Removed from favourites.");
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyKey("");
    }
  };

  return (
    <>
      <StyledFavourites>
        <div className="fv-top">
          <Navbar />
          <div className="fv-banner">
            <h1>My favourites</h1>
            <p>Vets, day cares and places you've saved.</p>
          </div>
        </div>
        <div className="fv-content">
          {loading && !items.length ? (
            <div className="fv-empty">Loading…</div>
          ) : !items.length ? (
            <div className="fv-empty">Nothing saved yet. Tap “Save to favourites” on a vet or day care to keep it here.</div>
          ) : (
            <div className="fv-grid">
              {items.map((row) => {
                const info = typeInfo(row.serviceType);
                const photo = listingPhoto(row.listing);
                const city = row.listing?.location?.city;
                return (
                  <div className="fv-card" key={row.key}>
                    {photo ? <img className="fv-photo" src={photo} alt="" /> : <div className="fv-photo" aria-hidden="true" />}
                    <div className="fv-body">
                      <span className="fv-type">{info.label}</span>
                      <h3 className="fv-name">
                        {row.listing === undefined ? "Loading…" : row.listing?.name || row.listing?.clinicName || (row.listing === null ? "No longer available" : "Unnamed")}
                      </h3>
                      {city ? <span className="fv-meta">{city}</span> : null}
                      <div className="fv-actions">
                        {info.page && row.listing ? (
                          <a className="fv-btn" href={info.page}>
                            Browse {info.label.toLowerCase()}s
                          </a>
                        ) : null}
                        <button type="button" className="fv-btn danger" onClick={() => remove(row)} disabled={busyKey === row.key}>
                          {busyKey === row.key ? "Removing…" : "Remove"}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </StyledFavourites>
      <Footer />
    </>
  );
};

export default Favourites;
