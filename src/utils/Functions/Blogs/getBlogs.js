import axios from "axios";
import { BaseUrl } from "../../Constants/Url";
import { apiErrorMessage } from "../Api/apiClient";

export const getBlogs = async () => {
  try {
    const blogs = await axios.get(
      BaseUrl + `/web/blogs?userQueryFilter=true&pageSize=999999`
    );

    console.log(blogs);
    const { record } = blogs.data.response;
    return record;
  } catch (error) {
    alert("network error");
    throw new Error(apiErrorMessage(error, "Something went wrong. Please try again."));
  }
};
