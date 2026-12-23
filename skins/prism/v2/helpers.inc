## Shared JSON helpers: $n(ValueHelper[, fmt]) -> number|null, $t(ValueHelper) -> unix|null,
## $s(value) -> JSON string|null. Always output values through these helpers.
#import json
#set global $n = lambda v, f='%.1f': 'null' if (v is None or v.raw is None) else (f % v.raw)
#set global $t = lambda v: 'null' if (v is None or v.raw is None) else str(int(v.raw))
#set global $s = lambda x: json.dumps(None if x is None else str(x), ensure_ascii=False)
