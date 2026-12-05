import React from "react";
import { act, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import axios from "axios";
import { Terms } from "../Terms/Terms";
import { PrivacyPolicy } from "../PrivacyPolicy/PrivacyPolicy";
import { PageNotFound } from "./PageNotFound";
import NoInternetPage from "./NoInternetPage";
import { HomePage } from "../Home/Home";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";
import { anchorTarget, elementsBySelector } from "../../testSupport/dom";

jest.mock("axios", () => ({ get: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("../../components/Banner/index", () => () => <section aria-label="Banner" />);
jest.mock("../../components/ForYou/ForYou", () => () => <section aria-label="For you" />);
jest.mock("../../components/Features/index", () => () => <section aria-label="Features" />);
jest.mock("../../components/Testimonial", () => () => <section aria-label="Testimonials" />);
jest.mock("../../components/BlogSection/index", () => () => <section aria-label="Blog" />);

describe.each([
  ["Terms", <Terms />, "Terms and Conditions", 10],
  ["Privacy policy", <PrivacyPolicy />, "Privacy Policy", 0],
])("%s", (_, page, heading, contentsLinks) => {
  it("renders its sections, and every in-page link points at one", () => {
    renderRoute(page, { url: "/legal" });
    expect(screen.getByRole("heading", { level: 1, name: heading })).toBeInTheDocument();
    expect(document.title).toMatch(heading.split(" ")[0]);
    expect(screen.getAllByRole("heading", { level: 2 }).length).toBeGreaterThan(5);
    const anchors = screen
      .getAllByRole("link")
      .map((a) => a.getAttribute("href"))
      .filter((href) => href.startsWith("#"));
    expect(anchors.length).toBeGreaterThanOrEqual(contentsLinks);
    anchors.forEach((href) => expect(anchorTarget(href)).not.toBeNull());
  });
});

it("page not found links home", () => {
  renderRoute(<PageNotFound />, { url: "/nope" });
  expect(screen.getByRole("heading", { name: "Page not found" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Go to the home page" })).toHaveAttribute("href", "/home");
});

it("the home page sets its SEO data and shows each section", () => {
  renderRoute(<HomePage />, { url: "/home" });
  expect(document.title).toMatch(/^Milo - Pet Care Platform/);
  ["Banner", "For you", "Features", "Testimonials", "Blog"].forEach((name) => expect(screen.getByRole("region", { name })).toBeInTheDocument());
  const ld = elementsBySelector('script[type="application/ld+json"]').map((s) => JSON.parse(s.textContent));
  expect(ld).toContainEqual(expect.objectContaining({ "@type": "Organization", name: "Milo Social" }));
});

describe("offline page", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());
  const tick = () => act(async () => jest.advanceTimersByTime(3000));

  it("checks the connection every 3 seconds and goes home once it's back", async () => {
    const errors = jest.spyOn(console, "error").mockImplementation(() => {});
    axios.get.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ status: 503 }).mockResolvedValue({ status: 200 });
    renderRoute(<NoInternetPage />, { url: "/no-internet" });
    expect(axios.get).not.toHaveBeenCalled();
    await tick();
    expect(errors).toHaveBeenCalledWith("Error checking internet connection:", expect.any(Error));
    await tick();
    expect(screen.queryByTestId("location")).toBeNull();
    await tick();
    expect(currentLocation()).toBe("/home");
    expect(axios.get).toHaveBeenCalledTimes(3);
    expect(axios.get).toHaveBeenCalledWith("https://dns.google.com/resolve?name=www.google.com");
    await tick();
    expect(axios.get).toHaveBeenCalledTimes(3); // polling stopped
    errors.mockRestore();
  });

  it("stops polling when the page is left", async () => {
    const { unmount } = renderRoute(<NoInternetPage />, { url: "/no-internet" });
    unmount();
    await tick();
    expect(axios.get).not.toHaveBeenCalled();
  });
});
