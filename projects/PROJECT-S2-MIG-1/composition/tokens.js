/* 自动生成：tools/compile_tokens.py ← tokens.json（STYLE-001@0.1.0）。禁止手改，修改 tokens.json 后重新编译。 */
window.TOKENS = Object.freeze({
  "background": {
    "color": "ground",
    "texture": {
      "kind": "grain",
      "strength": 0.03
    }
  },
  "canvas": {
    "fps": 30,
    "height": 1920,
    "width": 1080
  },
  "elements": {
    "caption": {
      "fontSize": "caption",
      "stroke": "ink",
      "strokeWidth": 6,
      "text": "white"
    },
    "cardBlock": {
      "fill": "cobalt"
    },
    "cardBlockDeep": {
      "fill": "cobaltDeep",
      "offset": {
        "x": 60,
        "y": 96
      }
    },
    "dotGrid": {
      "fill": "cobalt",
      "note": "圆点间距约 18 px（9 px@544）"
    },
    "flowGhost": {
      "fill": "cobalt",
      "note": "未聚焦的图谱分支，淡化为纹理",
      "opacity": 0.4
    },
    "flowLine": {
      "stroke": "cobalt",
      "strokeWidth": 10
    },
    "label": {
      "fill": "ink",
      "fontSize": "label",
      "padding": [
        36,
        26
      ],
      "radius": 0,
      "text": "white"
    },
    "labelXL": {
      "fill": "ink",
      "fontSize": "labelXL",
      "padding": [
        40,
        28
      ],
      "radius": 0,
      "text": "white"
    },
    "metal": {
      "fill": "steel",
      "note": "金属渐变取 steelDark → steelLight",
      "stroke": "steelDark"
    },
    "node": {
      "fill": "cobalt",
      "fontSize": "node",
      "text": "white"
    },
    "photo": {
      "filter": "grayscale(1) contrast(1.1)"
    },
    "tag": {
      "fill": "ink",
      "fontSize": "tag",
      "padding": [
        18,
        20
      ],
      "radius": 0,
      "text": "white"
    }
  },
  "id": "STYLE-001",
  "layout": {
    "regions": {
      "anchorRight": {
        "h": 370,
        "note": "图谱锚点常驻右缘，可裁出画外",
        "w": 404,
        "x": 676,
        "y": 450
      },
      "floor": {
        "h": 320,
        "note": "底部桌面静物带，不承担信息",
        "w": 1080,
        "x": 0,
        "y": 1600
      },
      "main": {
        "h": 1160,
        "note": "主体区：人物卡、隐喻物件、图谱",
        "w": 1080,
        "x": 0,
        "y": 200
      }
    }
  },
  "motion": {
    "durations": {
      "block": 0.4,
      "exit": 0.4,
      "overlap": 0.1,
      "reveal": 0.65,
      "swap": 0.57
    },
    "eases": {
      "enter": "power1.out",
      "exit": "power2.in",
      "reveal": "power1.out"
    }
  },
  "palette": {
    "cobalt": "#2136D3",
    "cobaltDeep": "#172597",
    "ground": "#C2C5C9",
    "ink": "#121212",
    "steel": "#848586",
    "steelDark": "#575757",
    "steelLight": "#AEB0B1",
    "white": "#FFFFFF"
  },
  "rules": {
    "locked": false,
    "notes": [
      "候选红线（初审认同，S2 后锁定）：强调色唯一（cobalt 及其深色层）",
      "候选红线（初审认同，S2 后锁定）：channel-mark 区域留给频道标识，不放内容；复刻不放原片角标",
      "候选红线（初审认同，S2 后锁定）：字幕带内不放其他元素",
      "候选红线（初审认同，S2 后锁定）：标签只放关键词，不复读整句字幕（短头衔/派系名短词重合为例外）"
    ],
    "protectedZones": [
      {
        "h": 72,
        "name": "channel-mark",
        "w": 230,
        "x": 770,
        "y": 72
      }
    ]
  },
  "safeArea": {
    "bottom": 160,
    "captionBand": {
      "bottom": 1490,
      "left": 72,
      "right": 72,
      "top": 1360
    },
    "left": 72,
    "note": "参考原片字幕在 y≈72%（1380–1464@1920），落在 TikTok/Reels 底部 UI 区内；交付平台未定，候选不启用 platforms 门禁，交付前由用户确认",
    "right": 72,
    "top": 200
  },
  "scale": {
    "caption": 72,
    "label": 86,
    "labelXL": 128,
    "node": 40,
    "tag": 64
  },
  "version": "0.1.0"
});
