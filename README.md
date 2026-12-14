<p align="center"><img src="assets/masthead.svg" alt="The Enrollment Hermald: Massachusetts school enrollment, 1992 to 2026" width="100%"></p>

# Massachusetts enrollment, made usable

*DESE's enrollment export turned into clean tables and a chart page you can point at any school or district.*

---

### Today's lead

DESE publishes Massachusetts enrollment by grade, race, gender and student group as one wide file: 78,717 rows, 44 columns, every number stored as text with commas, and three different income measures hiding under two names. This repo fixes that.

| In this edition | Where |
|---|---|
| **The chart page.** Pick places, measures and years, and it draws the charts and writes the headline. | `docs/index.html` |
| **Clean tables.** Real numbers, zero-padded codes, split by state, district, school and collaborative. | `data/clean/` |
| **The data dictionary.** Every column, which years exist, and every place DESE changed the rules. | [`DATA_DICTIONARY.md`](DATA_DICTIONARY.md) |
| **The original file**, untouched. | `data/raw/` |
| **The cleaning script**, so next year's file takes one command. | `scripts/clean.py` |

### How to use the chart page

**On your own computer:** download the repo (green **Code** button, then **Download ZIP**), unzip it, and double-click `docs/index.html`. It runs in any browser with no internet and nothing to install. Keep the `data` folder next to `index.html`.

**On the web:** once GitHub Pages is turned on for this repo (Settings, Pages, deploy from the `main` branch, `/docs` folder), the same page lives at a web address.

Then:

1. **Places.** Type a district, school or code. Up to 8 at once, each with its own color that stays put as you add and remove others.
2. **Measures.** Add one, or use a quick set: total enrollment, race and ethnicity mix, gender, students per grade, selected populations, or the income measures.
3. **Over time** draws lines or bars across the years you pick. **One year** puts places side by side, as grouped or stacked bars.
4. **Change since first year** swaps counts for growth or decline, so a district of 2,000 and one of 20,000 sit on the same scale.
5. **Hover** for exact numbers, open **Show the numbers** under any chart for the table, save any chart as a picture, or download the chart's data as a CSV.
6. **Copy link** keeps the exact view, so you can send someone straight to "Springfield, Holyoke and Chicopee, English learners, 2010 to 2026."

Counts and percents never share a chart, so picking both gives you two charts.

### Before you quote a number

- **Income is three measures, not one.** Low income (meal eligibility) through 2014, economically disadvantaged 2015 to 2021, and a new low income from 2022. They can't be compared across those breaks. The page draws dashed lines at the breaks, and in **Change since first year** it restarts the count at each break instead of measuring across it.
- **2007 and 2008** leave pre-K and grades 6 to 12 blank, instead of 0, for places that don't serve those grades.
- **Before 2003** there's no count of special education students beyond grade 12, so grades don't add up to the total.
- **Multi-race and Pacific Islander** start in 2006, **nonbinary** in 2019, **high needs** in 2013.
- **1992 and 1993** only have English learners, first language not English and low income.
- A school year is labeled by its spring: **2026 means 2025-26**, counted October 1, 2025.

The full list is in the [data dictionary](DATA_DICTIONARY.md).

### Updating it next year

1. Download the new export from the Massachusetts Education-to-Career Research and Data Hub (the dataset is "Enrollment: Grade, Race/Ethnicity, Gender, and Selected Populations").
2. Save it over `data/raw/dese_enrollment_1992_2026.csv`, or anywhere you like.
3. Run `python3 scripts/clean.py path/to/new.csv`. It needs Python 3.8 or newer and nothing else.

That rebuilds every file in `data/clean/` and the chart page's data in `docs/data/`.

### A second, separate edition: The Integration Hermald

`docs/integration/index.html` is its own page for the 2020 School Integration Inventory: 907 districts and charters in 48 states with an open federal court order, an active voluntary agreement, a desegregation plan reported to the federal Civil Rights Data Collection, or a voluntary integration policy. It has its own data and doesn't touch the enrollment page.

- Filter by kind, state, name, how a policy works, kind of organization and kind of community.
- Charts show where they are, when the orders, agreements and policies started, and who's enrolled next to all 907.
- Tap any name in the list for the inventory's description and its sources.
- **The inventory's publisher isn't named in the file.** See [INTEGRATION_DICTIONARY.md](INTEGRATION_DICTIONARY.md) for every column and gap.

To rebuild it from a new copy: `python3 scripts/clean_integration.py path/to/inventory.csv`.

### What's in the folders

```
data/raw/dese_enrollment_1992_2026.csv   DESE's export, as downloaded
data/clean/                              cleaned tables (see the data dictionary)
docs/index.html, app.js, style.css       the chart page
docs/data/index.js                       state, district and collaborative data for the page
docs/data/schools/<district code>.js     school data, loaded when you pick a school
scripts/clean.py                         turns the raw export into everything above

data/raw/school_integration_inventory_2020.csv   the integration inventory, as shared
data/clean/integration/inventory.csv             its cleaned table
docs/integration/                                its own page and data
scripts/clean_integration.py                     rebuilds the two above
```

### Credits

Data: Massachusetts Department of Elementary and Secondary Education, published on the Massachusetts Education-to-Career Research and Data Hub. Exported December 14, 2026; DESE last updated it October 23, 2026.

---

*The Enrollment Hermald · Data through 2025-26*
