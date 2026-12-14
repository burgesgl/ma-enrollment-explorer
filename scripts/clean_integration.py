#!/usr/bin/env python3
"""Clean the 2020 School Integration Inventory into tidy, numeric tables.

This dataset has nothing to do with the DESE enrollment files; it lives in the
same repo but has its own data, its own page (docs/integration/) and its own
dictionary (INTEGRATION_DICTIONARY.md).

Usage:
    python3 scripts/clean_integration.py [path/to/inventory.csv]

Default input: data/raw/school_integration_inventory_2020.csv
Writes:
    data/clean/integration/inventory.csv   one row per district, charter or agency
    docs/integration/data.js               the same rows for the chart page

Standard library only.
"""
import csv
import json
import os
import re
import sys
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "data", "raw", "school_integration_inventory_2020.csv")
OUT_CSV = os.path.join(ROOT, "data", "clean", "integration", "inventory.csv")
OUT_JS = os.path.join(ROOT, "docs", "integration", "data.js")

STRATEGIES = [
    ("Attendance Zone Boundaries", "strategy_attendance_zones", "Attendance zone boundaries"),
    ("District-Wide Choice Policies", "strategy_districtwide_choice", "District-wide choice"),
    ("Magnet School Admissions", "strategy_magnet_admissions", "Magnet school admissions"),
    ("Charter School Admissions", "strategy_charter_admissions", "Charter school admissions"),
    ("Transfer Policies", "strategy_transfer", "Transfer policies"),
    ("Interdistrict Effort", "strategy_interdistrict", "Interdistrict effort"),
]
DEMOG = [
    ("% FRL", "pct_frl"), ("% Direct Certified", "pct_direct_certified"),
    ("% Black", "pct_black"), ("% Hispanic", "pct_hispanic"), ("% White", "pct_white"),
    ("% American Indian", "pct_american_indian"), ("% Asian", "pct_asian"),
    ("% Hawaiian Native/Pacific Islander", "pct_pacific_islander"), ("% Two or More Races", "pct_two_or_more"),
    ("% ELL", "pct_ell"), ("% IEP", "pct_iep"),
]
TYPE_FIX = {"district": "District", "charter": "Charter", "regional education service agency": "Regional agency",
            "district collaborative": "District collaborative"}
CATEGORY_ORDER = ["Open federal court order", "Active voluntary agreement", "Self-reported plan (CRDC)", "Voluntary integration policy"]

FACTOR_RULES = [  # derived keyword flags on the free-text "Diversity Factors Considered"
    ("factor_income", re.compile(r"lunch|frl|income|socioeconomic|\bses\b|poverty|snap|tanf|wic|medicaid|economic|title i|section 8|public housing|income-restricted|at-risk|homeless", re.I)),
    ("factor_race", re.compile(r"race|racial|ethnic|african american|hispanic", re.I)),
    ("factor_language", re.compile(r"english|\bell\b|\blep\b|language|linguistic", re.I)),
    ("factor_geography", re.compile(r"neighborhood|census|zip|geograph|home district|residence|zoned|zoning", re.I)),
]


def clean_header(h):
    return re.sub(r"\s+", " ", h).strip()


def num(s):
    s = (s or "").strip()
    if not s or s.upper() in ("N/A", "NA", "NOT AVAILABLE"):
        return None
    s = s.replace(",", "").replace("%", "")
    try:
        v = float(s)
    except ValueError:
        return None
    return int(v) if v.is_integer() else v


def first_year(s):
    m = re.search(r"\b(19[4-9]\d|20[0-2]\d)\b", s or "")
    return int(m.group(1)) if m else None


def main():
    with open(RAW, encoding="utf-8-sig", newline="") as f:
        rd = csv.reader(f)
        header = [clean_header(h) for h in next(rd)]
        idx = {h: i for i, h in enumerate(header)}
        raw = list(rd)

    def g(row, col):
        return (row[idx[col]] or "").strip()

    out = []
    for n, row in enumerate(raw, 1):
        court = g(row, "Open Federal Court Order (Year Placed or Not Available [N/A])")
        vol = g(row, "Active Voluntary Agreement (Year Agreement Resolved)")
        crdc = g(row, "Self-Reported Being Covered by a Desegregation Order or Plan in 2015–16 CRDC")
        policy = g(row, "Policy?") == "Yes"
        vdate = re.search(r"\d{4}-\d{2}-\d{2}", vol)
        locale = g(row, "Urban-Centric Locale")
        lm = re.match(r"(\d+)-(.*)", locale)
        factors = re.sub(r"\s+", " ", g(row, "Diversity Factors Considered"))
        pyear_text = g(row, "Year Implemented")
        rec = {
            "id": n,
            "name": re.sub(r"\s+", " ", g(row, "Name")),
            "type": TYPE_FIX.get(g(row, "District or Charter?").lower(), g(row, "District or Charter?")),
            "city": g(row, "City"),
            "state": g(row, "State").upper(),
            "website": g(row, "Website"),
            "has_policy": policy,
            "has_court_order": bool(court),
            "court_order_year": first_year(court) if court else None,
            "court_order_note": court,
            "has_voluntary_agreement": bool(vol),
            "voluntary_agreement_date": vdate.group(0) if vdate else None,
            "voluntary_agreement_year": int(vdate.group(0)[:4]) if vdate else first_year(vol),
            "crdc_self_report": crdc == "Yes",
        }
        cats = [c for c, on in zip(CATEGORY_ORDER, [rec["has_court_order"], rec["has_voluntary_agreement"], rec["crdc_self_report"], policy]) if on]
        rec["primary_category"] = cats[0] if cats else ""
        rec["description"] = re.sub(r"\s+", " ", g(row, "Integration Policy or Legal Instrument"))
        for src, key, _ in STRATEGIES:
            rec[key] = g(row, src).upper() == "X"
        rec["strategy_other"] = g(row, "Other")
        rec["policy_year"] = first_year(pyear_text) if policy else None
        rec["policy_year_note"] = pyear_text
        rec["diversity_factors"] = factors
        for key, rx in FACTOR_RULES:
            rec[key] = bool(policy and rx.search(factors))
        rec["schools"] = num(g(row, "# of Schools"))
        rec["students"] = num(g(row, "# of Students"))
        for src, key in DEMOG:
            rec[key] = num(g(row, src))
        rec["locale_code"] = int(lm.group(1)) if lm else None
        rec["locale"] = lm.group(2).strip() if lm else ""
        rec["locale_group"] = rec["locale"].split(":")[0] if rec["locale"] else ""
        rec["address"] = ", ".join(x for x in [g(row, "Location Address 1"), g(row, "Location Address 2") if g(row, "Location Address 2").lower() != "none" else ""] if x)
        rec["location_city"] = g(row, "Location City").title() if g(row, "Location City").isupper() else g(row, "Location City")
        rec["location_state"] = g(row, "Location State Abbr")
        rec["zip"] = g(row, "Location ZIP").zfill(5) if g(row, "Location ZIP") else ""
        rec["latitude"] = num(g(row, "Latitude"))
        rec["longitude"] = num(g(row, "Longitude"))
        rec["enrollment_source"] = g(row, "Source for Enrollment Data")
        rec["legal_source"] = re.sub(r"\s+", " ", g(row, "Source for Legal Instrument"))
        rec["policy_source"] = re.sub(r"\s+", " ", g(row, "Source for Policy Information"))
        out.append(rec)

    cols = list(out[0].keys())
    os.makedirs(os.path.dirname(OUT_CSV), exist_ok=True)
    with open(OUT_CSV, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(cols)
        for r in out:
            w.writerow(["yes" if v is True else "no" if v is False else "" if v is None else v for v in (r[c] for c in cols)])

    # web data: columns + row arrays, booleans as 1/0
    web_cols = [c for c in cols if c not in ("address", "location_city", "location_state", "zip", "latitude", "longitude", "enrollment_source")]
    rows = [[(1 if r[c] is True else 0 if r[c] is False else r[c]) for c in web_cols] for r in out]
    os.makedirs(os.path.dirname(OUT_JS), exist_ok=True)
    with open(OUT_JS, "w", encoding="utf-8") as f:
        f.write("INV.init(")
        json.dump({"cols": web_cols, "rows": rows, "categories": CATEGORY_ORDER,
                   "strategies": [[k, lab] for _, k, lab in STRATEGIES]}, f, separators=(",", ":"), ensure_ascii=False)
        f.write(");\n")

    print(f"{len(out)} rows, {len(set(r['state'] for r in out))} states")
    print(Counter(r["primary_category"] for r in out))
    print(Counter(r["type"] for r in out))


if __name__ == "__main__":
    main()
