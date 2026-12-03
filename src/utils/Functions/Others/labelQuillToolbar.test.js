import { labelQuillToolbar, quillControlName } from "./labelQuillToolbar";

describe("labelQuillToolbar", () => {
  it("names buttons from their format class and value", () => {
    const bar = document.createElement("div");
    bar.innerHTML = `
      <button class="ql-bold"></button>
      <button class="ql-list" value="ordered"></button>
      <button class="ql-list" value="bullet"></button>
      <button class="ql-link" aria-label="Custom"></button>
      <span class="ql-header ql-picker"><span class="ql-picker-label" role="button"></span></span>`;
    labelQuillToolbar(bar);
    const names = [...bar.querySelectorAll("button, .ql-picker-label")].map((el) => el.getAttribute("aria-label"));
    expect(names).toEqual(["Bold", "Numbered list", "Bulleted list", "Custom", "Heading"]);
  });

  it("tolerates a missing toolbar", () => {
    expect(() => labelQuillToolbar(null)).not.toThrow();
  });

  it("describes alignment values", () => {
    expect(quillControlName("align", "center")).toBe("Align center");
    expect(quillControlName("indent", "+1")).toBe("Increase indent");
  });
});
