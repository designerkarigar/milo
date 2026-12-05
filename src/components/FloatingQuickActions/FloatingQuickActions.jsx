import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { StyledFloatingQuickActions } from "./styledComponent";
import { useAuth } from "../../contexts/AuthContext";
import { LoginModal } from "../LoginModal";
import { auth } from "../../firebase";
import { toast } from "react-toastify";
import { PET_LIMIT_MESSAGE } from "../../utils/Constants/petLimits";
import { getCurrentUserPetCount, isAtPetLimit } from "../../utils/Functions/Pets/petLimitHelpers";

const MENU_OPTIONS = ["Add your pet", "Lost n found", "Post about your pet"];

const FloatingQuickActions = () => {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState("");
  const containerRef = useRef(null);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (!containerRef.current) return;
      if (!containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, []);

  const openLoginThenContinue = (action) => {
    setPendingAction(action);
    setIsLoginModalOpen(true);
    setIsOpen(false);
  };

  const handleAddPetAction = useCallback(async () => {
    setIsOpen(false);
    try {
      const count = await getCurrentUserPetCount();
      if (isAtPetLimit(count)) {
        toast.warning(PET_LIMIT_MESSAGE);
        return;
      }
      navigate("/add-pet/capture");
    } catch {
      toast.error("We couldn't check how many pets you have. Please try again.");
    }
  }, [navigate]);

  const runAction = useCallback(
    (action) => {
      if (action === "Add your pet") {
        handleAddPetAction();
        return;
      }

      if (action === "Lost n found") {
        setIsOpen(false);
        navigate("/lost-found");
        return;
      }

      if (action === "Post about your pet") {
        setIsOpen(false);
        navigate("/community?new=1");
      }
    },
    [handleAddPetAction, navigate]
  );

  // After signing in from the login modal, continue with the action that opened it. AuthContext has the Firebase user
  // as soon as sign-in starts, but the modal closes itself only once the Milo profile sync is done (or keeps itself
  // open with an error and signs back out if it fails) — so wait for it to close; the action's API calls need the profile.
  useEffect(() => {
    if (!currentUser || !pendingAction || isLoginModalOpen) return;
    runAction(pendingAction);
    setPendingAction("");
  }, [currentUser, pendingAction, isLoginModalOpen, runAction]);

  const closeLoginModal = () => {
    setIsLoginModalOpen(false);
    // Closed after a successful sign-in: keep the action (the effect runs it once AuthContext has the user).
    // Dismissed by the guest: drop it.
    if (!auth.currentUser) setPendingAction("");
  };

  const handleMenuAction = (action) => {
    if (!currentUser) {
      openLoginThenContinue(action);
      return;
    }
    runAction(action);
  };

  return (
    <StyledFloatingQuickActions>
      <div className="floating-actions" ref={containerRef}>
        <div id="quick-actions-menu" className={`menu ${isOpen ? "open" : ""}`}>
          {MENU_OPTIONS.map((label) => (
            <button
              key={label}
              type="button"
              className="menu-item"
              onClick={() => handleMenuAction(label)}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className={`fab ${isOpen ? "open" : ""}`}
          aria-label="Open quick actions"
          aria-expanded={isOpen}
          aria-controls="quick-actions-menu"
          onClick={() => setIsOpen((prev) => !prev)}
        >
          +
        </button>
      </div>

      <LoginModal isOpen={isLoginModalOpen} onClose={closeLoginModal} />
    </StyledFloatingQuickActions>
  );
};

export default FloatingQuickActions;

