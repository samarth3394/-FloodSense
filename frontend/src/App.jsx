import { useEffect, useState } from "react";
import { App as CapacitorApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { StatusBar, Style } from "@capacitor/status-bar";
import {
  clearAuthSession,
  fetchCurrentUser,
  fetchHealth,
  getAuthToken,
  getStoredUser,
  saveAuthSession,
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
const ACTIVE_PAGE_KEY = "floodsense_active_page";

function getInitialPage(storedUser) {
  try {
    const saved = localStorage.getItem(ACTIVE_PAGE_KEY);
    if (!saved || saved === "landing" || saved === "auth") {
      return "landing";
    }
    if (!storedUser) {
      return "landing";
    }
    if (ADMIN_ONLY_PAGES.has(saved) && storedUser.role !== "admin") {
      return "map";
    }
    return saved;
  } catch {
    return "landing";
  }
}

export default function App() {
  const [user, setUser] = useState(() => getStoredUser());
  const [activePage, setActivePage] = useState(() => getInitialPage(getStoredUser()));
  const [selectedStationId, setSelectedStationId] = useState("MH-GOD-01");
  const [health, setHealth] = useState(null);

  useEffect(() => {
    try {
      localStorage.setItem(ACTIVE_PAGE_KEY, activePage);
    } catch {
      // ignore storage errors
    }
  }, [activePage]);

  useEffect(() => {
    fetchHealth()
      .then(setHealth)
      .catch(() => setHealth(null));
  }, [activePage]);

  // Verify stored token on startup without logging out on transient network errors
  useEffect(() => {
    const token = getAuthToken();
    if (!token) return;
    fetchCurrentUser()
      .then((res) => {
        if (res?.user) {
          setUser(res.user);
          saveAuthSession(token, res.user);
        }
      })
      .catch((err) => {
        if (err?.status === 401 || err?.status === 403) {
          clearAuthSession();
          setUser(null);
          setActivePage("landing");
        }
      });
  }, []);

  // Configure Android StatusBar so content never overlaps the system clock/notch
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});
    StatusBar.setBackgroundColor({ color: "#101d14" }).catch(() => {});
    StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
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
        onLogout={handleLogout}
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
