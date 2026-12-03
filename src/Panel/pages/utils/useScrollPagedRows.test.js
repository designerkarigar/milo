import { act, renderHook, waitFor } from "@testing-library/react";
import { useScrollPagedRows } from "./useScrollPagedRows";

const page = (from, count) => Array.from({ length: count }, (_, i) => ({ uid: `u${from + i}` }));

describe("useScrollPagedRows", () => {
  it("loads the first page, then the next on loadMore, and stops at the last page", async () => {
    const loadPage = jest.fn(async (pageNo) => (pageNo === 0 ? { items: page(0, 2), hasMore: true } : { items: page(2, 1), hasMore: false }));
    const { result } = renderHook(() => useScrollPagedRows(loadPage, { pageSize: 2 }));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.rows.map((r) => r.uid)).toEqual(["u0", "u1"]);
    expect(result.current.hasMore).toBe(true);

    await act(() => result.current.loadMore());
    expect(result.current.rows.map((r) => r.uid)).toEqual(["u0", "u1", "u2"]);
    expect(result.current.hasMore).toBe(false);

    await act(() => result.current.loadMore());
    expect(loadPage).toHaveBeenCalledTimes(2);
  });

  it("shares an in-flight request, dedupes rows, and loadAll runs to the end", async () => {
    const loadPage = jest.fn(async (pageNo) => ({ items: [...page(pageNo * 2, 2), { uid: "u0" }], hasMore: pageNo < 3 }));
    const { result } = renderHook(() => useScrollPagedRows(loadPage, { pageSize: 2 }));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await Promise.all([result.current.loadMore(), result.current.loadMore()]);
    });
    expect(loadPage).toHaveBeenCalledTimes(2);

    await act(() => result.current.loadAll());
    expect(loadPage).toHaveBeenCalledTimes(4);
    expect(result.current.rows.map((r) => r.uid)).toEqual(["u0", "u1", "u2", "u3", "u4", "u5", "u6", "u7"]);
  });

  it("pauses after an error until retry", async () => {
    let fail = true;
    const loadPage = jest.fn(async (pageNo) => {
      if (pageNo === 1 && fail) throw new Error("boom");
      return { items: page(pageNo * 2, 2), hasMore: pageNo < 1 };
    });
    const { result } = renderHook(() => useScrollPagedRows(loadPage, { pageSize: 2 }));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(() => result.current.loadMore());
    expect(result.current.error).toBe("boom");
    await act(() => result.current.loadMore());
    expect(loadPage).toHaveBeenCalledTimes(2);

    fail = false;
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.rows).toHaveLength(4));
    expect(result.current.error).toBe("");
  });
});
