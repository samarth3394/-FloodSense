from dataclasses import dataclass
from typing import Dict, List, Literal, Optional

BasinName = Literal["Godavari", "Krishna", "Konkan"]


@dataclass(frozen=True)
class WeatherStation:
    """Represents a weather monitoring station in Maharashtra."""

    station_id: str
    name: str
    latitude: float
    longitude: float
    basin: BasinName


# 36 weather stations across Maharashtra's 3 major flood-prone river basins (12 per basin)
MAHARASHTRA_STATIONS: List[WeatherStation] = [
    # --- Godavari Basin (12 stations) ---
    WeatherStation("MH-GOD-01", "Nashik", 19.9975, 73.7898, "Godavari"),
    WeatherStation("MH-GOD-02", "Trimbakeshwar", 19.9322, 73.5306, "Godavari"),
    WeatherStation("MH-GOD-03", "Igatpuri", 19.6967, 73.5625, "Godavari"),
    WeatherStation("MH-GOD-04", "Ahmednagar", 19.0948, 74.7480, "Godavari"),
    WeatherStation("MH-GOD-05", "Chhatrapati Sambhajinagar", 19.8762, 75.3433, "Godavari"),
    WeatherStation("MH-GOD-06", "Paithan", 19.4793, 75.3855, "Godavari"),
    WeatherStation("MH-GOD-07", "Jalna", 19.8347, 75.8816, "Godavari"),
    WeatherStation("MH-GOD-08", "Beed", 18.9891, 75.7601, "Godavari"),
    WeatherStation("MH-GOD-09", "Parbhani", 19.2608, 76.7748, "Godavari"),
    WeatherStation("MH-GOD-10", "Nanded", 19.1383, 77.3210, "Godavari"),
    WeatherStation("MH-GOD-11", "Hingoli", 19.7174, 77.1494, "Godavari"),
    WeatherStation("MH-GOD-12", "Gadchiroli", 20.1809, 80.0015, "Godavari"),

    # --- Krishna Basin (12 stations) ---
    WeatherStation("MH-KRI-01", "Mahabaleshwar", 17.9307, 73.6477, "Krishna"),
    WeatherStation("MH-KRI-02", "Satara", 17.6805, 74.0183, "Krishna"),
    WeatherStation("MH-KRI-03", "Karad", 17.2893, 74.1817, "Krishna"),
    WeatherStation("MH-KRI-04", "Sangli", 16.8524, 74.5815, "Krishna"),
    WeatherStation("MH-KRI-05", "Miraj", 16.8270, 74.6500, "Krishna"),
    WeatherStation("MH-KRI-06", "Kolhapur", 16.7050, 74.2433, "Krishna"),
    WeatherStation("MH-KRI-07", "Ichalkaranji", 16.6912, 74.4605, "Krishna"),
    WeatherStation("MH-KRI-08", "Pune", 18.5204, 73.8567, "Krishna"),
    WeatherStation("MH-KRI-09", "Baramati", 18.1517, 74.5777, "Krishna"),
    WeatherStation("MH-KRI-10", "Solapur", 17.6599, 75.9064, "Krishna"),
    WeatherStation("MH-KRI-11", "Pandharpur", 17.6790, 75.3247, "Krishna"),
    WeatherStation("MH-KRI-12", "Dharashiv", 18.1860, 76.0419, "Krishna"),

    # --- Konkan Basin (12 stations) ---
    WeatherStation("MH-KON-01", "Mumbai Colaba", 18.9067, 72.8147, "Konkan"),
    WeatherStation("MH-KON-02", "Thane", 19.2183, 72.9781, "Konkan"),
    WeatherStation("MH-KON-03", "Kalyan", 19.2403, 73.1305, "Konkan"),
    WeatherStation("MH-KON-04", "Palghar", 19.6967, 72.7699, "Konkan"),
    WeatherStation("MH-KON-05", "Dahanu", 19.9903, 72.7397, "Konkan"),
    WeatherStation("MH-KON-06", "Alibaug", 18.6414, 72.8722, "Konkan"),
    WeatherStation("MH-KON-07", "Mahad", 18.0833, 73.4167, "Konkan"),
    WeatherStation("MH-KON-08", "Chiplun", 17.5333, 73.5167, "Konkan"),
    WeatherStation("MH-KON-09", "Ratnagiri", 16.9902, 73.3120, "Konkan"),
    WeatherStation("MH-KON-10", "Dapoli", 17.7580, 73.1886, "Konkan"),
    WeatherStation("MH-KON-11", "Kudal", 16.0135, 73.6887, "Konkan"),
    WeatherStation("MH-KON-12", "Sawantwadi", 15.9056, 73.8189, "Konkan"),
]

_STATION_INDEX: Dict[str, WeatherStation] = {
    station.station_id: station for station in MAHARASHTRA_STATIONS
}


def get_all_stations() -> List[WeatherStation]:
    """Return all 36 registered Maharashtra weather stations."""
    return list(MAHARASHTRA_STATIONS)


def get_stations_by_basin(basin: BasinName) -> List[WeatherStation]:
    """Return all stations belonging to a specific river basin."""
    return [s for s in MAHARASHTRA_STATIONS if s.basin == basin]


def get_station_by_id(station_id: str) -> Optional[WeatherStation]:
    """Look up a single station by its ID (case-insensitive)."""
    return _STATION_INDEX.get(station_id.strip().upper())
