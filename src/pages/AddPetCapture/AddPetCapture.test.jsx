import React from "react";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { AddPetCapture } from "./AddPetCapture";
import { AddPetName } from "../AddPetName/AddPetName";
import { useAuth } from "../../contexts/AuthContext";
import { startAddPetPipeline } from "../../utils/Functions/Pets/startAddPetPipeline";
import { getCurrentUserPetCount } from "../../utils/Functions/Pets/petLimitHelpers";
import { PET_LIMIT_MESSAGE } from "../../utils/Constants/petLimits";
import { toast } from "react-toastify";
import { fileInputs } from "../../testSupport/dom";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("react-toastify", () => ({ toast: { error: jest.fn(), warning: jest.fn() } }));
jest.mock("../../components/AddPet/PetNameCreateStep", () => ({ PetNameCreateStep: ({ draftId }) => <h2>{`Naming draft ${draftId}`}</h2> }));
jest.mock("../../utils/Functions/Api/apiClient", () => require("../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../../utils/Functions/Pets/startAddPetPipeline", () => ({ startAddPetPipeline: jest.fn() }));
jest.mock("../../utils/Functions/Pets/petLimitHelpers", () => ({ ...jest.requireActual("../../utils/Functions/Pets/petLimitHelpers"), getCurrentUserPetCount: jest.fn() }));

const me = { uid: "u1" };
const photo = new File(["x"], "rex.jpg", { type: "image/jpeg" });
const open = (url = "/add-pet/capture") => renderRoute(<AddPetCapture />, { url, path: "/add-pet/capture" });
const camera = () => screen.getByRole("button", { name: "Open camera" });
const gallery = () => screen.getByRole("button", { name: "Open gallery" });

beforeEach(() => {
  useAuth.mockReturnValue({ currentUser: me });
  getCurrentUserPetCount.mockResolvedValue(0);
});

describe("add a pet: photo step", () => {
  it("guests are sent home", () => {
    useAuth.mockReturnValue({ currentUser: null });
    open();
    expect(currentLocation()).toBe("/home");
  });

  it("the buttons wait for the pet-limit check, then open the camera or gallery", async () => {
    const click = jest.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
    open();
    expect(camera()).toBeDisabled();
    await waitFor(() => expect(camera()).toBeEnabled());
    expect(screen.queryByRole("status")).toBeNull();
    fireEvent.click(camera());
    fireEvent.click(gallery());
    expect(click).toHaveBeenCalledTimes(2);
    expect(fileInputs()[0]).toHaveAttribute("capture", "environment");
    click.mockRestore();
  });

  it("a picked photo starts the pipeline and moves on to naming", async () => {
    startAddPetPipeline.mockReturnValue("draft 1");
    open();
    await waitFor(() => expect(gallery()).toBeEnabled());
    const input = fileInputs()[1];
    fireEvent.change(input, { target: { files: [photo] } });
    expect(await screen.findByRole("heading", { name: "Naming draft draft 1" })).toBeInTheDocument();
    expect(startAddPetPipeline).toHaveBeenCalledWith({ file: photo, currentUser: me });
  });

  it("cancelling the picker does nothing", async () => {
    open();
    await waitFor(() => expect(gallery()).toBeEnabled());
    fireEvent.change(fileInputs()[0], { target: { files: [] } });
    expect(getCurrentUserPetCount).toHaveBeenCalledTimes(1);
    expect(startAddPetPipeline).not.toHaveBeenCalled();
  });

  it("members at the pet limit are told so and can't add more", async () => {
    getCurrentUserPetCount.mockResolvedValue(1000);
    open();
    expect(await screen.findByRole("status")).toHaveTextContent(PET_LIMIT_MESSAGE);
    expect(camera()).toBeDisabled();
    expect(gallery()).toBeDisabled();
  });

  it("the limit is checked again when the photo is picked", async () => {
    getCurrentUserPetCount.mockResolvedValueOnce(0).mockResolvedValueOnce(1000).mockRejectedValueOnce(new Error("down"));
    open();
    await waitFor(() => expect(camera()).toBeEnabled());
    fireEvent.change(fileInputs()[0], { target: { files: [photo] } });
    await waitFor(() => expect(toast.warning).toHaveBeenCalledWith(PET_LIMIT_MESSAGE));
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(startAddPetPipeline).not.toHaveBeenCalled();
  });

  it("if the limit can't be checked up front the member may still try; a failed re-check stops them", async () => {
    getCurrentUserPetCount.mockRejectedValueOnce(new Error("down")).mockRejectedValueOnce(new Error("down"));
    open();
    await waitFor(() => expect(camera()).toBeEnabled());
    fireEvent.change(fileInputs()[0], { target: { files: [photo] } });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("We couldn't verify your pet limit. Please try again."));
    expect(startAddPetPipeline).not.toHaveBeenCalled();
  });

  it("with a draft in the URL it shows the naming step", async () => {
    open("/add-pet/capture?draft=d9");
    expect(screen.getByRole("heading", { name: "Naming draft d9" })).toBeInTheDocument();
    await act(() => Promise.resolve()); // the background pet-limit check settles
  });
});

describe("legacy /add-pet/name route", () => {
  const go = (url) => renderRoute(<AddPetName />, { url, path: "/add-pet/name" });

  it("forwards to the capture page, keeping the draft", () => {
    go("/add-pet/name?draft=d 1");
    expect(currentLocation()).toBe("/add-pet/capture?draft=d%201");
  });

  it("without a draft it starts a new pet", () => {
    go("/add-pet/name");
    expect(currentLocation()).toBe("/add-pet/capture");
  });

  it("guests are sent home", () => {
    useAuth.mockReturnValue({ currentUser: null });
    go("/add-pet/name?draft=d1");
    expect(currentLocation()).toBe("/home");
  });
});
