import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { SearchBox } from "./SearchBox";
import { useCityList } from "../../utils/hooks/useCityList";

jest.mock("../../utils/hooks/useCityList", () => ({ useCityList: jest.fn() }));

const CITIES = ["Pune", "Patna", "Panaji", "Mumbai", "Pondicherry", "Palakkad", "Patiala"];
const show = (props = {}) => {
  const onSearch = jest.fn();
  render(<SearchBox onSearch={onSearch} {...props} />);
  return onSearch;
};
const box = () => screen.getByRole("combobox");
const type = (value) => fireEvent.change(box(), { target: { value } });
const key = (k) => fireEvent.keyDown(box(), { key: k });
const options = () => screen.queryAllByRole("option").map((o) => o.textContent);

beforeEach(() => useCityList.mockReturnValue(CITIES));

it("suggests up to five cities starting with what was typed", () => {
  show();
  expect(box()).toHaveAccessibleName("Search by name, city, or services...");
  expect(box()).toHaveAttribute("aria-expanded", "false");
  type(" p");
  expect(options()).toEqual(["Pune", "Patna", "Panaji", "Pondicherry", "Palakkad"]);
  expect(box()).toHaveAttribute("aria-expanded", "true");
  expect(box()).toHaveAttribute("aria-controls", screen.getByRole("listbox", { name: "City suggestions" }).id);
  type("mum");
  expect(options()).toEqual(["Mumbai"]);
  type("dog groomer");
  expect(screen.queryByRole("listbox")).toBeNull();
  type("  ");
  expect(screen.queryByRole("listbox")).toBeNull();
});

it("searches the trimmed text with the button or Enter; blank does nothing", () => {
  const onSearch = show({ placeholder: "Find a vet" });
  expect(box()).toHaveAccessibleName("Find a vet");
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
  expect(onSearch).not.toHaveBeenCalled();
  type("  surgery ");
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
  expect(onSearch).toHaveBeenLastCalledWith("surgery");
  type("vaccines");
  key("Enter");
  expect(onSearch).toHaveBeenLastCalledWith("vaccines");
});

it("picking a suggestion searches for that city", () => {
  const onSearch = show();
  type("pa");
  fireEvent.click(screen.getByRole("option", { name: "Panaji" }));
  expect(onSearch).toHaveBeenCalledWith("Panaji");
  expect(box()).toHaveValue("Panaji");
  expect(screen.queryByRole("listbox")).toBeNull();
});

it("arrow keys move through suggestions and Enter picks one", () => {
  const onSearch = show();
  type("pa");
  key("ArrowUp"); // already at the input: stays
  expect(box()).not.toHaveAttribute("aria-activedescendant");
  key("ArrowDown");
  key("ArrowDown");
  expect(screen.getByRole("option", { name: "Panaji" })).toHaveAttribute("aria-selected", "true");
  expect(box()).toHaveAttribute("aria-activedescendant", screen.getByRole("option", { name: "Panaji" }).id);
  key("ArrowDown");
  key("ArrowDown"); // last one: stays
  expect(screen.getByRole("option", { name: "Patiala" })).toHaveAttribute("aria-selected", "true");
  key("ArrowUp");
  key("Enter");
  expect(onSearch).toHaveBeenCalledWith("Palakkad");
});

it("hovering highlights a suggestion", () => {
  show();
  type("pa");
  fireEvent.mouseEnter(screen.getByRole("option", { name: "Patna" }));
  expect(screen.getByRole("option", { name: "Patna" })).toHaveAttribute("aria-selected", "true");
});

it("Escape and clicks outside hide the suggestions; focusing brings them back", () => {
  show();
  type("pu");
  key("Escape");
  expect(screen.queryByRole("listbox")).toBeNull();
  fireEvent.focus(box());
  expect(screen.getByRole("listbox")).toBeInTheDocument();
  fireEvent.mouseDown(box());
  fireEvent.mouseDown(screen.getByRole("option", { name: "Pune" }));
  expect(screen.getByRole("listbox")).toBeInTheDocument();
  fireEvent.mouseDown(document.body);
  expect(screen.queryByRole("listbox")).toBeNull();
  key("Tab"); // other keys are ignored
  expect(box()).toHaveValue("pu");
});

it("the clear button empties the box and the search", () => {
  const onSearch = show();
  expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();
  type("pune");
  fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
  expect(box()).toHaveValue("");
  expect(onSearch).toHaveBeenCalledWith("");
  fireEvent.focus(box());
  expect(screen.queryByRole("listbox")).toBeNull();
});

it("without a placeholder the box is called Search", () => {
  show({ placeholder: "" });
  expect(box()).toHaveAccessibleName("Search");
});
