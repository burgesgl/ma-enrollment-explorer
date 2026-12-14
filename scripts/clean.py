#!/usr/bin/env python3
"""Clean the DESE enrollment export into tidy, numeric tables.

Usage:
    python3 scripts/clean.py [path/to/raw.csv]

Default input: data/raw/dese_enrollment_1992_2026.csv
Writes:
    data/clean/enrollment.csv            every row, numbers as numbers
    data/clean/state.csv / districts.csv / schools.csv / collaboratives.csv
    data/clean/enrollment_long.csv.gz    one row per (year, org, measure), blanks dropped
    data/clean/orgs.csv                  one row per organization
    data/clean/measures.csv              what each measure is and which years have it
    data/clean/coverage.csv              share of rows with a value, per measure and year
    docs/data/index.js + docs/data/schools/*.js   data for the chart page

Standard library only, so it runs anywhere Python 3.8+ is installed.
"""
import csv
import gzip
import json
import os
import sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "data", "raw", "dese_enrollment_1992_2026.csv")
CLEAN = os.path.join(ROOT, "data", "clean")
WEB = os.path.join(ROOT, "docs", "data")

ID_COLS = ["SY", "DIST_CODE", "DIST_NAME", "ORG_CODE", "ORG_NAME", "ORG_TYPE"]

# key, label, group, unit, note
MEASURES = [
    ("TOTAL_CNT", "Total enrollment", "Enrollment", "count", ""),
    ("PK_CNT", "Pre-kindergarten", "Grade", "count", ""),
    ("K_CNT", "Kindergarten", "Grade", "count", ""),
] + [(f"G{i}_CNT", f"Grade {i}", "Grade", "count", "") for i in range(1, 13)] + [
    ("SP_CNT", "Special education beyond grade 12", "Grade", "count",
     "Not reported before 2003, so earlier grade columns don't sum to the total."),
    ("AIAN_PCT", "American Indian or Alaska Native", "Race/ethnicity", "pct", ""),
    ("AS_PCT", "Asian", "Race/ethnicity", "pct", ""),
    ("BAA_PCT", "Black or African American", "Race/ethnicity", "pct", ""),
    ("HL_PCT", "Hispanic or Latino", "Race/ethnicity", "pct", ""),
    ("MNHL_PCT", "Multi-race, not Hispanic or Latino", "Race/ethnicity", "pct",
     "Category starts in 2006 (federal race/ethnicity reporting change)."),
    ("NHPI_PCT", "Native Hawaiian or Pacific Islander", "Race/ethnicity", "pct",
     "Category starts in 2006 (federal race/ethnicity reporting change)."),
    ("WH_PCT", "White", "Race/ethnicity", "pct", ""),
    ("FE_PCT", "Female", "Gender", "pct", ""),
    ("MA_PCT", "Male", "Gender", "pct", ""),
    ("NB_PCT", "Nonbinary", "Gender", "pct", "Category starts in 2019."),
    ("EL_CNT", "English learners", "Selected populations", "count", ""),
    ("EL_PCT", "English learners", "Selected populations", "pct", ""),
    ("FLNE_CNT", "First language not English", "Selected populations", "count", ""),
    ("FLNE_PCT", "First language not English", "Selected populations", "pct", ""),
    ("HN_CNT", "High needs", "Selected populations", "count", "Starts in 2013."),
    ("HN_PCT", "High needs", "Selected populations", "pct", "Starts in 2013."),
    ("LI_CNT", "Low income", "Selected populations", "count",
     "Two different measures share this name: free/reduced-price meal eligibility through 2014, "
     "and DESE's broader 'low income' definition from 2022 on. Blank 2015-2021. Not comparable across the gap."),
    ("LI_PCT", "Low income", "Selected populations", "pct",
     "Two different measures share this name: free/reduced-price meal eligibility through 2014, "
     "and DESE's broader 'low income' definition from 2022 on. Blank 2015-2021. Not comparable across the gap."),
    ("ECD_CNT", "Economically disadvantaged", "Selected populations", "count",
     "2015-2021 only. Based on state program participation (SNAP, TAFDC, foster care, MassHealth). "
     "Not comparable to low income."),
    ("ECD_PCT", "Economically disadvantaged", "Selected populations", "pct",
     "2015-2021 only. Based on state program participation (SNAP, TAFDC, foster care, MassHealth). "
     "Not comparable to low income."),
    ("SWD_CNT", "Students with disabilities", "Selected populations", "count", ""),
    ("SWD_PCT", "Students with disabilities", "Selected populations", "pct", ""),
]
KEYS = [m[0] for m in MEASURES]
TYPE_FILE = {"State": "state.csv", "District": "districts.csv", "School": "schools.csv",
             "Collaborative": "collaboratives.csv"}


def num(s):
    s = (s or "").strip().replace(",", "").replace("%", "")
    if s == "":
        return None
    v = float(s)
    return int(v) if v.is_integer() and "." not in s else v


def fmt(v):
    return "" if v is None else str(v)


def main():
    with open(RAW, newline="", encoding="utf-8-sig") as f:
        rows = list(csv.DictReader(f))
    missing = [c for c in ID_COLS + KEYS if c not in rows[0]]
    if missing:
        sys.exit(f"Input is missing columns: {missing}")

    out = []
    for r in rows:
        y = int(r["SY"])
        rec = {
            "school_year": y,
            "school_year_label": f"{y - 1}-{str(y)[2:]}",
            "org_type": r["ORG_TYPE"].strip(),
            "org_code": r["ORG_CODE"].strip().zfill(8),
            "org_name": r["ORG_NAME"].strip(),
            "dist_code": r["DIST_CODE"].strip().zfill(8),
            "dist_name": r["DIST_NAME"].strip(),
        }
        for k in KEYS:
            rec[k] = num(r[k])
        out.append(rec)
    out.sort(key=lambda r: (["State", "District", "Collaborative", "School"].index(r["org_type"])
                            if r["org_type"] in TYPE_FILE else 9, r["dist_code"], r["org_code"], r["school_year"]))

    os.makedirs(CLEAN, exist_ok=True)
    header = ["school_year", "school_year_label", "org_type", "org_code", "org_name", "dist_code", "dist_name"] + KEYS

    def write(path, recs):
        with open(path, "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            w.writerow(header)
            for r in recs:
                w.writerow([fmt(r[h]) if h in KEYS else r[h] for h in header])

    write(os.path.join(CLEAN, "enrollment.csv"), out)
    for t, fn in TYPE_FILE.items():
        write(os.path.join(CLEAN, fn), [r for r in out if r["org_type"] == t])

    # long format
    with gzip.open(os.path.join(CLEAN, "enrollment_long.csv.gz"), "wt", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["school_year", "org_type", "org_code", "measure", "value"])
        for r in out:
            for k in KEYS:
                if r[k] is not None:
                    w.writerow([r["school_year"], r["org_type"], r["org_code"], k, r[k]])

    # orgs
    orgs = {}
    for r in out:
        o = orgs.setdefault(r["org_code"], {"org_code": r["org_code"], "org_name": r["org_name"],
                                             "org_type": r["org_type"], "dist_code": r["dist_code"],
                                             "dist_name": r["dist_name"], "first_year": r["school_year"],
                                             "last_year": r["school_year"], "years": 0})
        o["first_year"] = min(o["first_year"], r["school_year"])
        o["last_year"] = max(o["last_year"], r["school_year"])
        o["years"] += 1
    latest_year = max(r["school_year"] for r in out)
    with open(os.path.join(CLEAN, "orgs.csv"), "w", newline="", encoding="utf-8") as f:
        cols = ["org_code", "org_name", "org_type", "dist_code", "dist_name", "first_year", "last_year",
                "years", "open_in_latest_year"]
        w = csv.DictWriter(f, fieldnames=cols)
        w.writeheader()
        for o in sorted(orgs.values(), key=lambda o: (o["org_type"], o["org_name"])):
            w.writerow({**o, "open_in_latest_year": "yes" if o["last_year"] == latest_year else "no"})

    # coverage + measures
    years = sorted({r["school_year"] for r in out})
    have = defaultdict(int)
    tot = defaultdict(int)
    for r in out:
        tot[r["school_year"]] += 1
        for k in KEYS:
            if r[k] is not None:
                have[(k, r["school_year"])] += 1
    with open(os.path.join(CLEAN, "coverage.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["measure"] + years)
        for k in KEYS:
            w.writerow([k] + [round(have[(k, y)] / tot[y], 3) for y in years])
    span, ranges = {}, {}
    for k in KEYS:
        ys = [y for y in years if have[(k, y)] / tot[y] >= 0.5]
        span[k] = (min(ys), max(ys)) if ys else (None, None)
        runs = []
        for y in ys:
            if runs and y == runs[-1][1] + 1:
                runs[-1][1] = y
            else:
                runs.append([y, y])
        ranges[k] = runs
    with open(os.path.join(CLEAN, "measures.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["measure", "label", "group", "unit", "years_reported", "note"])
        for k, label, group, unit, note in MEASURES:
            yr = ", ".join(f"{a}-{b}" if a != b else str(a) for a, b in ranges[k])
            w.writerow([k, label, group, "percent (0-100)" if unit == "pct" else "students", yr, note])

    # web data: one index file (state, districts, collaboratives, all names) + one file per district for schools
    os.makedirs(os.path.join(WEB, "schools"), exist_ok=True)
    for fn in os.listdir(os.path.join(WEB, "schools")):
        if fn.endswith(".js"):
            os.remove(os.path.join(WEB, "schools", fn))

    def pack(recs):
        return ";".join("|".join([str(r["school_year"])] + [fmt(r[k]) for k in KEYS]) for r in recs)

    by_org = defaultdict(list)
    for r in out:
        by_org[r["org_code"]].append(r)
    core, schools = {}, defaultdict(dict)
    for code, recs in by_org.items():
        if recs[0]["org_type"] == "School":
            schools[recs[0]["dist_code"]][code] = pack(recs)
        else:
            core[code] = pack(recs)
    org_list = [[o["org_code"], o["org_name"], o["org_type"], o["dist_code"], o["dist_name"],
                 o["first_year"], o["last_year"]] for o in sorted(orgs.values(), key=lambda o: o["org_name"])]
    meta = {
        "measures": [{"key": k, "label": l, "group": g, "unit": u, "note": n,
                      "ranges": ranges[k]} for k, l, g, u, n in MEASURES],
        "years": years,
        "orgs": org_list,
        "source": os.path.basename(RAW),
    }
    with open(os.path.join(WEB, "index.js"), "w", encoding="utf-8") as f:
        f.write("ENR.init(" + json.dumps(meta, separators=(",", ":")) + ");\n")
        f.write("ENR.load(" + json.dumps(core, separators=(",", ":")) + ");\n")
    for dist, payload in schools.items():
        with open(os.path.join(WEB, "schools", dist + ".js"), "w", encoding="utf-8") as f:
            f.write("ENR.load(" + json.dumps(payload, separators=(",", ":")) + ");\n")

    print(f"{len(out):,} rows, {len(orgs):,} organizations, years {years[0]}-{years[-1]}")
    print(f"school files: {len(schools)}")


if __name__ == "__main__":
    main()
