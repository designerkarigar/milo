import React from "react";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import Quill from "quill";
import PortalBlogs from "./PortalBlogs";
import { PortalEvents } from "./PortalEvents";
import { PortalView } from "../PortalView/PortalView";
import { getBlogs } from "../../utils/Functions/Blogs/getBlogs";
import { getBlogByID } from "../../utils/Functions/Blogs/getBlogByID";
import { fetchContent } from "../../utils/Functions/Blogs/fetchContent";
import { uploadBlog } from "../../utils/Functions/Blogs/uploadBlog";
import { updateBlog } from "../../utils/Functions/Blogs/updateBlog";
import { deleteBlog } from "../../utils/Functions/Blogs/deleteBlog";
import { uploadImage } from "../../utils/Functions/Others/uploadImage";
import { getEvents } from "../../utils/Functions/Events/events";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";

jest.mock("../../utils/Functions/Others/resolveS3Url", () => ({ resolveS3Url: (u) => (u ? `signed:${u}` : "") }));
jest.mock("../../utils/Functions/Blogs/getBlogs", () => ({ getBlogs: jest.fn() }));
jest.mock("../../utils/Functions/Blogs/getBlogByID", () => ({ getBlogByID: jest.fn() }));
jest.mock("../../utils/Functions/Blogs/fetchContent", () => ({ fetchContent: jest.fn() }));
jest.mock("../../utils/Functions/Blogs/uploadBlog", () => ({ uploadBlog: jest.fn() }));
jest.mock("../../utils/Functions/Blogs/updateBlog", () => ({ updateBlog: jest.fn() }));
jest.mock("../../utils/Functions/Blogs/deleteBlog", () => ({ deleteBlog: jest.fn() }));
jest.mock("../../utils/Functions/Others/uploadImage", () => ({ uploadImage: jest.fn() }));
jest.mock("../../utils/Functions/Events/events", () => ({ getEvents: jest.fn() }));
// A stand-in for the Quill editor: an .ql-editor the page reads on save, and handles on the calls the page makes.
jest.mock("quill", () => {
  class MockQuill {
    constructor(host) {
      this.editor = host.ownerDocument.createElement("div");
      this.editor.className = "ql-editor";
      host.appendChild(this.editor);
      this.handlers = {};
      this.clipboard = { convert: (html) => html };
      this.deleteText = jest.fn();
      this.insertEmbed = jest.fn();
      this.setSelection = jest.fn();
      MockQuill.instances.push(this);
    }
    on(event, handler) {
      this.handlers[event] = handler;
    }
    getModule() {
      return { container: null };
    }
    setContents(contents) {
      this.contents = contents;
      this.editor.innerHTML = typeof contents === "string" ? contents : "";
    }
  }
  MockQuill.instances = [];
  return { __esModule: true, default: MockQuill };
});

const utf8 = (s) => Buffer.from(s, "utf8").toString("base64");

beforeEach(() => {
  window.alert = jest.fn();
  window.confirm = jest.fn(() => true);
  Quill.instances.length = 0;
});

describe("admin blog list", () => {
  const open = () => renderRoute(<PortalBlogs />, { url: "/dashboard/portal_blogs" });

  it("lists blogs; a card opens the editor and Create Blog starts a new one", async () => {
    getBlogs.mockResolvedValue([{ uid: "b1", title: "Puppy care", description: "Basics", photos: [{ url: "b1.html" }] }, { uid: "b2" }]);
    fetchContent.mockResolvedValue("<p>No images</p>");
    open();
    expect(await screen.findByText("Puppy care")).toBeInTheDocument();
    expect(screen.getByText("Basics")).toBeInTheDocument();
    expect(screen.getByText("Untitled Blog")).toBeInTheDocument();
    await waitFor(() => expect(fetchContent).toHaveBeenCalledWith("b1.html"));
    fireEvent.click(screen.getByText("Puppy care"));
    expect(currentLocation()).toBe("/dashboard/BlogView?id=b1");
  });

  it("Create Blog, empty list and failures", async () => {
    getBlogs.mockResolvedValueOnce(null);
    const { unmount } = open();
    expect(await screen.findByText(/No blogs found/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Create Blog" }));
    expect(currentLocation()).toBe("/dashboard/BlogView?id=0");
    unmount();

    getBlogs.mockRejectedValueOnce("Unauthorised");
    open();
    await waitFor(() => expect(currentLocation()).toBe("/login"));
    expect(window.alert).toHaveBeenCalledWith("Unauthorised");
  });
});

describe("admin events list", () => {
  const open = () => renderRoute(<PortalEvents />, { url: "/dashboard/portal_events" });

  it("lists every event; a card opens it and Create Event starts a new one", async () => {
    getEvents.mockResolvedValue([{ uid: "e1", name: "Pet fair", photos: [{ url: "fair.jpg" }] }, { uid: "e2", name: "Adoption day" }]);
    open();
    expect(await screen.findByText("Pet fair")).toBeInTheDocument();
    expect(getEvents).toHaveBeenCalledWith(0, 99999);
    expect(screen.getAllByRole("img")[0]).toHaveAttribute("src", "signed:fair.jpg");
    fireEvent.click(screen.getByText("Adoption day"));
    expect(currentLocation()).toBe("/dashboard/EventsView?id=e2");
  });

  it("a failed load is reported and leaves the page usable", async () => {
    getEvents.mockRejectedValue(new Error("down"));
    open();
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith("Network error, please try again later"));
    fireEvent.click(await screen.findByRole("button", { name: "Create Event" }));
    expect(currentLocation()).toBe("/dashboard/EventsView?id=0");
  });
});

describe("admin blog editor", () => {
  const open = (id) => renderRoute(<PortalView />, { url: `/dashboard/BlogView?id=${id}`, path: "/dashboard/BlogView" });
  const quill = () => Quill.instances[Quill.instances.length - 1];
  const submit = () => fireEvent.click(screen.getByRole("button", { name: "Submit" }));
  const title = () => screen.getByLabelText("Blog title");

  it("a new blog starts empty, takes its heading from the first h1, and has nothing to delete", async () => {
    uploadBlog.mockResolvedValue({});
    open("0");
    expect(Quill.instances).toHaveLength(1);
    expect(quill().contents).toEqual([]);
    expect(title()).toHaveValue("");
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
    expect(getBlogByID).not.toHaveBeenCalled();

    // Signed S3 image URLs are stored unsigned; other images are left alone.
    quill().editor.innerHTML =
      '<h1>Feeding puppies</h1><p><img src="https://bucket.s3.amazonaws.com/a.png?X-Amz-Signature=1"><img src="https://cdn.x/b.png?v=2"><img src="/local.png"><img src="https://"></p>';
    submit();
    await waitFor(() => expect(currentLocation()).toBe("/dashboard/portal_blogs"));
    const saved = uploadBlog.mock.calls[0][0];
    expect(saved.heading).toBe("Feeding puppies");
    expect(saved.rawHtml).toContain('src="https://bucket.s3.amazonaws.com/a.png"');
    expect(saved.rawHtml).toContain('src="https://cdn.x/b.png?v=2"');
    expect(saved.rawHtml).toContain('src="/local.png"');
    expect(Buffer.from(saved.content, "base64").toString("utf8")).toBe(saved.rawHtml);
  });

  it("the typed title wins; without one or an h1 the heading is a default", async () => {
    uploadBlog.mockResolvedValue({});
    open("0");
    quill().editor.innerHTML = "<p>Body only</p>";
    submit();
    await waitFor(() => expect(uploadBlog).toHaveBeenCalledWith(expect.objectContaining({ heading: "Default heading" })));
  });

  it("edits a blog with inline content", async () => {
    getBlogByID.mockResolvedValue({ uid: "b1", title: "Puppy care", content: utf8("<p>Namaste 🐶</p>") });
    updateBlog.mockResolvedValue({});
    open("b1");
    await waitFor(() => expect(title()).toHaveValue("Puppy care"));
    expect(quill().contents).toBe("<p>Namaste 🐶</p>");
    expect(fetchContent).not.toHaveBeenCalled();
    fireEvent.change(title(), { target: { value: "  Puppy care 101 " } });
    submit();
    await waitFor(() => expect(currentLocation()).toBe("/dashboard/portal_blogs"));
    expect(updateBlog).toHaveBeenCalledWith(expect.objectContaining({ heading: "Puppy care 101", rawHtml: "<p>Namaste 🐶</p>" }), "b1");
  });

  it("loads stored content from its file", async () => {
    getBlogByID.mockResolvedValue({ uid: "b2", photos: [{ type: "banner", url: "x.jpg" }, { type: "content", url: "b2.html" }] });
    fetchContent.mockResolvedValue("<p>From storage</p>");
    open("b2");
    await waitFor(() => expect(quill().contents).toBe("<p>From storage</p>"));
    expect(fetchContent).toHaveBeenCalledWith("b2.html");
    expect(title()).toHaveValue("");
  });

  it("a blog that can't be loaded sends the admin back", async () => {
    getBlogByID.mockResolvedValue({ uid: "b3", title: "Broken" });
    open("b3");
    await waitFor(() => expect(currentLocation()).toBe("/dashboard/portal"));
    expect(window.alert).toHaveBeenCalledWith(new Error("Blog content file is missing"));
  });

  it("a load that finishes after leaving the page is ignored", async () => {
    let resolve;
    getBlogByID.mockReturnValue(new Promise((r) => (resolve = r)));
    const { unmount } = open("b1");
    const editor = quill();
    unmount();
    await act(async () => resolve({ title: "Late", content: utf8("<p>x</p>") }));
    expect(editor.contents).toBeUndefined();
    expect(window.alert).not.toHaveBeenCalled();
  });

  it("save errors show the server's message", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    uploadBlog.mockRejectedValueOnce({ response: { data: { message: "Title taken" } } }).mockRejectedValueOnce(new Error("Offline")).mockRejectedValueOnce("plain");
    open("0");
    submit();
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith("Error saving blog: Title taken"));
    submit();
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith("Error saving blog: Offline"));
    submit();
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith("Error saving blog: plain"));
    console.error.mockRestore();
  });

  it("delete asks first and reports failures", async () => {
    getBlogByID.mockResolvedValue({ uid: "b1", title: "Puppy care", content: utf8("<p>x</p>") });
    deleteBlog.mockRejectedValueOnce(new Error("In use")).mockResolvedValueOnce({});
    open("b1");
    await waitFor(() => expect(title()).toHaveValue("Puppy care"));
    window.confirm.mockReturnValueOnce(false);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(window.confirm).toHaveBeenCalledWith(`Delete "Puppy care"? This can't be undone.`);
    expect(deleteBlog).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith("Error deleting blog: In use"));
    fireEvent.change(title(), { target: { value: " " } });
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(window.confirm).toHaveBeenLastCalledWith(`Delete "this blog"? This can't be undone.`);
    await waitFor(() => expect(currentLocation()).toBe("/dashboard/portal_blogs"));
    expect(deleteBlog).toHaveBeenLastCalledWith("b1");
    expect(window.alert).toHaveBeenCalledWith("Blog deleted");
  });

  describe("pasted or dropped images", () => {
    const type = (ops, source = "user") => act(() => quill().handlers["text-change"]({ ops }, source));

    it("local images are uploaded and swapped for their URL in place", async () => {
      uploadImage.mockResolvedValue("https://cdn/up.png");
      open("0");
      await type([{ retain: 3 }, { insert: "ab" }, { insert: { video: "v" } }, { insert: { image: "https://already/hosted.png" } }, { insert: { image: "data:image/png;base64,AA" } }]);
      expect(uploadImage).toHaveBeenCalledTimes(1);
      expect(uploadImage).toHaveBeenCalledWith("data:image/png;base64,AA");
      expect(quill().deleteText).toHaveBeenCalledWith(7, 1, "silent");
      expect(quill().insertEmbed).toHaveBeenCalledWith(7, "image", "https://cdn/up.png", "silent");
      expect(quill().setSelection).toHaveBeenCalledWith(8, 0, "silent");
    });

    it("ignores programmatic changes and images already uploading", async () => {
      let finish;
      uploadImage.mockReturnValue(new Promise((r) => (finish = r)));
      open("0");
      await type([{ insert: { image: "data:a" } }], "api");
      expect(uploadImage).not.toHaveBeenCalled();
      const first = quill().handlers["text-change"]({ ops: [{ insert: { image: "data:a" } }] }, "user");
      await type([{ insert: { image: "data:a" } }]);
      expect(uploadImage).toHaveBeenCalledTimes(1);
      await act(async () => {
        finish("https://cdn/a.png");
        await first;
      });
      expect(quill().insertEmbed).toHaveBeenCalledTimes(1);
    });

    it("a failed upload is reported and can be retried", async () => {
      uploadImage.mockRejectedValueOnce("Too large").mockResolvedValueOnce("https://cdn/a.png");
      open("0");
      await type([{ insert: { image: "data:a" } }]);
      expect(window.alert).toHaveBeenCalledWith("Too large");
      await type([{ insert: { image: "data:a" } }]);
      expect(uploadImage).toHaveBeenCalledTimes(2);
      expect(quill().insertEmbed).toHaveBeenCalledWith(0, "image", "https://cdn/a.png", "silent");
    });
  });
});
