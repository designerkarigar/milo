import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { RouteMeta } from "./RouteMeta/RouteMeta";
import { PET_BREED_LIST_ID, PET_TYPE_LIST_ID, PetLookupDatalists } from "./PetLookupDatalists/PetLookupDatalists";
import { SEO } from "./SEO";
import { SafeImage } from "./SafeImage/SafeImage";
import { QuillViewer } from "./QuillViewer/QuillViewer";
import { fetchPetBreeds, fetchPetTypes } from "../utils/Functions/Pets/petLookupApi";
import { DEFAULT_DESCRIPTION } from "../utils/Constants/pageMeta";
import { renderRoute } from "../testSupport/renderRoute";
import { elementBySelector, elementsBySelector } from "../testSupport/dom";

jest.mock("../utils/Functions/Pets/petLookupApi", () => ({ fetchPetTypes: jest.fn(), fetchPetBreeds: jest.fn() }));

const description = () => elementBySelector('meta[name="description"]')?.getAttribute("content");

describe("RouteMeta", () => {
  beforeEach(() => {
    document.title = "Old page";
    elementsBySelector('meta[name="description"]').forEach((m) => m.remove());
  });

  it("sets the title and description for the route, creating the meta tag if needed", () => {
    renderRoute(<RouteMeta />, { url: "/vets", path: "*" });
    expect(document.title).toBe("Find a Vet | Milo");
    expect(description()).toBe("Find trusted veterinarians and animal hospitals near you and book a visit.");
  });

  it("routes without a description get the default; unknown routes are 'Page not found'", () => {
    renderRoute(<RouteMeta />, { url: "/blogview?id=1", path: "*" });
    expect(document.title).toBe("Blog | Milo");
    expect(description()).toBe(DEFAULT_DESCRIPTION);
    renderRoute(<RouteMeta />, { url: "/no-such-page", path: "*" });
    expect(document.title).toBe("Page not found | Milo");
  });

  it("leaves the home page's title to its own SEO", () => {
    renderRoute(<RouteMeta />, { url: "/home", path: "*" });
    expect(document.title).toBe("Old page");
  });
});

describe("SEO", () => {
  it("sets title, meta, Open Graph, canonical and structured data — and updates them in place", () => {
    const { rerender } = render(<SEO title="Vets | Milo" description="Find vets" keywords="vet" image="https://img/og.png" url="https://milo.social/vets" type="website" structuredData={{ "@type": "Thing" }} />);
    expect(document.title).toBe("Vets | Milo");
    expect(description()).toBe("Find vets");
    expect(elementBySelector('meta[property="og:image"]')).toHaveAttribute("content", "https://img/og.png");
    expect(elementBySelector('link[rel="canonical"]')).toHaveAttribute("href", "https://milo.social/vets");
    expect(JSON.parse(elementBySelector('script[type="application/ld+json"]').textContent)).toEqual({ "@type": "Thing" });
    rerender(<SEO title="Day care | Milo" description="Find day cares" url="https://milo.social/daycare" structuredData={{ "@type": "Other" }} />);
    expect(document.title).toBe("Day care | Milo");
    expect(elementsBySelector('meta[name="description"]')).toHaveLength(1);
    expect(elementsBySelector('link[rel="canonical"]')).toHaveLength(1);
    expect(JSON.parse(elementBySelector('script[type="application/ld+json"]').textContent)).toEqual({ "@type": "Other" });
  });

  it("works with defaults, and drops the previous page's structured data", () => {
    const { rerender } = render(<SEO structuredData={{ "@type": "Organization" }} />);
    expect(elementsBySelector('script[type="application/ld+json"]')).toHaveLength(1);
    rerender(<SEO title="Vets | Milo" />);
    expect(document.title).toBe("Vets | Milo");
    expect(elementsBySelector('script[type="application/ld+json"]')).toHaveLength(0);
    rerender(<SEO />);
    expect(document.title).toMatch(/^Milo - /);
  });
});

describe("PetLookupDatalists", () => {
  const options = (id) => elementsBySelector(`#${id} option`).map((o) => o.getAttribute("value"));

  it("offers pet types and the breeds of the chosen type", async () => {
    fetchPetTypes.mockResolvedValue(["Dog", "Cat"]);
    fetchPetBreeds.mockImplementation((type) => Promise.resolve(type === "Dog" ? ["Labrador", "Beagle"] : []));
    const { rerender } = render(<PetLookupDatalists petType="Dog" />);
    await waitFor(() => expect(options(PET_TYPE_LIST_ID)).toEqual(["Dog", "Cat"]));
    await waitFor(() => expect(options(PET_BREED_LIST_ID)).toEqual(["Labrador", "Beagle"]));
    rerender(<PetLookupDatalists petType="Cat" />);
    await waitFor(() => expect(options(PET_BREED_LIST_ID)).toEqual([]));
    expect(fetchPetBreeds).toHaveBeenLastCalledWith("Cat");
  });

  it("answers that arrive after unmount are ignored", async () => {
    let types;
    let breeds;
    fetchPetTypes.mockReturnValue(new Promise((r) => (types = r)));
    fetchPetBreeds.mockReturnValue(new Promise((r) => (breeds = r)));
    const errors = jest.spyOn(console, "error").mockImplementation(() => {});
    const { unmount } = render(<PetLookupDatalists petType="Dog" />);
    unmount();
    await act(async () => {
      types(["Dog"]);
      breeds(["Labrador"]);
    });
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });
});

describe("SafeImage", () => {
  it("shows the image, and a placeholder when it fails or has no source", () => {
    const { rerender } = render(<SafeImage src="a.jpg" alt="Rex" className="photo" loading="lazy" />);
    const img = screen.getByRole("img", { name: "Rex" });
    expect(img).toHaveAttribute("loading", "lazy");
    fireEvent.error(img);
    expect(screen.queryByRole("img")).toBeNull();
    expect(elementBySelector(".photo")).toHaveAttribute("aria-hidden", "true");
    rerender(<SafeImage src="b.jpg" alt="Rex" className="photo" />); // a new source gets a fresh try
    expect(screen.getByRole("img", { name: "Rex" })).toHaveAttribute("src", "b.jpg");
    rerender(<SafeImage src="" className="photo" />);
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("hideOnError renders nothing instead", () => {
    render(<SafeImage src="a.jpg" hideOnError />);
    fireEvent.error(screen.getByRole("img"));
    expect(elementBySelector("div[aria-hidden]")).toBeNull();
  });
});

describe("QuillViewer", () => {
  it("renders blog HTML read-only with Quill's markup and updates when it changes", () => {
    const { rerender } = render(<QuillViewer id="editor" className="editor" html="<h2>Feeding</h2><p>Twice a day</p>" />);
    expect(screen.getByRole("heading", { name: "Feeding" })).toBeInTheDocument();
    expect(screen.getByText("Twice a day")).toBeInTheDocument();
    expect(elementBySelector("#editor .ql-editor")).toHaveAttribute("contenteditable", "false");
    rerender(<QuillViewer id="editor" className="editor" html="<p>Updated</p>" />);
    expect(screen.getByText("Updated")).toBeInTheDocument();
    expect(screen.queryByText("Twice a day")).toBeNull();
    rerender(<QuillViewer id="editor" className="editor" html={undefined} />);
    expect(screen.queryByText("Updated")).toBeNull();
  });
});
