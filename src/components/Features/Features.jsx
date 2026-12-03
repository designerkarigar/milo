import React from "react";
import { Link } from "react-router-dom";
import { StyledFeatures } from "./styledComponent";
// WebP renders of the original photo-in-SVG files (4.2 MB → 128 KB); regenerate with scripts/assets/svg-to-webp.mjs.
import F_1 from "../../images/svgfiles/pet-boarding-image.webp";
import F_2 from "../../images/svgfiles/pet-breeding-image.webp";
import F_3 from "../../images/svgfiles/pet-grooming-image.webp";
import bg_image from "../../images/svgfiles/feature-bg.svg";

export const Features = () => {
  return (
    <StyledFeatures>
      <div className="feature-main-con">
        <img className="feature-bg-image" src={bg_image} alt="Pet care services background" />
        <div className="feature">
          <div className="feature-image">
            <img src={F_1} alt="Veterinary care services for all pets - dogs, cats, birds, reptiles, horses, and farm animals" />
          </div>
          <div className="feature-text">
            <h2>Vet Care</h2>
            <p>
              Find trusted <Link to="/vets">veterinarians near me</Link> for dogs, cats, birds, reptiles, horses, and more. Search for experienced <Link to="/vets">pet vets</Link>, <Link to="/vets">animal hospitals</Link>, and <Link to="/vets">veterinary clinics</Link> in your area. Get expert pet care services, routine checkups, emergency vet services, and specialized treatment for all types of pets.
            </p>
          </div>
        </div>

        <div className="feature">
          <div className="feature-text">
            <h2>Daycare & Boarding</h2>
            <p>
              Find <Link to="/daycare">pet daycare and boarding near me</Link>. Safe, loving spaces for every pet — from puppies to parrots, and all companions. Discover reliable <Link to="/daycare">pet boarding facilities</Link>, <Link to="/daycare">daycare centers</Link>, <Link to="/daycare">boarding services</Link>, and pet sitting options in your neighborhood. Book overnight pet boarding, daily daycare, and extended pet care services for all pets.
            </p>
          </div>
          <div className="feature-image">
            <img src={F_2} alt="Pet daycare and boarding services for all pets - dogs, cats, birds, and small animals" />
          </div>
        </div>

        <div className="feature">
          <div className="feature-image">
            <img src={F_3} alt="Professional pet grooming and spa services for all pets - coats, feathers, and scales" />
          </div>
          <div className="feature-text">
            <h2>Grooming & Spa</h2>
            <p>
              Find <Link to="/marketplace">pet grooming services near me</Link>. Professional grooming for coats, feathers, and scales. Search for <Link to="/marketplace">grooming salons</Link>, <Link to="/marketplace">pet groomers</Link>, <Link to="/marketplace">pet spas</Link>, and mobile grooming services nearby. Book pet haircuts, nail trimming, bathing, and full grooming packages for all your pets - from dogs and cats to birds and small animals.
            </p>
          </div>
        </div>
      </div>
    </StyledFeatures>
  );
};
