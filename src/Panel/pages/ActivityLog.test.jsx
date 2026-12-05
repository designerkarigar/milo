import React from "react";
import { fireEvent, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import ActivityLog from "./ActivityLog";
import { renderRoute } from "../../testSupport/renderRoute";

// The table is covered by its own tests; here it shows the filters it receives.
jest.mock("../components/Activity/ActivityTable", () => ({ filters }) => <output aria-label="Applied filters">{JSON.stringify(filters)}</output>);

const applied = () => JSON.parse(screen.getByRole("status", { name: "Applied filters" }).textContent);
const type = (name, value) => fireEvent.change(screen.getByRole("textbox", { name }), { target: { value } });

it("starts unfiltered; Apply sends who and item, Clear resets", () => {
  renderRoute(<ActivityLog />, { url: "/dashboard/activity" });
  expect(applied()).toEqual({});
  expect(screen.getByRole("textbox", { name: "Item id" })).toBeDisabled();
  type("Who (userName)", " bob ");
  expect(applied()).toEqual({}, "nothing applies per keystroke");
  fireEvent.change(screen.getByRole("combobox", { name: "Item type" }), { target: { value: "vets" } });
  type("Item id", "v1");
  fireEvent.click(screen.getByRole("button", { name: "Apply" }));
  expect(applied()).toEqual({ userName: "bob", entity: "vets", entityReference: "v1" });
  fireEvent.click(screen.getByRole("button", { name: "Clear" }));
  expect(applied()).toEqual({});
  expect(screen.getByRole("textbox", { name: "Who (userName)" })).toHaveValue("");
});

it("an item id without a type is ignored", () => {
  renderRoute(<ActivityLog />, { url: "/dashboard/activity" });
  fireEvent.change(screen.getByRole("combobox", { name: "Item type" }), { target: { value: "user" } });
  type("Item id", "bob");
  fireEvent.change(screen.getByRole("combobox", { name: "Item type" }), { target: { value: "" } });
  fireEvent.click(screen.getByRole("button", { name: "Apply" }));
  expect(applied()).toEqual({});
});
