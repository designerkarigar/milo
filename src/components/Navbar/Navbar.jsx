import React, { useEffect, useRef, useState } from "react";
import { StyledNavbar } from "./styledComponent";
import logo from "../../images/milo.logo.svg";
import burger_icon from "../../images/svgfiles/burger-icon.svg";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCaretDown } from "@fortawesome/free-solid-svg-icons";
import CloseIcon from "@mui/icons-material/Close";
import { LoginModal } from "../LoginModal";
import { useAuth } from "../../contexts/AuthContext";
import NotificationBell from "../NotificationBell";
import { auth } from "../../firebase";
import { useNavigate, useSearchParams } from "react-router-dom";
import { NEXT_PARAM, SIGNIN_PARAM, describeNextPath, safeNextPath } from "../../utils/Functions/Others/signInRedirect";

// Menu entries. Every entry renders as <li><a/></li> so the lists are valid <ul> content for assistive tech.
const SERVICE_LINKS = [
  { href: "/marketplace", label: "Marketplace" },
  { href: "/match-making", label: "MatchMaking" },
  { href: "/vets", label: "Vets" },
  { href: "/daycare", label: "DayCare" },
  { href: "/places", label: "Pet-friendly Places" },
  { href: "/pet-services", label: "Groomers, Walkers & Trainers" },
  { href: "/ngos", label: "NGOs" },
  { href: "/activists", label: "Rescue Activists" },
  { href: "/adopt", label: "Adopt a Pet" },
];

const PROFILE_LINKS = [
  { href: "/profile", label: "My Profile" },
  { href: "/my-pets", label: "My Pets" },
  { href: "/my-bookings", label: "My Bookings" },
  { href: "/pet-insurance", label: "Registration & Insurance" },
  { href: "/favourites", label: "My Favourites" },
  { href: "/my-listings", label: "My Listings" },
  { href: "/delete-account", label: "Delete Account" },
];

const MOBILE_LINKS = [
  { href: "/home", label: "Home" },
  { href: "/community", label: "Community", membersOnly: true },
  { href: "/search", label: "Search", membersOnly: true },
  { href: "/lost-found", label: "Lost & Found" },
  { href: "/blogs", label: "Blogs" },
  { href: "/events", label: "Events" },
  { href: "/vets", label: "Vets" },
  { href: "/match-making", label: "MatchMaking" },
  { href: "/daycare", label: "DayCare" },
  { href: "/places", label: "Pet-friendly Places" },
  { href: "/pet-services", label: "Groomers, Walkers & Trainers" },
  { href: "/ngos", label: "NGOs" },
  { href: "/activists", label: "Rescue Activists" },
  { href: "/adopt", label: "Adopt a Pet" },
  { href: "/marketplace", label: "Marketplace" },
];

export const Navbar = () => {
  const header = useRef(null);
  const res_navbar = useRef(null);
  const userMenuRef = useRef(null);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isResProfileMenuOpen, setIsResProfileMenuOpen] = useState(false);
  const { currentUser, signOut } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const signInRequested = searchParams.get(SIGNIN_PARAM) === "1";
  const nextPath = safeNextPath(searchParams.get(NEXT_PARAM));

  // A login-only page sent a guest here (useRequireLogin): open the login popup…
  useEffect(() => {
    if (signInRequested && !currentUser) setIsLoginModalOpen(true);
  }, [signInRequested, currentUser]);

  // …and once signed in (any method), go back to the page they wanted. AuthContext has the Firebase user as soon as
  // sign-in starts, but the popup closes itself only after the Milo profile sync (it stays open with an error and
  // signs back out if that fails), so wait for it to close: the page we return to loads data that needs the profile.
  useEffect(() => {
    if (currentUser && signInRequested && !isLoginModalOpen) {
      if (nextPath) navigate(nextPath, { replace: true });
      else setSearchParams({}, { replace: true });
    }
  }, [currentUser, signInRequested, isLoginModalOpen, nextPath, navigate, setSearchParams]);

  const closeLoginModal = () => {
    setIsLoginModalOpen(false);
    // The popup also closes itself right after a successful sign-in, before AuthContext has the user: keep the
    // return path then (Firebase already has the user); clear it only when the guest dismisses the popup.
    if (signInRequested && !auth.currentUser) setSearchParams({}, { replace: true });
  };

  // Hide the header while scrolling down, show it again on scroll up.
  useEffect(() => {
    let lastScroll = window.scrollY;
    const element = header.current;
    const onScroll = () => {
      element.classList.toggle("hidden", lastScroll < window.scrollY);
      lastScroll = window.scrollY;
    };
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const floatNavAdd = () => {
    res_navbar.current.classList.add("visible");
  };
  const floatNavRemove = () => {
    res_navbar.current.classList.remove("visible");
    setIsResProfileMenuOpen(false);
  };

  const handleLoginClick = () => {
    setIsLoginModalOpen(true);
  };

  const handleLogout = async () => {
    try {
      await signOut();
      setIsUserMenuOpen(false);
      setIsResProfileMenuOpen(false);
      floatNavRemove();
      window.location.href = "/home";
    } catch (error) {
      console.error("Error signing out:", error);
    }
  };

  const profileName =
    localStorage.getItem("username") ||
    currentUser?.displayName ||
    currentUser?.email ||
    "User";

  const avatarInitial = String(profileName).trim().charAt(0).toUpperCase() || "U";

  useEffect(() => {
    const closeOnOutsideClick = (event) => {
      if (!userMenuRef.current) return;
      if (!userMenuRef.current.contains(event.target)) {
        setIsUserMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
    };
  }, []);

  return (
    <>
      <StyledNavbar>
        <header ref={header} className="header">
          <a href="/home" className="logo-link" aria-label="Go to home page">
            <img src={logo} alt="Milo" className="logo" />
          </a>
          <nav className="nav-bar-con">
            <ul className="nav-bar">
              <li>
                <a href="/home" className="list-item underline">
                  Home
                </a>
              </li>
              <li>
                <a href="/lost-found" className="list-item underline">
                  Lost & Found
                </a>
              </li>
              <li>
                <a href="/events" className="list-item underline">
                  Events
                </a>
              </li>
              <li className="list-item nav-services">
                Services{" "}
                <span className="down">
                  <FontAwesomeIcon icon={faCaretDown} />
                </span>
                <ul className="drop-down">
                  {SERVICE_LINKS.map(({ href, label }) => (
                    <li key={href}>
                      <a href={href} className="drop-list-item">
                        {label}
                      </a>
                    </li>
                  ))}
                </ul>
              </li>
              <li>
                <a href="/blogs" className="list-item underline">
                  Blogs
                </a>
              </li>
              {currentUser ? (
                <li>
                  <a href="/community" className="list-item underline">
                    Community
                  </a>
                </li>
              ) : null}
              {currentUser ? (
                <li>
                  <a href="/search" className="list-item underline">
                    Search
                  </a>
                </li>
              ) : null}
              {currentUser ? (
                <li>
                  <NotificationBell />
                </li>
              ) : null}
              <li>
                {currentUser ? (
                  <div className="user-avatar-container" ref={userMenuRef}>
                    <button
                      type="button"
                      className="user-avatar"
                      onClick={() => setIsUserMenuOpen((prev) => !prev)}
                      aria-label="Open profile menu"
                    >
                      {avatarInitial}
                    </button>
                    {isUserMenuOpen && (
                      <div className="user-menu">
                        {PROFILE_LINKS.map(({ href, label }) => (
                          <a key={href} href={href} className="user-menu-item">
                            {label}
                          </a>
                        ))}
                        <button
                          type="button"
                          onClick={handleLogout}
                          className="user-menu-item"
                        >
                          Logout
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleLoginClick}
                    className="list-item register-btn"
                  >
                    Login
                  </button>
                )}
              </li>
            </ul>
          </nav>

          <button type="button" onClick={floatNavAdd} className="burger-icon" aria-label="Open menu">
            <img src={burger_icon} alt="" />
          </button>
        </header>

        <div ref={res_navbar} className="res-navbar">
          <button type="button" onClick={floatNavRemove} className="close" aria-label="Close menu">
            <CloseIcon fontSize="inherit" color="inherit" />
          </button>
          {currentUser && isResProfileMenuOpen ? (
            <div className="res-profile-view">
              <button
                type="button"
                className="res-back-btn"
                onClick={() => setIsResProfileMenuOpen(false)}
              >
                &lt;-
              </button>
              <ul className="res-list">
                {PROFILE_LINKS.map(({ href, label }) => (
                  <li key={href}>
                    <a href={href} className="res-list-item" onClick={floatNavRemove}>
                      {label}
                    </a>
                  </li>
                ))}
                <li>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="res-list-item res-list-item-btn"
                  >
                    Logout
                  </button>
                </li>
              </ul>
            </div>
          ) : (
            <>
              {currentUser ? (
                <button
                  type="button"
                  className="res-profile-switch"
                  onClick={() => setIsResProfileMenuOpen(true)}
                  aria-label="Open profile menu"
                >
                  <span className="res-profile-avatar">{avatarInitial}</span>
                </button>
              ) : null}
              {currentUser ? <NotificationBell variant="light" onClick={floatNavRemove} /> : null}

              <ul className="res-list">
                {MOBILE_LINKS.filter(({ membersOnly }) => !membersOnly || currentUser).map(({ href, label }) => (
                  <li key={href}>
                    <a className="res-list-item" href={href}>
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
              {!currentUser ? (
                <button
                  onClick={() => {
                    handleLoginClick();
                    floatNavRemove();
                  }}
                  className="res-register-btn"
                  style={{ border: "none", background: "#f06a8a", color: "white", cursor: "pointer" }}
                >
                  Login
                </button>
              ) : null}
            </>
          )}
        </div>
      </StyledNavbar>
      <LoginModal
        isOpen={isLoginModalOpen}
        onClose={closeLoginModal}
        notice={signInRequested && !currentUser ? `Sign in to continue to ${describeNextPath(nextPath)}.` : undefined}
      />
    </>
  );
};
