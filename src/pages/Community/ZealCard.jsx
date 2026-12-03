import React, { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { deleteMyComment, fetchComments, photosOf, saveMyComment, setLiked } from "../../utils/Functions/Zeals/zealsApi";
import { fetchUserDisplayNames } from "../../utils/Functions/Users/userDisplayNames";
import { resolveS3Url } from "../../utils/Functions/Others/resolveS3Url";
import { ReportUserButton } from "../../components/ReportUser/ReportUserButton";

const formatDate = (ms) => (Number(ms) ? new Date(Number(ms)).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "");

const Comments = ({ zealUid, myUserName, onCountChange }) => {
  const [comments, setComments] = useState(null);
  const [names, setNames] = useState({});
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  const mine = comments?.find((c) => c.userName === myUserName);

  const load = useCallback(async () => {
    const list = await fetchComments(zealUid);
    setComments(list);
    onCountChange(list.length);
    setNames(await fetchUserDisplayNames(list.map((c) => c.userName), myUserName));
  }, [zealUid, myUserName, onCountChange]);

  useEffect(() => {
    load().catch(() => setComments([]));
  }, [load]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await saveMyComment(zealUid, draft, { exists: Boolean(mine) });
      setDraft("");
      setEditing(false);
      await load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm("Delete your comment?")) return;
    setBusy(true);
    try {
      await deleteMyComment(zealUid);
      await load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };

  if (comments === null) return <div className="zf-comments pf-hint">Loading comments…</div>;
  return (
    <div className="zf-comments">
      {comments.length === 0 ? <p className="pf-hint">No comments yet.</p> : null}
      {comments.map((c) => (
        <p className="zf-comment" key={c.userName}>
          <span className="zf-author">{names[c.userName] || "…"}</span> {c.comment}{" "}
          <ReportUserButton userName={c.userName} displayName={names[c.userName]} />
          {c.userName === myUserName && !editing ? (
            <>
              {" "}
              <button type="button" className="pf-link" disabled={busy} onClick={() => { setDraft(c.comment); setEditing(true); }}>
                Edit
              </button>{" "}
              <button type="button" className="pf-link" disabled={busy} onClick={remove}>
                Delete
              </button>
            </>
          ) : null}
        </p>
      ))}
      {!mine || editing ? (
        <form onSubmit={submit} style={{ display: "flex", gap: 8 }}>
          <label htmlFor={`c-${zealUid}`} className="pf-field" style={{ flex: 1, margin: 0 }}>
            <span className="sr-only" style={{ position: "absolute", left: -9999 }}>
              Your comment
            </span>
            <input id={`c-${zealUid}`} value={draft} maxLength={500} placeholder="Add a comment…" onChange={(e) => setDraft(e.target.value)} />
          </label>
          <button type="submit" className="pf-btn primary" disabled={busy || !draft.trim()}>
            {editing ? "Save" : "Post"}
          </button>
          {editing ? (
            <button type="button" className="pf-btn ghost" disabled={busy} onClick={() => { setEditing(false); setDraft(""); }}>
              Cancel
            </button>
          ) : null}
        </form>
      ) : null}
    </div>
  );
};

/** One community post with like + comments. */
export const ZealCard = ({ zeal, authorName, myUserName }) => {
  const summary = zeal.summary || {};
  const [liked, setLikedState] = useState(Array.isArray(summary.userLikes) && summary.userLikes.includes(myUserName));
  const [likes, setLikes] = useState(Number(summary.totalLikes) || 0);
  const [commentCount, setCommentCount] = useState(Number(summary.totalComments) || 0);
  const [showComments, setShowComments] = useState(false);
  const [busy, setBusy] = useState(false);
  const images = photosOf(zeal);

  const toggleLike = async () => {
    const next = !liked;
    setBusy(true);
    setLikedState(next);
    setLikes((n) => Math.max(0, n + (next ? 1 : -1)));
    try {
      await setLiked(zeal.uid, next);
    } catch (error) {
      setLikedState(!next);
      setLikes((n) => Math.max(0, n + (next ? -1 : 1)));
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="zf-post" aria-label={zeal.title || "Post"}>
      <div className="zf-head">
        <span className="zf-author">{authorName || "…"}</span>
        <span>
          {formatDate(zeal.crdt || zeal.time)} <ReportUserButton userName={zeal.userName} displayName={authorName} />
        </span>
      </div>
      {images.length ? (
        <div className="zf-photos">
          {images.map((url, i) => (
            <img key={url} src={resolveS3Url(url)} alt={`${zeal.title || "Post"} (${i + 1} of ${images.length})`} loading="lazy" />
          ))}
        </div>
      ) : null}
      {zeal.title ? <p className="zf-title">{zeal.title}</p> : null}
      {zeal.description ? <p className="zf-text">{zeal.description}</p> : null}
      <div className="zf-bar">
        <button type="button" className={`zf-action${liked ? " on" : ""}`} aria-pressed={liked} disabled={busy} onClick={toggleLike}>
          {liked ? "♥" : "♡"} {likes} {likes === 1 ? "like" : "likes"}
        </button>
        <button type="button" className="zf-action" aria-expanded={showComments} onClick={() => setShowComments((v) => !v)}>
          💬 {commentCount} {commentCount === 1 ? "comment" : "comments"}
        </button>
      </div>
      {showComments ? <Comments zealUid={zeal.uid} myUserName={myUserName} onCountChange={setCommentCount} /> : null}
    </article>
  );
};

export default ZealCard;
