import React from "react";
import CIcon from "@coreui/icons-react";
import { CNavGroup, CNavItem, CNavTitle } from "@coreui/react";
import {
  cilPencil,
  cilPuzzle,
  cilSpeedometer,
  cilCat,
  cilChildFriendly,
  cilBusAlt,
  cilUser,
  cilHistory,
  cilList,
  cilLocationPin,
  cilImage,
  cilWarning,
  cilShieldAlt,
  cilBullhorn,
  cilStorage,
  cilTask,
  cilCalendar,
  cilSettings,
} from "@coreui/icons";

// Pet registration + insurance work (agents and admins).
const petServicesNav = [
  {
    component: CNavTitle,
    name: "Pet services",
  },
  {
    component: CNavItem,
    name: "Work queue",
    to: "/dashboard/pet-services/queue",
    icon: <CIcon icon={cilTask} customClassName="nav-icon" />,
  },
  {
    component: CNavItem,
    name: "Appointments desk",
    to: "/dashboard/pet-services/appointments",
    icon: <CIcon icon={cilCalendar} customClassName="nav-icon" />,
  },
];

export const getNavConfig = (role) => {
  if (role === "agent") return petServicesNav;

  const nav = [
    {
      component: CNavItem,
      name: "Dashboard",
      to: "/dashboard",
      icon: <CIcon icon={cilSpeedometer} customClassName="nav-icon" />,
    },
  ];

  const master_nav = [
    {
      component: CNavItem,
      name: "Dashboard",
      to: "/dashboard",
      icon: <CIcon icon={cilSpeedometer} customClassName="nav-icon" />,
    },
    {
      component: CNavTitle,
      name: "Master Controls",
    },
    {
      component: CNavItem,
      name: "Vets",
      to: "/dashboard/all-vets",
      icon: <CIcon icon={cilPencil} customClassName="nav-icon" />,
    },
    {
      component: CNavItem,
      name: "Creches",
      to: "/dashboard/all-creche",
      icon: <CIcon icon={cilChildFriendly} customClassName="nav-icon" />,
    },
    {
      component: CNavItem,
      name: "Service Providers",
      to: "/dashboard/all-serviceProviders",
      icon: <CIcon icon={cilBusAlt} customClassName="nav-icon" />,
    },
    {
      component: CNavItem,
      name: "NGO",
      to: "/dashboard/all-ngo",
      icon: <CIcon icon={cilPencil} customClassName="nav-icon" />,
    },
    {
      component: CNavItem,
      name: "Places",
      to: "/dashboard/all-places",
      icon: <CIcon icon={cilLocationPin} customClassName="nav-icon" />,
    },
    {
      component: CNavItem,
      name: "Activists",
      to: "/dashboard/all-activists",
      icon: <CIcon icon={cilUser} customClassName="nav-icon" />,
    },
    {
      component: CNavItem,
      name: "Pet shops",
      to: "/dashboard/all-shops",
      icon: <CIcon icon={cilStorage} customClassName="nav-icon" />,
    },
    {
      component: CNavItem,
      name: "User",
      to: "/dashboard/all-user",
      icon: <CIcon icon={cilUser} customClassName="nav-icon" />,
    },

    ...petServicesNav,
    {
      component: CNavItem,
      name: "Pet services setup",
      to: "/dashboard/pet-services/settings",
      icon: <CIcon icon={cilSettings} customClassName="nav-icon" />,
    },
    {
      component: CNavTitle,
      name: "Trust & Safety",
    },
    {
      component: CNavItem,
      name: "Community posts",
      to: "/dashboard/community",
      icon: <CIcon icon={cilImage} customClassName="nav-icon" />,
    },
    {
      component: CNavItem,
      name: "Places to review",
      to: "/dashboard/places-review",
      icon: <CIcon icon={cilLocationPin} customClassName="nav-icon" />,
    },
    {
      component: CNavItem,
      name: "Reported users",
      to: "/dashboard/reports",
      icon: <CIcon icon={cilWarning} customClassName="nav-icon" />,
    },
    {
      component: CNavItem,
      name: "L&F · claims · adoption",
      to: "/dashboard/oversight",
      icon: <CIcon icon={cilShieldAlt} customClassName="nav-icon" />,
    },
    {
      component: CNavItem,
      name: "Send notification",
      to: "/dashboard/broadcast",
      icon: <CIcon icon={cilBullhorn} customClassName="nav-icon" />,
    },
    {
      component: CNavItem,
      name: "Support view",
      to: "/dashboard/support-view",
      icon: <CIcon icon={cilUser} customClassName="nav-icon" />,
    },
    {
      component: CNavItem,
      name: "Activity log",
      to: "/dashboard/activity",
      icon: <CIcon icon={cilHistory} customClassName="nav-icon" />,
    },
    {
      component: CNavGroup,
      name: "Site Controls",
      to: "/base",
      icon: <CIcon icon={cilPuzzle} customClassName="nav-icon" />,
      items: [
        {
          component: CNavItem,
          name: "Blogs",
          to: "/dashboard/portal_blogs",
        },
        {
          component: CNavItem,
          name: "Events",
          to: "/dashboard/portal_events",
        },
      ],
    },
    {
      component: CNavItem,
      name: "All Bookings",
      to: "/dashboard/all-bookings",
      icon: <CIcon icon={cilList} customClassName="nav-icon" />,
    },
    {
      component: CNavItem,
      name: "Creche Bookings",
      to: "/dashboard/BookingTable?type=creches",
      icon: <CIcon icon={cilCat} customClassName="nav-icon" />,
    },
    {
      component: CNavItem,
      name: "Vet Bookings",
      to: "/dashboard/BookingTable?type=vets",
      icon: <CIcon icon={cilPencil} customClassName="nav-icon" />,
    }
  ];
  if (role === "admin") {
    return master_nav;
  } else {
    return nav;
  }
};

export default getNavConfig;
