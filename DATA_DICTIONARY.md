<p align="center"><img src="assets/masthead.svg" alt="The Enrollment Hermald" width="100%"></p>

# The data dictionary

*Every column, what it counts, and the years DESE actually reported it.*

---

## The source

**Enrollment: Grade, Race/Ethnicity, Gender, and Selected Populations**, published by the Department of Elementary and Secondary Education (DESE) on the Massachusetts Education-to-Career Research and Data Hub. The copy in `data/raw/` was exported December 14, 2026. The Hub page lists the dataset as last updated October 23, 2026, with 78.7K rows and 44 columns. The same numbers appear on DESE's Profiles site under Enrollment by Grade, Enrollment by Race/Gender and Enrollment by Selected Population.

The Hub describes the file as covering "all Massachusetts public schools and districts since 1994." The export also holds rows for 1992 and 1993, but those two years only have first language not English, English learners (1993) and low income. Nothing else exists for them.

## How the years work

`SY` is the **spring** of the school year. `2026` means 2025-26. DESE counts enrollment as of October 1, so `2026` is the October 1, 2025 count. The cleaned files add `school_year_label` (for example `2025-26`) so nobody has to do that math.

## What kinds of places are in it

| Type | Rows | What it is |
|---|---:|---|
| State | 48 | Statewide totals. From 2012 on there are two state rows a year: **State** (`00000000`) and **Collaborative State Totals** (`09990999`). Use `00000000` for the state. |
| District | 13,452 | Districts, including charters, regional and vocational districts |
| School | 64,840 | Individual schools |
| Collaborative | 377 | Educational collaboratives, 2012 on |

3,296 places in all. Each code always carries one name and one type. Codes are 8 digits and keep their leading zeros in the cleaned files (the state total is `00000000`). A school's first four digits match its district's.

## Identifier columns

| Column | DESE's description | Notes |
|---|---|---|
| `SY` / `school_year` | School Year | Number, spring year |
| `school_year_label` | | Added in cleaning, like `2025-26` |
| `DIST_CODE` / `dist_code` | District Code | 8 digits, zero padded |
| `DIST_NAME` / `dist_name` | District Name | |
| `ORG_CODE` / `org_code` | Organization Code | 8 digits, zero padded |
| `ORG_NAME` / `org_name` | Organization Name | |
| `ORG_TYPE` / `org_type` | Organization Type | State, District, School or Collaborative |

## Measure columns

Counts are numbers of students. Percents run 0 to 100 and are DESE's own, rounded to one decimal, so race or gender shares can add to 99.9 or 100.1. "Years" are the years where at least half of the rows have a value.

| Column | DESE's description | Unit | Years | Watch out for |
|---|---|---|---|---|
| `TOTAL_CNT` | Total Enrolled Count | students | 1994-2026 | |
| `PK_CNT` | Pre-K Enrollment Count | students | 1994-2006, 2009-2026 | **2007 and 2008:** places that don't serve a grade are blank instead of 0 (PK and grades 6 to 12). Treat a blank in those two years as 0 for places that never had the grade. |
| `K_CNT` | Kindergarten Enrollment Count | students | 1994-2026 | |
| `G1_CNT` to `G5_CNT` | 1st to 5th Grade Enrollment Count | students | 1994-2026 | |
| `G6_CNT` to `G12_CNT` | 6th to 12th Grade Enrollment Count | students | 1994-2006, 2009-2026 | Same 2007-2008 blank issue as PK |
| `SP_CNT` | Students Receiving Special Education beyond 12th Grade Count | students | 2003-2026 | **Before 2003** this wasn't reported, so the grade columns don't add up to the total in those years |
| `AIAN_PCT` | American Indian or Alaska Native Enrollment Percent | percent | 1995-1998, 2000-2026 | |
| `AS_PCT` | Asian Enrollment Percent | percent | 1994-2026 | |
| `BAA_PCT` | Black or African American Enrollment Percent | percent | 1994-2026 | |
| `HL_PCT` | Hispanic or Latino Enrollment Percent | percent | 1994-2026 | |
| `MNHL_PCT` | Multi-Race, Not Hispanic or Latino Enrollment Percent | percent | 2006-2026 | **New category in 2006** with the federal race/ethnicity change, so other race shares shift a little that year |
| `NHPI_PCT` | Native Hawaiian or Other Pacific Islander Enrollment Percent | percent | 2006-2026 | New in 2006 |
| `WH_PCT` | White Enrollment Percent | percent | 1994-2026 | |
| `FE_PCT` | Female Enrollment Percent | percent | 1994-2026 | |
| `MA_PCT` | Male Enrollment Percent | percent | 1994-2026 | |
| `NB_PCT` | Nonbinary Enrollment Percent | percent | 2019-2026 | New in 2019 |
| `EL_CNT`, `EL_PCT` | English Learners Enrollment Count / Percent | students, percent | 1993, 1995-1998, 2000-2026 | |
| `FLNE_CNT`, `FLNE_PCT` | First Language Not English Enrollment Count / Percent | students, percent | 1992-2026 | |
| `HN_CNT`, `HN_PCT` | High Needs Enrollment Count / Percent | students, percent | 2013-2026 | Starts 2013 |
| `LI_CNT`, `LI_PCT` | Low Income Enrollment Count / Percent | students, percent | 1992-2014, 2022-2026 | **Two different measures share this name.** See below. |
| `ECD_CNT`, `ECD_PCT` | Economically Disadvantaged Enrollment Count / Percent | students, percent | 2015-2021 | **Only these seven years.** See below. |
| `SWD_CNT`, `SWD_PCT` | Students with Disabilities Enrollment Count / Percent | students, percent | 1995-1998, 2000-2026 | |

**Gaps in 1994 and 1999:** students with disabilities has state and district figures but no school figures in those two years. American Indian or Alaska Native and English learners are blank for many places in 1994 and 1999 (and AIAN often elsewhere too). Most of those look like places with none, but the file doesn't say, so the cleaned data leaves them blank.

## The income break, in plain terms

DESE has measured family income three different ways. The Hub page puts it this way: "Economically Disadvantaged was used 2015-2021. Low Income was used prior to 2015, and a different version of Low Income has been used since 2022."

| Years | Column | What it counted |
|---|---|---|
| 1992-2014 | `LI_*` | **Low income (old):** eligible for free or reduced-price meals |
| 2015-2021 | `ECD_*` | **Economically disadvantaged:** in SNAP, TAFDC, foster care or MassHealth. DESE says these "cannot be directly compared to 'low income' data in prior years." ([DESE](https://www.doe.mass.edu/infoservices/data/ed.html)) |
| 2022-2026 | `LI_*` | **Low income (new):** in public assistance programs, certified by family income up to 185% of the federal poverty line, or homeless. ([DESE](https://www.doe.mass.edu/InfoServices/data/sims/redefining-lowincome.html)) |

So a line that runs from 2010 to 2026 through these columns is three different rulers stitched together. The chart page marks the 2015 and 2022 breaks with dashed lines and won't compare first and last years across them.

## Other things worth knowing

- **2021 drop.** Statewide enrollment fell about 37,000 between the 2019-20 and 2020-21 counts (948,828 to 911,465), and pre-K fell from 30,616 to 21,176. That's the pandemic, not a data error.
- **Schools open and close.** `orgs.csv` gives each place's first and last year. A school that stops partway through a chart closed, merged or changed codes.
- **Charter and regional districts** report as their own districts. A town's students may be spread across several districts.
- **Blanks are blanks.** The cleaned files never turn a blank into 0. In `enrollment_long.csv.gz`, blank values are left out entirely.

## The cleaned files

| File | One row per | What's in it |
|---|---|---|
| `data/clean/enrollment.csv` | place and year | Every column above, numbers as numbers, plus `school_year_label` |
| `data/clean/state.csv`, `districts.csv`, `schools.csv`, `collaboratives.csv` | place and year | The same file split by type |
| `data/clean/enrollment_long.csv.gz` | place, year and measure | `school_year, org_type, org_code, measure, value`. Best for pivot tables, R or Python |
| `data/clean/orgs.csv` | place | `org_code, org_name, org_type, dist_code, dist_name, first_year, last_year, years, open_in_latest_year` |
| `data/clean/measures.csv` | measure | Label, group, unit, years reported, and a note |
| `data/clean/coverage.csv` | measure | Share of rows with a value in each year, 0 to 1 |

---

*The Enrollment Hermald · Data through 2025-26*
