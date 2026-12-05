import HomePage from "./pages/Home/index";
import BlogView from "./pages/BlogView/index";
import Blog from "./pages/Blog/index";
import MatchMaking from "./pages/Match-Making/index";
import MatchRequestsPage from "./pages/Match-Making/MatchRequests";
import NotificationsPage from "./pages/Notifications/index";
import NotificationOpenPage from "./pages/Notifications/NotificationOpen";
import ProfilePage from "./pages/Profile/index";
import FavouritesPage from "./pages/Favourites/index";
import PlacesPage from "./pages/Places/index";
import ServicesDirectoryPage from "./pages/Directory/ServicesDirectory";
import NgoDirectoryPage from "./pages/Directory/NgoDirectory";
import ActivistsDirectoryPage from "./pages/Directory/ActivistsDirectory";
import AdoptPage from "./pages/Adoption/Adopt";
import AdoptionRequestsPage from "./pages/Adoption/AdoptionRequests";
import SearchPage from "./pages/Search/Search";
import ListBusinessPage from "./pages/Listings/ListBusiness";
import MyListingsPage from "./pages/Listings/MyListings";
import ProviderBookingsPage from "./pages/ProviderBookings/ProviderBookings";
import CatalogManagerPage from "./pages/Listings/CatalogManager";
import CommunityPage from "./pages/Community/Community";
import VetsPage from "./pages/Vets/index";
import DayCare from "./pages/DayCare/index";
import MarketPlace from "./pages/Market/Marketplace";
import PrivacyPolicy from "./pages/PrivacyPolicy/index";
import NoInternetPage from "./pages/SinglePages/NoInternetPage";
import Terms from "./pages/Terms/index";
import DeleteAccount from "./pages/DeleteAccount/index";
import Events from "./pages/Events/index";
import PortalBlogs from "./pages/Portal/PortalBlogs";
import PortalView from "./pages/PortalView/index";
import MyPetsPage from "./pages/MyPets/index";
import PetProfilePage from "./pages/PetProfile/index";
import AddPetCapture from "./pages/AddPetCapture/index";
import AddPetName from "./pages/AddPetName/index";
import AddPetProfile from "./pages/AddPetProfile/index";
import LostFoundPage from "./pages/LostFound/index";
import LostFoundReportPage from "./pages/LostFound/LostFoundReport";
import LostFoundDetailsPage from "./pages/LostFound/LostFoundDetails";
import LostFoundSightingPage from "./pages/LostFound/LostFoundSighting";
import LostFoundSightingDetailPage from "./pages/LostFound/LostFoundSightingDetailPage";
import LostFoundMatchRequestsHubPage from "./pages/LostFound/LostFoundMatchRequestsHub";
import LostFoundMatchChatStubPage from "./pages/LostFound/LostFoundMatchChatStub";
import MyBookingsPage from "./pages/MyBookings/index";
import PetInsuranceHubPage from "./pages/PetInsurance/PetInsuranceHub";
import PetJourneyPage from "./pages/PetInsurance/PetJourney";
import BookingCheckoutPage from "./pages/BookingCheckout/index";
import VetBookingCheckoutPage from "./pages/VetBookingCheckout/index";
import PanelLogin from "./Panel/pages/Login";
import Dashboard from "./Panel/pages/Dashboard";
import MasterTable from "./Panel/pages/MasterTable";
import AllBookings from "./Panel/pages/AllBookings";
import EventView from "./pages/SinglePages/EventView";
import PortalEvents from "./pages/Portal/PortalEvents";
import ManageUser from "./Panel/pages/ManageUser";
import BookingTable from "./Panel/pages/BookingTable";
import AllBookingsTable from "./Panel/pages/AllBookingsTable";
import DetailPage from "./Panel/pages/DetailPage";
import ZealModeration from "./Panel/pages/ZealModeration";
import ReportsQueue from "./Panel/pages/ReportsQueue";
import Oversight from "./Panel/pages/Oversight";
import BroadcastConsole from "./Panel/pages/BroadcastConsole";
import DirectoryAdmin from "./Panel/pages/DirectoryAdmin";
import SupportView from "./Panel/pages/SupportView";
import ActivityLog from "./Panel/pages/ActivityLog";
import AgentQueue from "./Panel/pages/PetServices/AgentQueue";
import RegistrationDetail from "./Panel/pages/PetServices/RegistrationDetail";
import ApplicationDetail from "./Panel/pages/PetServices/ApplicationDetail";
import AppointmentsDesk from "./Panel/pages/PetServices/AppointmentsDesk";
import PetServicesSettings from "./Panel/pages/PetServices/PetServicesSettings";

export const routesConfig = [
  {
    path: "/",
    Component: HomePage,
  },
  {
    path: "/home",
    Component: HomePage,
  },
  {
    path: "/blogs",
    Component: Blog,
  },
  {
    path: "/blogview",
    Component: BlogView,
  },
  {
    path: "/match-making",
    Component: MatchMaking,
  },
  {
    path: "/match-making/requests",
    Component: MatchRequestsPage,
  },
  {
    path: "/notifications",
    Component: NotificationsPage,
  },
  {
    path: "/notifications/open",
    Component: NotificationOpenPage,
  },
  {
    path: "/profile",
    Component: ProfilePage,
  },
  {
    path: "/favourites",
    Component: FavouritesPage,
  },
  {
    path: "/places",
    Component: PlacesPage,
  },
  {
    path: "/pet-services",
    Component: ServicesDirectoryPage,
  },
  {
    path: "/ngos",
    Component: NgoDirectoryPage,
  },
  {
    path: "/activists",
    Component: ActivistsDirectoryPage,
  },
  {
    path: "/adopt",
    Component: AdoptPage,
  },
  {
    path: "/adoption-requests",
    Component: AdoptionRequestsPage,
  },
  {
    path: "/search",
    Component: SearchPage,
  },
  {
    path: "/list-your-business",
    Component: ListBusinessPage,
  },
  {
    path: "/my-listings",
    Component: MyListingsPage,
  },
  {
    path: "/provider-bookings",
    Component: ProviderBookingsPage,
  },
  {
    path: "/my-listings/catalog/:marketId",
    Component: CatalogManagerPage,
  },
  {
    path: "/community",
    Component: CommunityPage,
  },
  {
    path: "/vets",
    Component: VetsPage,
  },
  {
    path: "/daycare",
    Component: DayCare,
  },
  {
    path: "/marketplace",
    Component: MarketPlace,
  },
  {
    path: "/privacy_policy",
    Component: PrivacyPolicy,
  },
  {
    path: "/privacy-policy",
    Component: PrivacyPolicy,
  },
  {
    path: "/no_internet",
    Component: NoInternetPage,
  },
  {
    path: "/terms",
    Component: Terms,
  },
  {
    path: "/terms-and-conditions",
    Component: Terms,
  },
  {
    path: "/delete-account",
    Component: DeleteAccount,
  },
  {
    path: "events",
    Component: Events,
  },
  {
    path: "/my-pets",
    Component: MyPetsPage,
  },
  {
    path: "/my-bookings",
    Component: MyBookingsPage,
  },
  {
    path: "/pet-insurance",
    Component: PetInsuranceHubPage,
  },
  {
    path: "/pet-insurance/:petId",
    Component: PetJourneyPage,
  },
  {
    path: "/pet/:petId",
    Component: PetProfilePage,
  },
  {
    path: "/add-pet/capture",
    Component: AddPetCapture,
  },
  {
    path: "/add-pet/name",
    Component: AddPetName,
  },
  {
    path: "/add-pet/profile",
    Component: AddPetProfile,
  },
  {
    path: "/lost-found",
    Component: LostFoundPage,
  },
  {
    path: "/lost-found/report",
    Component: LostFoundReportPage,
  },
  {
    path: "/lost-found/match-requests",
    Component: LostFoundMatchRequestsHubPage,
  },
  {
    path: "/lost-found/match-room/:roomId",
    Component: LostFoundMatchChatStubPage,
  },
  {
    path: "/lost-found/:reportId/sighting",
    Component: LostFoundSightingPage,
  },
  {
    path: "/lost-found/:uid/sightings/:sightingUid",
    Component: LostFoundSightingDetailPage,
  },
  {
    path: "/lost-found/:uid",
    Component: LostFoundDetailsPage,
  },
  {
    path: "/booking-checkout",
    Component: BookingCheckoutPage,
  },
  {
    path: "/vet-booking-checkout",
    Component: VetBookingCheckoutPage,
  },
];

export const ProtectedRoutesConfig = [
  {
    access: "allow",
    path: "login",
    Component: PanelLogin,
  },
];

export const DashboardRoutesConfig = [
  {
    path: "nopage",
    Component: NoInternetPage,
  },
  {
    path: "/",
    Component: Dashboard,
  },
];

export const dashboardRoutesConfig = [
  {
    path: "/dashboard/",
    Component: Dashboard,
  },
  {
    path: "/dashboard/portal_blogs",
    Component: PortalBlogs,
  },
  {
    path: "/dashboard/portal_events",
    Component: PortalEvents,
  },
  {
    path: "/dashboard/all-vets",
    Component: () => {
      return <MasterTable type="vets" />;
    },
  },
  {
    path: "/dashboard/all-creche",
    Component: () => {
      return <MasterTable type="creche" />;
    },
  },
  {
    path: "/dashboard/all-serviceProviders",
    Component: () => {
      return <MasterTable type="serviceProviders" />;
    },
  },
  {
    path: "/dashboard/all-ngo",
    Component: () => {
      return <MasterTable type="ngo" />;
    },
  },
  {
    path: "/dashboard/all-places",
    Component: () => {
      return <MasterTable type="places" />;
    },
  },
  {
    path: "/dashboard/places-review",
    Component: () => {
      return <MasterTable type="placesPending" />;
    },
  },
  {
    path: "/dashboard/all-activists",
    Component: () => {
      return <DirectoryAdmin type="activists" />;
    },
  },
  {
    path: "/dashboard/all-shops",
    Component: () => {
      return <DirectoryAdmin type="market" />;
    },
  },
  {
    path: "/dashboard/all-user",
    Component: () => {
      return <MasterTable type="users" />;
    },
  },
  {
    path: "/dashboard/BookingTable",
    Component: BookingTable,
  },
  {
    path: "/dashboard/community",
    Component: ZealModeration,
  },
  {
    path: "/dashboard/reports",
    Component: ReportsQueue,
  },
  {
    path: "/dashboard/oversight",
    Component: Oversight,
  },
  {
    path: "/dashboard/broadcast",
    Component: BroadcastConsole,
  },
  {
    path: "/dashboard/support-view",
    Component: SupportView,
  },
  {
    path: "/dashboard/activity",
    Component: ActivityLog,
  },
  // Pet registration + insurance (agents and admins; setup is admin-only).
  {
    path: "/dashboard/pet-services/queue",
    Component: AgentQueue,
  },
  {
    path: "/dashboard/pet-services/registration",
    Component: RegistrationDetail,
  },
  {
    path: "/dashboard/pet-services/application",
    Component: ApplicationDetail,
  },
  {
    path: "/dashboard/pet-services/appointments",
    Component: AppointmentsDesk,
  },
  {
    path: "/dashboard/pet-services/settings",
    Component: PetServicesSettings,
  },
  {
    path: "/dashboard/all-bookings",
    Component: AllBookingsTable,
  },
  {
    path: "/dashboard/DetailPage",
    Component: DetailPage,
  },
  {
    path: "/dashboard/bookingDetail",
    Component: AllBookings,
  },
  {
    path: "/dashboard/manage_user",
    Component: ManageUser,
  },
  {
    path: "/dashboard/EventsView",
    Component: EventView,
  },
  {
    path: "/dashboard/BlogView",
    Component: PortalView,
  },
];
