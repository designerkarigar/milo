import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { FadeLoader } from "react-spinners";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faHeart, faTimes, faChevronLeft, faChevronRight, faMapMarkerAlt } from "@fortawesome/free-solid-svg-icons";
import NewNavbar from "../../components/Navbar";
import NewFooter from "../../components/Footer";
import { SEO } from "../../components/SEO";
import { MatchMakingStyledComponent } from "./styledComponent";
import { useRequireLogin } from "../../utils/hooks/useRequireLogin";
import { getPets } from "../../utils/Functions/Pets/getPets";
import { findMatchPets, markNotInterested, sendMatchRequest } from "../../utils/Functions/Match/matchApi";
import { resolveS3Url } from "../../utils/Functions/Others/resolveS3Url";

const PAGE_SIZE = 10;
const PLACEHOLDER_IMAGE = "https://via.placeholder.com/400x600?text=No+Image";

const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@type": "Service",
  serviceType: "Pet Breeding and Matching Services",
  provider: { "@type": "Organization", name: "Milo Social" },
  description:
    "Find the perfect breeding partner for your pet. Responsible pet breeding and matching services for dogs and cats. Connect with reputable breeders who prioritize animal welfare.",
  areaServed: "India",
};

const cardsPerViewFor = (width) => {
  if (width < 768) return 1;
  if (width < 1100) return 2;
  if (width < 1450) return 3;
  return 4;
};

const petPhoto = (pet) => resolveS3Url(pet?.profilePhoto || pet?.photos?.[0]?.url || pet?.photos?.[0] || "");

export const MatchMaking = () => {
  const navigate = useNavigate();
  const currentUser = useRequireLogin();

  const [myPets, setMyPets] = useState([]);
  const [myPetsLoaded, setMyPetsLoaded] = useState(false);
  const [matchingAs, setMatchingAs] = useState("");

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [matchingPets, setMatchingPets] = useState([]);
  const [pageNo, setPageNo] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [cardsPerView, setCardsPerView] = useState(() => cardsPerViewFor(window.innerWidth));
  const [busyPetUid, setBusyPetUid] = useState("");
  // The pet whose first page is on screen. Paging only runs for that pet, so it never starts before page 1 has
  // loaded (or after it failed), and a page that arrives after the user switched pets is dropped.
  const [feedFor, setFeedFor] = useState("");
  const activePetRef = useRef("");

  // The user's own pets: one of them is the pet they are finding a match for.
  useEffect(() => {
    if (!currentUser) return;
    let cancelled = false;
    (async () => {
      try {
        const pets = await getPets();
        if (cancelled) return;
        setMyPets(pets);
        setMatchingAs((prev) => prev || pets[0]?.uid || "");
      } catch {
        if (!cancelled) toast.error("We couldn't load your pets.");
      } finally {
        if (!cancelled) setMyPetsLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentUser]);

  // First page of suggestions whenever the "matching as" pet changes.
  useEffect(() => {
    activePetRef.current = matchingAs;
    if (!matchingAs) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      setCurrentIndex(0);
      try {
        const batch = await findMatchPets({ forPetUid: matchingAs, pageNo: 1, pageSize: PAGE_SIZE });
        if (cancelled) return;
        setMatchingPets(batch);
        setHasMore(batch.length === PAGE_SIZE);
        setPageNo(1);
      } catch {
        if (cancelled) return;
        setMatchingPets([]);
        setHasMore(false);
      }
      setFeedFor(matchingAs);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [matchingAs]);

  useEffect(() => {
    const onResize = () => setCardsPerView(cardsPerViewFor(window.innerWidth));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const loadNextPage = useCallback(async () => {
    if (!hasMore || loadingMore || !matchingAs || feedFor !== matchingAs) return;
    const forPetUid = matchingAs;
    setLoadingMore(true);
    try {
      const nextPage = pageNo + 1;
      const batch = await findMatchPets({ forPetUid, pageNo: nextPage, pageSize: PAGE_SIZE });
      if (activePetRef.current !== forPetUid) return;
      setMatchingPets((prev) => {
        const seen = new Set(prev.map((p) => p.uid));
        return [...prev, ...batch.filter((p) => !seen.has(p.uid))];
      });
      setPageNo(nextPage);
      setHasMore(batch.length === PAGE_SIZE);
    } catch {
      setHasMore(false);
    } finally {
      setLoadingMore(false);
    }
  }, [hasMore, loadingMore, matchingAs, feedFor, pageNo]);

  const maxStartIndex = Math.max(matchingPets.length - cardsPerView, 0);

  useEffect(() => {
    if (currentIndex > maxStartIndex) setCurrentIndex(maxStartIndex);
  }, [currentIndex, maxStartIndex]);

  useEffect(() => {
    if (!loading && currentIndex >= maxStartIndex - 2) loadNextPage();
  }, [currentIndex, maxStartIndex, loading, loadNextPage]);

  const handleNext = () => setCurrentIndex((prev) => (prev >= maxStartIndex ? 0 : prev + 1));
  const handlePrevious = () => setCurrentIndex((prev) => (prev <= 0 ? maxStartIndex : prev - 1));

  const removeFromFeed = (petUid) => setMatchingPets((prev) => prev.filter((p) => p.uid !== petUid));

  const handleLike = async (pet) => {
    if (!matchingAs || busyPetUid) return;
    setBusyPetUid(pet.uid);
    try {
      await sendMatchRequest(matchingAs, pet.uid);
      toast.success(`Match request sent to ${pet.name || "this pet"}'s family.`);
      removeFromFeed(pet.uid);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyPetUid("");
    }
  };

  const handlePass = async (pet) => {
    if (!matchingAs || busyPetUid) return;
    setBusyPetUid(pet.uid);
    try {
      await markNotInterested(matchingAs, pet.uid);
      removeFromFeed(pet.uid);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyPetUid("");
    }
  };

  const openProfile = (petUid) => {
    if (petUid) navigate(`/pet/${petUid}`, { state: { readOnly: true, source: "match-making" } });
  };

  const renderFeed = () => {
    if (!myPetsLoaded || loading || (matchingAs && feedFor !== matchingAs)) {
      return (
        <div className="loading-con">
          <FadeLoader color="#f06a8a" />
        </div>
      );
    }
    if (myPets.length === 0) {
      return (
        <div className="empty-con">
          <h2>Add your pet first — matches are found for one of your pets.</h2>
          <button type="button" className="requests-link" onClick={() => navigate("/add-pet/capture")}>
            Add your pet
          </button>
        </div>
      );
    }
    if (matchingPets.length === 0) {
      return (
        <div className="empty-con">
          <h2>No new pets to match right now. Check back soon!</h2>
        </div>
      );
    }
    return (
      <div className="match-feed">
        <button
          type="button"
          className="arrow-btn left"
          onClick={handlePrevious}
          disabled={matchingPets.length <= cardsPerView}
          aria-label="Previous pets"
        >
          <FontAwesomeIcon icon={faChevronLeft} />
        </button>

        <div className="carousel-window">
          <div className="carousel-track" style={{ transform: `translateX(-${(currentIndex * 100) / cardsPerView}%)` }}>
            {matchingPets.map((pet) => (
              <div className="carousel-slide" style={{ flex: `0 0 ${100 / cardsPerView}%` }} key={pet.uid}>
                <div
                  className="swipe-card"
                  onClick={() => openProfile(pet.uid)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      openProfile(pet.uid);
                    }
                  }}
                >
                  <img
                    src={petPhoto(pet) || PLACEHOLDER_IMAGE}
                    alt={pet.name || "Pet"}
                    onError={(event) => {
                      event.target.src = PLACEHOLDER_IMAGE;
                    }}
                  />
                  <div className="overlay">
                    <h3>{pet.name || "Unnamed pet"}</h3>
                    <p>{pet.breed || "Breed"}</p>
                    <div className="meta-row">
                      <span>{pet.petType || "Pet type"}</span>
                      <span>{pet.gender || "Gender"}</span>
                    </div>
                    <p className="location">
                      <FontAwesomeIcon icon={faMapMarkerAlt} />
                      <span>
                        {pet.location?.city || "Location"}
                        {pet.location?.state ? `, ${pet.location.state}` : ""}
                      </span>
                    </p>
                  </div>
                  <div className="actions">
                    <button
                      type="button"
                      className="cross"
                      aria-label={`Not interested in ${pet.name || "this pet"}`}
                      disabled={busyPetUid === pet.uid}
                      onClick={(event) => {
                        event.stopPropagation();
                        handlePass(pet);
                      }}
                    >
                      <FontAwesomeIcon icon={faTimes} />
                    </button>
                    <button
                      type="button"
                      className="heart"
                      aria-label={`Send match request to ${pet.name || "this pet"}`}
                      disabled={busyPetUid === pet.uid}
                      onClick={(event) => {
                        event.stopPropagation();
                        handleLike(pet);
                      }}
                    >
                      <FontAwesomeIcon icon={faHeart} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <button
          type="button"
          className="arrow-btn right"
          onClick={handleNext}
          disabled={matchingPets.length <= cardsPerView}
          aria-label="Next pets"
        >
          <FontAwesomeIcon icon={faChevronRight} />
        </button>
      </div>
    );
  };

  return (
    <>
      <SEO
        title="Pet Breeding & Matching Services | Find Perfect Breeding Partners for Dogs & Cats | Milo"
        description="Help your pet find the perfect breeding partner. Milo promotes responsible pet breeding and matching services for dogs and cats. Connect with reputable breeders who prioritize animal welfare and follow best breeding standards."
        keywords="breeding, matching, pet breeding, dog breeding, cat breeding, pet matching, dog matching, cat matching, breeding services, pet breeding services, responsible breeding, dog breeding partner, cat breeding partner"
        url="https://milo.social/match-making"
        structuredData={STRUCTURED_DATA}
      />
      <MatchMakingStyledComponent>
        <div className="match-top-con">
          <div className="match-shade"></div>
          <div className="match-nav-con">
            <NewNavbar />
          </div>
          <div className="match-banner">
            <h1>Find your pet's perfect partner</h1>
          </div>
          <div className="custom-shape-divider-bottom-1690829630">
            <svg data-name="Layer 1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 120" preserveAspectRatio="none">
              <path
                d="M321.39,56.44c58-10.79,114.16-30.13,172-41.86,82.39-16.72,168.19-17.73,250.45-.39C823.78,31,906.67,72,985.66,92.83c70.05,18.48,146.53,26.09,214.34,3V0H0V27.35A600.21,600.21,0,0,0,321.39,56.44Z"
                className="shape-fill"
              ></path>
            </svg>
          </div>
        </div>

        <div className="match-data">
          <div className="match-toolbar">
            {myPets.length > 0 ? (
              <label className="match-as" htmlFor="matching-as">
                Matching as
                <select id="matching-as" value={matchingAs} onChange={(event) => setMatchingAs(event.target.value)}>
                  {myPets.map((pet) => (
                    <option key={pet.uid} value={pet.uid}>
                      {pet.name || "Unnamed pet"}
                      {pet.breed ? ` · ${pet.breed}` : ""}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <span />
            )}
            <button type="button" className="requests-link" onClick={() => navigate("/match-making/requests")}>
              Match requests
            </button>
          </div>

          {renderFeed()}

          {loadingMore ? <p className="loading-more">Loading more pets...</p> : null}
        </div>

        <NewFooter />
      </MatchMakingStyledComponent>
    </>
  );
};

export default MatchMaking;
