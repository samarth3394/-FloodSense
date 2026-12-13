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

const AUTH_TOKEN_KEY = "floodsense_auth_token";
const AUTH_USER_KEY = "floodsense_auth_user";

export function getAuthToken() {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(AUTH_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveAuthSession(token, user) {
  try {
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
    if (user) localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
  } catch {
    // ignore storage errors
  }
}

export function clearAuthSession() {
  try {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(AUTH_USER_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function apiRequest(endpoint, options = {}) {
  const url = `${API_BASE_URL}${endpoint}`;
  const token = getAuthToken();
  const method = (options.method || "GET").toUpperCase();
  const config = {
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
    ...options,
  };

  const maxAttempts = method === "GET" ? 3 : 1;
  let response;
  let lastNetworkErr = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      response = await fetch(url, config);
      if (
        method === "GET" &&
        [502, 503, 504].includes(response.status) &&
        attempt < maxAttempts
      ) {
        await new Promise((r) => setTimeout(r, 3000));
        continue;
      }
      lastNetworkErr = null;
      break;
    } catch (networkErr) {
      lastNetworkErr = networkErr;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 3000));
        continue;
      }
    }
  }

  if (lastNetworkErr || !response) {
    const isMobileLocalhost =
      Capacitor.isNativePlatform() && API_BASE_URL.includes("localhost");
    throw new ApiError(
      isMobileLocalhost
        ? "Mobile app cannot reach localhost:8000. Configure VITE_API_BASE_URL to your deployed HTTPS backend or PC LAN IP."
        : "Cannot reach FloodSense FastAPI backend. Ensure the server is running on port 8000.",
      0,
      "NETWORK_ERROR",
      lastNetworkErr?.message || null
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
export const sendTestWhatsAppAlert = (payload) =>
  apiRequest("/alerts/test", {
    method: "POST",
    body: JSON.stringify(payload),
  });

// Automatic Monitoring
export const fetchMonitoringStatus = (limit = 5) =>
  apiRequest(`/monitoring/status${toQueryString({ limit })}`);

export const triggerMonitoringCycle = () =>
  apiRequest("/monitoring/trigger", { method: "POST" });

// Authentication (Citizen & Admin)
export const registerUser = (payload) =>
  apiRequest("/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const loginUser = (payload) =>
  apiRequest("/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const fetchCurrentUser = () => apiRequest("/auth/me");

// Citizen Flood / SOS Reports
export const submitFloodReport = (payload) =>
  apiRequest("/reports", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const fetchMyReports = () => apiRequest("/reports/my");
export const fetchAllReports = () => apiRequest("/reports");
export const updateReportStatus = (reportId, status) =>
  apiRequest(`/reports/${reportId}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
