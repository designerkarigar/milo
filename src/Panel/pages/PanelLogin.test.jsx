import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import PanelLogin from "./Login";
import { _Login } from "../../utils/Functions/Authentication/_Login";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";

jest.mock("../../utils/Functions/Authentication/_Login", () => ({ _Login: jest.fn() }));

const open = () => renderRoute(<PanelLogin />, { url: "/login" });
const fill = (user = "admin", pass = "secret") => {
  fireEvent.change(screen.getByLabelText("Username"), { target: { value: user } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: pass } });
};

it("signs the admin in and opens the dashboard", async () => {
  let finish;
  _Login.mockReturnValue(new Promise((resolve) => (finish = resolve)));
  open();
  fill();
  fireEvent.click(screen.getByRole("button", { name: "Login" }));
  expect(_Login).toHaveBeenCalledWith("admin", "secret");
  expect(screen.getByRole("button", { name: "Signing in…" })).toBeDisabled();
  finish();
  await waitFor(() => expect(currentLocation()).toBe("/dashboard"));
});

it("pressing Enter submits the form, once", async () => {
  _Login.mockReturnValue(new Promise(() => {}));
  open();
  fill();
  fireEvent.submit(screen.getByLabelText("Password").form);
  fireEvent.submit(screen.getByLabelText("Password").form);
  expect(_Login).toHaveBeenCalledTimes(1);
});

it("a wrong password is reported, the fields cleared, and the error goes on focus", async () => {
  _Login.mockRejectedValue(new Error("NotAuthorizedException"));
  open();
  fill();
  fireEvent.click(screen.getByRole("button", { name: "Login" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Wrong username or password");
  expect(screen.getByLabelText("Username")).toHaveValue("");
  expect(screen.getByLabelText("Password")).toHaveValue("");
  expect(screen.getByRole("button", { name: "Login" })).toBeEnabled();
  fireEvent.focus(screen.getByLabelText("Password"));
  expect(screen.queryByRole("alert")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Login" }));
  await screen.findByRole("alert");
  fireEvent.focus(screen.getByLabelText("Username"));
  expect(screen.queryByRole("alert")).toBeNull();
});
