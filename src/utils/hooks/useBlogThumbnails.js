import { useEffect, useState } from "react";
import { getBlogThumbnailUrl } from "../Functions/Blogs/getBlogThumbnailUrl";
import { forEachWithConcurrency } from "../Functions/Others/forEachWithConcurrency";

const THUMBNAIL_FETCH_CONCURRENCY = 4;

/**
 * Thumbnails for a blog list, resolved progressively (a few at a time) so the list renders
 * immediately instead of waiting for every blog's HTML. Returns `{ [uid]: url }`.
 */
export const useBlogThumbnails = (blogs, defaultThumbnail) => {
  const [thumbnails, setThumbnails] = useState({});

  useEffect(() => {
    let cancelled = false;
    setThumbnails({});
    forEachWithConcurrency(blogs, THUMBNAIL_FETCH_CONCURRENCY, async (blog) => {
      const url = await getBlogThumbnailUrl(blog, defaultThumbnail);
      if (!cancelled && blog?.uid) {
        setThumbnails((prev) => ({ ...prev, [blog.uid]: url }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [blogs, defaultThumbnail]);

  return thumbnails;
};
