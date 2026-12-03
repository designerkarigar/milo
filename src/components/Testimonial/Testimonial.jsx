import React from "react";
import LocalHospitalOutlinedIcon from "@mui/icons-material/LocalHospitalOutlined";
import HomeOutlinedIcon from "@mui/icons-material/HomeOutlined";
import VolunteerActivismOutlinedIcon from "@mui/icons-material/VolunteerActivismOutlined";
import { StyledTestimonial } from "./styledTestimonial";
import test_bg_image from "../../images/test-bg-image.png";

// Factual descriptions of what Milo offers — no third-party assets or unverifiable claims.
const HIGHLIGHTS = [
  { Icon: LocalHospitalOutlinedIcon, title: "VETS", text: "Verified veterinarians" },
  { Icon: HomeOutlinedIcon, title: "DAYCARE", text: "Trusted pet creches" },
  { Icon: VolunteerActivismOutlinedIcon, title: "COMMUNITY", text: "Lost & Found network" },
];

const WHAT_YOU_CAN_DO = [
  "Find and book a vet or a daycare near you.",
  "Report a lost or found pet and get sightings from the community.",
  "Create your pet's profile and discover matches and adoptions.",
];

export const Testimonial = () => {
  return (
    <StyledTestimonial>
      <div className="test-main-con">
        <div className="test-heading">
          <h2>
            <span className="yellow">PET CARE</span> FOR EVERY
            <br />
            COMPANION, ALL IN ONE PLACE
          </h2>
        </div>

        <div className="test-logo-con">
          {HIGHLIGHTS.map(({ Icon, title, text }) => (
            <div className="test-logo" key={title}>
              <Icon className="test-icon" aria-hidden />
              <h3 className="logo-heading-numeric">{title}</h3>
              <h3 className="logo-heading">{text}</h3>
            </div>
          ))}
        </div>

        <div className="test-text-con">
          <p className="test-text">
            Milo connects pet parents with verified vets, pet daycare creches and pet NGOs, and brings
            the community together to help lost pets get home. Whether your companion is furry,
            feathered or scaled, everything you need for their care is in one place.
          </p>
        </div>

        <div className="test-quotes-con">
          {WHAT_YOU_CAN_DO.map((line) => (
            <div className="test-quote" key={line}>
              <p className="test-quote-text">{line}</p>
            </div>
          ))}
        </div>

        <img className="test-bg-img" src={test_bg_image} alt="" />

        <div className="test-shade"></div>
      </div>
    </StyledTestimonial>
  );
};
