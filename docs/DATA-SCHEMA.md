# Data format `/v2/` (schema_version 1)

Machine-readable schemas: `docs/schema/*.schema.json` (checked by `npm run validate`).
Rules: real numbers, missing values `null`, times in Unix seconds (UTC), units in `units`.
Fields are only ever added, never renamed or removed; a breaking change raises `schema_version`.

## `/v2/current.json`
| Field | Content |
|---|---|
| `generated` | time of the last archive record |
| `station` | name, location, coordinates, altitude (m), hardware, start of records, archive interval (s) |
| `units` | unit labels per quantity (`temperature`, `pressure`, `speed`, `rain`, …) |
| `current` | `outTemp`, `appTemp`, `windchill`, `heatindex`, `dewpoint`, `outHumidity`, `barometer`, `windSpeed`, `windGust`, `windDir`, `windDirText`, `rainRate`, `radiation`, `maxSolarRad` (theoretical clear-sky radiation, calculated by weewx), `radiationMax30m` (highest radiation of the last 30 min – shows whether the sun comes through now and then), `UV`, `cloudbase` |
| `trend` | change over `time_delta_s` (3 h) for `outTemp`, `outHumidity`, `barometer` |
| `today` | daily values: `outTemp.{min,max,min_time,max_time}`, `outHumidity`, `barometer`, `wind.{avg,max,max_time,max_dir}`, `rain.sum`, `rainRate.max`, `UV.max`, `radiation.max`, `ET.sum` |
| `last_rain` | time of the last rain (`null` without the extension) |
| `year_ago` | the same calendar day one year ago: min/max of temperature, humidity, pressure, dew point, rain sum |
| `almanac` | `sunrise`, `sunset`, `moon_fullness` (illuminated share in %, integer), `moonrise`, `moonset` (Unix; `null` without pyephem or when the moon does not rise/set that day) |

## `/v2/day.json`, `yesterday.json`, `week.json`, `month.json`, `year.json`
`series.<quantity>` = `[[unix_start, value], …]`, interval `interval_s`, rain as a sum per `rain_interval_s`.
day: last 24 h (15 min, rain per hour) · week: hourly, rain per 6 h · month: per 3 h, rain per day ·
year: daily values (`outTemp_min`, `outTemp_max`, means, rain sum).

## `/v2/stats.json`
`years[]` with `climate` (ice, frost, cold, summer, hot, desert and rain days), annual mean and rain;
`records.alltime` / `records.year`; `definitions` (texts in the skin language); `extremes`:
`tropical_nights` and `heatwave_count` per year, `heatwaves` (list with `start`, `end`, `days`, `max_c`),
`warmest_night` (`date`, `min_c`), `longest_heatwave`, `current_heatwave` (`start`, `days`, `max_c`,
`today_included`) – each `null` when there is none.

## `/v2/almanac.json`, `/v2/archive/`
Sun, moon and seasons; `archive/index.json` lists the years/months, `archive/YYYY.json` holds monthly
values, `archive/YYYY-MM.json` daily values.

## `/v2/now.md`, `/llms.txt`
Plain text for AI crawlers and people without JavaScript (language: `lang` of the report).
