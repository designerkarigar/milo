import React from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Marketplace, matchesShop } from "./Marketplace";
import { useAuth } from "../../contexts/AuthContext";
import { fetchShop, fetchShops, searchProducts, searchShopsByItems } from "../../utils/Functions/Market/marketApi";
import { getCurrentCoordinates } from "../../utils/Functions/Others/getCurrentCoordinates";
import { toast } from "react-toastify";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("react-toastify", () => ({ toast: { error: jest.fn(), success: jest.fn(), info: jest.fn() } }));
jest.mock("../../components/EntityReviews", () => ({ serviceType, serviceUID }) => <p>{`Reviews for ${serviceType}/${serviceUID}`}</p>);
jest.mock("../../components/SafeImage/SafeImage", () => ({ SafeImage: ({ src, className }) => (src ? <img className={className} src={src} alt="" /> : null) }));
jest.mock("../../utils/Functions/Others/resolveS3Url", () => ({ resolveS3Url: (u) => `signed:${u}` }));
jest.mock("../../utils/Functions/Others/getCurrentCoordinates", () => ({ getCurrentCoordinates: jest.fn() }));
jest.mock("../../utils/Functions/Api/apiClient", () => require("../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../../utils/Functions/Market/marketApi", () => ({
  ...jest.requireActual("../../utils/Functions/Market/marketApi"),
  fetchShop: jest.fn(),
  fetchShops: jest.fn(),
  searchProducts: jest.fn(),
  searchShopsByItems: jest.fn(),
}));

const shops = [
  { uid: "s1", name: "Zoo Mart", location: { city: "Pune" }, catalogCount: 12, productCategories: ["Food", "Toys", "Beds", "Leashes"], brands: ["Royal Canin"] },
  { uid: "s2", name: "Bark Bazaar", location: { city: "Mumbai" }, verified: true, profilePhoto: "bark.jpg" },
  { uid: "s3", name: "Alpha Pets", photos: [{ url: "id.jpg", isIdProof: true }, { url: "front.jpg" }], products: ["Harness"] },
];
const open = () => renderRoute(<Marketplace />, { url: "/marketplace" });
const cardNames = () => screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
const showProductsTab = () => fireEvent.click(screen.getByRole("tab", { name: "Find a product" }));

beforeEach(() => {
  useAuth.mockReturnValue({ currentUser: { uid: "u1" } });
  fetchShops.mockResolvedValue(shops);
  getCurrentCoordinates.mockResolvedValue({ lat: 18.5, long: 73.8 });
});

it("matchesShop looks at name, city, categories, brands and products", () => {
  expect(matchesShop(shops[0], "")).toBe(true);
  expect(matchesShop(shops[0], " pune ")).toBe(true);
  expect(matchesShop(shops[0], "royal")).toBe(true);
  expect(matchesShop(shops[2], "HARNESS")).toBe(true);
  expect(matchesShop(shops[1], "royal")).toBe(false);
  expect(matchesShop({ productCategories: "not a list" }, "x")).toBe(false);
});

it("guests are sent to sign in", () => {
  useAuth.mockReturnValue({ currentUser: null });
  open();
  expect(currentLocation()).toMatch(/^\/home\?signin=1/);
  expect(fetchShops).not.toHaveBeenCalled();
});

describe("shops tab", () => {
  it("lists verified shops first, then by name, with details", async () => {
    open();
    expect(await screen.findByRole("heading", { name: "Bark Bazaar" })).toBeInTheDocument();
    expect(cardNames()).toEqual(["Bark Bazaar", "Alpha Pets", "Zoo Mart"]);
    expect(screen.getByText("Pune · 12 products")).toBeInTheDocument();
    expect(screen.getByText("Food · Toys · Beds")).toBeInTheDocument();
    expect(screen.getByText("✓ Verified")).toBeInTheDocument();
    const photos = screen.getAllByRole("img");
    expect(photos.map((p) => p.getAttribute("src"))).toEqual(["signed:bark.jpg", "signed:front.jpg"]); // never the ID proof
  });

  it("filters as you type", async () => {
    open();
    await screen.findByRole("heading", { name: "Zoo Mart" });
    fireEvent.change(screen.getByLabelText("Filter shops"), { target: { value: "mumbai" } });
    expect(cardNames()).toEqual(["Bark Bazaar"]);
    fireEvent.change(screen.getByLabelText("Filter shops"), { target: { value: "nothing like it" } });
    expect(screen.getByText("No shops found.")).toBeInTheDocument();
  });

  it("load failure", async () => {
    fetchShops.mockRejectedValue(new Error("down"));
    open();
    expect(await screen.findByText("No shops found.")).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith("We couldn't load shops.");
  });
});

describe("shop details", () => {
  const fullShop = {
    uid: "s1", name: "Zoo Mart", verified: true, mobile: "98765", location: { address: "12 MG Road", city: "Pune", state: "MH" }, daysOfOperation: ["Mon", "Tue"],
    acceptedPayment: ["UPI", "Cash"], storeType: ["ONLINE", "OFFLINE"], profilePhoto: { url: "zoo.jpg" },
    catalog: [
      { uid: "i1", name: "Puppy Chow", brand: "Purina", category: "FOOD", price: 1299, photos: [{ url: "chow.jpg" }] },
      { uid: "i2", name: "Rope toy", category: "TOYS", price: 0, currency: "USD", inStock: false },
      { uid: "i3", name: "Mystery", price: null },
    ],
  };

  it("opens a shop with contact details, catalog and reviews; Escape closes it", async () => {
    fetchShop.mockResolvedValue(fullShop);
    open();
    fireEvent.click(await screen.findByRole("heading", { name: "Zoo Mart" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Zoo Mart" }));
    expect(fetchShop).toHaveBeenCalledWith("s1");
    expect(dialog.getByText("Pet shop · ✓ Verified")).toBeInTheDocument();
    expect(dialog.getByText("12 MG Road, Pune, MH")).toBeInTheDocument();
    expect(dialog.getByText("Phone: 98765")).toBeInTheDocument();
    expect(dialog.getByText("Open: Mon, Tue")).toBeInTheDocument();
    expect(dialog.getByText("Payments: UPI, Cash")).toBeInTheDocument();
    expect(dialog.getByText("Also sells online")).toBeInTheDocument();
    expect(dialog.getByRole("heading", { name: "Products (3)" })).toBeInTheDocument();
    expect(dialog.getByText("Purina · Food")).toBeInTheDocument();
    expect(dialog.getByText("₹1,299")).toBeInTheDocument();
    expect(dialog.getByText("USD 0")).toBeInTheDocument();
    expect(dialog.getByText("Out of stock")).toBeInTheDocument();
    expect(dialog.getByText("Reviews for market/s1")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Enter" });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a shop without a catalog lists what it sells; close button and backdrop close it", async () => {
    fetchShop.mockResolvedValueOnce({ uid: "s1", name: "Zoo Mart", productCategories: ["Food"] }).mockResolvedValueOnce({ uid: "s2", name: "Bark Bazaar" });
    open();
    fireEvent.click(await screen.findByRole("heading", { name: "Zoo Mart" }));
    expect(await screen.findByText("Sells: Food")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Products" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("dialog")); // clicks inside don't close
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(screen.getByRole("heading", { name: "Bark Bazaar" }));
    expect(await screen.findByText("No products listed yet.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("presentation"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("missing and failing shops", async () => {
    fetchShop.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("down"));
    open();
    fireEvent.click(await screen.findByRole("heading", { name: "Zoo Mart" }));
    expect(screen.getByText("Loading…")).toBeInTheDocument();
    expect(await screen.findByText("This shop isn't available any more.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getByRole("heading", { name: "Alpha Pets" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("We couldn't open this shop."));
    expect(screen.getByText("This shop isn't available any more.")).toBeInTheDocument();
  });
});

describe("product search", () => {
  it("needs at least two characters", async () => {
    open();
    await screen.findByRole("heading", { name: "Zoo Mart" });
    showProductsTab();
    expect(screen.getByText("Search products across every shop on Milo.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Product"), { target: { value: " a " } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(toast.info).toHaveBeenCalledWith("Type at least 2 characters.");
    expect(searchProducts).not.toHaveBeenCalled();
  });

  it("finds products and the shops near me that carry them", async () => {
    searchProducts.mockResolvedValue([
      { uid: "p1", name: "Puppy Chow", category: "FOOD", price: 1299, marketId: "s1", photos: [{ url: "chow.jpg" }] },
      { uid: "p2", name: "Mystery treat", filters: { category: "TREATS", marketId: "s2" } },
      { uid: "p3", name: "Orphan item", category: "NOT_A_CATEGORY" },
    ]);
    searchShopsByItems.mockResolvedValue([
      { uid: "s1", name: "Zoo Mart", matchCount: 2, city: "Pune", distanceM: 1530, matchedItems: [{ name: "Puppy Chow", price: 1299 }, { name: "Kibble" }] },
      { uid: "s9", name: "Far Pets", location: { city: "Goa" } },
    ]);
    fetchShop.mockResolvedValue({ uid: "s2", name: "Bark Bazaar" });
    open();
    await screen.findByRole("heading", { name: "Zoo Mart" });
    showProductsTab();
    fireEvent.change(screen.getByLabelText("Product"), { target: { value: "chow" } });
    fireEvent.change(screen.getByLabelText("Category"), { target: { value: "FOOD" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    const carriers = within(await screen.findByRole("region", { name: "Shops that carry it" }));
    expect(searchProducts).toHaveBeenCalledWith("chow", { category: "FOOD" });
    expect(searchShopsByItems).toHaveBeenCalledWith("chow", { lat: 18.5, long: 73.8 });
    expect(carriers.getByText("2 matching products")).toBeInTheDocument();
    expect(carriers.getByText("Pune · 1.5 km")).toBeInTheDocument();
    expect(carriers.getByText("Puppy Chow ₹1,299 · Kibble")).toBeInTheDocument();
    expect(carriers.getByText("Pet shop")).toBeInTheDocument();
    expect(carriers.getByText("Goa")).toBeInTheDocument();

    const products = within(screen.getByRole("region", { name: "Products" }));
    expect(products.getByText("Food")).toBeInTheDocument();
    expect(products.getByText("Treats")).toBeInTheDocument();
    expect(products.getByText("Product")).toBeInTheDocument();
    expect(products.getByRole("button", { name: /Orphan item/ })).toBeDisabled();
    fireEvent.click(products.getByRole("button", { name: /Mystery treat/ }));
    expect(await screen.findByRole("dialog", { name: "Bark Bazaar" })).toBeInTheDocument();
  });

  it("searches without a location, reports nothing found and failures", async () => {
    getCurrentCoordinates.mockRejectedValue(new Error("denied"));
    searchProducts.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("down"));
    searchShopsByItems.mockResolvedValue([]);
    open();
    await screen.findByRole("heading", { name: "Zoo Mart" });
    showProductsTab();
    fireEvent.change(screen.getByLabelText("Product"), { target: { value: "unicorn food" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByText("No shop lists that product yet.")).toBeInTheDocument();
    expect(searchShopsByItems).toHaveBeenCalledWith("unicorn food", null);

    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Search isn't available right now."));
    expect(screen.getByRole("button", { name: "Search" })).toBeEnabled();
  });
});
