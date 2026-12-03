import React, { useState } from "react";
import { toast } from "react-toastify";
import { MATCH_NOTE_MAX_LENGTH, matchNotes, saveMatchNote } from "../../utils/Functions/Match/matchApi";

/**
 * Notes on a match request: one note per side (the requester's and the other owner's). Shows theirs read-only and
 * lets me add / edit mine. `onSaved(updatedRequest)` lets the parent keep its list in sync without a reload.
 */
export const MatchNotes = ({ request, iSent, otherOwnerName, onSaved }) => {
  const { mine, theirs } = matchNotes(request, iSent);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(mine);
  const [saving, setSaving] = useState(false);
  const startEditing = () => {
    setText(mine);
    setEditing(true);
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveMatchNote(request.uid, iSent, text);
      const trimmed = text.trim();
      onSaved({ ...request, [iSent ? "initiaterComments" : "followerComments"]: trimmed });
      setEditing(false);
      toast.success("Note saved.");
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mr-notes">
      {theirs ? (
        <p className="mr-note">
          <strong>{otherOwnerName}:</strong> {theirs}
        </p>
      ) : null}
      {editing ? (
        <form onSubmit={save} className="mr-note-form">
          <textarea
            aria-label="Your note"
            rows={2}
            maxLength={MATCH_NOTE_MAX_LENGTH}
            value={text}
            placeholder="e.g. when your pet is free to meet, temperament, vaccinations…"
            onChange={(e) => setText(e.target.value)}
          />
          <div className="mr-actions">
            <button type="submit" className="mr-btn primary" disabled={saving || !text.trim()}>
              {saving ? "Saving…" : "Save note"}
            </button>
            <button type="button" className="mr-btn ghost" disabled={saving} onClick={() => { setText(mine); setEditing(false); }}>
              Cancel
            </button>
          </div>
        </form>
      ) : mine ? (
        <p className="mr-note mine">
          <strong>You:</strong> {mine}{" "}
          <button type="button" className="mr-link" onClick={startEditing}>
            Edit
          </button>
        </p>
      ) : (
        <button type="button" className="mr-link" onClick={startEditing}>
          + Add a note
        </button>
      )}
    </div>
  );
};

export default MatchNotes;
