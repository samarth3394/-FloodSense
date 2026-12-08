import { useEffect, useState } from "react";
import { App as CapacitorApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { fetchHealth } from "./api/client";
import { Layout } from "./components/Layout";
import { DistrictDetailsPage } from "./pages/DistrictDetailsPage";
import { HistoricalDataPage } from "./pages/HistoricalDataPage";
import { LandingPage } from "./pages/LandingPage";
import { ModelInfoPage } from "./pages/ModelInfoPage";
import { OverviewPage } from "./pages/OverviewPage";
import { RainfallAnalyticsPage } from "./pages/RainfallAnalyticsPage";
import { RiskMapPage } from "./pages/RiskMapPage";
import { SimulationPage } from "./pages/SimulationPage";

export default function App() {
  const [activePage, setActivePage] = useState("landing");
  const [selectedStationId, setSelectedStationId] = useState("MH-GOD-01");
  const [health, setHealth] = useState(null);

  useEffect(() => {
    fetchHealth()
      .then(setHealth)
      .catch(() => setHealth(null));
  }, [activePage]);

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

  function handleSelectStationPage(stationId) {
    setSelectedStationId(stationId);
    setActivePage("details");
  }

  if (activePage === "landing") {
    return <LandingPage health={health} onNavigate={setActivePage} />;
  }

  return (
    <Layout
      activePage={activePage}
      onNavigate={setActivePage}
      onSelectStation={handleSelectStationPage}
      health={health}
    >
      {activePage === "overview" && (
        <OverviewPage onSelectStationPage={handleSelectStationPage} />
      )}
      {activePage === "map" && (
        <RiskMapPage onSelectStationPage={handleSelectStationPage} />
      )}
      {activePage === "details" && (
        <DistrictDetailsPage initialStationId={selectedStationId} />
      )}
      {activePage === "analytics" && <RainfallAnalyticsPage />}
      {activePage === "historical" && <HistoricalDataPage />}
      {activePage === "simulation" && <SimulationPage />}
      {activePage === "model" && <ModelInfoPage />}
    </Layout>
  );
}
