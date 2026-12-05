import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { toast } from "react-toastify";
import DirectoryAdmin from "./DirectoryAdmin";
import { fetchDirectory, setCatalogItemListed } from "../../utils/Functions/Admin/directoryAdminApi";
import { removeRecord, setRecordVerified } from "../../utils/Functions/Admin/adminRecordActions";
import { deleteItem, listCatalog } from "../../utils/Functions/Market/marketApi";
import { row } from "./PetServices/testing/render";

jest.mock("react-toastify", () => require("./PetServices/testing/mocks").toastMock());
jest.mock("../../utils/Functions/Api/apiClient", () => require("./PetServices/testing/mocks").apiClientMock());
jest.mock("../../utils/Functions/Admin/directoryAdminApi", () => ({
  ...jest.requireActual("../../utils/Functions/Admin/directoryAdminApi"),
  fetchDirectory: jest.fn(),
  setCatalogItemListed: jest.fn(),
}));
jest.mock("../../utils/Functions/Admin/adminRecordActions", () => ({
  ...jest.requireActual("../../utils/Functions/Admin/adminRecordActions"),
  setRecordVerified: jest.fn(),
  removeRecord: jest.fn(),
}));
jest.mock("../../utils/Functions/Market/marketApi", () => ({
  ...jest.requireActual("../../utils/Functions/Market/marketApi"),
  listCatalog: jest.fn(),
  deleteItem: jest.fn(),
}));

const ACTIVISTS = [
  { uid: "a1", fullName: "Meera Iyer", mobile: "98000", email: "meera@x.org", userName: "meera", location: { city: "Pune", state: "MH" }, preferredAnimalType: ["Dogs", null, "Cats"], availability: ["Weekends"], emergencyResponseWillingness: true, skillsAndExpertise: ["First aid"], aboutUs: "Street dog feeder", idProof: "id.jpg", verified: true },
  { uid: "a2", fullName: "", skillsAndExpertise: "Transport" },
];
const SHOPS = [{ uid: "m1", name: "Paws Mart", catalogCount: 2, storeType: ["Retail"], brands: ["Royal Canin"] }];
const CATALOG = [
  { uid: "i1", name: "Kibble 5kg", category: "FOOD", price: 2499, currency: "INR", status: "ACTIVE" },
  { uid: "i2", name: "Old collar", status: "INACTIVE", price: null },
  { uid: "i3", name: "Odd item", status: "WEIRD" },
];

const expand = (name) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  fetchDirectory.mockImplementation((type) => Promise.resolve(type === "market" ? SHOPS : ACTIVISTS));
  setRecordVerified.mockResolvedValue();
  removeRecord.mockResolvedValue();
  listCatalog.mockResolvedValue(CATALOG);
  setCatalogItemListed.mockResolvedValue();
  deleteItem.mockResolvedValue();
  window.confirm = jest.fn(() => true);
  window.prompt = jest.fn(() => "");
});

describe("activists", () => {
  it("lists activists with their configured columns, search and verification filter", async () => {
    render(<DirectoryAdmin type="activists" />);
    expect(await screen.findByRole("heading", { name: "Activists (2)" })).toBeInTheDocument();
    const meera = within(row("Meera Iyer"));
    ["98000", "Pune, MH", "Dogs, Cats", "Weekends", "true", "Verified"].forEach((t) => expect(meera.getByText(t)).toBeInTheDocument());
    expect(within(row("Unverified")).getAllByText("—")).toHaveLength(5); // name + 4 empty columns
    const search = screen.getByLabelText("Search Activists");
    fireEvent.change(search, { target: { value: "first AID" } });
    expect(screen.queryByText("Unverified")).toBeNull();
    fireEvent.change(search, { target: { value: "nobody" } });
    expect(screen.getByText("Nothing here.")).toBeInTheDocument();
    fireEvent.change(search, { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Awaiting verification" }));
    expect(screen.queryByText("Meera Iyer")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Verified" }));
    expect(screen.getByText("Meera Iyer")).toBeInTheDocument();
    expect(screen.queryByText("Unverified")).toBeNull();
  });

  it("expands a row into the record's details", async () => {
    render(<DirectoryAdmin type="activists" />);
    await screen.findByText("Meera Iyer");
    expand("Meera Iyer");
    expect(screen.getByRole("button", { name: "Meera Iyer" })).toHaveAttribute("aria-expanded", "true");
    ["Email: meera@x.org", "Owner: meera", "About: Street dog feeder", "Skills: First aid", "ID proof: on file"].forEach((t) => expect(screen.getByText(t)).toBeInTheDocument());
    expect(screen.queryByText(/^Past rescues/)).toBeNull();
    expand("Meera Iyer");
    expect(screen.queryByText("Owner: meera")).toBeNull();
    expand("—");
    expect(screen.getByText("Owner: —")).toBeInTheDocument();
    expect(screen.getByText("ID proof: missing")).toBeInTheDocument();
  });

  it("verifies and unverifies (optional reason sent to the owner), updating the row without reloading", async () => {
    render(<DirectoryAdmin type="activists" />);
    await screen.findByText("Meera Iyer");
    fireEvent.click(screen.getByRole("button", { name: "Verify —" }));
    expect(screen.getByRole("button", { name: "Verify —" })).toHaveTextContent("Saving…");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Activist verified."));
    expect(setRecordVerified).toHaveBeenCalledWith("activists", "a2", true, "");
    expect(screen.getByRole("button", { name: "Unverify —" })).toBeEnabled(); // row patched in place
    expect(fetchDirectory).toHaveBeenCalledTimes(1);

    window.prompt.mockReturnValueOnce(null); // cancelled
    fireEvent.click(screen.getByRole("button", { name: "Unverify Meera Iyer" }));
    expect(setRecordVerified).toHaveBeenCalledTimes(1);
    window.prompt.mockReturnValueOnce("Fake ID");
    fireEvent.click(screen.getByRole("button", { name: "Unverify Meera Iyer" }));
    await waitFor(() => expect(toast.success).toHaveBeenLastCalledWith("Activist unverified."));
    expect(setRecordVerified).toHaveBeenLastCalledWith("activists", "a1", false, "Fake ID");
    expect(window.prompt).toHaveBeenCalledWith('Reason for removing verification of "Meera Iyer" (sent to the owner, optional):', "");
    await waitFor(() => expect(within(row("Meera Iyer")).getByText("Unverified")).toBeInTheDocument());
  });

  it("deletes after confirmation and drops the row", async () => {
    render(<DirectoryAdmin type="activists" />);
    await screen.findByText("Meera Iyer");
    window.confirm.mockReturnValueOnce(false);
    fireEvent.click(screen.getByRole("button", { name: "Delete Meera Iyer" }));
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('Delete activist "Meera Iyer"?'));
    expect(removeRecord).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete Meera Iyer" }));
    await waitFor(() => expect(screen.queryByText("Meera Iyer")).toBeNull());
    expect(removeRecord).toHaveBeenCalledWith("activists", "a1");
    expect(toast.success).toHaveBeenCalledWith("Activist deleted.");
  });

  it("verification and delete failures are reported and the row stays", async () => {
    setRecordVerified.mockRejectedValue(new Error("We couldn't update verification."));
    removeRecord.mockRejectedValue(new Error("Not authorized to remove this service."));
    render(<DirectoryAdmin type="activists" />);
    await screen.findByText("Meera Iyer");
    fireEvent.click(screen.getByRole("button", { name: "Verify —" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("We couldn't update verification."));
    expect(screen.getByRole("button", { name: "Verify —" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Delete Meera Iyer" }));
    await waitFor(() => expect(toast.error).toHaveBeenLastCalledWith("Not authorized to remove this service."));
    expect(screen.getByText("Meera Iyer")).toBeInTheDocument();
  });

  it("a failed load shows an empty list", async () => {
    fetchDirectory.mockRejectedValueOnce(new Error("Forbidden")).mockRejectedValueOnce({});
    const { rerender } = render(<DirectoryAdmin type="activists" />);
    expect(await screen.findByText("Nothing here.")).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith("Forbidden");
    rerender(<DirectoryAdmin type="market" />);
    await waitFor(() => expect(toast.error).toHaveBeenLastCalledWith("We couldn't load this list."));
  });
});

describe("pet shops", () => {
  it("shows the shop's full catalog with hide / list / delete", async () => {
    render(<DirectoryAdmin type="market" />);
    expect(await screen.findByText("2 listed")).toBeInTheDocument();
    expand("Paws Mart");
    expect(screen.getByText("Loading catalog…")).toBeInTheDocument();
    expect(await screen.findByText("Catalog (3)")).toBeInTheDocument();
    expect(listCatalog).toHaveBeenCalledWith("m1");
    expect(screen.getByRole("button", { name: "Delete Paws Mart" })).toBeInTheDocument(); // the shop itself
    expect(screen.getByText("Food · ₹2,499")).toBeInTheDocument();
    expect(screen.getByText("Brands: Royal Canin")).toBeInTheDocument();
    expect(screen.getByText("Hidden")).toBeInTheDocument();
    expect(screen.getByText("WEIRD")).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: "Hide" })[0]);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Product hidden."));
    expect(setCatalogItemListed).toHaveBeenCalledWith(CATALOG[0], false);
    fireEvent.click(screen.getAllByRole("button", { name: "List" })[0]);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Product listed."));
    expect(setCatalogItemListed).toHaveBeenLastCalledWith(CATALOG[1], true);

    window.confirm.mockReturnValueOnce(false);
    const deleteKibble = () => fireEvent.click(screen.getAllByRole("button", { name: "Delete" })[0]);
    deleteKibble();
    expect(window.confirm).toHaveBeenCalledWith('Delete "Kibble 5kg"?');
    expect(deleteItem).not.toHaveBeenCalled();
    deleteKibble();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Product deleted."));
    expect(deleteItem).toHaveBeenCalledWith("i1");
    deleteItem.mockRejectedValueOnce(new Error("Not yours"));
    deleteKibble();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Not yours"));
  });

  it("empty and unavailable catalogs", async () => {
    listCatalog.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("Catalog unavailable"));
    render(<DirectoryAdmin type="market" />);
    await screen.findByText("Paws Mart");
    expand("Paws Mart");
    expect(await screen.findByText("No products in the catalog.")).toBeInTheDocument();
    expand("Paws Mart");
    expand("Paws Mart");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Catalog unavailable"));
    expect(screen.getByText("No products in the catalog.")).toBeInTheDocument();
  });
});
