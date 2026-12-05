import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { StyledPlaceModal } from "../../pages/Places/styledComponent";
import { useAuth } from "../../contexts/AuthContext";
import { ACCOUNT_SUSPENDED_EVENT } from "../../utils/Functions/Users/accountSuspension";

/**
 * App-wide notice for a suspended member: opens when an API call is refused with `accountSuspended` (or the
 * /loggedInUser record is suspended after sign-in). The only way on is to sign out; browsing as a guest still works.
 */
const AccountSuspendedNotice = () => {
  const { signOut } = useAuth();
  const [suspension, setSuspension] = useState(null);
  const [signingOut, setSigningOut] = useState(false);
  const button = useRef(null);

  useEffect(() => {
    const onSuspended = (e) => setSuspension({ reason: e.detail?.reason || "" });
    window.addEventListener(ACCOUNT_SUSPENDED_EVENT, onSuspended);
    return () => window.removeEventListener(ACCOUNT_SUSPENDED_EVENT, onSuspended);
  }, []);

  useEffect(() => {
    if (suspension) button.current?.focus();
  }, [suspension]);

  if (!suspension) return null;

  const leave = async () => {
    setSigningOut(true);
    try {
      await signOut(); // same as the navbar's Logout; never throws (each provider's failure is only logged)
    } finally {
      window.location.assign("/home");
    }
  };

  return createPortal(
    <StyledPlaceModal>
      <div className="pm-overlay" role="presentation">
        <div className="pm-content" role="alertdialog" aria-modal="true" aria-labelledby="suspended-title" aria-describedby="suspended-body">
          <h2 id="suspended-title">Your account is suspended</h2>
          <div id="suspended-body">
            <p className="pm-row">You can't sign in or use your Milo account while it's suspended.</p>
            {suspension.reason ? (
              <p className="pm-row">
                <strong>Reason:</strong> {suspension.reason}
              </p>
            ) : null}
            <p className="pm-row">If you think this is a mistake, contact the Milo team.</p>
          </div>
          <button
            ref={button}
            type="button"
            onClick={leave}
            disabled={signingOut}
            style={{ marginTop: 14, borderRadius: 999, padding: "8px 16px", fontWeight: 800, fontFamily: "Quicksand", cursor: "pointer", border: "1px solid #b91c1c", background: "#b91c1c", color: "white" }}
          >
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </div>
      </div>
    </StyledPlaceModal>,
    document.body
  );
};

export default AccountSuspendedNotice;
