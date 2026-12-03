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

  // …and once signed in (any method), go back to the page they wanted.
  useEffect(() => {
    if (currentUser && signInRequested) {
      setIsLoginModalOpen(false);
      if (nextPath) navigate(nextPath, { replace: true });
      else setSearchParams({}, { replace: true });
    }
  }, [currentUser, signInRequested, nextPath, navigate, setSearchParams]);

  const closeLoginModal = () => {
    setIsLoginModalOpen(false);
    // The popup also closes itself right after a successful sign-in, before AuthContext has the user: keep the
    // return path then (Firebase already has the user); clear it only when the guest dismisses the popup.
    if (signInRequested && !auth.currentUser) setSearchParams({}, { replace: true });
  };

  useEffect(() => {
    let lastScroll = window.scrollY;
    const element = header.current;
    window.addEventListener("scroll", () => {
      if (lastScroll < window.scrollY) {
        element.classList.add("hidden");
      } else {
        element.classList.remove("hidden");
      }

      lastScroll = window.scrollY;
    });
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
              <a href="/home" className="list-item underline">
                Home
              </a>
              <a href="/lost-found" className="list-item underline">
                Lost & Found
              </a>
              <a href="/events" className="list-item underline">
                Events
              </a>
              <li className="list-item">
                Services{" "}
                <span className="down">
                  <FontAwesomeIcon icon={faCaretDown} />
                </span>
                <ul className="drop-down">
                  <a href="/marketplace" className="drop-list-item">
                    MarketsPlace
                  </a>
                  <a href="/match-making" className="drop-list-item">
                    MatchMaking
                  </a>
                  <a href="/vets" className="drop-list-item">
                    Vets
                  </a>
                  <a href="/daycare" className="drop-list-item">
                    DayCare
                  </a>
                  <a href="/places" className="drop-list-item">
                    Pet-friendly Places
                  </a>
                  <a href="/pet-services" className="drop-list-item">
                    Groomers, Walkers & Trainers
                  </a>
                  <a href="/ngos" className="drop-list-item">
                    NGOs
                  </a>
                  <a href="/activists" className="drop-list-item">
                    Rescue Activists
                  </a>
                  <a href="/adopt" className="drop-list-item">
                    Adopt a Pet
                  </a>
                </ul>
              </li>
              <a href="/blogs" className="list-item underline">
                Blogs
              </a>
              {currentUser ? (
                <a href="/community" className="list-item underline">
                  Community
                </a>
              ) : null}
              {currentUser ? (
                <a href="/search" className="list-item underline">
                  Search
                </a>
              ) : null}
              {currentUser ? <NotificationBell /> : null}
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
                      <a href="/profile" className="user-menu-item">
                        My Profile
                      </a>
                      <a href="/my-pets" className="user-menu-item">
                        My Pets
                      </a>
                      <a href="/my-bookings" className="user-menu-item">
                        My Bookings
                      </a>
                      <a href="/favourites" className="user-menu-item">
                        My Favourites
                      </a>
                      <a href="/my-listings" className="user-menu-item">
                        My Listings
                      </a>
                      <a href="/delete-account" className="user-menu-item">
                        Delete Account
                      </a>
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
            </ul>
          </nav>

          <div onClick={floatNavAdd} className="burger-icon">
            <img src={burger_icon} alt="" />
          </div>
        </header>

        <div ref={res_navbar} className="res-navbar">
          <div onClick={floatNavRemove} className="close">
            <CloseIcon fontSize="inherit" color="inherit" />
          </div>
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
                <a
                  href="/profile"
                  className="res-list-item"
                  onClick={floatNavRemove}
                >
                  My Profile
                </a>
                <a
                  href="/my-pets"
                  className="res-list-item"
                  onClick={floatNavRemove}
                >
                  My Pets
                </a>
                <a
                  href="/my-bookings"
                  className="res-list-item"
                  onClick={floatNavRemove}
                >
                  My Bookings
                </a>
                <a
                  href="/favourites"
                  className="res-list-item"
                  onClick={floatNavRemove}
                >
                  My Favourites
                </a>
                <a
                  href="/my-listings"
                  className="res-list-item"
                  onClick={floatNavRemove}
                >
                  My Listings
                </a>
                <a
                  href="/delete-account"
                  className="res-list-item"
                  onClick={floatNavRemove}
                >
                  Delete Account
                </a>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="res-list-item res-list-item-btn"
                >
                  Logout
                </button>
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
                <a className="res-list-item" href="/home">
                  Home
                </a>
                {currentUser ? (
                  <a className="res-list-item" href="/community">
                    Community
                  </a>
                ) : null}
                {currentUser ? (
                  <a className="res-list-item" href="/search">
                    Search
                  </a>
                ) : null}
                <a className="res-list-item" href="/lost-found">
                  Lost & Found
                </a>
                <a className="res-list-item" href="/blogs">
                  Blogs
                </a>

                <a className="res-list-item" href="/events">
                  Events
                </a>
                <a className="res-list-item" href="/vets">
                  Vets
                </a>
                <a className="res-list-item" href="/match-making">
                  MatchMaking
                </a>
                <a className="res-list-item" href="/daycare">
                  DayCare
                </a>
                <a className="res-list-item" href="/places">
                  Pet-friendly Places
                </a>
                <a className="res-list-item" href="/pet-services">
                  Groomers, Walkers & Trainers
                </a>
                <a className="res-list-item" href="/ngos">
                  NGOs
                </a>
                <a className="res-list-item" href="/activists">
                  Rescue Activists
                </a>
                <a className="res-list-item" href="/adopt">
                  Adopt a Pet
                </a>
                <a className="res-list-item" href="/marketplace">
                  MarketPlace
                </a>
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
