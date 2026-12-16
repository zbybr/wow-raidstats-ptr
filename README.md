# World of Warcraft PTR Preview

**[团本统计 · Rankings](https://zbybr.github.io/wowxptr-previews/#rank)** &nbsp;·&nbsp; **[掉落手册 · Loot Guide](https://zbybr.github.io/wowxptr-previews/#loot)**

用魔兽世界公共测试服（PTR）的公开战报比较各专精在不同首领战中的表现，查看玩家常用的天赋，再按拾取专精查找装备来源。

[English guide](#english-guide)

## 团本统计

1. **选一场战斗。** 选择难度和首领，分别查看输出和坦克的 DPS，以及治疗的有效 HPS。想比较单目标和多目标表现，可以切换到「校准室」，按目标数、时长和站位筛选。
2. **看分布和样本量。** 中位数反映典型表现，95 百分位反映高水平样本的表现。点击带链接的最高值，可以回到 Warcraft Logs 查看对应战报。
3. **展开天赋树。** 选定单个首领或校准室场景后，点击专精名称，查看职业、专精和英雄天赋的选取率。「全部首领」视图不显示天赋树。

团本统计来自公开的 Warcraft Logs 战报，包含持续超过两分钟的击杀和灭团。比较专精时，请留意样本量、击杀与灭团的比例，以及页面上的快照时间。

## 掉落手册

例如，想找一件带急速的饰品，可以先选职业和拾取专精，再将部位设为「饰品」、属性设为「急速」。点击物品名固定详情，查看来源、属性和特效，或用「导出 CSV」保存筛选结果。也可以直接搜索中英文物品名或物品 ID。

手册结合游戏数据表和 Raidbots XPTR 数据整理。大秘境的首领列表示地下城手册中的归属。拾取专精筛选仅供参考，实际分配和交易资格以游戏内规则为准。

## English guide

Explore World of Warcraft Public Test Realm (PTR) data before a patch goes live. The **Rankings** tab supports English and Simplified Chinese. The **Loot Guide** has a Chinese interface and accepts English item names and item IDs.

- **Compare specs.** Choose a difficulty and boss to compare damage dealers and tanks by DPS, or healers by effective HPS. In the Calibration Chamber, filter by target count, duration, and positioning.
- **Read the numbers.** Start with the median for a typical result. Switch to the 95th percentile to compare strong performances, or follow a linked maximum to the original Warcraft Logs report.
- **Inspect talents.** Select a single boss or a Calibration Chamber scenario, then click a spec name to see class, spec, and hero talent pick rates. Talent trees are hidden in the all-bosses view.
- **Find gear.** Filter by loot spec, source, slot, or stat. Click an item to pin its tooltip, or export the filtered list as CSV.

Raid rankings include both kills and wipes lasting over two minutes from public Warcraft Logs reports. Check sample sizes, the mix of kills and wipes, and the snapshot time before comparing specs. The loot guide uses game data tables and Raidbots XPTR data. Mythic+ boss names refer to Dungeon Journal entries. Loot spec filters are a guide only. In-game rules determine who can receive or trade an item.

> **PTR 数据会随测试调整。** 当前版本和收录范围以页面为准。<br>
> **PTR data can change between builds.** Check the site for the patch and encounters covered by the current snapshot.

## Local preview · 本地预览

The site reads bundled snapshots. To preview it locally with Python 3, run these commands and open [127.0.0.1:8000](http://127.0.0.1:8000/).

```sh
git clone https://github.com/zbybr/wowxptr-previews.git
cd wowxptr-previews
python -m http.server 8000 --bind 127.0.0.1
```

Serve the files over HTTP so the browser can load the JSON snapshots. No build step or Warcraft Logs API key is required.
