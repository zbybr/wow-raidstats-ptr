# World of Warcraft PTR Preview

**[Raid Rankings](https://zbybr.github.io/wowxptr-previews/#rank)** · **[Loot Guide](https://zbybr.github.io/wowxptr-previews/#loot)**

Compare spec performance by boss, explore talent pick rates, and find gear for your loot spec on the World of Warcraft Public Test Realm (PTR).

> PTR data can change between builds. Check the site for the patch, encounters, and snapshot time.

## Raid rankings and talents

The **Rankings** tab is available in English and Simplified Chinese.

- **Compare specs.** Choose a difficulty and boss to compare damage dealers and tanks by DPS or healers by effective HPS. In the Calibration Chamber, filter by target count, duration, and positioning.
- **Read the numbers.** Use the median to see a typical result or the 95th percentile to compare strong performances. Click a linked maximum to open the original Warcraft Logs report.
- **Explore talents.** Select a single boss or a Calibration Chamber scenario, then click a spec name to see class, spec, and hero talent pick rates. Talent trees are hidden in the **All bosses** view.

Raid rankings use public Warcraft Logs reports and include both kills and wipes lasting over two minutes. Check the sample size and the mix of kills and wipes when comparing specs.

## Loot guide

The **Loot Guide** has a Chinese interface. You can search by English or Chinese item name or by item ID.

To find trinkets with Haste, for example, select your class and loot spec, then filter by slot and stat. Narrow the results by dungeon or boss, click an item to pin its tooltip, or export the filtered list as CSV.

The guide uses game data tables and Raidbots XPTR data. Mythic+ boss names indicate where items appear in the Dungeon Journal. Loot spec filters estimate eligibility. In-game rules determine who can receive or trade an item.

## Local preview

The site reads bundled snapshots. To preview it locally with Python 3, run these commands and open [127.0.0.1:8000](http://127.0.0.1:8000/).

```sh
git clone https://github.com/zbybr/wowxptr-previews.git
cd wowxptr-previews
python -m http.server 8000 --bind 127.0.0.1
```

Serve the files over HTTP so the browser can load the JSON snapshots. No build step or Warcraft Logs API key is required.
