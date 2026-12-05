import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { StyledProfile } from "../Profile/styledComponent";
import { StyledFeed } from "./styledComponent";
import { ZealCard } from "./ZealCard";
import { useRequireLogin } from "../../utils/hooks/useRequireLogin";
import { getPets } from "../../utils/Functions/Pets/getPets";
import { uploadPetImageToFirebase } from "../../utils/Functions/Pets/uploadPetImageToFirebase";
import { resolveS3Url } from "../../utils/Functions/Others/resolveS3Url";
import { MAX_POST_PHOTOS, createZeal, deleteZeal, fetchFeed, fetchMyZeals, fetchReels, photosOf, validatePost, videoSourceOf, zealState } from "../../utils/Functions/Zeals/zealsApi";
import { HlsVideo } from "../../components/HlsVideo";
import { fetchUserDisplayNames } from "../../utils/Functions/Users/userDisplayNames";

const EMPTY_POST = { title: "", description: "", photos: [], petUid: "" };

const Composer = ({ currentUser, onPosted, onCancel }) => {
  const [form, setForm] = useState(EMPTY_POST);
  const [errors, setErrors] = useState({});
  const [pets, setPets] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getPets()
      .then((list) => setPets(list.filter((p) => p?.uid)))
      .catch(() => setPets([]));
  }, []);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const addPhotos = async (files) => {
    const images = Array.from(files || []).filter((f) => f.type.startsWith("image/")).slice(0, MAX_POST_PHOTOS - form.photos.length);
    if (!images.length) return;
    setUploading(true);
    try {
      for (const file of images) {
        const url = await uploadPetImageToFirebase({ file, currentUser });
        setForm((f) => ({ ...f, photos: [...f.photos, url] }));
      }
    } catch (error) {
      toast.error(error.message || "Photo upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    const found = validatePost(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      await createZeal(form);
      toast.success("Shared! Your post appears in the feed once it's reviewed.");
      onPosted();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="pf-card" onSubmit={submit} noValidate style={{ maxWidth: 680 }}>
      <h3 className="pf-address-title">Post about your pet</h3>
      <div className="pf-grid">
        <label className="pf-field wide" htmlFor="post-title">
          <span>Caption *</span>
          <input id="post-title" value={form.title} maxLength={120} onChange={(e) => set("title", e.target.value)} aria-invalid={Boolean(errors.title)} />
          {errors.title ? <em className="pf-error">{errors.title}</em> : null}
        </label>
        <label className="pf-field wide" htmlFor="post-desc">
          <span>Tell the story</span>
          <textarea id="post-desc" rows={3} maxLength={2000} value={form.description} onChange={(e) => set("description", e.target.value)} />
        </label>
        {pets.length ? (
          <label className="pf-field" htmlFor="post-pet">
            <span>Which pet?</span>
            <select id="post-pet" value={form.petUid} onChange={(e) => set("petUid", e.target.value)}>
              <option value="">—</option>
              {pets.map((p) => (
                <option key={p.uid} value={p.uid}>
                  {p.name || "My pet"}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      <div className="zf-thumbs">
        {form.photos.map((url, i, uploads) => (
          <div key={url}>
            <img src={resolveS3Url(url)} alt={`Upload ${i + 1} of ${uploads.length}`} />
            <button type="button" className="pf-link" style={{ display: "block" }} onClick={() => set("photos", form.photos.filter((_, j) => j !== i))}>
              Remove
            </button>
          </div>
        ))}
        {form.photos.length < MAX_POST_PHOTOS ? (
          <label className="pf-btn ghost" style={{ alignSelf: "center" }}>
            {uploading ? "Uploading…" : "+ Photos"}
            <input type="file" accept="image/*" multiple hidden disabled={uploading} onChange={(e) => addPhotos(e.target.files)} />
          </label>
        ) : null}
      </div>
      {errors.photos ? <em className="pf-error">{errors.photos}</em> : null}
      <p className="pf-hint">Posts are reviewed by the Milo team before they appear in the feed.</p>
      <div className="pf-actions">
        <button type="submit" className="pf-btn primary" disabled={saving || uploading}>
          {saving ? "Sharing…" : "Share post"}
        </button>
        <button type="button" className="pf-btn ghost" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
      </div>
    </form>
  );
};

const MyPosts = ({ refreshKey }) => {
  const [posts, setPosts] = useState(null);
  const [busy, setBusy] = useState("");

  // `silent`: refresh after a delete — keep the current posts on screen instead of "Loading…".
  const load = useCallback(({ silent = false } = {}) => {
    if (!silent) setPosts(null);
    fetchMyZeals()
      .then(setPosts)
      .catch((error) => {
        toast.error(error.message);
        setPosts([]);
      });
  }, []);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const remove = async (post) => {
    if (!window.confirm("Delete this post?")) return;
    setBusy(post.uid);
    try {
      await deleteZeal(post.uid);
      toast.success("Post deleted.");
      load({ silent: true });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy("");
    }
  };

  if (posts === null) return <div className="pf-empty">Loading…</div>;
  if (!posts.length) return <div className="pf-empty">You haven't posted yet.</div>;
  return posts.map((post) => {
    const state = zealState(post);
    const images = photosOf(post);
    return (
      <div className="zf-post" key={post.uid}>
        <div className="zf-head">
          <span className={`zf-state ${state.tone}`}>{state.text}</span>
          <button type="button" className="pf-btn danger" disabled={Boolean(busy)} onClick={() => remove(post)}>
            {busy === post.uid ? "Deleting…" : "Delete"}
          </button>
        </div>
        {images.length ? (
          <div className="zf-thumbs">
            {images.map((url, i) => (
              <img key={url} src={resolveS3Url(url)} alt={`${post.title || "Post"} (${i + 1} of ${images.length})`} />
            ))}
          </div>
        ) : null}
        {post.title ? <p className="zf-title" style={{ marginTop: 8 }}>{post.title}</p> : null}
        {post.description ? <p className="zf-text">{post.description}</p> : null}
        {state.key === "PUBLISHED" ? (
          <p className="pf-hint">
            {Number(post.summary?.totalLikes) || 0} likes · {Number(post.summary?.totalComments) || 0} comments
          </p>
        ) : null}
      </div>
    );
  });
};

const Feed = () => {
  const [items, setItems] = useState([]);
  const [names, setNames] = useState({});
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const myUserName = localStorage.getItem("username");

  const loadPage = useCallback(async (pageNo) => {
    setLoading(true);
    try {
      const { items: next, hasMore: more } = await fetchFeed(pageNo);
      setItems((prev) => {
        const seen = new Set(prev.map((z) => z.uid));
        return pageNo === 0 ? next : [...prev, ...next.filter((z) => !seen.has(z.uid))];
      });
      setHasMore(more);
      setPage(pageNo);
      const authors = await fetchUserDisplayNames(next.map((z) => z.userName));
      setNames((prev) => ({ ...prev, ...authors }));
    } catch (error) {
      toast.error(error.message || "We couldn't load the feed.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPage(0);
  }, [loadPage]);

  return (
    <>
      {items.map((z) => (
        <ZealCard key={z.uid} zeal={z} authorName={names[z.userName]} myUserName={myUserName} />
      ))}
      {loading ? <div className="pf-empty">Loading…</div> : null}
      {!loading && items.length === 0 ? <div className="pf-empty">No posts yet — be the first to share your pet!</div> : null}
      {!loading && hasMore ? (
        <button type="button" className="pf-btn ghost" onClick={() => loadPage(page + 1)}>
          Load more
        </button>
      ) : null}
    </>
  );
};

/** Approved video reels, newest first, one player per reel (videos only load when played: preload=metadata). */
const Reels = () => {
  const [items, setItems] = useState([]);
  const [names, setNames] = useState({});
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadPage = useCallback(async (pageNo) => {
    setLoading(true);
    try {
      const { items: next, hasMore: more } = await fetchReels(pageNo);
      const playable = next.filter((z) => z?.uid && videoSourceOf(z));
      setItems((prev) => {
        const seen = new Set(prev.map((z) => z.uid));
        return pageNo === 0 ? playable : [...prev, ...playable.filter((z) => !seen.has(z.uid))];
      });
      setHasMore(more);
      setPage(pageNo);
      const authors = await fetchUserDisplayNames(playable.map((z) => z.userName));
      setNames((prev) => ({ ...prev, ...authors }));
    } catch (error) {
      toast.error(error.message || "We couldn't load reels.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPage(0);
  }, [loadPage]);

  return (
    <>
      {items.map((z) => {
        const source = videoSourceOf(z);
        return (
          <article key={z.uid} className="pf-card zf-reel">
            <HlsVideo src={source.src} hls={source.hls} className="zf-reel-video" />
            <div className="zf-reel-body">
              <strong>{z.title || "Reel"}</strong>
              {names[z.userName] ? <span className="pf-hint"> · {names[z.userName]}</span> : null}
              {z.description ? <p className="pf-hint" style={{ margin: "4px 0 0" }}>{z.description}</p> : null}
            </div>
          </article>
        );
      })}
      {loading ? <div className="pf-empty">Loading…</div> : null}
      {!loading && items.length === 0 ? <div className="pf-empty">No reels yet.</div> : null}
      {!loading && hasMore ? (
        <button type="button" className="pf-btn ghost" onClick={() => loadPage(page + 1)}>
          Load more
        </button>
      ) : null}
    </>
  );
};

/** /community — pet parents' photo posts and video reels: feed, likes, comments, and my posts with review state. */
export const Community = () => {
  const currentUser = useRequireLogin();
  const [params, setParams] = useSearchParams();
  const tab = ["mine", "reels"].includes(params.get("tab")) ? params.get("tab") : "feed";
  const [composing, setComposing] = useState(params.get("new") === "1");
  const [refreshKey, setRefreshKey] = useState(0);

  const showTab = (next) => setParams(next === "feed" ? {} : { tab: next }, { replace: true });

  return (
    <>
      <StyledProfile>
        <div className="pf-top">
          <Navbar />
          <div className="pf-banner">
            <h1>Community</h1>
            <p>Moments from pet parents on Milo.</p>
          </div>
        </div>
        <StyledFeed className="pf-content">
          <div className="pf-section-head">
            <div className="zf-tabs" role="tablist" aria-label="Community views">
              {[
                ["feed", "Feed"],
                ["reels", "Reels"],
                ["mine", "My posts"],
              ].map(([key, label]) => (
                <button key={key} type="button" role="tab" aria-selected={tab === key} className={`pf-chip${tab === key ? " active" : ""}`} onClick={() => showTab(key)}>
                  {label}
                </button>
              ))}
            </div>
            {!composing ? (
              <button type="button" className="pf-btn primary" onClick={() => setComposing(true)}>
                + New post
              </button>
            ) : null}
          </div>
          {composing && currentUser ? (
            <Composer
              currentUser={currentUser}
              onCancel={() => setComposing(false)}
              onPosted={() => {
                setComposing(false);
                setRefreshKey((k) => k + 1);
                showTab("mine");
              }}
            />
          ) : null}
          {!currentUser ? null : tab === "mine" ? <MyPosts refreshKey={refreshKey} /> : tab === "reels" ? <Reels /> : <Feed />}
        </StyledFeed>
      </StyledProfile>
      <Footer />
    </>
  );
};

export default Community;
