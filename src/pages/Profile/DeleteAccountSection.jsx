import React, { useState } from "react";
import { toast } from "react-toastify";
import { useAuth } from "../../contexts/AuthContext";
import { DELETE_CONFIRMATION_WORD, deleteMyAccount } from "../../utils/Functions/Users/accountApi";

/** Danger zone on /profile: permanently delete the account after typing DELETE. */
export const DeleteAccountSection = () => {
  const { signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [deleting, setDeleting] = useState(false);

  const confirmed = typed.trim() === DELETE_CONFIRMATION_WORD;

  const handleDelete = async () => {
    if (!confirmed || deleting) return;
    setDeleting(true);
    try {
      const { loginDeleted } = await deleteMyAccount();
      await signOut().catch(() => null);
      toast.success(
        loginDeleted
          ? "Your account and data have been deleted."
          : "Your Milo data has been deleted. You've been signed out."
      );
      window.location.assign("/home");
    } catch (error) {
      toast.error(error.message);
      setDeleting(false);
    }
  };

  return (
    <section className="pf-section pf-danger" aria-labelledby="pf-danger-title">
      <h2 id="pf-danger-title">Delete account</h2>
      <p className="pf-hint">
        This permanently deletes your profile, your pets, your Lost &amp; Found reports, saved addresses, bookings and
        everything else linked to your account. It can't be undone.
      </p>
      {!open ? (
        <button type="button" className="pf-btn danger" onClick={() => setOpen(true)}>
          Delete my account…
        </button>
      ) : (
        <div className="pf-card">
          <label className="pf-field" htmlFor="pf-delete-confirm">
            <span>Type {DELETE_CONFIRMATION_WORD} to confirm</span>
            <input id="pf-delete-confirm" value={typed} autoComplete="off" onChange={(e) => setTyped(e.target.value)} disabled={deleting} />
          </label>
          <div className="pf-actions">
            <button type="button" className="pf-btn danger" onClick={handleDelete} disabled={!confirmed || deleting}>
              {deleting ? "Deleting…" : "Permanently delete my account"}
            </button>
            <button
              type="button"
              className="pf-btn ghost"
              onClick={() => {
                setOpen(false);
                setTyped("");
              }}
              disabled={deleting}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

export default DeleteAccountSection;
