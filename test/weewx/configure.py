"""Adapts the weewx.conf created by weectl for the tests."""
import sys
import configobj

path = sys.argv[1]
c = configobj.ConfigObj(path, encoding="utf-8", interpolation=False)

# Display units: metric with km/h (the test data itself is stored in US units)
groups = c["StdReport"]["Defaults"].setdefault("Units", {}).setdefault("Groups", {})
groups.update({
    "group_speed": "km_per_hour", "group_speed2": "km_per_hour2",
    "group_pressure": "hPa", "group_rain": "mm", "group_rainrate": "mm_per_hour",
    "group_temperature": "degree_C", "group_altitude": "meter", "group_distance": "km",
    "group_degree_day": "degree_C_day",
})

# Switch off the standard reports, only render our skin
for name, sec in c["StdReport"].items():
    if isinstance(sec, dict) and name != "Defaults":
        sec["enable"] = "false"
c["StdReport"]["Prism"] = {
    "skin": "prism",
    "HTML_ROOT": "/out",
    "enable": "true",
    "Extras": {
        "station_name": "Example Weather Station",
        "station_url": "https://weather.example.com",
        "hardware": "Ecowitt GW1000 (WS69)",
        "data_since": "2025-01-01",
        "update_interval_min": "1",
    },
    # The website as a user would configure it in weewx.conf (docs/CONFIGURATION.md)
    "Site": {
        "place": "Exampleton",
        "region": "Example Region",
        "country": "AT",
        "timezone": "Europe/Vienna",
        "description": "Example weather station in Exampleton: current temperature, humidity, pressure, wind, rain, UV and solar radiation, updated every minute.",
        "archive": "true",
        "almanac": "true",
        "imprint": "prism/imprint.html",
        "footer_links": ["links", "imprint", "almanac"],
        "links": {"Blitzortung": "https://map.blitzortung.org/"},
        "webcam": {"enabled": "false"},
    },
}
c["Station"]["station_url"] = "https://weather.example.com"
c["Station"]["location"] = "Exampleton"
# Log to the console instead of syslog inside the container
c.setdefault("Logging", {}).setdefault("root", {})["handlers"] = ["console"]
c.write()
