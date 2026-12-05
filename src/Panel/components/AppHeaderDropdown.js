import React, { useEffect, useState } from "react";
import {
  CAvatar,
  CDropdown,
  CDropdownDivider,
  CDropdownHeader,
  CDropdownItem,
  CDropdownMenu,
  CDropdownToggle,
} from "@coreui/react";
import { cilLockLocked } from "@coreui/icons";
import CIcon from "@coreui/icons-react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { _Logout } from "../../utils/Functions/Authentication/_Logout";
import { loggedInUser } from "../../utils/Functions/Users/loggedInUser";
import defaultAvatar from "../../images/Default_pfp.svg.png";

// Reads return profilePhoto as a photo object ({ url, … }); older records stored a plain URL.
const pickAvatarUrl = (user) =>
  (typeof user?.profilePhoto === "string" ? user.profilePhoto : user?.profilePhoto?.url) ||
  user?.photos?.find((photo) => photo?.isProfile)?.url ||
  user?.photos?.[0]?.url ||
  defaultAvatar;

export const AppHeaderDropdown = () => {
  const navigate = useNavigate();

  const [userInfo, setUserInfo] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const user = await loggedInUser();
        if (!cancelled) setUserInfo(user);
      } catch {
        // Avatar falls back to the default image.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogout = async () => {
    try {
      await _Logout();
      navigate("/home");
    } catch (error) {
      toast.error(`We couldn't sign you out: ${error?.message || error}`);
    }
  };
  return (
    <CDropdown variant="nav-item">
      {/* `custom` toggle: CoreUI's nav-item toggle is an <a href="#"> without a name; ours is a real, named button
          (CoreUI adds the click handler, aria-expanded and ref). The avatar image is decorative. */}
      <CDropdownToggle custom caret={false}>
        <button type="button" className="nav-link py-0 border-0 bg-transparent" aria-label="Account menu" aria-haspopup="menu">
          <CAvatar size="md">
            <img className="avatar-img" src={pickAvatarUrl(userInfo)} alt="" />
          </CAvatar>
        </button>
      </CDropdownToggle>
      <CDropdownMenu className="pt-0" placement="bottom-end">
        {/* <CDropdownHeader className="bg-light fw-semibold py-2">
          Account
        </CDropdownHeader>
        <CDropdownItem href="#">
          <CIcon icon={cilBell} className="me-2" />
          Updates
          <CBadge color="info" className="ms-2">
            42
          </CBadge>
        </CDropdownItem> */}
        {/* <CDropdownItem href="#">
          <CIcon icon={cilEnvelopeOpen} className="me-2" />
          Messages
          <CBadge color="success" className="ms-2">
            42
          </CBadge>
        </CDropdownItem> */}
        {/* <CDropdownItem href="#">
          <CIcon icon={cilTask} className="me-2" />
          Tasks
          <CBadge color="danger" className="ms-2">
            42
          </CBadge>
        </CDropdownItem> */}
        {/* <CDropdownItem href="#">
          <CIcon icon={cilCommentSquare} className="me-2" />
          Comments
          <CBadge color="warning" className="ms-2">
            42
          </CBadge>
        </CDropdownItem> */}
        <CDropdownHeader className="bg-light fw-semibold py-2">
          Settings
        </CDropdownHeader>
        {/* <CDropdownItem href="#">
          <CIcon icon={cilUser} className="me-2" />
          Profile
        </CDropdownItem> */}
        {/* <CDropdownItem href="#">
          <CIcon icon={cilSettings} className="me-2" />
          Settings
        </CDropdownItem> */}
        {/* <CDropdownItem href="#">
          <CIcon icon={cilCreditCard} className="me-2" />
          Payments
          <CBadge color="secondary" className="ms-2">
            42
          </CBadge>
        </CDropdownItem>
        <CDropdownItem href="#">
          <CIcon icon={cilFile} className="me-2" />
          Projects
          <CBadge color="primary" className="ms-2">
            42
          </CBadge>
        </CDropdownItem> */}
        <CDropdownDivider />
        <CDropdownItem component="button" type="button" onClick={handleLogout}>
          <CIcon icon={cilLockLocked} className="me-2" />
          LogOut
        </CDropdownItem>
      </CDropdownMenu>
    </CDropdown>
  );
};

export default AppHeaderDropdown;
