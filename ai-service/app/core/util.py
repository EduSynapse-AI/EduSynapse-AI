"""Small date and statistics helpers shared by the agents (standard library only)."""
from datetime import date
from statistics import mean


def first_of_month(d):
    return d.replace(day=1)


def add_months(d, n):
    idx = d.year * 12 + (d.month - 1) + n
    return date(idx // 12, idx % 12 + 1, 1)


def last_complete_months(today, n):
    """First days of the n complete months before the current one, oldest first."""
    cur = first_of_month(today)
    return [add_months(cur, -k) for k in range(n, 0, -1)]


def monthly_counts(dates, today, months=12):
    """Counts of the given dates per complete month (oldest first). The current, partial month is excluded."""
    buckets = {m: 0 for m in last_complete_months(today, months)}
    for d in dates:
        key = first_of_month(d)
        if key in buckets:
            buckets[key] += 1
    return [buckets[m] for m in sorted(buckets)]


def linear_fit(ys):
    """Least-squares line through ys (x = 0..n-1). Returns (slope, intercept, residual standard deviation)."""
    n = len(ys)
    if n == 0:
        return 0.0, 0.0, 0.0
    mx, my = (n - 1) / 2, mean(ys)
    sxx = sum((x - mx) ** 2 for x in range(n))
    slope = sum((x - mx) * (y - my) for x, y in zip(range(n), ys)) / sxx if sxx else 0.0
    intercept = my - slope * mx
    sd = (sum((y - (intercept + slope * x)) ** 2 for x, y in zip(range(n), ys)) / max(1, n - 2)) ** 0.5
    return slope, intercept, sd


def pstd(xs):
    if len(xs) < 2:
        return 0.0
    m = mean(xs)
    return (sum((x - m) ** 2 for x in xs) / len(xs)) ** 0.5
