import { matchesFreeTextSearch, mergeSearchResults } from "./lostFoundSearch";
import { mapAiDetectionToLostFoundForm, pickAiConfidenceSummary } from "./mapPetDetectionToLostFound";

describe("L&F search", () => {
  it("merges page rows and search hits, page rows first, deduped", () => {
    const merged = mergeSearchResults([{ uid: "a" }, { uid: "b" }, {}], [{ uid: "b", _fromSearch: true }, { uid: "c" }, {}]);
    expect(merged.map((r) => r.uid)).toEqual(["a", "b", undefined, "c", undefined]);
    expect(mergeSearchResults()).toEqual([]);
  });

  it("free text over pet and location fields; search hits always match", () => {
    const r = { name: "Bruno", breed: "Labrador", location: { city: "Pune" } };
    expect(matchesFreeTextSearch(r, " lab ")).toBe(true);
    expect(matchesFreeTextSearch(r, "PUNE")).toBe(true);
    expect(matchesFreeTextSearch(r, "goa")).toBe(false);
    expect(matchesFreeTextSearch(r, "")).toBe(true);
    expect(matchesFreeTextSearch({ _fromSearch: true }, "x")).toBe(true);
    expect(matchesFreeTextSearch(null, "x")).toBe(false);
  });
});

describe("AI detection → L&F form", () => {
  it("maps camelCase and builds an AI description", () => {
    const form = mapAiDetectionToLostFoundForm({ petType: "Domestic Cat", breed: " Persian ", mostSimilarTraits: ["White", "", "Fluffy"], recommendedFood: "Fish", ageCategory: "Adult", description: "Calm" });
    expect(form).toMatchObject({
      petType: "CAT", breed: "Persian", color: "White, Fluffy", ageCategory: "Adult", recommendedFood: "Fish", traitsDisplay: "White, Fluffy",
      description: "Calm\n\nDiet suggestion (AI): Fish\n\nEstimated age (AI): Adult\n\nVisible traits (AI): White, Fluffy",
    });
    expect([...form.aiFields].sort()).toEqual(["breed", "color", "description", "petType"]);
  });

  it("maps snake_case; unknown types default to DOG; OTHER kept", () => {
    expect(mapAiDetectionToLostFoundForm({ pet_type: "bird", most_similar_traits: "Green", age_category: "Young" })).toMatchObject({ petType: "DOG", color: "Green", ageCategory: "Young" });
    expect(mapAiDetectionToLostFoundForm({ animalType: "other" }).petType).toBe("OTHER");
    expect(mapAiDetectionToLostFoundForm({ animal_type: "puppy dog" }).petType).toBe("DOG");
    const empty = mapAiDetectionToLostFoundForm({});
    expect(empty).toMatchObject({ petType: "DOG", breed: "", description: "" });
    expect(empty.aiFields.size).toBe(0);
  });

  it("no record → defaults", () => {
    expect(mapAiDetectionToLostFoundForm(null)).toMatchObject({ petType: "DOG", raw: null });
  });

  it("confidence summary", () => {
    expect(pickAiConfidenceSummary({ confidence: 0.876 })).toBe("88%");
    expect(pickAiConfidenceSummary({ score: 92 })).toBe("92%");
    expect(pickAiConfidenceSummary({ detection_confidence: "high" })).toBe("high");
    expect(pickAiConfidenceSummary({ confidence: "" })).toBe("");
    expect(pickAiConfidenceSummary(null)).toBe("");
  });
});
