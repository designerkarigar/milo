import { HOME_SECTIONS, MAX_CARDS_PER_SECTION, buildHomeSections, cardOf, fetchHome } from "./homeApi";
import { apiClient } from "../Api/apiClient";
import { errorResponse, okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());

beforeEach(() => jest.clearAllMocks());

const section = (key) => HOME_SECTIONS.find((s) => s.key === key);

describe("cards", () => {
  it("lost & found titles, includes only LOST/FOUND", () => {
    const lf = section("lostAndFound");
    expect(cardOf(lf, { uid: "r 1", status: "lost", name: "Bruno", location: { city: "Pune" }, photos: [{ url: "id", isIdProof: true }, { url: "p.jpg" }] })).toEqual({
      key: "r 1", title: "Lost: Bruno", subtitle: "Pune", image: "p.jpg", href: "/lost-found/r%201", verified: false,
    });
    expect(lf.name({ status: "FOUND", breed: "golden RETRIEVER" })).toBe("Found: Golden Retriever");
    expect(lf.name({ status: "FOUND", petType: "dog" })).toBe("Found: Dog");
    expect(lf.name({ status: "FOUND" })).toBe("Found: Pet");
    expect(lf.include({ status: "reunited" })).toBe(false);
  });

  it("every section has a name fallback and a link", () => {
    HOME_SECTIONS.forEach((s) => {
      const card = cardOf(s, { uid: "x" });
      expect(card.title).toBeTruthy();
      expect(card.href).toMatch(/^\//);
    });
    expect(section("pets").sub({ breed: "pug", location: { city: "Goa" } })).toBe("Pug · Goa");
    expect(section("events").sub({ date: "1 Jan", place: "Park" })).toBe("1 Jan · Park");
    expect(cardOf(section("vets"), { uid: "v", files: [{}, { url: "f.jpg" }], verified: true })).toMatchObject({ image: "f.jpg", verified: true });
  });
});

describe("buildHomeSections", () => {
  it("drops empty, removed, unapproved and uid-less rows; caps cards; keeps config order", () => {
    const pets = Array.from({ length: 10 }, (_, i) => ({ uid: `p${i}` }));
    const sections = buildHomeSections({
      events: [{ uid: "e1" }],
      pets,
      vets: [{ uid: "v1", removed: true }, { name: "no uid" }],
      staticZeal: [{ uid: "z1", verified: false }, { uid: "z2", verified: true, title: "Hi" }],
      market: "not a list",
    });
    expect(sections.map((s) => s.key)).toEqual(["pets", "staticZeal", "events"]);
    expect(sections[0].cards).toHaveLength(MAX_CARDS_PER_SECTION);
    expect(sections[1].cards).toEqual([expect.objectContaining({ key: "z2", title: "Hi", subtitle: "" })]);
    expect(buildHomeSections(null)).toEqual([]);
  });
});

describe("fetchHome", () => {
  it("GET for the stored location, POST with coordinates", async () => {
    apiClient.get.mockResolvedValue(okResponse({ pets: [{ uid: "p1" }] }));
    await expect(fetchHome()).resolves.toHaveLength(1);
    apiClient.post.mockResolvedValue(okResponse(null));
    await expect(fetchHome({ lat: 18.5, long: 73.8 })).resolves.toEqual([]);
    expect(apiClient.post).toHaveBeenCalledWith("/home", { lat: 18.5, long: 73.8 });
    await fetchHome({ lat: 18.5 });
    expect(apiClient.get).toHaveBeenCalledTimes(2);
  });

  it("errors throw", async () => {
    apiClient.get.mockResolvedValueOnce(errorResponse("Login required"));
    await expect(fetchHome()).rejects.toThrow("Login required");
    apiClient.get.mockResolvedValueOnce({ data: null });
    await expect(fetchHome()).rejects.toThrow("We couldn't load your recommendations.");
  });
});
