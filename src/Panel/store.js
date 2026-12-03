import { createStore } from "redux";

// Below CoreUI's lg breakpoint (992px) the sidebar is an overlay: starting it open covered the page with its backdrop
// and fought CoreUI's own mobile auto-hide (render loop: "Maximum update depth exceeded").
const SIDEBAR_DOCKED_QUERY = "(min-width: 992px)";

const initialState = {
  sidebarShow: typeof window === "undefined" || !window.matchMedia ? true : window.matchMedia(SIDEBAR_DOCKED_QUERY).matches,
};

const changeState = (state = initialState, { type, ...rest }) => {
  switch (type) {
    case "set":
      return { ...state, ...rest };
    default:
      return state;
  }
};

const store = createStore(changeState);
export default store;
