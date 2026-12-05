import React from "react";
import { act, fireEvent, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { BlogSection } from "./BlogSection";
import { getBlogs } from "../../utils/Functions/Blogs/getBlogs";
import { fetchContent } from "../../utils/Functions/Blogs/fetchContent";
import { renderRoute } from "../../testSupport/renderRoute";

jest.mock("../../utils/Functions/Blogs/getBlogs", () => ({ getBlogs: jest.fn() }));
jest.mock("../../utils/Functions/Blogs/fetchContent", () => ({ fetchContent: jest.fn() }));
jest.mock("../../utils/Functions/Others/resolveS3Url", () => ({ resolveS3Url: (u) => `signed:${u}` }));

const DEFAULT_THUMBNAIL = "https://via.placeholder.com/600x400?text=No+Image";
const blog = (i, over = {}) => ({ uid: `b${i}`, title: `Post ${i}`, photos: [{ type: "content", url: `b${i}.html` }], ...over });
const show = () => renderRoute(<BlogSection />, { url: "/home" });
// Let the load (and any state update it makes) finish.
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));

beforeEach(() => fetchContent.mockResolvedValue('<p><img src="https://img/x.png"></p>'));

it("introduces the blog and links to the directories", async () => {
  getBlogs.mockResolvedValue([]);
  show();
  expect(screen.getByRole("heading", { name: "PET BLOG" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Read Now" })).toHaveAttribute("href", "/blogs");
  expect(screen.getByRole("link", { name: "vet services" })).toHaveAttribute("href", "/vets");
  expect(screen.getByRole("link", { name: "pet creches" })).toHaveAttribute("href", "/daycare");
  expect(screen.getByRole("link", { name: "breeding services" })).toHaveAttribute("href", "/match-making");
  await settle();
});

it("shows the latest four posts with their first image", async () => {
  getBlogs.mockResolvedValue([1, 2, 3, 4, 5].map((i) => blog(i)).concat(blog(6, { title: "" })));
  show();
  expect(await screen.findByRole("link", { name: /Post 1/ })).toHaveAttribute("href", "/blogview?id=b1");
  expect(screen.getAllByRole("link", { name: /^Post \d/ })).toHaveLength(4);
  expect(screen.queryByRole("link", { name: /Post 5/ })).toBeNull();
  expect(screen.getByAltText("Post 1")).toHaveAttribute("src", "signed:https://img/x.png");
  expect(fetchContent).toHaveBeenCalledTimes(4);
  expect(screen.getByText("Post 2")).toHaveAttribute("style", expect.stringMatching(/^color: rgb/)); // pastel title colour
});

it("posts without a content file use the placeholder; broken images fall back to it", async () => {
  getBlogs.mockResolvedValue([blog(1, { photos: [], title: "" })]);
  show();
  const img = await screen.findByAltText("Pet care blog article");
  expect(img).toHaveAttribute("src", `signed:${DEFAULT_THUMBNAIL}`);
  fireEvent.error(img);
  expect(img).toHaveAttribute("src", DEFAULT_THUMBNAIL);
});

it("a failed load leaves just the intro — no blocking alert", async () => {
  window.alert = jest.fn();
  getBlogs.mockRejectedValue(new Error("down"));
  show();
  await settle();
  expect(screen.queryAllByRole("link", { name: /^Post/ })).toHaveLength(0);
  expect(window.alert).not.toHaveBeenCalled();
  expect(screen.getByRole("link", { name: "Read Now" })).toBeInTheDocument();
});

it("no blogs at all", async () => {
  getBlogs.mockResolvedValue(null);
  show();
  await settle();
  expect(screen.queryAllByRole("img")).toHaveLength(1); // just the illustration
});
