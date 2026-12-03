import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { signInUrl } from "../Functions/Others/signInRedirect";

/**
 * Pages that need a signed-in (Firebase) member. A guest is sent to `redirectTo` with the login popup open; after
 * signing in they come back to this page (see signInRedirect / Navbar). Returns the current user so callers can skip
 * data loading / rendering until it exists.
 */
export const useRequireLogin = (redirectTo = "/home") => {
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!currentUser) {
      navigate(signInUrl(location.pathname + location.search, redirectTo), { replace: true });
    }
  }, [currentUser, navigate, redirectTo, location.pathname, location.search]);

  return currentUser;
};
