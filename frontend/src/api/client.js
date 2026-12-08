import { Capacitor } from "@capacitor/core";

const RAW_API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/v1"
).replace(/\/+$/, "");

const API_BASE_URL = RAW_API_BASE_URL.endsWith("/api/v1")
  ? RAW_API_BASE_URL
  : `${RAW_API_BASE_URL}/api/v1`;

export class ApiError extends Error {
  constructor(message, status, code = "API_ERROR", details = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiRequest(endpoint, options = {}) {
  const url = `${API_BASE_URL}${endpoint}`;
  const config = {
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
    ...options,
  };

  let response;
  try {
    response = await fetch(url, config);
  } catch (networkErr) {
    const isMobileLocalhost =
      Capacitor.isNativePlatform() && API_BASE_URL.includes("localhost");
    throw new ApiError(
      isMobileLocalhost
        ? "Mobile app cannot reach localhost:8000. Configure VITE_API_BASE_URL to your deployed HTTPS backend or PC LAN IP."
        : "Cannot reach FloodSense FastAPI backend. Ensure the server is running on port 8000.",
      0,
      "NETWORK_ERROR",
      networkErr?.message || null
    );
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const errorInfo = data?.error || {};
    throw new ApiError(
      errorInfo.message || data?.detail || `Request failed with status ${response.status}`,
      response.status,
      errorInfo.code || "HTTP_ERROR",
      errorInfo.details || null
    );
  }

  return data;
}

function toQueryString(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") {
      qs.append(k, String(v));
    }
  });
  const str = qs.toString();
  return str ? `?${str}` : "";
}

// System Health
export const fetchHealth = () => apiRequest("/health");

// Weather Stations & Data
export const fetchStations = (basin = "") =>
  apiRequest(`/weather/stations${toQueryString({ basin })}`);

export const fetchWeatherData = (params = {}) =>
  apiRequest(`/weather/data${toQueryString(params)}`);

export const fetchLiveStationForecast = (stationId, forecastDays = 7) =>
  apiRequest(`/weather/live/${encodeURIComponent(stationId)}${toQueryString({ forecast_days: forecastDays })}`);

export const collectForecastWeather = (payload = { forecast_days: 7 }) =>
  apiRequest("/weather/collect/forecast", {
    method: "POST",
    body: JSON.stringify(payload),
  });

// District Risk & Multi-Horizon Predictions
export const fetchDistrictRisks = (basin = "") =>
  apiRequest(`/risk/districts${toQueryString({ basin })}`);

export const fetchDistrictRisk = (stationId) =>
  apiRequest(`/risk/districts/${encodeURIComponent(stationId)}`);

export const fetchHorizonPredictions = (horizon, basin = "") =>
  apiRequest(`/predictions/${horizon}${toQueryString({ basin })}`);

// Historical Data
export const fetchHistoricalWeather = (params = {}) =>
  apiRequest(`/historical/weather${toQueryString(params)}`);

export const fetchHistoricalSummary = (basin = "") =>
  apiRequest(`/historical/summary${toQueryString({ basin })}`);

// Scenario Simulation
export const runScenarioSimulation = (payload) =>
  apiRequest("/simulation/run", {
    method: "POST",
    body: JSON.stringify(payload),
  });

// Model Information & Metrics
export const fetchModelInfo = () => apiRequest("/model/info");
export const fetchModelMetrics = () => apiRequest("/model/metrics");

// Alert Subscriptions
export const subscribeToAlerts = (payload) =>
  apiRequest("/alerts/subscribe", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const unsubscribeFromAlerts = (payload) =>
  apiRequest("/alerts/unsubscribe", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const fetchSubscriptions = () => apiRequest("/alerts/subscriptions");
export const fetchAlertHistory = (stationId = "", limit = 20) =>
  apiRequest(`/alerts/history${toQueryString({ station_id: stationId, limit })}`);

// Automatic Monitoring
export const fetchMonitoringStatus = (limit = 5) =>
  apiRequest(`/monitoring/status${toQueryString({ limit })}`);

export const triggerMonitoringCycle = () =>
  apiRequest("/monitoring/trigger", { method: "POST" });
