"""S38 M3：F/T 新格式自动校验、双模型对账、幂等导入与底稿快照撤回测试。

所有写入操作均在 tmp_path 隔离执行，不触碰仓库真实数据。
"""
from __future__ import annotations

import copy
import json
import shutil
import subprocess
from pathlib import Path

import pytest

from tools import look_intake as intake, look_intake_ft as ft, look_library as lib, look_pages as pages

ROOT = Path(__file__).resolve().parent.parent


def _make_png(path: Path, width: int = 1280, height: int = 720, color: str = "blue") -> None:
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color={color}:s={width}x{height}", "-frames:v", "1", str(path)],
        check=True,
    )


@pytest.fixture()
def env(tmp_path: Path):
    """隔离仓库与生产目录：复制最小必要只读字典与源数据到 tmp_path。"""
    repo = tmp_path / "repo"
    work = tmp_path / "生产"
    for d in ("source", "production"):
        shutil.copytree(ROOT / "library" / d, repo / "library" / d)
    for f in ("taxonomy.json", "placement.txt"):
        shutil.copy(ROOT / "library" / f, repo / "library" / f)
    (repo / "library/catalog").mkdir(parents=True, exist_ok=True)
    shutil.copy(ROOT / "library/catalog/2.1.json", repo / "library/catalog/2.1.json")
    (repo / "library/atlas").mkdir(parents=True, exist_ok=True)
    shutil.copy(ROOT / "library/atlas/01.json", repo / "library/atlas/01.json")
    for f in ("ledger.json", "queue.json", "ft_ledger.json"):
        (repo / "library/production" / f).unlink(missing_ok=True)
    (work / "任务").mkdir(parents=True, exist_ok=True)
    return repo, work


def _valid_research_data(existing_id: str) -> dict:
    specs = [
        ("水平甩镜", "A01", "镜头极速横向摇动产生动态模糊并在模糊峰顶切入下镜", "画面快速横甩模糊换镜"),
        ("前推穿门", "A02", "机位持续前推穿过窄门框后自然进入全新的室内空间", "镜头往前冲过门洞换场"),
        ("前景擦除", "B01", "近景物体从一侧横穿全屏短暂遮住画面时完成背后切镜", "有人走过镜头遮挡换场"),
        ("圆形虹膜", "B02", "圆形蒙版从画面中心收缩闭合或向外扩张揭开下一镜头", "画面像圆洞收缩放大切换"),
        ("轮廓匹配", "C01", "前镜主体的几何外轮廓停在固定位置由下镜同形物体接替", "圆盘直接变成月亮接上"),
        ("色块衔接", "C02", "前后两镜在同一屏幕区域铺满相同主色块借颜色自然过渡", "靠一整块相同颜色接下镜"),
        ("旋转换场", "A02", "画幅绕中心轴高速顺时针旋转并借角速度切入后段镜头", "画面转一圈甩到下一个"),
        ("推挤滑入", "A01", "后段画面从右边缘清晰平移推入并把前段整幅推出屏幕", "新画面把旧画面整张推走"),
        ("百叶切分", "B02", "画面沿平行等宽条带同时翻转露出底层下一组镜头内容", "像百叶窗一条条翻成下镜"),
        ("翻页折角", "B01", "画面一角卷起并向对角掀开如同翻动纸质书页露出新镜", "像翻书一样把画面掀开"),
        ("虚焦切换", "C02", "前段焦点彻底失焦成光斑后再于下段重新对实主体画面", "画面糊成一片再对焦变清"),
        ("缩放拉远", "A02", "画面迅速向外拉远缩小为画中画并顺势展开后段全景场景", "画面猛地缩小退成大场景"),
    ]
    anchors = []
    for i, (name, sub, say, plain_say) in enumerate(specs):
        anchors.append({
            "名称": name,
            "英文名": f"Transition {i + 1}",
            "别名": [f"{name}技法"],
            "大白话说法": [plain_say],
            "小类": sub,
            "维度取值": {"连接线索": "方向", "切换方式": "推进", "素材条件": "运动一致"},
            "一句话": say,
            "可辨认的特征": [
                f"前段尾部呈现{name}特有的视觉起势",
                f"过渡帧存在明确的{name}衔接标记",
                f"后段起幅完整承接{name}的节奏收尾",
            ],
            "容易混": [{"词": f"传统叠化{i + 1}", "差在哪": f"{name}依靠明确几何或运动线索衔接，而非半透明叠加"}],
            "什么时候用": "相邻镜头需要自然衔接时",
            "什么时候别用": "两段画面运动方向相反时",
            "可以调的": [{"名称": "时长", "范围": "0.2–0.5秒", "调了会怎样": "越短越利落"}],
            "通用提示词": f"前段以【前段主体】在【画面位置】触发{name}，后段以【后段主体】顺势承接完成切换",
            "来源": [
                {"标题": f"权威教材{i + 1}", "链接": f"https://filmguide{i + 1}.org/transition-{i + 1}", "它怎么说": f"教材界定了{name}的触发条件与画幅关系"},
                {"标题": f"专业手册{i + 1}", "链接": f"https://editdocs{i + 1}.edu/ref-{i + 1}", "它怎么说": f"官方手册说明了{name}的前后两段素材匹配规则"},
            ],
        })
    asks = [
        {"问": f"{specs[i % 12][3]}怎么实现第{i + 1}例", "该找到": specs[i % 12][0]}
        for i in range(20)
    ]
    return {
        "任务": "F09-1",
        "领域": "转场",
        "一句话": "研究两个相邻画面靠什么过渡接上的方法集合",
        "专业资料": [
            {"标题": f"剪辑与转场参考{k}", "链接": f"https://ref{k}.org/doc", "它怎么分": "按视觉线索分类", "我们用了什么": "借用线索维度", "没用什么和原因": "未用软件滤镜目录，太零散"}
            for k in range(1, 5)
        ],
        "大白话问法": asks,
        "边界": [
            {"相邻领域": "剪辑手法与节奏", "怎么判断": "看得见画面在换的过程归转场，直接切靠剪点接的归剪辑", "归这边的例子": "方向甩镜转场", "归那边的例子": "动作接剪直切"},
            {"相邻领域": "视觉特效与合成", "怎么判断": "去掉它两段就接不上归转场，画面照常播归特效", "归这边的例子": "遮罩划像转场", "归那边的例子": "画面叠加雾气"},
        ],
        "维度": [
            {"名称": "连接线索", "回答什么问题": "前后两段靠什么接上", "可选": "一个", "取值": ["形状", "方向", "颜色", "遮挡"], "和谁会打架": "同一转场主线索单一"},
            {"名称": "切换方式", "回答什么问题": "画面如何从前段变到后段", "可选": "一个", "取值": ["推进", "遮罩", "叠化", "变形"], "和谁会打架": "无"},
            {"名称": "素材条件", "回答什么问题": "前后素材须满足什么前提", "可选": "多个", "取值": ["运动一致", "颜色相近", "含前景遮挡"], "和谁会打架": "无"},
        ],
        "大类": [
            {"编号": "A", "名称": "运动衔接", "小类": [
                {"编号": "A01", "名称": "方向平移", "说明": "靠同向移动衔接", "预计词数": 6},
                {"编号": "A02", "名称": "旋转推进", "说明": "靠缩放或旋转衔接", "预计词数": 5},
            ]},
            {"编号": "B", "名称": "遮挡与遮罩", "小类": [
                {"编号": "B01", "名称": "前景擦除", "说明": "利用实景物体划过遮挡", "预计词数": 5},
                {"编号": "B02", "名称": "几何遮罩", "说明": "用图形蒙版切开画面", "预计词数": 6},
            ]},
            {"编号": "C", "名称": "形态与色彩", "小类": [
                {"编号": "C01", "名称": "形状匹配", "说明": "前后几何轮廓对齐替换", "预计词数": 5},
                {"编号": "C02", "名称": "色块过渡", "说明": "靠相近色块衔接两镜", "预计词数": 4},
            ]},
        ],
        "锚点词": anchors,
        "试放": [{"编号": existing_id, "放到": "A01", "凭什么": "依赖前后同向平移运动完成切换", "拿不准": False}],
        "该移走的": [],
        "样例形式": {"主要用什么": "可换前后画面的双段对照网页", "统一题目": "两张静图与两段同向移动素材", "怎么算证明了": "换三对素材后仍看得清衔接线索"},
        "没做到的": "",
    }


def _write_research_dir(work: Path, data: dict, md_text: str = "本方案围绕转场的视觉连接线索与素材条件建立三维体系，与旧分类相比去掉了按软件滤镜名罗列的方式，拿不准的三件事已逐条给出选项。") -> Path:
    d = work / "任务/F09_转场/1/交付"
    d.mkdir(parents=True, exist_ok=True)
    (d / "研究.json").write_text(json.dumps(data, ensure_ascii=False, indent=2), "utf-8")
    (d / "说明.md").write_text(md_text, "utf-8")
    (d / "完成.txt").write_text("F09-1 完成", "utf-8")
    return d


# ---------------------------------------------------------------- 1. 目录发现、安全防线与旧通道变量升级

def test_locate_and_security_guards(env, tmp_path: Path):
    repo, work = env
    existing = next(iter(lib.all_ids(repo)))
    d = _write_research_dir(work, _valid_research_data(existing))

    # 自动定位 Fxx-1
    assert ft.locate(work, "F09-1") == d
    assert ft.infer_kind(d, "F09-1") == "research"

    # 缺少 完成.txt 必须拦下
    (d / "完成.txt").unlink()
    r = ft.scan(repo, work, "F09-1")
    assert not r["ok"] and any("完成.txt" in x for x in r["bad"])
    (d / "完成.txt").write_text("ok", "utf-8")

    # 软链接文件必须拦下
    outside = tmp_path / "outside.md"
    outside.write_text("外部文件不应该被读取，长度超过三十个字用来测试软链接拦截机制", "utf-8")
    (d / "说明.md").unlink()
    (d / "说明.md").symlink_to(outside)
    r = ft.scan(repo, work, "F09-1")
    assert not r["ok"] and any("软链接" in x for x in r["bad"])

    # 软链接交付目录必须拦下
    sym_dir = tmp_path / "sym_delivery"
    sym_dir.symlink_to(d)
    with pytest.raises(lib.LookError, match="软链接"):
        ft.locate(work, str(sym_dir))

    # 路径越界拦截
    with pytest.raises(lib.LookError):
        ft.locate(work, "../etc")


def test_legacy_look_intake_requires_two_vars(env):
    """确认 look_intake.py 的通用提示词【变量】校验已升级为 >= 2。"""
    repo, _ = env
    known = intake.tax.libs(repo)["C03"]
    row = {
        "一句话": "一侧打主光拉开立体明暗反差",
        "通俗说明": "正面平光改为单侧主光后，物体出现清晰亮部与暗部过渡。",
        "识别特征": ["单侧亮面", "渐进明暗", "反方向阴影"],
        "常见错误": ["双侧等强补光", "影子方向错乱"],
        "常见叫法": ["侧光", "半边光"],
        "二级分类": "布光方式",
        "专业字段": {v: "具体描述" for v in known["detail"].values()},
        "可单独借用": {"材质光影": "单侧主光不补暗面"},
        "适合": ["产品展示", "静物特写"],
        "不适合": ["需要均匀照亮全文标签"],
        "用法例子": [{"题目": "陶碗", "画面": "泥坯受侧光", "怎么动或怎么用": "旋转观察明暗"}],
        "前提": ["弱环境光"],
        "通用提示词": "拍摄【主体】，采用左侧单灯照明",  # 只有 1 个变量，须拦下
    }
    bad, _ = intake._words(row, known["subs"], known, {})
    assert any("两个【变量】" in x for x in bad)

    row["通用提示词"] = "拍摄【主体】，背景是【底色】，采用左侧单灯照明"
    bad2, _ = intake._words(row, known["subs"], known, {})
    assert not any("【变量】" in x for x in bad2)


# ---------------------------------------------------------------- 2. Fxx-1 领域研究

def test_research_import_idempotent_and_rollback(env):
    repo, work = env
    existing = next(iter(lib.all_ids(repo)))
    _write_research_dir(work, _valid_research_data(existing))

    r1 = ft.accept(repo, work, "F09-1")
    assert r1["done"] and not r1["same"] and r1["terms"] == 12 and r1["asksFrozen"]
    atlas_f = repo / "library/atlas/09.json"
    asks_f = repo / "library/atlas/asks-09.json"
    assert atlas_f.is_file() and asks_f.is_file()
    doc = json.loads(atlas_f.read_text("utf-8"))
    assert doc["field"] == "09" and len(doc["axes"]) == 3 and len(doc["terms"]) == 12

    # 重复导入完全幂等
    r2 = ft.accept(repo, work, "F09-1")
    assert r2["done"] and r2["same"]

    # 撤回后完全还原
    rb = ft.rollback(repo, "F09-1")
    assert rb[0]["done"] and not atlas_f.exists() and not asks_f.exists()

    # 撤回后可重新导入
    r3 = ft.accept(repo, work, "F09-1")
    assert r3["done"] and not r3["same"] and atlas_f.is_file()


@pytest.mark.parametrize("mutator, expect", [
    (lambda d: d["专业资料"].pop(), "至少需要 4 份"),
    (lambda d: d["大白话问法"].pop(), "必须恰好 20 条"),
    (lambda d: d.update(维度=[
        {"名称": "流派", "回答什么问题": "a", "可选": "多个", "取值": ["1", "2"]},
        {"名称": "媒介", "回答什么问题": "b", "可选": "一个", "取值": ["1", "2"]},
        {"名称": "造型语言", "回答什么问题": "c", "可选": "一个", "取值": ["1", "2"]},
    ]), "照搬图片风格"),
    (lambda d: d["锚点词"][0].update(来源=[{"标题": "单源", "链接": "https://onlyone.org/a", "它怎么说": "只有一个网站的说明"}]), "至少需要 2 个不同网站"),
    (lambda d: d["锚点词"][0].update(来源=[
        {"标题": "同域1", "链接": "https://same.org/a", "它怎么说": "同一网站第一页说明"},
        {"标题": "同域2", "链接": "https://www.same.org/b", "它怎么说": "同一网站第二页说明"},
    ]), "不足 2 个不同网站"),
    (lambda d: d["锚点词"][0].update(通用提示词="只有一个【主体】变量的提示词"), "至少需要 2 个【变量】"),
    (lambda d: d["锚点词"][0].update(可辨认的特征=["这是一条故意写得非常非常长明显超过二十五个字限制的特征描述句子", "特征二号", "特征三号"]), "超过 25 字"),
    (lambda d: d["试放"][0].update(编号="NO_SUCH_999"), "编号不在仓库中"),
    (lambda d: d.update(一句话="<script>alert(1)</script>转场"), "夹了代码"),
    (lambda d: d["锚点词"][1].update(一句话=d["锚点词"][0]["一句话"]), "疑似换名重复"),
    (lambda d: d.update(一句话="TODO 待补充的转场说明"), "未填占位符"),
])
def test_research_bad_samples_blocked(env, mutator, expect):
    repo, work = env
    existing = next(iter(lib.all_ids(repo)))
    data = _valid_research_data(existing)
    mutator(data)
    _write_research_dir(work, data)
    res = ft.scan(repo, work, "F09-1")
    assert not res["ok"] and expect in "；".join(res["bad"]), res["bad"]


def test_import_research_preserves_multi_dim_list(env):
    """回归测试：import_research 传入多选维度 JSON 数组时保留为 list，不被 str(v) 字符串化。"""
    repo, work = env
    existing = next(iter(lib.all_ids(repo)))
    data = _valid_research_data(existing)
    data["锚点词"][0]["维度取值"]["素材条件"] = ["运动一致", "含前景遮挡"]
    _write_research_dir(work, data)
    res = ft.accept(repo, work, "F09-1")
    assert res["done"]
    atlas_doc = json.loads((repo / "library/atlas/09.json").read_text("utf-8"))
    dim_vals = atlas_doc["terms"][0]["dimValues"]
    assert isinstance(dim_vals["dim3"], list) and dim_vals["dim3"] == ["运动一致", "含前景遮挡"]
    assert isinstance(dim_vals["dim1"], str) and dim_vals["dim1"] == "方向"


# ---------------------------------------------------------------- 3. Fxx-3 重新归类与双模型对账

def _write_classify_dir(path: Path, rows: list[dict], task: str = "F09-3") -> Path:
    path.mkdir(parents=True, exist_ok=True)
    (path / "归类.json").write_text(json.dumps({"任务": task, "归类": rows, "方案放不下的": [], "没做到的": ""}, ensure_ascii=False), "utf-8")
    (path / "完成.txt").write_text("ok", "utf-8")
    return path


def test_classify_conservation_and_dual_model_reconcile(env, tmp_path: Path):
    repo, work = env
    existing = next(iter(lib.all_ids(repo)))
    _write_research_dir(work, _valid_research_data(existing))
    ft.accept(repo, work, "F09-1")

    ids = [f"M03-{i:02d}" for i in range(1, 11)]
    base_rows = [
        {"编号": aid, "主位置": "A01", "也算": ["A02"], "维度取值": {"连接线索": "方向"}, "凭什么": "画面沿同一方向推进", "拿不准": False, "建议改名": ""}
        for aid in ids
    ]
    dir_a = _write_classify_dir(tmp_path / "model_a/交付", base_rows)

    # 1) 单模型漏号必须拦下
    dir_miss = _write_classify_dir(tmp_path / "model_miss/交付", base_rows[:-1])
    rmiss = ft.scan_classify(repo, dir_miss, field_id="09", expected_ids=set(ids))
    assert not rmiss["ok"] and any("遗漏编号" in x for x in rmiss["bad"])

    # 2) 双模型一致率 90% (>=80%) 通过
    rows_b_ok = copy.deepcopy(base_rows)
    rows_b_ok[0]["主位置"] = "B01"
    rows_b_ok[0]["拿不准"] = True
    rows_b_ok[1]["建议改名"] = "同向快推"
    dir_b_ok = _write_classify_dir(tmp_path / "model_b_ok/交付", rows_b_ok)
    rec_ok = ft.reconcile_classify(repo, dir_a, dir_b_ok, field_id="09", expected_ids=set(ids))
    assert rec_ok["ok"] and rec_ok["passed"] and rec_ok["agreementRate"] == 0.9
    assert len(rec_ok["conflicts"]) == 1 and len(rec_ok["uncertain"]) == 1 and len(rec_ok["renames"]) == 1

    # 3) 双模型一致率 70% (<80%) 不通过
    rows_b_low = copy.deepcopy(base_rows)
    for k in range(3):
        rows_b_low[k]["主位置"] = "C01"
    dir_b_low = _write_classify_dir(tmp_path / "model_b_low/交付", rows_b_low)
    rec_low = ft.reconcile_classify(repo, dir_a, dir_b_low, field_id="09", expected_ids=set(ids))
    assert rec_low["ok"] and not rec_low["passed"] and rec_low["agreementRate"] == 0.7
    assert any("低于门禁" in x for x in rec_low["bad"])

    # 4) 归类导入幂等与撤回
    r1 = ft.import_classify(repo, dir_a, field_id="09", expected_ids=set(ids))
    assert r1["done"] and not r1["same"] and (repo / "library/atlas/classify-09.json").is_file()
    r2 = ft.import_classify(repo, dir_a, field_id="09", expected_ids=set(ids))
    assert r2["done"] and r2["same"]
    assert ft.rollback(repo, "F09-3")[0]["done"] and not (repo / "library/atlas/classify-09.json").exists()


# ---------------------------------------------------------------- 4. Fxx-5 盲测

def test_blind_tamper_blocked_and_scoring(env):
    repo, work = env
    existing = next(iter(lib.all_ids(repo)))
    res_data = _valid_research_data(existing)
    _write_research_dir(work, res_data)
    ft.accept(repo, work, "F09-1")

    d = work / "任务/F09_转场/5/交付"
    d.mkdir(parents=True, exist_ok=True)
    blind_ok = {
        "任务": "F09-5",
        "出题": [{"问": x["问"], "期待": x["该找到"]} for x in res_data["大白话问法"]],
        "辨认": [
            {"组": i, "答案": [f"转场手法{i}", f"转场手法{i + 1}"], "凭什么": "依据前景遮挡与方向差异辨认", "猜的": False}
            for i in range(1, 11)
        ],
    }
    (d / "盲测.json").write_text(json.dumps(blind_ok, ensure_ascii=False), "utf-8")
    (d / "完成.txt").write_text("F09-5 完成", "utf-8")

    # 正常校验 + 自动跑分（20/20 命中、9/10 辨认正确）
    key = {i: [f"转场手法{i}", f"转场手法{i + 1}"] for i in range(1, 11)}
    key[10] = ["转场手法1", "转场手法2"]
    res = ft.scan_blind(repo, d, field_id="09", answer_key=key)
    assert res["ok"] and res["scores"]["top5Hits"] >= 16 and res["scores"]["top5Pass"] is True
    assert res["scores"]["discriminateHits"] == 9 and res["scores"]["discriminatePass"] is True

    # 导入幂等 + 撤回
    im1 = ft.import_blind(repo, d, field_id="09", answer_key=key)
    assert im1["done"] and not im1["same"] and (repo / "library/atlas/blind-09.json").is_file()
    assert ft.import_blind(repo, d, field_id="09", answer_key=key)["same"]
    assert ft.rollback(repo, "F09-5")[0]["done"] and not (repo / "library/atlas/blind-09.json").exists()

    # 篡改冻结题库任意一题必须拦下
    tampered = copy.deepcopy(blind_ok)
    tampered["出题"][0]["问"] = "偷偷改掉第一道题目来凑分"
    (d / "盲测.json").write_text(json.dumps(tampered, ensure_ascii=False), "utf-8")
    bad_res = ft.scan_blind(repo, d, field_id="09")
    assert not bad_res["ok"] and any("严禁改题凑分" in x for x in bad_res["bad"])


# ---------------------------------------------------------------- 5. T10 两种讲法

def _valid_story_doc(aid: str) -> dict:
    return {
        "任务": "T10-1",
        "条目": [{
            "编号": aid,
            "名称": "倒叙开场",
            "题目": "雨伞不见了",
            "事实": [
                {"id": "put", "内容": "出门前把蓝伞靠在玄关门后"},
                {"id": "take", "内容": "室友顺手拿走蓝伞去买早餐"},
                {"id": "rain", "内容": "下楼时突然下起阵雨"},
                {"id": "empty", "内容": "回到玄关发现门后空空的"},
            ],
            "讲法": [
                {
                    "id": "result-first",
                    "名称": "先抛结果",
                    "一句话": "开场直接给困境，观众立刻想知道伞去哪了",
                    "步骤": [
                        {"事实": "rain", "作用": "制造紧迫", "怎么说": "刚推开楼门，雨点就砸了下来"},
                        {"事实": "empty", "作用": "抛出悬念", "怎么说": "折回玄关一看，门后空空的"},
                        {"事实": "put", "作用": "建立反差", "怎么说": "十分钟前我明明把蓝伞靠在这里"},
                        {"事实": "take", "作用": "揭晓原因", "怎么说": "直到手机弹出室友消息：借伞下楼买豆浆"},
                    ],
                },
                {
                    "id": "chronological",
                    "名称": "顺着讲",
                    "一句话": "按时间先后交代清楚，但前半段没有悬念",
                    "步骤": [
                        {"事实": "put", "作用": "交代背景", "怎么说": "出门前我把蓝伞靠在玄关门后"},
                        {"事实": "take", "作用": "事件发生", "怎么说": "室友出门买早饭顺手把伞拎走了"},
                        {"事实": "rain", "作用": "出现变化", "怎么说": "我下楼时外面正好开始下雨"},
                        {"事实": "empty", "作用": "得出结果", "怎么说": "回头找伞才发现门后早就空了"},
                    ],
                },
            ],
            "通用提示词": "先呈现【最终困境画面】制造疑问，再回到【初始状态】并揭示【隐藏原因】",
        }],
        "没做到的": "",
    }


def test_story_validation_incremental_merge_and_rollback(env):
    repo, work = env
    aid = next(iter(lib.all_ids(repo)))
    # 预先写入一条已有 definition 的页面，验证增量合并绝不覆盖既有字段
    page_file = repo / f"library/pages/{aid}.json"
    page_file.parent.mkdir(parents=True, exist_ok=True)
    orig_page = {"v": 1, "id": aid, "definition": "已有的人工定义文本必须保留", "by": "human", "at": "2026-12-20"}
    page_file.write_text(json.dumps(orig_page, ensure_ascii=False), "utf-8")

    d = work / "任务/T10-1/交付"
    d.mkdir(parents=True, exist_ok=True)
    (d / "条目.json").write_text(json.dumps(_valid_story_doc(aid), ensure_ascii=False), "utf-8")
    (d / "完成.txt").write_text("T10-1 完成", "utf-8")

    # 正常增量合并导入
    r1 = ft.accept(repo, work, "T10-1")
    assert r1[0]["done"] and not r1[0]["same"]
    saved = json.loads(page_file.read_text("utf-8"))
    assert saved["definition"] == "已有的人工定义文本必须保留"
    assert saved["story"]["topic"] == "雨伞不见了" and len(saved["story"]["versions"]) == 2
    assert not pages.check(repo)

    # 幂等重跑
    r2 = ft.accept(repo, work, "T10-1")
    assert r2[0]["done"] and r2[0]["same"]

    # 撤回后完全恢复到原有页面内容
    assert ft.rollback(repo, "T10-1")[0]["done"]
    restored = json.loads(page_file.read_text("utf-8"))
    assert restored == orig_page

    # 坏样例：两种讲法事实不一致（漏讲一条）必须拦下
    bad_doc = _valid_story_doc(aid)
    bad_doc["条目"][0]["讲法"][1]["步骤"].pop()
    (d / "条目.json").write_text(json.dumps(bad_doc, ensure_ascii=False), "utf-8")
    r_bad = ft.scan(repo, work, "T10-1")
    assert not r_bad["ok"] and any("漏讲事实" in x for x in r_bad["bad"])

    # 坏样例：通用提示词只有 1 个变量必须拦下
    bad_var = _valid_story_doc(aid)
    bad_var["条目"][0]["通用提示词"] = "先呈现【结果画面】再倒回去讲"
    (d / "条目.json").write_text(json.dumps(bad_var, ensure_ascii=False), "utf-8")
    r_var = ft.scan(repo, work, "T10-1")
    assert not r_var["ok"] and any("2 个【变量】" in x for x in r_var["bad"])


# ---------------------------------------------------------------- 6. M4/T06 切点与机位

def test_cut_and_camera_validation_and_merge(env):
    repo, work = env
    aid = next(iter(lib.all_ids(repo)))
    # 先准备一个可被 _media 识别的示例图片或直接用页面预设 case
    img = work / "tmp.png"
    _make_png(img, 1280, 720)
    added = intake.media.add(repo, aid, img, {"role": "example", "subject": "测试画面", "alt": "测试", "prompt": "测试", "tool": "测试", "source": "own", "license": "own"})
    mref = f"file:{aid}/{added['file']}"

    d = work / "任务/M4-1/交付"
    d.mkdir(parents=True, exist_ok=True)
    good = {
        "任务": "M4-1",
        "条目": [{
            "编号": aid,
            "画面": mref,
            "片长": 6.0,
            "切点": {"kind": "rhythm", "at": 1.5, "sound": None, "hasAudio": False, "cuts": [1.5, 3.0, 4.5], "note": "每 1.5 秒在鼓点落位切换画面"},
            "机位": {"kind": "push", "moving": [0.5, 3.5], "note": "机位匀速前推聚焦人物表情"},
        }],
    }
    (d / "条目.json").write_text(json.dumps(good, ensure_ascii=False), "utf-8")
    (d / "完成.txt").write_text("M4-1 完成", "utf-8")

    r1 = ft.accept(repo, work, "M4-1", kind="cut_camera")
    assert r1[0]["done"] and not r1[0]["same"] and not pages.check(repo)
    pg = json.loads((repo / f"library/pages/{aid}.json").read_text("utf-8"))
    assert pg["camera"]["kind"] == "push" and pg["cases"][0]["cut"]["sound"] is None and pg["cases"][0]["cut"]["cuts"] == [1.5, 3.0, 4.5]
    assert ft.accept(repo, work, "M4-1", kind="cut_camera")[0]["same"]
    assert ft.rollback(repo, "M4-1")[0]["done"] and not (repo / f"library/pages/{aid}.json").exists()

    # 81–120 字合法切点说明 + kind="na" 合法导入，必须通过 pages.check()
    long_note = "本演示为单镜头连续分屏展示，画面内部通过九宫格同时并列呈现九个不同时间段的细微动作变化，全程不存在传统单点硬切或前后镜头交替跳接，也没有独立音轨可标记声音切点，因此标为不适用单切点。"
    assert 80 < len(long_note) <= 120
    na_doc = {
        "任务": "M4-2",
        "条目": [{"编号": aid, "画面": mref, "片长": 6.0, "切点": {"kind": "na", "hasAudio": False, "note": long_note}}],
    }
    d2 = work / "任务/M4-2/交付"
    d2.mkdir(parents=True, exist_ok=True)
    (d2 / "条目.json").write_text(json.dumps(na_doc, ensure_ascii=False), "utf-8")
    (d2 / "完成.txt").write_text("M4-2 完成", "utf-8")
    assert ft.accept(repo, work, "M4-2", kind="cut_camera")[0]["done"] and not pages.check(repo)
    assert ft.rollback(repo, "M4-2")[0]["done"]

    # 坏样例 1：hasAudio=false 却虚构 sound；非法机位枚举
    bad_cut = copy.deepcopy(good)
    bad_cut["条目"][0]["切点"]["sound"] = 1.2
    bad_cut["条目"][0]["机位"]["kind"] = "teleport"
    (d / "条目.json").write_text(json.dumps(bad_cut, ensure_ascii=False), "utf-8")
    rb = ft.scan(repo, work, "M4-1", kind="cut_camera")
    assert not rb["ok"]
    joined = "；".join(rb["bad"])
    assert "禁止虚构声音切点" in joined and "机位类型不在允许枚举" in joined

    # 坏样例 2：rhythm 省略 cuts 或仅 1 个切点必须拦下
    bad_rhythm_none = copy.deepcopy(good)
    bad_rhythm_none["条目"][0]["切点"].pop("cuts")
    (d / "条目.json").write_text(json.dumps(bad_rhythm_none, ensure_ascii=False), "utf-8")
    rb2 = ft.scan(repo, work, "M4-1", kind="cut_camera")
    assert not rb2["ok"] and any("至少需要 2 个" in x for x in rb2["bad"])

    bad_rhythm_one = copy.deepcopy(good)
    bad_rhythm_one["条目"][0]["切点"]["cuts"] = [1.5]
    (d / "条目.json").write_text(json.dumps(bad_rhythm_one, ensure_ascii=False), "utf-8")
    rb3 = ft.scan(repo, work, "M4-1", kind="cut_camera")
    assert not rb3["ok"] and any("至少需要 2 个" in x for x in rb3["bad"])

    # 坏样例 3：na 同时携带非空 at/cuts/sound 必须拦下；note > 120 字必须拦下
    bad_na = copy.deepcopy(na_doc)
    bad_na["条目"][0]["切点"]["at"] = 2.0
    bad_na["条目"][0]["切点"]["note"] = "超长说明" * 35
    (d2 / "条目.json").write_text(json.dumps(bad_na, ensure_ascii=False), "utf-8")
    rb4 = ft.scan(repo, work, "M4-2", kind="cut_camera")
    assert not rb4["ok"]
    j4 = "；".join(rb4["bad"])
    assert "不能同时写切点秒数" in j4 and "<=120 字" in j4


# ---------------------------------------------------------------- 7. kit/3 新详情文案 & kit/4 素材

def test_kit3_page_and_kit4_asset_validation_and_import(env):
    repo, work = env
    aid = next(iter(lib.all_ids(repo)))

    # --- kit/3 新详情文案 ---
    dp = work / "任务/P-1/交付"
    dp.mkdir(parents=True, exist_ok=True)
    page_doc = {
        "任务": "P-1",
        "条目": [{
            "编号": aid,
            "定义": "以单侧硬光切出清晰明暗交界线，并在背景投下锐利长影的布光方式",
            "看点": [
                {"名": "明暗交界", "说明": "物体表面有一条清晰可指的亮暗分界线"},
                {"名": "长影方向", "说明": "影子拉长并准确落在主光正对面"},
                {"名": "暗部细节", "说明": "暗面压低但边缘轮廓仍可辨认"},
            ],
            "为什么有效": "强反差直接交代物体表面起伏和空间纵深，不需要文字解释",
            "适合": ["工业产品质感展示", "人物戏剧冲突镜头", "悬疑片开场定调"],
            "不适合": "信息密集的说明书画面，暗部会吞掉关键参数与标识",
            "怎么做": ["主灯置于侧后 60 度", "撤去柔光箱保持硬光源", "暗面不补光保留 1:6 反差"],
            "容易做错": ["正面补光过亮导致立体感消失", "灯距过远使影子虚化模糊", "曝光过高让亮部死白"],
            "通用提示词": "拍摄【主体】，置于【场景底色】，右侧单盏硬光照明，形成清晰明暗分界与锐利长影，不要柔光补亮暗面",
            "动效提示词": "",
            "英文提示词": "Single hard key light on [SUBJECT] over [BACKGROUND]",
            "在哪看到的": "明暗分界在主体中轴，长影延伸至画面右侧底部",
            "有没有试过": "没有试过",
            "没做到的": "",
        }],
    }
    (dp / "条目.json").write_text(json.dumps(page_doc, ensure_ascii=False), "utf-8")
    (dp / "完成.txt").write_text("P-1 完成", "utf-8")

    rp1 = ft.accept(repo, work, "P-1")
    assert rp1[0]["done"] and not rp1[0]["same"] and not pages.check(repo)
    assert ft.accept(repo, work, "P-1")[0]["same"]
    assert ft.rollback(repo, "P-1")[0]["done"] and not (repo / f"library/pages/{aid}.json").exists()

    # kit/3 坏样例：变量 <2 且含空话
    bad_page = copy.deepcopy(page_doc)
    bad_page["条目"][0]["通用提示词"] = "拍摄【主体】，打造高级感画面"
    (dp / "条目.json").write_text(json.dumps(bad_page, ensure_ascii=False), "utf-8")
    rpb = ft.scan(repo, work, "P-1")
    assert not rpb["ok"] and "2 个【变量】" in "；".join(rpb["bad"]) and "禁止空话" in "；".join(rpb["bad"])

    # --- kit/4 素材：前后对照同尺寸对齐 + 命名正则 + HTML 无外链 ---
    da = work / "任务/T05-1/交付"
    da.mkdir(parents=True, exist_ok=True)
    _make_png(da / "T05-1-01-before.png", 1280, 720, "gray")
    _make_png(da / "T05-1-02-after.png", 1280, 720, "orange")
    (da / "T05-1-03-demo.html").write_text("<!doctype html><html><body><canvas id='c'></canvas><script>const t = 1;</script></body></html>", "utf-8")
    asset_doc = {
        "任务": "T05-1",
        "条目": [{
            "编号": aid,
            "文件": [
                {"文件名": "T05-1-01-before.png", "用途": "处理前"},
                {"文件名": "T05-1-02-after.png", "用途": "处理后"},
                {"文件名": "T05-1-03-demo.html", "用途": "演示"},
            ],
            "看完要明白": "同一机位前后对照一眼看出暖色偏移效果",
            "必须看得到": {"构图一致": "是，两张主体位置完全重合", "色温偏移": "是，处理后整体偏暖", "无多余变化": "是，背景未改变"},
            "画面说明": "左右对比同一静物处理前灰调与处理后暖调的变化",
            "生成提示词": "将【主体】放在【背景】下做色温前后对照",
            "工具": "本地渲染器",
            "来源和许可": {"来源": "原创", "许可": "自有可商用"},
            "没做到的": "",
        }],
    }
    (da / "条目.json").write_text(json.dumps(asset_doc, ensure_ascii=False), "utf-8")
    (da / "完成.txt").write_text("T05-1 完成", "utf-8")

    ra1 = ft.accept(repo, work, "T05-1", kind="asset")
    assert ra1[0]["done"] and not ra1[0]["same"] and ra1[0]["count"] == 3
    assert ft.accept(repo, work, "T05-1", kind="asset")[0]["same"]
    assert ft.rollback(repo, "T05-1")[0]["done"]

    # 坏样例 1：前后图尺寸不一致
    _make_png(da / "T05-1-02-after.png", 1024, 768, "orange")
    rb_dim = ft.scan(repo, work, "T05-1", kind="asset")
    assert not rb_dim["ok"] and any("尺寸不一致" in x for x in rb_dim["bad"])
    _make_png(da / "T05-1-02-after.png", 1280, 720, "orange")

    # 坏样例 2：HTML 含外链与 Math.random
    (da / "T05-1-03-demo.html").write_text("<script>fetch('https://cdn.example.com/a.js'); const x = Math.random();</script>", "utf-8")
    rb_html = ft.scan(repo, work, "T05-1", kind="asset")
    assert not rb_html["ok"] and any("禁止外链" in x for x in rb_html["bad"]) and any("不稳定动画" in x for x in rb_html["bad"])
    (da / "T05-1-03-demo.html").write_text("<!doctype html><html><body>ok</body></html>", "utf-8")

    # 坏样例 3：素材命名不合正则
    bad_name = copy.deepcopy(asset_doc)
    bad_name["条目"][0]["文件"][0]["文件名"] = "随便起的名.png"
    (da / "条目.json").write_text(json.dumps(bad_name, ensure_ascii=False), "utf-8")
    rb_name = ft.scan(repo, work, "T05-1", kind="asset")
    assert not rb_name["ok"] and any("素材文件名不符合规范" in x for x in rb_name["bad"])


def test_cli_forward_via_look_intake(env, capsys):
    """验证通过 tools/look_intake.py ft scan ... 统一 CLI 转发正常。"""
    repo, work = env
    existing = next(iter(lib.all_ids(repo)))
    _write_research_dir(work, _valid_research_data(existing))
    rc = intake.main(["ft", "scan", "F09-1", "--root", str(repo), "--work", str(work)])
    assert rc == 0
    out = json.loads(capsys.readouterr().out)
    assert out["ok"] and out["kind"] == "research"


# ---------------------------------------------------------------- 8. Fxx-2 补全核心词条（terms）

def _valid_terms_doc() -> dict:
    return {
        "任务": "F09-2",
        "领域": "转场",
        "词条": [
            {
                "名称": "时钟扇形划像",
                "英文名": "Clock Wipe",
                "别名": ["表盘划像"],
                "大白话说法": ["像钟表指针扫一圈露出新画面"],
                "结论": "独立",
                "归到": "",
                "理由": "",
                "小类": "B02",
                "维度取值": {"连接线索": "方向", "切换方式": "遮罩", "素材条件": "运动一致"},
                "一句话": "一条半径线绕画心作三百六十度旋转扫过整屏逐步露出下镜",
                "可辨认的特征": [
                    "可见一条固定在画心的旋转指针边界线",
                    "边界线顺时针或逆时针扫满一圈完成切换",
                    "前后两幅画面原地静止不发生整体平移",
                ],
                "容易混": [{"词": "线性划像", "差在哪": "时钟扇形划像边界绕中心旋转扫出扇形，线性划像是直线平行推进"}],
                "什么时候用": "复古节目计时感或明确交代时间流转",
                "什么时候别用": "追求隐形纪实的写实剧情段落",
                "可以调的": [{"名称": "起始角度与旋转方向", "范围": "0到360度顺逆时针", "调了会怎样": "改变扫入起点位置"}],
                "通用提示词": "以【画面中心】为圆心生成旋转指针边界，沿【旋转方向】在【时长秒数】内扫满一圈把【前段画面】替换为【后段画面】",
                "来源": [
                    {"标题": "Blender Wipe Manual", "链接": "https://docs.blender.org/manual/en/latest/video_editing/edit/montage/strips/transitions/wipe.html", "它怎么说": "说明时钟划像以角度阈值绕中心扇形擦除旧条带"},
                    {"标题": "Wikipedia Wipe", "链接": "https://en.wikipedia.org/wiki/Wipe_(transition)", "它怎么说": "把时钟划像归为按旋转射线替换前镜的经典几何划像"},
                ],
            },
            {
                "名称": "扇面扫屏",
                "大白话说法": ["指针转圈切画面"],
                "结论": "别名",
                "归到": "时钟扇形划像",
                "理由": "只是时钟扇形划像的口语别名，画面机理完全相同",
                "小类": "B02",
                "维度取值": {"连接线索": "方向"},
                "来源": [
                    {"标题": "Wikipedia Wipe", "链接": "https://en.wikipedia.org/wiki/Wipe_(transition)", "它怎么说": "词条指出旋转扇面擦除即时钟划像"},
                ],
            },
        ],
        "没做到的": "",
    }


def test_terms_scan_import_idempotent_rollback_and_bad_cases(env):
    repo, work = env
    existing = next(iter(lib.all_ids(repo)))
    _write_research_dir(work, _valid_research_data(existing))
    ft.accept(repo, work, "F09-1")
    before_bytes = (repo / "library/atlas/09.json").read_bytes()

    d = work / "任务/F09_转场/2/交付"
    d.mkdir(parents=True, exist_ok=True)
    (d / "词条.json").write_text(json.dumps(_valid_terms_doc(), ensure_ascii=False, indent=2), "utf-8")
    (d / "完成.txt").write_text("F09-2 完成", "utf-8")

    assert ft.infer_kind(d, "F09-2") == "terms"
    res = ft.scan(repo, work, "F09-2")
    assert res["ok"], res["bad"]

    # 正常导入追加 2 词且保留原 12 锚点词
    im1 = ft.accept(repo, work, "F09-2")
    assert im1["done"] and not im1["same"] and im1["added"] == 2
    doc = json.loads((repo / "library/atlas/09.json").read_text("utf-8"))
    assert len(doc["terms"]) == 14
    added_own = next(t for t in doc["terms"] if t["name"] == "时钟扇形划像")
    added_alias = next(t for t in doc["terms"] if t["name"] == "扇面扫屏")
    assert added_own["state"] == "own" and added_alias["state"] == "alias" and added_alias["to"] == added_own["id"]

    # 重复导入完全幂等
    im2 = ft.accept(repo, work, "F09-2")
    assert im2["done"] and im2["same"]

    # 撤回后完全恢复到 F09-1 导入态
    assert ft.rollback(repo, "F09-2")[0]["done"]
    assert (repo / "library/atlas/09.json").read_bytes() == before_bytes

    # 坏样例：非法小类、重名、少域名、少变量全部拦下
    for mutator, expect in [
        (lambda x: x["词条"][0].update(小类="Z99"), "不在领域 09 已确认小类中"),
        (lambda x: x["词条"][0].update(名称="水平甩镜"), "已有词表重名"),
        (lambda x: x["词条"][0].update(来源=[{"标题": "单源", "链接": "https://only.org/a", "它怎么说": "只有一个来源网站说明"}]), "至少需要 2 个不同网站"),
        (lambda x: x["词条"][0].update(通用提示词="只有一个【主体】变量的提示词"), "至少需要 2 个【变量】"),
    ]:
        bad_doc = copy.deepcopy(_valid_terms_doc())
        mutator(bad_doc)
        (d / "词条.json").write_text(json.dumps(bad_doc, ensure_ascii=False), "utf-8")
        rb = ft.scan(repo, work, "F09-2")
        assert not rb["ok"] and expect in "；".join(rb["bad"]), rb["bad"]
