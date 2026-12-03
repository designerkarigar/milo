import { prepareBlogHtml } from "./prepareBlogHtml";

describe("prepareBlogHtml", () => {
  it("demotes headings so the post title stays the only h1", () => {
    const out = prepareBlogHtml('<h1 class="ql-align-center">Intro</h1><h2>Part</h2><p>x</p>', "Dogs");
    expect(out).toBe('<h2 class="ql-align-center">Intro</h2><h3>Part</h3><p>x</p>');
  });

  it("adds alt text to images that have none and keeps existing alt", () => {
    const out = prepareBlogHtml('<p><img src="a.png"><img src="b.png" alt="A puppy"><img src="c.png" alt=" "></p>', "Small dogs");
    expect(out).toContain('alt="Illustration 1 for “Small dogs”"');
    expect(out).toContain('alt="A puppy"');
    expect(out).toContain('alt="Illustration 3 for “Small dogs”"');
  });

  it("returns empty input unchanged", () => {
    expect(prepareBlogHtml("", "x")).toBe("");
    expect(prepareBlogHtml(null, "x")).toBe("");
  });
});
