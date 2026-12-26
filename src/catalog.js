export const groups = [
  {
    "key": "axle",
    "id": "E11",
    "roles": [
      "shaft",
      "end"
    ],
    "label": "主轴",
    "color": "#9daebc",
    "count": "1 根",
    "note": "沿侧视方向展开，观察主轴穿过轮毂内孔的关系。"
  },
  {
    "key": "hub",
    "id": "E11",
    "roles": [
      "hub",
      "collar"
    ],
    "label": "轮毂与轴环",
    "color": "#485361",
    "count": "1 组",
    "note": "深色轮毂两端的轴环随轮毂一起后移，露出主轴。"
  },
  {
    "key": "plates",
    "id": "E12",
    "roles": [
      "plate",
      "trim",
      "studs",
      "bolts"
    ],
    "label": "前后轮板",
    "color": "#618859",
    "count": "2 片",
    "note": "两片轮板沿轴线分开。透过观察窗可辨认模盒中线和两边的隔板。前板外侧有十枚轮缘螺栓头（E30）。",
    "related": [
      "E30"
    ]
  },
  {
    "key": "dividers",
    "id": "E12",
    "roles": [
      "divider"
    ],
    "label": "工位隔板",
    "color": "#2b646b",
    "count": "8 块",
    "note": "隔板均分相邻工位的 45° 夹角，与两侧的模盒中线各相差 22.5°。"
  },
  {
    "key": "pockets",
    "id": "E39",
    "roles": [
      "pocket",
      "caps"
    ],
    "label": "模盒",
    "color": "#b8c7d0",
    "count": "8 组",
    "note": "两侧壁和底座形成开口朝外的凹槽。选一个工位单独查看，旋转到背面观察支脚。"
  },
  {
    "key": "tool",
    "id": "E13",
    "roles": [
      "blade"
    ],
    "label": "固定杆与活动件",
    "color": "#C68231",
    "count": "3 件",
    "note": "顶部固定杆不动，两侧活动件依次沿各自的径向靠近轮缘。"
  },
  {
    "key": "fixture",
    "id": "E48",
    "roles": [
      "guide"
    ],
    "label": "折叠导板",
    "color": "#596a79",
    "count": "2 条",
    "note": "两片弧形导板沿轴向分列，活动件伸入中间的空隙。"
  },
  {
    "key": "load",
    "id": "E40",
    "roles": [
      "sample",
      "strip"
    ],
    "label": "外包体",
    "color": "#C68231",
    "count": "3 件",
    "note": "E41 为包体表面的窄条标记。三个包体集中在轮顶附近。外表面的浅色条随包体一起移动。",
    "related": [
      "E41"
    ]
  }
];

const phases = ["接入", "起折", "大折页", "收边", "交出", "回程", "回程", "待接"];
const loaded = new Set([2, 3, 4]);
export function stationInfo(n) {
  const angle = (180 - 45 * (n - 1) + 360) % 360;
  const rest = loaded.has(n) ? '示例中，这个模盒内放有物料。' : '示例中，这个模盒为空。';
  return {
    label:String(n).padStart(2,'0') + ' · ' + phases[n-1],
    angle, note:rest + '工位编号表示固定方向。模盒随轮顺时针转过 45° 后到达下一工位。',
  };
}
