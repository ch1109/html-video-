# STYLE-002《暗房审片台 · Obsidian Lightbox》设计规范（L5 正式不可变版 1.0.0）

> 状态：**L5 正式不可变版本（approved / locked，2026-12-06 经用户实播验收 M1 / M2 / M3 三条标杆短片批准发布）**
> 工艺基线：遵循 [director-craft.md](file:///Users/chch/Desktop/视频创作系统/AI_Video_Studio_V2.2/system/standards/director-craft.md)，摒弃廉价扁平网页看板与粗边白卡（AP-013 / AP-014）。

---

## 一、风格身份（Style Identity）

- **视觉世界**：金融调查纪录片与权威合规审计的**暗房背光审片灯箱（Obsidian Inspection Lightbox）**。
- **核心材质**：深曜石毛玻璃审片台、微距摄影级实体棉纸卷宗、悬浮多层磨砂光学玻璃、烟熏胡桃木圆桌、精密黄铜与阳极氧化黑铝光学器械。
- **记忆点机制**：每部作品必须提炼一道贯穿全片的**权威朱红光学元素**（穿透光束 / 校准标尺 / 修订主干），用同一元素在不同幕之间变形传递，驱动「变化」而非「淡入」。

---

## 二、核心视觉与动效语法

1. **色彩系统（克制暗调 + 唯一高能语义红）**
   - 底色：`#0A0D12`（曜石暗角）→ `#141922`（中央微透背光区），叠 4.5% 35mm 胶片颗粒；
   - 主字与棉纸：`#EFE9DC`（暖象牙白）、`#B8B0A2`（次级说明）；
   - 权威语义高亮：`#DF3628`（朱红穿透束/红线/钢印/禁令）+ `#C8A86B`（黄铜金标尺与档案微标）。
2. **排版与电影字幕**
   - 中文：`Noto Sans SC` Regular/Black；数据与编号：`Georgia` + `SFNSMono`/`Menlo`；
   - 字幕：**严禁粗黑描边**，采用底部渐变暗角托底（`rgba(10,13,18,0.92)`）+ 暖象牙白纤细字（`42px`）。
3. **物理重量感与跨幕传递**
   - 纸张带空气阻尼（`power3.out`）、重锤钢印/闸门带重力加速砸落（`power4.in` + 2–4px 相机短促震颤）、光学透视结合实时 `clip-path`。
4. **绝不做红线**
   - 绝不使用扁平灰底蓝框、粗黑边白卡、白底贴纸 `multiply` 强混、或无语义呼吸缩放凑数。

---

## 三、验收样片基线（M1 / M2 / M3）

| 样本 | 结构类型 | 专属视觉物象 | 记忆点演进 | 交付文件 |
|---|---|---|---|---|
| **M1** | 数据与比例对比 | 黄铜机械天平 + 金属标准砝码 + 磨砂光学玻璃柱 + 皮革账簿卡尺 | 朱红光学校准基准线 → 对比横轴 → 新加坡锁扣 → 双账本上下平衡卡尺 | [m1-director-v002.mp4](file:///Users/chch/Desktop/视频创作系统/AI_Video_Studio_V2.2/projects/PROJECT-M1-DIRECTOR/exports/m1-director-v002.mp4) |
| **M2** | 因果流程（AT-05） | 缠红绳法规卷宗 + 硅晶圆微距 + 机械光圈快门 | 破纸朱红修订光带 + 同一 DOM 数字 `3` 飞跃落位展开 6 大技术领域 → 双窄红闸锁死光圈 | [m2-director-v002.mp4](file:///Users/chch/Desktop/视频创作系统/AI_Video_Studio_V2.2/projects/PROJECT-M2-DIRECTOR/exports/m2-director-v002.mp4) |
| **M3** | 观点对比与穿透排雷 | 机密棉纸封套 + 3D 磨砂胶片堆栈 + 胡桃木圆桌 + 德国黄铜检视镜 | 朱红光学手术刀劈穿三证 → 旋转为垂直穿透轴 → 桌心警戒线 → 检视镜环 → 审片封条线 | [m3-director-v002.mp4](file:///Users/chch/Desktop/视频创作系统/AI_Video_Studio_V2.2/projects/PROJECT-M3-DIRECTOR/exports/m3-director-v002.mp4) |
