import React, { useEffect } from "react";
import { Link, Outlet, matchPath, useLocation } from "react-router-dom";
import { findPageMeta } from "../../utils/Constants/pageMeta";
import { CAlert, CButton } from "@coreui/react";
import { FadeLoader } from "react-spinners";
import { AppSidebar, AppFooter, AppHeader } from "../components/index";
import { useStaffSession } from "../../utils/Functions/PetServices/staffSession";

/**
 * /dashboard shell. Access is decided from GET /loggedInUser (agent or admin), not from the localStorage flag alone;
 * the backend still enforces every action. Pages read the session with `useOutletContext()`.
 */
const DashboardPage = () => {
  const { loading, error, session, reload } = useStaffSession();
  const { pathname } = useLocation();
  const pageMeta = findPageMeta(pathname, matchPath);

  useEffect(() => {
    document.body.classList.add("dashboard-route");
    return () => document.body.classList.remove("dashboard-route");
  }, []);

  let body;
  if (loading) {
    body = (
      <div className="d-flex justify-content-center py-5">
        <FadeLoader color="#00a3da" />
      </div>
    );
  } else if (error) {
    body = (
      <CAlert color="danger" className="mt-3 d-flex justify-content-between align-items-center">
        <span>
          We couldn't check your account ({error}). If your sign-in has expired, sign out from the menu at the top right and sign in again.
        </span>
        <CButton size="sm" color="danger" variant="outline" onClick={reload}>
          Try again
        </CButton>
      </CAlert>
    );
  } else if (!session?.isStaff) {
    body = (
      <CAlert color="warning" className="mt-3">
        The dashboard is for Milo admins and agents. Your account has no dashboard role. <Link to="/home">Back to Milo</Link>
      </CAlert>
    );
  } else {
    body = <Outlet context={session} />;
  }

  return (
    <div className="dashboard-no-animations">
      <AppSidebar role={session?.isStaff ? session.role : ""} />
      <div className="wrapper d-flex flex-column min-vh-100 bg-light">
        <AppHeader />
        <main className="body flex-grow-1 px-3">
          {/* One page heading per admin page for screen readers; the visible titles are inside each page. */}
          <h1 className="visually-hidden">{pageMeta ? pageMeta.title : "Admin"}</h1>
          {body}
        </main>
        <AppFooter />
      </div>
    </div>
  );
};

export default DashboardPage;
