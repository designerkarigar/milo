import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { getBlogByID } from "../../utils/Functions/Blogs/getBlogByID";
import { StyledBlogView } from "./styledComponent";
import { QuillViewer } from "../../components/QuillViewer/QuillViewer";
import { fetchContent } from "../../utils/Functions/Blogs/fetchContent";
import { FadeLoader } from "react-spinners";
import Footer from "../../components/Footer/index";
import NewNavbar from "../../components/Navbar";
import { getPastelColorForKey } from "../../utils/Functions/Others/getPastelColorForKey";
import { prepareBlogHtml } from "../../utils/Functions/Blogs/prepareBlogHtml";
import { SEO } from "../../components/SEO";

function decodeBase64Html(base64Text) {
  if (!base64Text || typeof base64Text !== "string") return "";
  try {
    return decodeURIComponent(escape(atob(base64Text)));
  } catch {
    try {
      return atob(base64Text);
    } catch {
      return "";
    }
  }
}

export const BlogView = () => {
  const [loading, setLoading] = useState(true);
  const [value, setValue] = useState("");
  const [blogTitle, setBlogTitle] = useState("");
  const [titleColor, setTitleColor] = useState(getPastelColorForKey(""));
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const id = searchParams.get("id");

  useEffect(() => {
    if (id !== "0") {
      const getData = async () => {
        try {
          setLoading(true);
          const data = await getBlogByID(id);
          setBlogTitle(data?.title || "Blog");
          setTitleColor(getPastelColorForKey(data?.uid || data?.title || id));
          const photo =
            data?.photos?.find((item) => item?.type === "content") ||
            data?.photos?.[0];
          const inlineHtml =
            decodeBase64Html(data?.content) || decodeBase64Html(photo?.image);
          if (inlineHtml) {
            setLoading(false);
            setValue(prepareBlogHtml(inlineHtml, data?.title));
            return;
          }

          if (!photo?.url) {
            throw new Error("Blog content file is missing");
          }
          const content = await fetchContent(photo.url);
          setLoading(false);
          setValue(prepareBlogHtml(content, data?.title));
        } catch (error) {
          setLoading(false);
          alert("check your internet connection");
          console.log(error);
        }
      };
      getData();
    }
  }, [id]);

  return (
    <>
      {blogTitle ? <SEO title={`${blogTitle} | Milo Pet Care Blog`} description={`${blogTitle} — read it on the Milo pet care blog.`} /> : null}
      <StyledBlogView>
        <div className="blogview-nav-con">
          <NewNavbar />
        </div>
        {loading ? (
          <div className="blog-fade-loader">
            <FadeLoader />
          </div>
        ) : (
          <>
            <h1 className="blog-title" style={{ color: titleColor }}>
              {blogTitle}
            </h1>
            <QuillViewer id="editor" className="editor" html={value} />
          </>
        )}
      </StyledBlogView>
      <Footer />
    </>
  );
};
