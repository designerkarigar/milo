import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import DetailPage, { withProfilePhoto } from "./DetailPage";
import { getVetDetails } from "../../utils/Functions/Vets/getVetDetails";

jest.mock("../../utils/Functions/Vets/getVetDetails", () => ({ getVetDetails: jest.fn() }));
jest.mock("../../utils/Functions/creche/getCrecheDetails", () => jest.fn());
jest.mock("../../utils/Functions/ngo/getNGODetails", () => jest.fn());
jest.mock("../../utils/Functions/services/getServiceDetails", () => jest.fn());
jest.mock("../../utils/Functions/places/getPlaceDetails", () => jest.fn());
jest.mock("react-spinners", () => ({ FadeLoader: () => <div>loading-spinner</div> }));
// The view stands in for VetDetailPage: shows the record and calls onChanged like a verify / save does.
jest.mock("./DetailComponents/VetDetailPage", () => ({ data, onChanged }) => (
  <div>
    <span>vet:{data.name}</span>
    <button type="button" onClick={onChanged}>
      verify
    </button>
  </div>
));
jest.mock("./DetailComponents/CrecheDetailPage", () => () => null);
jest.mock("./DetailComponents/NGODetailPage", () => () => null);
jest.mock("./DetailComponents/ServiceProviderDetailPage", () => () => null);
jest.mock("./DetailComponents/PlaceDetailPage", () => () => null);
jest.mock("../../utils/Functions/Api/apiClient", () => require("./PetServices/testing/mocks").apiClientMock());
jest.mock("../components/Activity/ActivityTable", () => ({ label, filters }) => <output aria-label={label}>{JSON.stringify(filters)}</output>);

const renderAt = (search) =>
  render(
    <MemoryRouter initialEntries={[`/dashboard/DetailPage${search}`]}>
      <DetailPage />
    </MemoryRouter>
  );

describe("DetailPage", () => {
  beforeEach(() => jest.clearAllMocks());

  it("refreshes the record in place after an action — no page reload, no loader", async () => {
    getVetDetails.mockResolvedValueOnce({ uid: "v1", name: "Before" });
    renderAt("?type=vets&uid=v1");
    expect(await screen.findByText("vet:Before")).toBeTruthy();

    let resolveRefresh;
    getVetDetails.mockReturnValueOnce(new Promise((resolve) => (resolveRefresh = resolve)));
    fireEvent.click(screen.getByRole("button", { name: "verify" }));

    // While the refresh is in flight the page stays on screen (the old record), not the full-page loader.
    expect(screen.queryByText("loading-spinner")).toBeNull();
    expect(screen.getByText("vet:Before")).toBeTruthy();

    await act(async () => resolveRefresh({ uid: "v1", name: "After" }));
    expect(await screen.findByText("vet:After")).toBeTruthy();
    expect(getVetDetails).toHaveBeenCalledTimes(2);
    expect(getVetDetails).toHaveBeenLastCalledWith("v1");
  });

  it("shows the listing's activity (service providers are logged as 'services')", async () => {
    getVetDetails.mockResolvedValueOnce({ uid: "v1", name: "Vet" });
    const { unmount } = renderAt("?type=vets&uid=v1");
    expect(JSON.parse((await screen.findByRole("status", { name: "Activity on this listing" })).textContent)).toEqual({ entity: "vets", entityReference: "v1" });
    unmount();
    const getServiceDetails = require("../../utils/Functions/services/getServiceDetails");
    getServiceDetails.mockResolvedValueOnce({ uid: "s1" });
    renderAt("?type=serviceProviders&uid=s1");
    expect(JSON.parse((await screen.findByRole("status", { name: "Activity on this listing" })).textContent)).toEqual({ entity: "services", entityReference: "s1" });
  });

  it("shows the loader on first load and a message for an unknown type", async () => {
    getVetDetails.mockReturnValueOnce(new Promise(() => {}));
    renderAt("?type=vets&uid=v1");
    expect(screen.getByText("loading-spinner")).toBeTruthy();

    renderAt("?type=nope&uid=x");
    expect(await screen.findByText("Invalid type specified")).toBeTruthy();
  });

  it("says when the record is missing or couldn't be loaded, instead of an empty page", async () => {
    getVetDetails.mockResolvedValueOnce(null);
    const { unmount } = renderAt("?type=vets&uid=v1");
    expect((await screen.findByRole("alert")).textContent).toBe("Record not found.");
    unmount();
    getVetDetails.mockRejectedValueOnce(new Error("Forbidden"));
    renderAt("?type=vets&uid=v1");
    expect((await screen.findByRole("alert")).textContent).toBe("Forbidden");
  });

  it.each([
    ["fails", () => getVetDetails.mockRejectedValueOnce(new Error("offline"))],
    ["comes back empty", () => getVetDetails.mockResolvedValueOnce(null)],
  ])("a refresh that %s keeps the record on screen", async (_, refresh) => {
    getVetDetails.mockResolvedValueOnce({ uid: "v1", name: "Before" });
    renderAt("?type=vets&uid=v1");
    await screen.findByText("vet:Before");
    refresh();
    fireEvent.click(screen.getByRole("button", { name: "verify" }));
    await act(() => new Promise((r) => setTimeout(r, 0)));
    expect(screen.getByText("vet:Before")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("withProfilePhoto", () => {
  it("gives every view a profile photo URL, whatever shape the record stores", () => {
    expect(withProfilePhoto({ profilePhoto: { url: "https://cdn/p.jpg", key: "k" } }).profilePhoto).toBe("https://cdn/p.jpg");
    expect(withProfilePhoto({ profilePhoto: "https://cdn/legacy.jpg" }).profilePhoto).toBe("https://cdn/legacy.jpg");
    expect(withProfilePhoto({ photos: [null, { url: "https://cdn/a.jpg" }, { url: "https://cdn/me.jpg", isProfile: true }] }).profilePhoto).toBe("https://cdn/me.jpg");
    expect(withProfilePhoto({ profilePhoto: {}, photos: [{ url: "x" }] })).not.toHaveProperty("profilePhoto");
    expect(withProfilePhoto({ name: "No photo" })).toEqual({ name: "No photo" });
    expect(withProfilePhoto(null)).toBeNull();
  });
});
