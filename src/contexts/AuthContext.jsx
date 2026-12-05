import React, { createContext, useContext, useState, useEffect, useRef } from "react";
import {
  onAuthStateChanged,
  signOut as firebaseSignOut,
} from "firebase/auth";
import { auth } from "../firebase";
import { _Logout } from "../utils/Functions/Authentication/_Logout";
import { handleLostMemberSession } from "../utils/Functions/Authentication/lostMemberSession";
import {
  registerBrowserFcmToken,
  unregisterBrowserFcmToken,
} from "../utils/Functions/Notifications/browserFcmRegistration";

const AuthContext = createContext({});

export const useAuth = () => {
  return useContext(AuthContext);
};

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const registeredUidRef = useRef(null);
  const signingOutRef = useRef(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setLoading(false);
      // No Firebase user, but a member session is still stored and we didn't sign out: Firebase ended it (e.g. the
      // account was suspended). Clear it and show why. Fire-and-forget; never blocks rendering.
      if (!user && !signingOutRef.current) handleLostMemberSession().catch(() => null);
    });

    return unsubscribe;
  }, []);

  // Register this browser for push once per signed-in user (not on every token refresh). Keyed by uid, so signing out
  // and back in, or switching account, registers again.
  useEffect(() => {
    if (!currentUser) {
      registeredUidRef.current = null;
      return;
    }
    if (registeredUidRef.current === currentUser.uid) return;
    registeredUidRef.current = currentUser.uid;

    const userName =
      localStorage.getItem("username") ||
      currentUser.displayName ||
      currentUser.email ||
      "";

    // Fire-and-forget; backend handles token persistence.
    registerBrowserFcmToken(userName).catch(() => null);
  }, [currentUser]);

  const signOut = async () => {
    signingOutRef.current = true; // our own sign-out: the Firebase "no user" that follows isn't a lost session
    // Stop pushes to this browser first, while the auth token is still valid. Never blocks sign-out.
    await unregisterBrowserFcmToken().catch((error) => {
      console.error("Device unregister failed:", error);
    });

    const [firebaseResult, cognitoResult] = await Promise.allSettled([
      firebaseSignOut(auth),
      _Logout(),
    ]);
    signingOutRef.current = false;

    // Ensure UI immediately reflects logged-out state even if one provider fails.
    setCurrentUser(null);

    if (firebaseResult.status === "rejected") {
      console.error("Firebase sign out failed:", firebaseResult.reason);
    }
    if (cognitoResult.status === "rejected") {
      console.error("Cognito sign out failed:", cognitoResult.reason);
    }
  };

  const value = {
    currentUser,
    signOut,
  };

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
};

