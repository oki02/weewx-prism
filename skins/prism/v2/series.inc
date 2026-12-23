## Shared helpers for the time series JSON files (day/yesterday/week/month/year).
## (#def from included files is not visible in Cheetah -> lambdas with #set global)
## Output per series: [[unix_start, value], ...]; missing values = null.
#include "v2/helpers.inc"
#set global $ser = lambda sp, obs, agg, iv, d: getattr(sp, obs).series(aggregate_type=agg, aggregate_interval=iv, time_series='start').round(d).json()
## (key, observation, aggregate, decimals); windDir = vector mean direction
#set global $SHORT = [('outTemp', 'outTemp', 'avg', 1), ('appTemp', 'appTemp', 'avg', 1), ('windchill', 'windchill', 'avg', 1), ('heatindex', 'heatindex', 'avg', 1), ('dewpoint', 'dewpoint', 'avg', 1), ('outHumidity', 'outHumidity', 'avg', 0), ('barometer', 'barometer', 'avg', 1), ('windSpeed', 'windSpeed', 'avg', 1), ('windGust', 'windGust', 'max', 1), ('windDir', 'wind', 'vecdir', 0), ('rain', 'rain', 'sum', 1), ('rainRate', 'rainRate', 'max', 1), ('radiation', 'radiation', 'avg', 0), ('UV', 'UV', 'max', 1), ('cloudbase', 'cloudbase', 'avg', 0), ('ET', 'ET', 'sum', 2)]
#set global $DAILY = [('outTemp_min', 'outTemp', 'min', 1), ('outTemp_max', 'outTemp', 'max', 1), ('outTemp', 'outTemp', 'avg', 1), ('dewpoint', 'dewpoint', 'avg', 1), ('outHumidity', 'outHumidity', 'avg', 0), ('barometer', 'barometer', 'avg', 1), ('windSpeed', 'windSpeed', 'avg', 1), ('windGust', 'windGust', 'max', 1), ('rain', 'rain', 'sum', 1), ('radiation', 'radiation', 'max', 0), ('UV', 'UV', 'max', 1)]
## Short periods: mean per interval iv, rain as sum per riv
#set global $short_series = lambda sp, iv, riv: ',\n'.join('    "%s": %s' % (k, $ser(sp, o, a, riv if k in ('rain', 'ET') else iv, d)) for k, o, a, d in $SHORT)
## Long periods: daily values
#set global $daily_series = lambda sp: ',\n'.join('    "%s": %s' % (k, $ser(sp, o, a, 'day', d)) for k, o, a, d in $DAILY)
#set global $head = lambda sp, iv, riv: '  "schema_version": %s,\n  "generated": %s,\n  "start": %s,\n  "end": %s,\n  "interval_s": %s,\n  "rain_interval_s": %s,' % ($Extras.schema_version, $current.dateTime.raw, sp.start.raw, sp.end.raw, iv, riv)
