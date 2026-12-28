# 剧情分析数据库

[人物关系表](./relationships.md) 按人物对合并两季内容。点季集号可核对台词，点事件序号可核对该季事件表。前两季均有剧透。

## 运行

在仓库根目录执行 `bun install`，再按需要运行以下命令。

```sh
bun run build                                    # 直接生成 GitHub Pages 静态网站
bun run ai:db                                    # 仅重建 SQLite 快照，含已核对的关系
bun run ai:relationships                         # 重建数据库并导出 Markdown
bun run ai:relationships --candidates            # 候选人物对、各类线索计数和收录状态
bun run ai:relationships --evidence Robby Langdon # 查询两人的事件、分集进展、季末结论和对话摘录
bun test                                         # 校验引用解析、事务回滚与时间线布局
```

以上命令均在本地运行。`ai:db` 和 `ai:relationships` 会生成 `src/ai/pitt.sqlite`。重建时先在内存中迁移表结构，再在事务中导入资料并校验引用。全部成功后才替换本地快照。快照不提交到 Git，直接改库的内容会在下次重建时丢失。

## 维护来源

| 文件 | 内容 |
| --- | --- |
| [角色名册](./data/characters.sql) | 角色、台本称呼、职务、图片来源、类别和展示顺序。头像文件放在 `src/assets/characters/` |
| [关系图](./data/graph.sql) | 网站关系图各分组及有向边 |
| [季简介](./data/seasons.sql) | 季标题、班次范围、简介与重点情节 |
| [第一季](./data/timeline-s1.sql)、[第二季](./data/timeline-s2.sql) | 事件英文标题、逐集进展、补充场景、指定参与者 |
| [关系分析](./data/relationships.sql) | 已核对的人物对、总结、转折、事件原题和台词定位短语 |
| [Markdown 原文](../content/) | 分集台本、季事件表、季关系指南 |

时间线文件用 `(season, note_id)` 关联四张[临时输入表](./db/inputs.sql)。`note_id` 只在 SQL 文件内标识一条注解。导入时按季号和中文原题匹配事件，核对所有出现集数，再写入当前事件序号。交错场景可以在 `timeline_cast` 指定完整名单，覆盖自动推断。SQL 字符串中的单引号写成两个单引号。

## 数据库迁移

[Drizzle 迁移入口](./db/migrate.ts) 使用 Bun SQLite 驱动。更改表结构时，在 [migrations](./db/migrations/) 追加一个顺序编号的 SQL 文件，在 [Drizzle 日志](./db/migrations/meta/_journal.json) 追加对应条目，递增 `idx` 和毫秒时间戳 `when`。文件名去掉 `.sql` 即为 `tag`。同一迁移内的多条语句用单独一行 `--> statement-breakpoint` 分隔。已应用的迁移保持原样。

`bun run db:migrate [数据库路径]` 只应用待执行的结构变更，默认目标是本地快照。Drizzle 在 `__drizzle_migrations` 记录版本与校验值。内容变化直接编辑上表中的 SQL 或 Markdown，然后执行 `bun run ai:relationships`，无需新增迁移。迁移接入前生成的旧快照可用 `bun run ai:db` 从来源重建。

## 静态网站

`bun run dev` 和 `bun run build` 都由 [Astro 集成](./astro.mjs) 调用 Bun，使用与分析命令相同的建库流程。构建无需预先生成本地快照，也不会读取手改过的快照。[站点查询](./site-data.ts) 通过 Vite 虚拟模块把各组件所需字段交给 Astro，构建过程不写中间数据文件。

GitHub Pages 只发布 `dist/`。中文关系页位于 `/pitt/relationships/`，正文和证据链接全部写入 HTML。人物筛选仅切换已渲染行的可见性，禁用 JavaScript 仍可阅读全表。季集号跳到台本中的说话人，事件编号跳到该事件的当集节点。后续新增固定分析时，可以在站点查询中增加结果集，在 [类型声明](./virtual.d.ts) 注册相应模块，再由 Astro 渲染。

## 数据结构

[基础表](./db/migrations/0000_atlas.sql) 和 [关系表与视图](./db/migrations/0001_relationships.sql) 使用 SQLite STRICT 表。人物以角色名册的 slug 标识。季号、集号和原文行号从 1 开始，场景号从 0 开始。

| 查询对象 | 表或视图 | 关联方式 |
| --- | --- | --- |
| 季与剧集 | `seasons`、`season_highlights`、`episodes` | 季简介、站点摘要、每集标题、班次时间和源文件 |
| 角色 | `characters`、`character_categories` | 只建模有头像的 21 人，保留台本称呼、职务、分组和图片来源 |
| 台本 | `scenes`、`transcript_lines` | 按季、集、场景取上下文。名册外对白和场景说明只保留原文，`speaker` 为空 |
| 事件 | `event_sources`、`events`、`event_episodes` | 事件主键为季号与季内序号。跨集事件按实际出现集数关联到英文进展，允许中间缺集 |
| 事件证据 | `event_scenes`、`event_characters` | 时间线标注的场景与事件级参与者。`events.cast_source` 区分人工指定和名称匹配。参与者未必在该事件的每集都出场 |
| 原关系资料 | `guides`、`guide_sections`、`episode_notes`、`season_relationships` | 中英文分节保存，另拆中文逐集摘要和可明确识别的季末人物对。群体描述不拆成两两关系 |
| 网站关系图 | `graph_groups`、`graph_edges` | 保留原有向边的分组、方向和标签 |
| 候选线索 | `exchanges`、`shared_events`、`relationship_candidates` | 同场相邻发言人切换、共同事件、图谱和季末资料分别计数。相邻发言只用于定位对话 |
| 关系分析 | `relationships`、`relationship_developments`、`relationship_report` | 每对仅一行，按 slug 排序去重。每次转折外键指向具体事件的具体一集，可追到原文。视图提供合并后的简表 |

### 查询示例

从根目录运行以下命令，查询 Langdon 的关系。后续分析可以直接用 Bun 打开快照，也可以用 [buildDatabase](./db/index.ts) 在内存中导入基础资料再运行自己的分析。

```sh
bun -e 'import { Database } from "bun:sqlite"
const db = new Database("src/ai/pitt.sqlite", { readonly: true })
console.table(db.query("SELECT * FROM relationship_report WHERE ? IN (person_a, person_b)").all("Langdon"))
db.close()'
```

按事件回查不同人物的转折时，同时指定季号和事件序号。

```sql
SELECT d.episode, a.script_name, b.script_name, d.change, ep.source, d.transcript_line
FROM relationship_developments d
JOIN relationships r ON r.id = d.relationship_id
JOIN characters a ON a.slug = r.character_a
JOIN characters b ON b.slug = r.character_b
JOIN episodes ep USING (season, episode)
WHERE d.season = 1 AND d.event_no = 48
ORDER BY d.episode, d.transcript_line;
```

## 更新关系分析

只收录影响信任、情感、立场、职业处境或重要决定的互动。相同职务、多人抢救或频繁同场都不足以证明关系。已故导师等间接影响需要具体事件和当事人的反应支撑。

1. 用 `--candidates` 发现线索，按台本称呼用 `--evidence` 查看一对人物。每集只摘取相邻发言切换最多的一场，最多 2,200 个字符。完整上下文见原台本。
2. 如需模型起草，可单独执行 `bun run ai:relationships --draft Robby Langdon`。仅此模式会把该对人物的资料交给项目已有的 OpenCode 模型 `cliproxyapi/deepseek-v4.1-flash`，需要本机已配置该提供方。输出为待核对的 JSON，证据不足时返回 `null`，不会覆盖报告。
3. 核对后编辑 [relationships.sql](./data/relationships.sql)。在 `reviewed_pairs` 新增唯一编号、两个台本称呼和总结。在 `reviewed_changes` 按编号和顺序填写季号、集号、事件中文原题、变化描述和可定位的英文台词片段。总结最多 55 字，每对保留 1 到 5 个节点，单节点最多 90 字，发展合计最多 220 字。当前发布的每个节点都有台本定位。
4. 重新运行 `bun run ai:relationships` 和 `bun test`。事件按季和原题解析，重排序后会更新序号与链接。台词片段必须在该集两人的发言中唯一匹配。如果时间线只列出其中一人，还须由同一场景中双方的发言佐证。更名、缺集或台词失配会导致校验失败。
