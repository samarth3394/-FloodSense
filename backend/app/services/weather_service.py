import asyncio
import csv
from datetime import date, datetime, timezone
import logging
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import httpx

from app.core.config import Settings, get_settings
from app.core.exceptions import ExternalServiceError, ResourceNotFoundError
from app.schemas.weather import (
    BasinType,
    CollectionSummaryResponse,
    StationFailure,
    WeatherDataType,
    WeatherRecord,
)
from app.services.station_registry import (
    WeatherStation,
    get_all_stations,
    get_station_by_id,
    get_stations_by_basin,
)
from app.utils.weather_codes import describe_weather_code

logger = logging.getLogger("floodsense.weather")

DAILY_VARIABLES = [
    "temperature_2m_max",
    "temperature_2m_min",
    "temperature_2m_mean",
    "precipitation_sum",
    "rain_sum",
    "weather_code",
]

CSV_COLUMNS = [
    "station_id",
    "station_name",
    "basin",
    "latitude",
    "longitude",
    "date",
    "data_type",
    "temperature_max_c",
    "temperature_min_c",
    "temperature_mean_c",
    "precipitation_mm",
    "rain_mm",
    "weather_code",
    "weather_condition",
    "has_missing_data",
    "missing_fields",
    "fetched_at",
]

_CSV_WRITE_LOCK = asyncio.Lock()


def _resolve_raw_dir(settings: Settings) -> Path:
    base = Path(settings.DATASETS_RAW_DIR)
    if not base.is_absolute():
        # Resolve relative to backend/ directory
        backend_root = Path(__file__).resolve().parents[2]
        base = (backend_root / base).resolve()
    base.mkdir(parents=True, exist_ok=True)
    return base


def _csv_path_for(data_type: WeatherDataType, settings: Settings) -> Path:
    filename = (
        "weather_historical.csv"
        if data_type == "historical"
        else "weather_forecast.csv"
    )
    return _resolve_raw_dir(settings) / filename


def _safe_float(val: Any) -> Optional[float]:
    if val is None or val == "":
        return None
    try:
        return float(val)
    except (TypeError, ValueError):
        return None


def _safe_int(val: Any) -> Optional[int]:
    if val is None or val == "":
        return None
    try:
        return int(float(val))
    except (TypeError, ValueError):
        return None


def _parse_daily_payload(
    station: WeatherStation,
    payload: Dict[str, Any],
    data_type: WeatherDataType,
    fetched_at: datetime,
) -> List[WeatherRecord]:
    """Validate Open-Meteo daily payload and convert to WeatherRecord objects."""
    if payload.get("error"):
        reason = payload.get("reason", "Unknown Open-Meteo API error")
        raise ValueError(f"Open-Meteo returned error: {reason}")

    daily = payload.get("daily")
    if not isinstance(daily, dict) or not isinstance(daily.get("time"), list):
        raise ValueError("Invalid Open-Meteo response: missing 'daily.time' array")

    dates: List[str] = daily["time"]
    n = len(dates)

    def _col(name: str) -> List[Any]:
        values = daily.get(name)
        if not isinstance(values, list) or len(values) != n:
            return [None] * n
        return values

    tmax_list = _col("temperature_2m_max")
    tmin_list = _col("temperature_2m_min")
    tmean_list = _col("temperature_2m_mean")
    precip_list = _col("precipitation_sum")
    rain_list = _col("rain_sum")
    wcode_list = _col("weather_code")

    records: List[WeatherRecord] = []
    for idx, date_str in enumerate(dates):
        parsed_date = date.fromisoformat(date_str)
        tmax = _safe_float(tmax_list[idx])
        tmin = _safe_float(tmin_list[idx])
        tmean = _safe_float(tmean_list[idx])
        precip = _safe_float(precip_list[idx])
        rain = _safe_float(rain_list[idx])
        wcode = _safe_int(wcode_list[idx])
        condition = describe_weather_code(wcode)

        missing_fields: List[str] = []
        if tmax is None:
            missing_fields.append("temperature_max_c")
        if tmin is None:
            missing_fields.append("temperature_min_c")
        if tmean is None:
            missing_fields.append("temperature_mean_c")
        if precip is None:
            missing_fields.append("precipitation_mm")
        if rain is None:
            missing_fields.append("rain_mm")
        if wcode is None:
            missing_fields.append("weather_code")

        records.append(
            WeatherRecord(
                station_id=station.station_id,
                station_name=station.name,
                basin=station.basin,
                latitude=station.latitude,
                longitude=station.longitude,
                date=parsed_date,
                data_type=data_type,
                temperature_max_c=tmax,
                temperature_min_c=tmin,
                temperature_mean_c=tmean,
                precipitation_mm=precip,
                rain_mm=rain,
                weather_code=wcode,
                weather_condition=condition,
                has_missing_data=len(missing_fields) > 0,
                missing_fields=missing_fields,
                fetched_at=fetched_at,
            )
        )

    return records


def _record_to_csv_row(record: WeatherRecord) -> Dict[str, Any]:
    return {
        "station_id": record.station_id,
        "station_name": record.station_name,
        "basin": record.basin,
        "latitude": record.latitude,
        "longitude": record.longitude,
        "date": record.date.isoformat(),
        "data_type": record.data_type,
        "temperature_max_c": "" if record.temperature_max_c is None else record.temperature_max_c,
        "temperature_min_c": "" if record.temperature_min_c is None else record.temperature_min_c,
        "temperature_mean_c": "" if record.temperature_mean_c is None else record.temperature_mean_c,
        "precipitation_mm": "" if record.precipitation_mm is None else record.precipitation_mm,
        "rain_mm": "" if record.rain_mm is None else record.rain_mm,
        "weather_code": "" if record.weather_code is None else record.weather_code,
        "weather_condition": record.weather_condition or "",
        "has_missing_data": str(record.has_missing_data).lower(),
        "missing_fields": "|".join(record.missing_fields),
        "fetched_at": record.fetched_at.isoformat(),
    }


def _csv_row_to_record(row: Dict[str, str]) -> WeatherRecord:
    missing_raw = row.get("missing_fields", "")
    missing_fields = [f for f in missing_raw.split("|") if f] if missing_raw else []
    return WeatherRecord(
        station_id=row["station_id"],
        station_name=row["station_name"],
        basin=row["basin"],  # type: ignore[arg-type]
        latitude=float(row["latitude"]),
        longitude=float(row["longitude"]),
        date=date.fromisoformat(row["date"]),
        data_type=row["data_type"],  # type: ignore[arg-type]
        temperature_max_c=_safe_float(row.get("temperature_max_c")),
        temperature_min_c=_safe_float(row.get("temperature_min_c")),
        temperature_mean_c=_safe_float(row.get("temperature_mean_c")),
        precipitation_mm=_safe_float(row.get("precipitation_mm")),
        rain_mm=_safe_float(row.get("rain_mm")),
        weather_code=_safe_int(row.get("weather_code")),
        weather_condition=row.get("weather_condition") or None,
        has_missing_data=row.get("has_missing_data", "false").lower() == "true",
        missing_fields=missing_fields,
        fetched_at=datetime.fromisoformat(row["fetched_at"]),
    )


async def _upsert_csv_records(
    csv_path: Path, new_records: List[WeatherRecord]
) -> int:
    """Persist records to CSV, deduplicating on (station_id, date, data_type)."""
    async with _CSV_WRITE_LOCK:
        merged: Dict[Tuple[str, str, str], Dict[str, Any]] = {}

        if csv_path.exists():
            with csv_path.open("r", newline="", encoding="utf-8") as f:
                reader = csv.DictReader(f)
                for row in reader:
                    key = (row["station_id"], row["date"], row["data_type"])
                    merged[key] = row

        for rec in new_records:
            row = _record_to_csv_row(rec)
            key = (row["station_id"], row["date"], row["data_type"])
            merged[key] = row

        sorted_rows = sorted(
            merged.values(),
            key=lambda r: (r["basin"], r["station_id"], r["date"]),
        )

        with csv_path.open("w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=CSV_COLUMNS)
            writer.writeheader()
            writer.writerows(sorted_rows)

        return len(sorted_rows)


def _select_target_stations(
    station_id: Optional[str],
    basin: Optional[BasinType],
) -> List[WeatherStation]:
    if station_id:
        station = get_station_by_id(station_id)
        if not station:
            raise ResourceNotFoundError(
                message=f"Weather station '{station_id}' not found.",
                details={"station_id": station_id},
            )
        return [station]
    if basin:
        return get_stations_by_basin(basin)
    return get_all_stations()


async def _fetch_station_open_meteo(
    client: httpx.AsyncClient,
    semaphore: asyncio.Semaphore,
    station: WeatherStation,
    url: str,
    params: Dict[str, Any],
    data_type: WeatherDataType,
) -> Tuple[Optional[List[WeatherRecord]], Optional[StationFailure]]:
    """Fetch and parse Open-Meteo data for one station with retry on transient errors."""
    async with semaphore:
        last_error = "Unknown error"
        for attempt in range(1, 3):
            try:
                response = await client.get(url, params=params)
                response.raise_for_status()
                payload = response.json()
                fetched_at = datetime.now(timezone.utc)
                records = _parse_daily_payload(station, payload, data_type, fetched_at)
                return records, None
            except httpx.TimeoutException as exc:
                last_error = f"Request timed out after {client.timeout.read}s"
                logger.warning(
                    "Timeout fetching %s for %s (attempt %d): %s",
                    data_type,
                    station.station_id,
                    attempt,
                    exc,
                )
            except httpx.HTTPStatusError as exc:
                last_error = f"HTTP {exc.response.status_code}: {exc.response.text[:200]}"
                logger.error(
                    "HTTP error fetching %s for %s: %s",
                    data_type,
                    station.station_id,
                    last_error,
                )
                break
            except (httpx.RequestError, ValueError) as exc:
                last_error = str(exc)
                logger.warning(
                    "Error fetching %s for %s (attempt %d): %s",
                    data_type,
                    station.station_id,
                    attempt,
                    exc,
                )

        return None, StationFailure(
            station_id=station.station_id,
            station_name=station.name,
            reason=last_error,
        )


async def collect_forecast_weather(
    station_id: Optional[str] = None,
    basin: Optional[BasinType] = None,
    forecast_days: int = 7,
    settings: Optional[Settings] = None,
) -> CollectionSummaryResponse:
    """Fetch forecast weather from Open-Meteo Forecast API and store in CSV."""
    cfg = settings or get_settings()
    stations = _select_target_stations(station_id, basin)
    semaphore = asyncio.Semaphore(6)

    async with httpx.AsyncClient(timeout=cfg.OPEN_METEO_TIMEOUT_SECONDS) as client:
        tasks = [
            _fetch_station_open_meteo(
                client=client,
                semaphore=semaphore,
                station=st,
                url=cfg.OPEN_METEO_BASE_URL,
                params={
                    "latitude": st.latitude,
                    "longitude": st.longitude,
                    "daily": ",".join(DAILY_VARIABLES),
                    "forecast_days": forecast_days,
                    "timezone": "Asia/Kolkata",
                },
                data_type="forecast",
            )
            for st in stations
        ]
        results = await asyncio.gather(*tasks)

    all_records: List[WeatherRecord] = []
    failures: List[StationFailure] = []
    for recs, failure in results:
        if recs:
            all_records.extend(recs)
        if failure:
            failures.append(failure)

    csv_path = _csv_path_for("forecast", cfg)
    total_saved = await _upsert_csv_records(csv_path, all_records) if all_records else 0

    logger.info(
        "Forecast collection finished: %d/%d stations succeeded, %d records fetched",
        len(stations) - len(failures),
        len(stations),
        len(all_records),
    )

    return CollectionSummaryResponse(
        data_type="forecast",
        stations_requested=len(stations),
        stations_succeeded=len(stations) - len(failures),
        stations_failed=len(failures),
        records_fetched=len(all_records),
        records_saved_total=total_saved,
        csv_path=str(csv_path),
        failures=failures,
        sample_records=all_records[:5],
    )


async def collect_historical_weather(
    start_date: date,
    end_date: date,
    station_id: Optional[str] = None,
    basin: Optional[BasinType] = None,
    settings: Optional[Settings] = None,
) -> CollectionSummaryResponse:
    """Fetch historical weather from Open-Meteo Archive API and store in CSV."""
    cfg = settings or get_settings()
    stations = _select_target_stations(station_id, basin)
    semaphore = asyncio.Semaphore(6)

    async with httpx.AsyncClient(timeout=cfg.OPEN_METEO_TIMEOUT_SECONDS) as client:
        tasks = [
            _fetch_station_open_meteo(
                client=client,
                semaphore=semaphore,
                station=st,
                url=cfg.OPEN_METEO_ARCHIVE_URL,
                params={
                    "latitude": st.latitude,
                    "longitude": st.longitude,
                    "start_date": start_date.isoformat(),
                    "end_date": end_date.isoformat(),
                    "daily": ",".join(DAILY_VARIABLES),
                    "timezone": "Asia/Kolkata",
                },
                data_type="historical",
            )
            for st in stations
        ]
        results = await asyncio.gather(*tasks)

    all_records: List[WeatherRecord] = []
    failures: List[StationFailure] = []
    for recs, failure in results:
        if recs:
            all_records.extend(recs)
        if failure:
            failures.append(failure)

    csv_path = _csv_path_for("historical", cfg)
    total_saved = await _upsert_csv_records(csv_path, all_records) if all_records else 0

    logger.info(
        "Historical collection finished (%s to %s): %d/%d stations succeeded, %d records fetched",
        start_date,
        end_date,
        len(stations) - len(failures),
        len(stations),
        len(all_records),
    )

    return CollectionSummaryResponse(
        data_type="historical",
        stations_requested=len(stations),
        stations_succeeded=len(stations) - len(failures),
        stations_failed=len(failures),
        records_fetched=len(all_records),
        records_saved_total=total_saved,
        csv_path=str(csv_path),
        failures=failures,
        sample_records=all_records[:5],
    )


async def fetch_live_station_forecast(
    station_id: str,
    forecast_days: int = 7,
    settings: Optional[Settings] = None,
) -> List[WeatherRecord]:
    """Fetch live forecast for a single station directly from Open-Meteo."""
    cfg = settings or get_settings()
    station = _select_target_stations(station_id, None)[0]
    semaphore = asyncio.Semaphore(1)

    async with httpx.AsyncClient(timeout=cfg.OPEN_METEO_TIMEOUT_SECONDS) as client:
        records, failure = await _fetch_station_open_meteo(
            client=client,
            semaphore=semaphore,
            station=station,
            url=cfg.OPEN_METEO_BASE_URL,
            params={
                "latitude": station.latitude,
                "longitude": station.longitude,
                "daily": ",".join(DAILY_VARIABLES),
                "forecast_days": forecast_days,
                "timezone": "Asia/Kolkata",
            },
            data_type="forecast",
        )

    if failure or records is None:
        raise ExternalServiceError(
            service_name="Open-Meteo",
            message=failure.reason if failure else "Failed to fetch forecast",
            details={"station_id": station_id},
        )
    return records


def query_stored_weather(
    data_type: Optional[WeatherDataType] = None,
    station_id: Optional[str] = None,
    basin: Optional[BasinType] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    limit: int = 100,
    settings: Optional[Settings] = None,
) -> Tuple[int, List[WeatherRecord]]:
    """Read and filter weather records from the stored CSV datasets."""
    cfg = settings or get_settings()
    types_to_read: List[WeatherDataType] = (
        [data_type] if data_type else ["forecast", "historical"]
    )

    matching: List[WeatherRecord] = []
    normalized_station = station_id.strip().upper() if station_id else None

    for dtype in types_to_read:
        csv_path = _csv_path_for(dtype, cfg)
        if not csv_path.exists():
            continue
        with csv_path.open("r", newline="", encoding="utf-8") as f:
            reader = csv.DictReader(f)
            for row in reader:
                if normalized_station and row["station_id"] != normalized_station:
                    continue
                if basin and row["basin"] != basin:
                    continue
                rec_date = date.fromisoformat(row["date"])
                if start_date and rec_date < start_date:
                    continue
                if end_date and rec_date > end_date:
                    continue
                matching.append(_csv_row_to_record(row))

    matching.sort(key=lambda r: (r.date, r.station_id), reverse=True)
    return len(matching), matching[:limit]
