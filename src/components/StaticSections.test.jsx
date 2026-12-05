// Smoke tests for the static marketing sections and the footer: they render, link to real routes, and any link that
// opens a new tab can't reach back into Milo (rel=noopener/noreferrer).
import React from "react";
import { screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Banner } from "./Banner/Banner";
import { Features } from "./Features/Features";
import { Testimonial } from "./Testimonial/Testimonial";
import { HeartBalloons } from "./HeartBalloons/HeartBalloons";
import Footer from "./Footer";
import { renderRoute } from "../testSupport/renderRoute";
import { elementsBySelector } from "../testSupport/dom";

jest.mock("../utils/Functions/Others/resolveS3Url", () => ({ resolveS3Url: (u) => `https://cdn.example/${u}` }));

const KNOWN_ROUTES = /^\/(home|vets|daycare|marketplace|blogs|events|lost-found|terms|terms-and-conditions|privacy-policy|privacy_policy|match-making|places|ngos|activists|adopt|pet-services|community|delete-account|list-your-business|search)?(\?.*)?$/;
const linksAreSafe = () => {
  screen.queryAllByRole("link").forEach((a) => {
    const href = a.getAttribute("href");
    if (href.startsWith("/")) expect(href).toMatch(KNOWN_ROUTES);
    if (a.getAttribute("target") === "_blank") expect(a.getAttribute("rel")).toMatch(/noopener|noreferrer/);
  });
};

it("banner: headline, call to action and the CDN video with a bundled fallback", () => {
  renderRoute(<Banner />, { url: "/home" });
  expect(screen.getByRole("heading", { level: 1, name: "Connect With Pet Care for Every Companion" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Explore All Pet Care" })).toHaveAttribute("href", "/vets");
  const sources = elementsBySelector("video source").map((s) => s.getAttribute("src"));
  expect(sources[0]).toBe("https://cdn.example/allpets.mp4");
  expect(sources).toHaveLength(2);
  linksAreSafe();
});

it("features: three services, each linking to its directory", () => {
  renderRoute(<Features />, { url: "/home" });
  expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Vet Care", "Daycare & Boarding", "Grooming & Spa"]);
  expect(screen.getByRole("link", { name: "veterinarians near me" })).toHaveAttribute("href", "/vets");
  expect(screen.getByRole("link", { name: "pet daycare and boarding near me" })).toHaveAttribute("href", "/daycare");
  screen.getAllByRole("img").forEach((img) => expect(img).toHaveAttribute("alt"));
  linksAreSafe();
});

it("testimonial: what Milo offers", () => {
  renderRoute(<Testimonial />, { url: "/home" });
  ["VETS", "DAYCARE", "COMMUNITY"].forEach((title) => expect(screen.getByRole("heading", { name: title })).toBeInTheDocument());
  expect(screen.getByText("Find and book a vet or a daycare near you.")).toBeInTheDocument();
});

it("heart balloons: eight floating hearts", () => {
  renderRoute(<HeartBalloons />, { url: "/home" });
  expect(screen.getAllByText("♥")).toHaveLength(8);
});

it("footer: every link points at a real page or opens safely in a new tab", () => {
  renderRoute(<Footer />, { url: "/home" });
  expect(screen.getAllByRole("link").length).toBeGreaterThan(5);
  linksAreSafe();
});
