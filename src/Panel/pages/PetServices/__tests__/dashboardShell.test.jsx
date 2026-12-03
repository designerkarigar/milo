import React from "react";
import fs from "fs";
import path from "path";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import DashboardPage from "../../DashBoardPage";
import Dashboard from "../../Dashboard";
import { getNavConfig } from "../../../_nav";
import { useStaffSession } from "../../../../utils/Functions/PetServices/staffSession";
import { fetchMetrics } from "../../../../utils/Functions/Admin/metricsApi";
import { SESSIONS } from "../testing/fixtures";

jest.mock("../../../../utils/Functions/PetServices/staffSession", () => ({ useStaffSession: jest.fn() }));
jest.mock("../../../../utils/Functions/Admin/metricsApi", () => ({ fetchMetrics: jest.fn() }));
jest.mock("../../../components/index", () => ({
  AppSidebar: ({ role }) => require("react").createElement("nav", { "data-testid": "sidebar" }, role || "none"),
  AppHeader: () => null,
  AppFooter: () => null,
}));

const shell = (url = "/dashboard") =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/dashboard" element={<DashboardPage />}>
          <Route index element={<Dashboard />} />
          <Route path="pet-services/queue" element={<p>queue page</p>} />
          <Route path="reports" element={<p>reports page</p>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
const sessionState = (state) => useStaffSession.mockReturnValue({ loading: false, error: "", session: null, reload: jest.fn(), ...state });

describe("DashboardPage: access by verified role", () => {
  it("while checking: spinner only, empty sidebar", () => {
    sessionState({ loading: true });
    shell("/dashboard/reports");
    expect(screen.queryByText("reports page")).toBeNull();
    expect(screen.getByTestId("sidebar")).toHaveTextContent("none");
  });

  it("no dashboard role: notice with a way back", () => {
    sessionState({ session: { userName: "u", role: "", isStaff: false } });
    shell("/dashboard/reports");
    expect(screen.getByText(/no dashboard role/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to Milo" })).toHaveAttribute("href", "/home");
    expect(screen.queryByText("reports page")).toBeNull();
    expect(screen.getByTestId("sidebar")).toHaveTextContent("none");
  });

  it("check failed: explains recovery and retries", () => {
    const reload = jest.fn();
    sessionState({ error: "Network Error", reload });
    shell("/dashboard/reports");
    expect(screen.getByText(/sign out from the menu at the top right/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(reload).toHaveBeenCalled();
  });

  it.each([["agent", SESSIONS.agent], ["admin", SESSIONS.admin]])("%s: pages render with the matching sidebar", (role, session) => {
    sessionState({ session });
    shell("/dashboard/reports");
    expect(screen.getByText("reports page")).toBeInTheDocument();
    expect(screen.getByTestId("sidebar")).toHaveTextContent(role);
  });

  it("/dashboard: agents go to their queue, admins see the overview", async () => {
    sessionState({ session: SESSIONS.agent });
    const view = shell("/dashboard");
    expect(screen.getByText("queue page")).toBeInTheDocument();
    expect(fetchMetrics).not.toHaveBeenCalled();
    view.unmount();
    fetchMetrics.mockResolvedValue({ cards: [], generatedAt: null });
    sessionState({ session: SESSIONS.admin });
    shell("/dashboard");
    expect(await screen.findByText("Overview")).toBeInTheDocument();
    expect(fetchMetrics).toHaveBeenCalled();
  });
});

describe("sidebar per role", () => {
  const names = (items) => items.map((i) => i.name);
  const links = (items) => items.filter((i) => i.to).map((i) => i.to);

  it("agents: pet services only", () => {
    expect(names(getNavConfig("agent"))).toEqual(["Pet services", "Work queue", "Appointments desk"]);
    expect(links(getNavConfig("agent"))).toEqual(["/dashboard/pet-services/queue", "/dashboard/pet-services/appointments"]);
  });

  it("admins: everything incl. pet services and setup", () => {
    const admin = links(getNavConfig("admin"));
    ["/dashboard/pet-services/queue", "/dashboard/pet-services/appointments", "/dashboard/pet-services/settings", "/dashboard/reports", "/dashboard/all-vets"].forEach((to) => expect(admin).toContain(to));
  });

  it("anyone else: no pet-services links", () => {
    [undefined, "", "user"].forEach((role) => expect(links(getNavConfig(role)).some((to) => to.includes("pet-services"))).toBe(false));
  });
});

describe("routes", () => {
  // routes.js pulls in every public page (and Firebase), so its source is checked instead of importing it.
  const source = fs.readFileSync(path.resolve(__dirname, "../../../../routes.js"), "utf8");
  it.each([
    ["/dashboard/pet-services/queue", "AgentQueue"],
    ["/dashboard/pet-services/registration", "RegistrationDetail"],
    ["/dashboard/pet-services/application", "ApplicationDetail"],
    ["/dashboard/pet-services/appointments", "AppointmentsDesk"],
    ["/dashboard/pet-services/settings", "PetServicesSettings"],
  ])("%s → %s", (route, component) => {
    expect(source).toMatch(new RegExp(`path: "${route}",\\s*Component: ${component},`));
    expect(source).toMatch(new RegExp(`import ${component} from "./Panel/pages/PetServices/${component}";`));
  });

  it("every sidebar link has a route", () => {
    const all = [...getNavConfig("admin"), ...getNavConfig("agent")].filter((i) => i.to && i.to.startsWith("/dashboard/pet-services"));
    all.forEach((i) => expect(source).toContain(`path: "${i.to}"`));
  });
});
