import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Blog } from "./Blog";
import { BlogView } from "../BlogView/BlogView";
import { getBlogs } from "../../utils/Functions/Blogs/getBlogs";
import { getBlogByID } from "../../utils/Functions/Blogs/getBlogByID";
import { fetchContent } from "../../utils/Functions/Blogs/fetchContent";
import { renderRoute } from "../../testSupport/renderRoute";

jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("../../utils/Functions/Others/resolveS3Url", () => ({ resolveS3Url: (u) => `signed:${u}` }));
jest.mock("../../utils/Functions/Blogs/getBlogs", () => ({ getBlogs: jest.fn() }));
jest.mock("../../utils/Functions/Blogs/getBlogByID", () => ({ getBlogByID: jest.fn() }));
jest.mock("../../utils/Functions/Blogs/fetchContent", () => ({ fetchContent: jest.fn() }));
// The viewer is Quill (exercised in its own test); here it just shows the prepared HTML.
// eslint-disable-next-line react/no-danger
jest.mock("../../components/QuillViewer/QuillViewer", () => ({ QuillViewer: ({ html }) => <article aria-label="Blog content" dangerouslySetInnerHTML={{ __html: html }} /> }));

const DEFAULT_THUMBNAIL = "https://via.placeholder.com/600x400?text=No+Image";
const utf8 = (s) => Buffer.from(s, "utf8").toString("base64");
const latin1 = (s) => Buffer.from(s, "latin1").toString("base64");

beforeEach(() => {
  window.alert = jest.fn();
});

describe("blog list", () => {
  const blogs = [
    { uid: "b1", title: "Puppy care", time: Date.UTC(2026, 10, 2), photos: [{ type: "banner", url: "banner.jpg" }, { type: "content", url: "b1.html" }] },
    { uid: "b2", title: "", time: "not a date" },
    { uid: "b3", title: "Cats", time: "2026-11-05", photos: [{ url: "b3.html" }] },
  ];
  const open = () => renderRoute(<Blog />, { url: "/blogs" });

  it("lists posts with their date and the first image of each post as the thumbnail", async () => {
    getBlogs.mockResolvedValue(blogs);
    fetchContent.mockImplementation((url) => (url === "b1.html" ? Promise.resolve('<p>Hi <img src="https://img/pup.png"></p>') : Promise.reject(new Error("gone"))));
    open();
    expect(document.title).toBe("Pet Care Blog | Expert Tips for Dogs, Cats & All Pets | Milo");
    const pup = await screen.findByAltText("Puppy care");
    await waitFor(() => expect(pup).toHaveAttribute("src", "signed:https://img/pup.png"));
    expect(screen.getByAltText("Pet care blog article")).toHaveAttribute("src", `signed:${DEFAULT_THUMBNAIL}`);
    await waitFor(() => expect(screen.getByAltText("Cats")).toHaveAttribute("src", "signed:b3.html")); // content fetch failed → the file itself
    expect(screen.getAllByText(/^0[25] Nov 2026$/)).toHaveLength(2); // the unparseable date shows nothing
    expect(screen.getByRole("link", { name: /Puppy care/ })).toHaveAttribute("href", "/blogview?id=b1");

    fireEvent.error(pup);
    expect(pup).toHaveAttribute("src", DEFAULT_THUMBNAIL);
  });

  it("no posts and network errors", async () => {
    getBlogs.mockResolvedValueOnce(null);
    const { unmount } = open();
    await waitFor(() => expect(screen.queryByRole("link")).toBeNull());
    unmount();
    getBlogs.mockRejectedValueOnce(new Error("down"));
    open();
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith("Network error"));
  });
});

describe("blog post", () => {
  const open = (id = "b1") => renderRoute(<BlogView />, { url: `/blogview?id=${id}`, path: "/blogview" });
  const content = () => screen.getByRole("article", { name: "Blog content" });

  it("shows inline (UTF-8) content without fetching the file", async () => {
    getBlogByID.mockResolvedValue({ uid: "b1", title: "Puppy care", content: utf8("<p>Namaste 🐶 — welcome</p>"), photos: [{ url: "b1.html" }] });
    open();
    expect(await screen.findByRole("heading", { level: 1, name: "Puppy care" })).toBeInTheDocument();
    expect(getBlogByID).toHaveBeenCalledWith("b1");
    expect(content()).toHaveTextContent("Namaste 🐶 — welcome");
    expect(fetchContent).not.toHaveBeenCalled();
    expect(document.title).toBe("Puppy care | Milo Pet Care Blog");
  });

  it("falls back to the content photo's inline HTML (Latin-1 encoded)", async () => {
    getBlogByID.mockResolvedValue({ uid: "b2", title: "Café visits", photos: [{ type: "banner", url: "x.jpg" }, { type: "content", image: latin1("<p>Le café</p>") }] });
    open("b2");
    await screen.findByRole("heading", { level: 1 });
    expect(content()).toHaveTextContent("Le café");
  });

  it("fetches the content file when nothing is inline; untitled posts are called Blog", async () => {
    getBlogByID.mockResolvedValue({ uid: "b3", content: "%%% not base64", photos: [{ url: "b3.html" }] });
    fetchContent.mockResolvedValue("<p>From storage</p>");
    open("b3");
    expect(await screen.findByRole("heading", { level: 1, name: "Blog" })).toBeInTheDocument();
    expect(fetchContent).toHaveBeenCalledWith("b3.html");
    expect(content()).toHaveTextContent("From storage");
  });

  it("a post without content reports an error", async () => {
    jest.spyOn(console, "log").mockImplementation(() => {});
    getBlogByID.mockResolvedValue({ uid: "b4", title: "Empty" });
    open("b4");
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith("check your internet connection"));
    expect(screen.getByRole("heading", { level: 1, name: "Empty" })).toBeInTheDocument();
    console.log.mockRestore();
  });

  it("id 0 (an unsaved draft) loads nothing", () => {
    open("0");
    expect(getBlogByID).not.toHaveBeenCalled();
  });
});
