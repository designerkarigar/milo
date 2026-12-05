import React, { useState } from "react";
import { Link } from "react-router-dom";
import { StyledDayCare } from "./StyledComponent";
import NewNavbar from "../../components/Navbar";
import NewFooter from "../../components/Footer";
import DayCareCard from "../../components/DayCareCard";
import CrecheDetailModal from "../../components/CrecheDetailModal";
import { LoginModal } from "../../components/LoginModal";
import { getCreches } from "../../utils/Functions/creche/getCreches";
import { FadeLoader } from "react-spinners";
import { SEO } from "../../components/SEO";
import { SearchBox } from "../../components/SearchBox";
import { useNearbyDirectory } from "../../utils/hooks/useNearbyDirectory";

export const DayCare = () => {
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Service",
    "serviceType": "Pet Daycare Services",
    "provider": {
      "@type": "Organization",
      "name": "Milo Social"
    },
    "description": "Find premium pet daycare creches for your dogs and cats. Safe, comfortable pet boarding with personalized care and dedicated staff.",
    "areaServed": "India"
  };
  const { items: creches, loading, page: currentPage, hasMore, search: handleSearch, nextPage: handleNextPage, prevPage: handlePrevPage } =
    useNearbyDirectory(getCreches, { errorMessage: "We couldn't load daycares. Please try again later." });
  const [selectedCreche, setSelectedCreche] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);

  const handleCardClick = (creche) => {
    setSelectedCreche(creche);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setSelectedCreche(null);
  };

  return (
    <>
      <SEO
        title="Pet Daycare Creches for Dogs & Cats | Find Premium Pet Boarding | Milo"
        description="Discover the perfect pet daycare creches for your furry friends. Find safe, comfortable pet boarding facilities with personalized care, spacious accommodations, and dedicated staff for dogs and cats."
        keywords="creches, pet creches, pet daycare, dog daycare, cat daycare, pet boarding, pet creche, pet creches near me, dog creche, cat creche, pet daycare services, pet boarding services"
        url="https://milo.social/daycare"
        structuredData={structuredData}
      />
      <StyledDayCare>
        <div className="nav-bar">
          <NewNavbar />
        </div>
        <div className="daycare-banner-con">
          <div className="shade"></div>
          <div className="daycare-banner-content">
            <h2>
              Discover the perfect daycare
              <br />
              for your furry friends
            </h2>
          </div>
          <div className="custom-shape-divider-bottom-1690829630">
            <svg
              data-name="Layer 1"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 1200 120"
              preserveAspectRatio="none"
            >
              <path
                d="M321.39,56.44c58-10.79,114.16-30.13,172-41.86,82.39-16.72,168.19-17.73,250.45-.39C823.78,31,906.67,72,985.66,92.83c70.05,18.48,146.53,26.09,214.34,3V0H0V27.35A600.21,600.21,0,0,0,321.39,56.44Z"
                className="shape-fill"
              ></path>
            </svg>
          </div>
        </div>

        <div className="daycare-content">
          <div className="daycare-heading">
            <h1>Pet Daycare Creches for Dogs & Cats</h1>
            <h3>"Nurturing your furry loved one, the daycare way!"</h3>
            <p style={{marginTop: '20px', fontSize: '1.1rem', maxWidth: '1200px', margin: '20px auto', textAlign: 'left', color: '#666', width: '90%', padding: '0 20px', lineHeight: '1.6'}}>
              Discover premium pet creches offering safe and comfortable boarding for your dogs and cats. 
              Our verified pet daycare facilities provide personalized care, spacious accommodations, and dedicated staff. 
              Whether you need short-term pet boarding or long-term daycare services, find the perfect creche for your beloved pets. 
              Explore our <Link to="/vets" style={{color: '#0066BA', textDecoration: 'underline'}}>veterinary services</Link> and 
              <Link to="/match-making" style={{color: '#0066BA', textDecoration: 'underline', marginLeft: '5px'}}>pet breeding services</Link> for complete pet care solutions.
            </p>
          </div>

          <SearchBox 
            onSearch={handleSearch}
            placeholder="Search creches by name, city (e.g., Noida, Mumbai), or services..."
          />

          {loading ? (
            <div className="loading-container">
              <FadeLoader color="#0066BA" />
            </div>
          ) : creches.length > 0 ? (
            <>
              <div className="creches-grid">
                {creches.map((creche, index) => (
                  <DayCareCard
                    key={creche.uid || index}
                    creche={creche}
                    onClick={() => handleCardClick(creche)}
                    onLoginRequired={() => setIsLoginModalOpen(true)}
                  />
                ))}
              </div>

              <div className="pagination-controls">
                <button
                  className="pagination-btn"
                  onClick={handlePrevPage}
                  disabled={currentPage === 0 || loading}
                >
                  Previous
                </button>
                <span className="page-indicator">
                  Page {currentPage + 1}
                </span>
                <button
                  className="pagination-btn"
                  onClick={handleNextPage}
                  disabled={!hasMore || loading}
                >
                  Next
                </button>
              </div>
            </>
          ) : (
            <div className="no-results">
              <p>No daycares found.</p>
            </div>
          )}
        </div>
      </StyledDayCare>

      <CrecheDetailModal
        creche={selectedCreche}
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        onLoginRequired={() => {
          setIsModalOpen(false);
          setIsLoginModalOpen(true);
        }}
      />

      <LoginModal
        isOpen={isLoginModalOpen}
        onClose={() => setIsLoginModalOpen(false)}
      />

      <NewFooter />
    </>
  );
};
