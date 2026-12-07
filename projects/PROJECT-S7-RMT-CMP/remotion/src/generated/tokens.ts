/* 自动生成：tools/compile_tokens.py ← tokens.json（STYLE-002@1.0.0）。禁止手改，修改 tokens.json 后重新编译。 */
export const TOKENS = {
  "background": {
    "color": "obsidian",
    "texture": {
      "kind": "grain",
      "strength": 0.045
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
      "stroke": "obsidian",
      "strokeWidth": 0,
      "text": "ivory"
    },
    "cardBlock": {
      "fill": "lightbox"
    },
    "cardBlockDeep": {
      "fill": "obsidian",
      "offset": {
        "x": 24,
        "y": 36
      }
    },
    "dotGrid": {
      "fill": "brass"
    },
    "flowGhost": {
      "fill": "ivorySoft",
      "opacity": 0.35
    },
    "flowLine": {
      "stroke": "crimson",
      "strokeWidth": 3
    },
    "label": {
      "fill": "lightbox",
      "fontSize": "label",
      "padding": [
        28,
        36
      ],
      "radius": 4,
      "text": "ivory"
    },
    "labelXL": {
      "fill": "obsidian",
      "fontSize": "labelXL",
      "padding": [
        32,
        40
      ],
      "radius": 0,
      "text": "ivory"
    },
    "metal": {
      "fill": "brass",
      "stroke": "ivorySoft"
    },
    "node": {
      "fill": "lightbox",
      "fontSize": "node",
      "text": "ivory"
    },
    "photo": {
      "filter": "contrast(1.06) brightness(0.92)"
    },
    "tag": {
      "fill": "lightbox",
      "fontSize": "tag",
      "padding": [
        14,
        24
      ],
      "radius": 2,
      "text": "brass"
    }
  },
  "id": "STYLE-002",
  "layout": {
    "regions": {
      "anchorRight": {
        "h": 240,
        "w": 240,
        "x": 76,
        "y": 180
      },
      "floor": {
        "h": 460,
        "w": 928,
        "x": 76,
        "y": 1460
      },
      "main": {
        "h": 1240,
        "w": 928,
        "x": 76,
        "y": 156
      }
    }
  },
  "lineHeight": {
    "normal": 1.48,
    "tight": 1.08
  },
  "minSize": 40,
  "motion": {
    "durations": {
      "block": 0.34,
      "exit": 0.55,
      "overlap": 0.15,
      "reveal": 0.65,
      "swap": 0.65
    },
    "eases": {
      "enter": "power3.out",
      "exit": "power2.in",
      "reveal": "back.out(1.2)"
    }
  },
  "palette": {
    "brass": "#C8A86B",
    "crimson": "#DF3628",
    "ivory": "#EFE9DC",
    "ivorySoft": "#B8B0A2",
    "lightbox": "#141922",
    "obsidian": "#0A0D12",
    "paper": "#EAE2D1",
    "paperInk": "#1A1815"
  },
  "rules": {
    "locked": true,
    "notes": [
      "严格遵守 director-craft.md：禁止廉价扁平网页块、粗黑框白卡与白底硬贴图",
      "电影式渐变托底字幕（禁止粗黑描边），不与主体区重叠",
      "每个项目须有贯穿全片的朱红记忆点变形传递"
    ],
    "protectedZones": [
      {
        "h": 40,
        "name": "hud-top",
        "w": 928,
        "x": 76,
        "y": 66
      }
    ]
  },
  "safeArea": {
    "bottom": 235,
    "captionBand": {
      "bottom": 1690,
      "left": 76,
      "right": 76,
      "top": 1460
    },
    "left": 76,
    "right": 76,
    "top": 156
  },
  "scale": {
    "caption": 42,
    "label": 72,
    "labelXL": 132,
    "node": 40,
    "tag": 54
  },
  "spacing": [
    12,
    20,
    32,
    48,
    76,
    120
  ],
  "version": "1.0.0"
} as const;

/** CSS font-family 字体栈（按 tokens.typography.families 的键） */
export const FONT = {
  "sans": "'Noto Sans SC'"
} as const;

/** 由 tokens 推导的角色值：背景色取 background.color，正文色取 caption/label 的 text，font 为首个字体族的字体栈 */
export const ROLE = {
  "background": "#0A0D12",
  "font": "'Noto Sans SC'",
  "text": "#EFE9DC"
} as const;
