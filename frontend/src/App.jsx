import { useEffect, useState } from "react";
import { App as CapacitorApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import {
  clearAuthSession,
  fetchCurrentUser,
  fetchHealth,
  getAuthToken,
  getStoredUser,
} from "./api/client";
import { Layout } from "./components/Layout";
import { AuthPage } from "./pages/AuthPage";
import { DistrictDetailsPage } from "./pages/DistrictDetailsPage";
import { HistoricalDataPage } from "./pages/HistoricalDataPage";
import { LandingPage } from "./pages/LandingPage";
import { ModelInfoPage } from "./pages/ModelInfoPage";
import { OverviewPage } from "./pages/OverviewPage";
import { RainfallAnalyticsPage } from "./pages/RainfallAnalyticsPage";
import { ReportsPage } from "./pages/ReportsPage";
import { RiskMapPage } from "./pages/RiskMapPage";
import { SimulationPage } from "./pages/SimulationPage";

const ADMIN_ONLY_PAGES = new Set(["overview", "historical", "simulation", "model"]);

export default function App() {
  const [activePage, setActivePage] = useState("landing");
  const [selectedStationId, setSelectedStationId] = useState("MH-GOD-01");
  const [health, setHealth] = useState(null);
  const [user, setUser] = useState(() => getStoredUser());

  useEffect(() => {
    fetchHealth()
      .then(setHealth)
      .catch(() => setHealth(null));
  }, [activePage]);

  // Verify stored token on startup
  useEffect(() => {
    if (!getAuthToken()) return;
    fetchCurrentUser()
      .then((res) => {
        if (res?.user) setUser(res.user);
      })
      .catch(() => {
        clearAuthSession();
        setUser(null);
      });
  }, []);

  // Handle Android hardware back button inside Capacitor
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined;
    let listenerHandle;
    CapacitorApp.addListener("backButton", () => {
      setActivePage((current) => {
        if (current !== "landing") {
          return "landing";
        }
        CapacitorApp.exitApp();
        return current;
      });
    }).then((handle) => {
      listenerHandle = handle;
    });
    return () => {
      if (listenerHandle) listenerHandle.remove();
    };
  }, []);

  function navigateSafely(targetPage) {
    if (targetPage === "landing" || targetPage === "auth") {
      setActivePage(targetPage);
      return;
    }
    if (!user) {
      setActivePage("auth");
      return;
    }
    if (ADMIN_ONLY_PAGES.has(targetPage) && user.role !== "admin") {
      setActivePage("map");
      return;
    }
    setActivePage(targetPage);
  }

  function handleAuthSuccess(loggedInUser) {
    setUser(loggedInUser);
    setActivePage(loggedInUser?.role === "admin" ? "overview" : "map");
  }

  function handleLogout() {
    clearAuthSession();
    setUser(null);
    setActivePage("landing");
  }

  function handleSelectStationPage(stationId) {
    setSelectedStationId(stationId);
    navigateSafely("details");
  }

  if (activePage === "landing") {
    return (
      <LandingPage
        health={health}
        user={user}
        onNavigate={navigateSafely}
      />
    );
  }

  if (activePage === "auth" || !user) {
    return (
      <AuthPage
        onAuthSuccess={handleAuthSuccess}
        onBackHome={() => setActivePage("landing")}
      />
    );
  }

  return (
    <Layout
      activePage={activePage}
      onNavigate={navigateSafely}
      onSelectStation={handleSelectStationPage}
      health={health}
      user={user}
      onLogout={handleLogout}
    >
      {activePage === "overview" && user.role === "admin" && (
        <OverviewPage onSelectStationPage={handleSelectStationPage} />
      )}
      {activePage === "map" && (
        <RiskMapPage onSelectStationPage={handleSelectStationPage} />
      )}
      {activePage === "details" && (
        <DistrictDetailsPage initialStationId={selectedStationId} />
      )}
      {activePage === "analytics" && <RainfallAnalyticsPage />}
      {activePage === "reports" && <ReportsPage user={user} />}
      {activePage === "historical" && user.role === "admin" && (
        <HistoricalDataPage />
      )}
      {activePage === "simulation" && user.role === "admin" && (
        <SimulationPage />
      )}
      {activePage === "model" && user.role === "admin" && <ModelInfoPage />}
    </Layout>
  );
}
