import React, { useMemo, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { toPng } from 'html-to-image';
import * as XLSX from 'xlsx';

// 引入合併後的巢狀結構資料：一間幼兒園一筆，內含 112 ~ 114 學年度資料
// (請確認 src/data/ 下檔名一致；幼兒園ID 為名錄之幼兒園帳號，無帳號者為 null)
import overviewData from '../data/非營利總覽.json';

// ============================================================================
// 共用常數與題目定義（供 MapD 與 MapD1 ~ MapD4 共同引用）
// ============================================================================
export const districtsMapping = [
  { id: "台北市", name: "臺北市", en: [] },
  { id: "北投", name: "北投區", en: ["beitou"] },
  { id: "士林", name: "士林區", en: ["shilin"] },
  { id: "內湖", name: "內湖區", en: ["neihu"] },
  { id: "中山", name: "中山區", en: ["zhongshan"] },
  { id: "大同", name: "大同區", en: ["datong"] },
  { id: "松山", name: "松山區", en: ["songshan"] },
  { id: "萬華", name: "萬華區", en: ["wanhua"] },
  { id: "中正", name: "中正區", en: ["zhongzheng"] },
  { id: "大安", name: "大安區", en: ["daan", "da'an", "da-an"] },
  { id: "信義", name: "信義區", en: ["xinyi"] },
  { id: "南港", name: "南港區", en: ["nangang"] },
  { id: "文山", name: "文山區", en: ["wenshan"] }
];

// 臺北市 12 行政區在 SVG 地圖上的標準相對中心點 (作為無屬性純曲線 SVG 之備援辨識)
export const DISTRICT_RELATIVE_CENTERS = [
  { name: "北投區", rx: 0.36, ry: 0.22 },
  { name: "士林區", rx: 0.56, ry: 0.30 },
  { name: "內湖區", rx: 0.74, ry: 0.46 },
  { name: "大同區", rx: 0.30, ry: 0.50 },
  { name: "中山區", rx: 0.46, ry: 0.50 },
  { name: "松山區", rx: 0.60, ry: 0.53 },
  { name: "南港區", rx: 0.82, ry: 0.59 },
  { name: "萬華區", rx: 0.24, ry: 0.64 },
  { name: "中正區", rx: 0.37, ry: 0.63 },
  { name: "大安區", rx: 0.50, ry: 0.66 },
  { name: "信義區", rx: 0.65, ry: 0.65 },
  { name: "文山區", rx: 0.58, ry: 0.83 }
];

// 四大子頁面路由與名稱設定
export const MAPD_SUBPAGES = [
  {
    id: 'city',
    path: '/mapD1',
    num: '01',
    title: '臺北市整體數據',
    badge: '全市整體總覽',
    tag: '全市宏觀總覽',
    desc: '總覽臺北市全區地圖、全市歷年問卷逐題趨勢、20題成績消長與全市整體招生及家長滿意度平均表現。',
    bgRotate: 'rotate(2deg)',
    hoverRotate: 'group-hover:rotate-4',
    accentBg: '#F1C922'
  },
  {
    id: 'district',
    path: '/mapD2',
    num: '02',
    title: '臺北市各行政區數據',
    badge: '12 行政區與個別幼兒園探索',
    tag: '12 行政區探索',
    desc: '自由點選臺北市 12 個行政區互動地圖與各區個別幼兒園，深入掌握在地招生量能與家長回饋。',
    bgRotate: 'rotate(-2deg)',
    hoverRotate: 'group-hover:-rotate-4',
    accentBg: '#EB5C3E'
  },
  {
    id: 'org',
    path: '/mapD3',
    num: '03',
    title: '查看各法人承辦之幼兒園數據',
    badge: '依承辦非營利法人檢索',
    tag: '依承辦法人檢索',
    desc: '透過承辦之非營利法人關鍵字或清單快速檢索旗下幼兒園，追蹤歷年承辦紀錄與服務表現。',
    bgRotate: 'rotate(2deg)',
    hoverRotate: 'group-hover:rotate-4',
    accentBg: '#F1C922'
  },
  {
    id: 'custom',
    path: '/mapD4',
    num: '04',
    title: '製作交叉比對圖表',
    badge: '跨區・跨園・跨題自由組合',
    tag: '多維度交叉比對',
    desc: '彈性選取不同學年度、跨行政區或個別幼兒園及多項問卷指標，自由組合專屬比較曲線與柱狀圖。',
    bgRotate: 'rotate(-2deg)',
    hoverRotate: 'group-hover:-rotate-4',
    accentBg: '#EB5C3E'
  }
];

// TaipeiMap 專用淺黃色系白邊 CSS 覆蓋樣式（不修改 TaipeiMap.jsx，避免影響 MapA ~ MapC）
export const YELLOW_MAP_CSS = `
  .taipei-map-city-static svg,
  .taipei-map-interactive svg {
    max-width: 100%;
    height: auto;
  }
  .taipei-map-city-static svg path,
  .taipei-map-city-static svg polygon {
    fill: #FDE68A !important;
    stroke: #FFFFFF !important;
    stroke-width: 1.8px !important;
    stroke-linejoin: round !important;
    filter: none !important;
    transition: fill 0.3s ease;
  }
  .taipei-map-interactive svg path,
  .taipei-map-interactive svg polygon {
    cursor: pointer;
    stroke: #FFFFFF !important;
    stroke-width: 1.8px !important;
    stroke-linejoin: round !important;
    filter: none !important;
    transition: fill 0.2s ease;
  }
  .taipei-map-interactive.is-all-city svg path,
  .taipei-map-interactive.is-all-city svg polygon {
    fill: #FDE68A !important;
    stroke: #FFFFFF !important;
  }
  .taipei-map-interactive:not(.is-all-city) svg path[data-mapd-active="false"],
  .taipei-map-interactive:not(.is-all-city) svg polygon[data-mapd-active="false"] {
    fill: #FEF3C7 !important;
    stroke: #FFFFFF !important;
  }
  .taipei-map-interactive:not(.is-all-city) svg path[data-mapd-active="true"],
  .taipei-map-interactive:not(.is-all-city) svg polygon[data-mapd-active="true"] {
    fill: #FCD34D !important;
    stroke: #FFFFFF !important;
    stroke-width: 2px !important;
  }
`;

// 114學年度不顯示（僅看 112~113 變化）之題號
export const HIDE_IN_114_IDS = ['Q13', 'Q15', 'Q17'];

// 依據新舊版問卷建立 Q1 ~ Q20 題目對照表
export const NONPROFIT_QUESTIONS = [
  {
    id: "Q1", short: "Q1.重要訊息提供",
    text112_113: "01. 幼兒園會透過書面、口頭或網路等相關方式讓我知道與課程或權益有關的重要訊息(例如：政策、作息表等)",
    text114: "01. 幼兒園會透過書面、口頭或網路等相關方式讓我知道與課程及權益有關的重要訊息(例如：政策、作息表等)",
    gov114Key: "Q1", status: "same"
  },
  {
    id: "Q2", short: "Q2.表達管道與回應",
    text112_113: "02. 幼兒園提供書面、口頭或網路等相關管道讓我表達想法，並有所回應",
    text114: "02. 幼兒園提供書面、口頭或網路等相關管道讓我表達想法，並有所回應",
    gov114Key: "Q2", status: "same"
  },
  {
    id: "Q3", short: "Q3.教職員態度友善",
    text112_113: "03. 幼兒園的教職員工對我與我的孩子態度溫和友善",
    text114: "03. 幼兒園的教職員工對我與我的孩子態度溫和友善",
    gov114Key: "Q3", status: "same"
  },
  {
    id: "Q4", short: "Q4.衛生保健習慣",
    text112_113: "04. 幼兒園注重培養幼兒的衛生保健習慣，如洗手、刷牙、擤鼻涕等",
    text114: "04. 幼兒園注重培養幼兒的衛生保健習慣，如洗手、刷牙、擤鼻涕等",
    gov114Key: "Q4", status: "same"
  },
  {
    id: "Q5", short: "Q5.飲食與健康告知",
    text112_113: "05. 幼兒園老師會告訴我孩子在幼兒園的飲食與健康情形(例如：當孩子在幼兒園身體出狀況時，老師會及時處理並告訴我)",
    text114: "05. 幼兒園老師會告訴我孩子在幼兒園的飲食與健康情形(例如：當孩子在幼兒園身體出狀況時，老師會及時處理並告訴我)",
    gov114Key: "Q5", status: "same"
  },
  {
    id: "Q6", short: "Q6.餐點營養與公告",
    text112_113: "06. 幼兒園有公告餐點表，並提供營養均衡、富變化的幼兒餐點",
    text114: "06. 幼兒園有公告餐點表，並提供營養均衡、富變化的幼兒餐點",
    gov114Key: "Q6", status: "same"
  },
  {
    id: "Q7", short: "Q7.接送辦法告知",
    text112_113: "07. 幼兒園訂有接送辦法，並有告知我",
    text114: "07. 幼兒園訂有合宜的接送辦法，並有告知我",
    gov114Key: "Q7", status: "same"
  },
  {
    id: "Q8", short: "Q8.安全豐富學習環境",
    text112_113: "08. 幼兒園提供安全、豐富、有趣的學習環境",
    text114: "08. 幼兒園提供安全、豐富、有趣的學習環境",
    gov114Key: "Q8", status: "same"
  },
  {
    id: "Q9", short: "Q9.關懷與輔導協助",
    text112_113: "09. 幼兒園老師平時會關懷孩子，並在孩子有需要時能提供適當的輔導與協助",
    text114: "09. 幼兒園老師平時會關懷孩子，並在孩子有需要時能提供適當的輔導與協助",
    gov114Key: "Q9", status: "same"
  },
  {
    id: "Q10", short: "Q10.引發學習興趣",
    text112_113: "10. 幼兒園的活動能讓我的孩子對學習產生興趣",
    text114: "10. 幼兒園的活動能讓我的孩子對學習產生興趣",
    gov114Key: "Q10", status: "same"
  },
  {
    id: "Q11", short: "Q11.提升孩子能力",
    text112_113: "11. 幼兒園老師設計的課程與活動能讓我的孩子能力提升(例如：語言表達、生活自理能力、體能、問題解決能力等)",
    text114: "11. 幼兒園老師設計的課程與活動能讓我的孩子能力提升(例如：語言表達、生活自理能力、體能、問題解決能力等)",
    gov114Key: "Q11", status: "same"
  },
  {
    id: "Q12", short: "Q12.生活學習訊息與溝通",
    text112_113: "12. 幼兒園老師平時能提供訊息幫助我瞭解孩子的生活與學習情形",
    text114: "12. 幼兒園老師平時能提供訊息幫助我瞭解孩子的生活與學習情形，當我有疑問時會與我溝通討論 (合併舊12、13題)",
    gov114Key: "Q12", status: "modified"
  },
  {
    id: "Q13", short: "Q13.學期學習資料討論",
    text112_113: "13. 幼兒園老師每學期能提供孩子學習的資料，當我有疑問時會與我溝通討論",
    text114: null,
    gov114Key: null, status: "only112_113"
  },
  {
    id: "Q14", short: "Q14.教養資訊與親子相處",
    text112_113: "14. 幼兒園老師平時能提供具體的教養資訊，有需要時會與我溝通並協助我更知道如何與孩子相處",
    text114: "14. 幼兒園老師平時能提供具體的教養資訊及增進親子互動的機會 (對應國教署新版第13題)",
    gov114Key: "Q13", status: "modified"
  },
  {
    id: "Q15", short: "Q15.安排親子互動機會",
    text112_113: "15. 幼兒園有安排增進親子互動的機會(例如：親子共讀、親子學習單或親職活動...等)",
    text114: null,
    gov114Key: null, status: "only112_113"
  },
  {
    id: "Q16", short: "Q16.入園參加活動機會",
    text112_113: "16. 除特殊情形外，幼兒園提供我入園參加孩子活動的機會",
    text114: "16. 除特殊情形外，幼兒園提供我入園參加孩子活動的機會 (對應國教署新版第14題)",
    gov114Key: "Q14", status: "reindexed"
  },
  {
    id: "Q17", short: "Q17.多元文化關懷尊重",
    text112_113: "17. 幼兒園提供孩子接觸不同生活文化之課程或活動，幫助孩子學習關懷與尊重",
    text114: null,
    gov114Key: null, status: "only112_113"
  },
  {
    id: "Q18", short: "Q18.社區或職場資源融入",
    text112_113: "18. 幼兒園將社區資源或職場環境資源融入課程中",
    text114: "18. 幼兒園將社區資源或職場環境資源融入課程中 (對應國教署新版第15題)",
    gov114Key: "Q15", status: "reindexed"
  },
  {
    id: "Q19", short: "Q19.孩子喜歡上幼兒園",
    text112_113: "19. 整體來說，我的孩子喜歡上幼兒園",
    text114: "19. 整體來說，我的孩子喜歡上幼兒園 (對應國教署新版第16題)",
    gov114Key: "Q16", status: "reindexed"
  },
  {
    id: "Q20", short: "Q20.整體教保服務滿意",
    text112_113: "20. 整體來說，我對幼兒園的教保服務感到滿意",
    text114: "20. 整體來說，我對幼兒園的教保服務感到滿意 (對應國教署新版第17題)",
    gov114Key: "Q17", status: "reindexed"
  }
];

export const CUSTOM_CATEGORY_OPTIONS = [
  { value: 'questions', label: '⭐ 問卷逐題滿意度 (Q1 ~ Q20)' },
  { value: 'overview', label: '📊 招生與滿意度平均概況' }
];

export const CUSTOM_OVERVIEW_SUB_OPTIONS = [
  { id: 'overallScore', name: '家長滿意度平均分數', axisId: 'score' },
  { id: 'pctScore', name: '家長滿意度百分制(100分)', axisId: 'pctScore' },
  { id: 'approved', name: '核定招生人數', axisId: 'people' },
  { id: 'enrolled', name: '實際招生人數', axisId: 'people' },
  { id: 'enrollRate', name: '招生率(%)', axisId: 'percent' },
  { id: 'respRate', name: '問卷回收率(%)', axisId: 'percent' }
];

export const YEARS_LIST = ['112學年度', '113學年度', '114學年度'];
export const RAW_YEARS = ['112', '113', '114'];

export const EXTENDED_COLORS = [
  '#D97706', '#EB5C3E', '#2563EB', '#8B5CF6', '#0D9488', '#DB2777',
  '#EA580C', '#4F46E5', '#0284C7', '#65A30D', '#9333EA', '#E11D48'
];

export const LINE_STYLES = [
  { shape: 'diamond', dash: '' },
  { shape: 'circle', dash: '5 5' },
  { shape: 'square', dash: '3 3' },
  { shape: 'triangle', dash: '10 5' }
];

export const PRESET_RENAMED_SCHOOLS = [
  {
    canonical: '臺北市三民非營利幼兒園',
    aliases: [
      '臺北市經國三民非營利幼兒園',
      '臺北市三民非營利幼兒園',
      '臺北市三民非營利幼兒園（114學年前名為臺北市經國三民非營利幼兒園）'
    ]
  },
  {
    canonical: '臺北市瑠中非營利幼兒園',
    aliases: [
      '臺北市瑠公非營利幼兒園',
      '臺北市瑠中非營利幼兒園',
      '臺北市瑠中非營利幼兒園(114學年前名為臺北市瑠公非營利幼兒園)',
      '臺北市瑠中非營利幼兒園（114學年前名為臺北市瑠公非營利幼兒園）'
    ]
  }
];

// ============================================================================
// 共用工具函式與元件（供 MapD 與 MapD1 ~ MapD4 共同引用）
// ============================================================================
export const norm = (str) =>
  String(str || '')
    .replace(/臺/g, '台')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/\s+/g, '')
    .trim();

export const cleanYear = (yr) => String(yr || '').replace(/學年度|年/g, '').trim();

export const safeNum = (val) => {
  if (val === null || val === undefined || val === '' || val === '-') return null;
  const n = Number(String(val).replace(/,|%/g, ''));
  return isNaN(n) ? null : n;
};

export const isValidInstitution = (name) => {
  const n = norm(name);
  if (!n) return false;
  if (n.includes('職場互助教保服務中心')) {
    return n === norm('臺北市臺北捷運職場互助教保服務中心');
  }
  return true;
};

// 智慧辨識滑鼠目前指到的 SVG 行政區名稱
export const detectDistrictFromSvgTarget = (target, containerEl) => {
  if (!target || !containerEl) return null;
  const tag = (target.tagName || '').toLowerCase();
  if (tag === 'div' || tag === 'svg') return null;

  let curr = target;
  while (curr && curr !== containerEl && (curr.tagName || '').toLowerCase() !== 'svg') {
    const attrValues = curr.getAttributeNames
      ? curr.getAttributeNames().map(a => a === 'd' ? '' : (curr.getAttribute(a) || '')).join(' ')
      : '';
    const titleNode = curr.querySelector ? curr.querySelector('title') : null;
    const textNode = curr.tagName && curr.tagName.toLowerCase() === 'text' ? curr.textContent : '';
    const combined = `${attrValues} ${titleNode ? titleNode.textContent : ''} ${textNode}`.toLowerCase();

    for (const d of districtsMapping) {
      if (d.id === '台北市') continue;
      if (
        combined.includes(d.id) ||
        combined.includes(d.name) ||
        d.en.some(enKey => combined.includes(enKey))
      ) {
        return d.name;
      }
    }
    curr = curr.parentElement;
  }

  const shapeEl = target.closest ? target.closest('path, polygon') : null;
  if (shapeEl) {
    const svgEl = containerEl.querySelector('svg');
    if (svgEl) {
      const shapeRect = shapeEl.getBoundingClientRect();
      const texts = Array.from(svgEl.querySelectorAll('text'));
      for (const t of texts) {
        const txt = (t.textContent || '').trim();
        const matched = districtsMapping.find(d => d.id !== '台北市' && (txt.includes(d.id) || txt.includes(d.name)));
        if (matched) {
          const tRect = t.getBoundingClientRect();
          const tx = tRect.left + tRect.width / 2;
          const ty = tRect.top + tRect.height / 2;
          if (tx >= shapeRect.left && tx <= shapeRect.right && ty >= shapeRect.top && ty <= shapeRect.bottom) {
            return matched.name;
          }
        }
      }

      const svgRect = svgEl.getBoundingClientRect();
      if (svgRect.width > 0 && svgRect.height > 0) {
        const rx = (shapeRect.left + shapeRect.width / 2 - svgRect.left) / svgRect.width;
        const ry = (shapeRect.top + shapeRect.height / 2 - svgRect.top) / svgRect.height;
        let best = null;
        let minDist = Infinity;
        DISTRICT_RELATIVE_CENTERS.forEach(c => {
          const dist = Math.hypot(rx - c.rx, ry - c.ry);
          if (dist < minDist) {
            minDist = dist;
            best = c.name;
          }
        });
        if (best) return best;
      }
    }
  }
  return null;
};

// 協助 MapD2 為 SVG 行政區標記 data-mapd-active 屬性，讓純 CSS 精準套用黃色系選中色
export const syncMapDistrictHighlight = (containerEl, selectedDistrict) => {
  if (!containerEl) return;
  const shapes = containerEl.querySelectorAll('svg path, svg polygon');
  if (!selectedDistrict || selectedDistrict.id === '台北市') {
    shapes.forEach(s => s.removeAttribute('data-mapd-active'));
    return;
  }
  shapes.forEach(shape => {
    const detected = detectDistrictFromSvgTarget(shape, containerEl);
    shape.setAttribute('data-mapd-active', detected === selectedDistrict.name ? 'true' : 'false');
  });
};

// 連續學年度同法人自動合併
export const groupConsecutiveOrgYears = (entries) => {
  const parsed = entries
    .map(e => ({ yearNum: Number(e.year), orgName: e.orgName }))
    .filter(e => !isNaN(e.yearNum) && e.orgName)
    .sort((a, b) => a.yearNum - b.yearNum);

  if (parsed.length === 0) return [];

  const groups = [];
  parsed.forEach(({ yearNum, orgName }) => {
    const last = groups[groups.length - 1];
    if (last && last.orgName === orgName && yearNum === last.endYear + 1) {
      last.endYear = yearNum;
    } else if (last && last.orgName === orgName && yearNum === last.endYear) {
      // 重複年度略過
    } else {
      groups.push({ startYear: yearNum, endYear: yearNum, orgName });
    }
  });

  return groups.map(g => ({
    yearRangeText: g.startYear === g.endYear
      ? `${g.startYear}學年度`
      : `${g.startYear}~${g.endYear}學年度`,
    orgName: g.orgName
  }));
};

// 表格內分數正下方的紅綠消長標記
export const renderInlineSubDiff = (diffVal) => {
  if (diffVal === null || diffVal === undefined || isNaN(diffVal)) return null;
  const rounded = Number(diffVal.toFixed(2));
  if (rounded > 0) {
    return (
      <div className="text-[11px] text-emerald-600 font-extrabold mt-0.5 leading-tight">
        +{rounded.toFixed(2)} ▲
      </div>
    );
  }
  if (rounded < 0) {
    return (
      <div className="text-[11px] text-rose-600 font-extrabold mt-0.5 leading-tight">
        {rounded.toFixed(2)} ▼
      </div>
    );
  }
  return (
    <div className="text-[11px] text-slate-400 font-semibold mt-0.5 leading-tight">
      0.00 －
    </div>
  );
};

// 計算上下各留 1/10 空間的動態 Y 軸 [min, max]
export const calcDynamicDomainFromValues = (values, { minLimit = 0, maxLimit = Infinity, decimals = 2, flatFallback = 0.1 } = {}) => {
  const valid = values.filter(v => typeof v === 'number' && Number.isFinite(v));
  if (valid.length === 0) {
    return [minLimit, maxLimit === Infinity ? 100 : maxLimit];
  }
  const minVal = Math.min(...valid);
  const maxVal = Math.max(...valid);
  const span = maxVal - minVal;
  const pad = span > 0 ? span * 0.1 : (Math.abs(maxVal) * 0.05 || flatFallback);

  let lower = minVal - pad;
  let upper = maxVal + pad;

  if (lower < minLimit) lower = minLimit;
  if (upper > maxLimit) upper = maxLimit;

  if (upper - lower < 1e-6) {
    lower = Math.max(minLimit, upper - flatFallback * 2);
  }

  const factor = Math.pow(10, decimals);
  return [
    decimals === 0 ? Math.floor(lower) : Math.floor(lower * factor) / factor,
    decimals === 0 ? Math.ceil(upper) : Math.ceil(upper * factor) / factor
  ];
};

export const renderShapeDot = (props, shape, opacity = 1) => {
  const { cx, cy, stroke, key } = props;
  if (cx === undefined || cy === undefined || isNaN(cx) || isNaN(cy)) return null;
  const dotStyle = { stroke, strokeWidth: 2, fill: '#ffffff', opacity };

  if (shape === 'diamond') return <polygon key={key} points={`${cx},${cy - 6} ${cx + 6},${cy} ${cx},${cy + 6} ${cx - 6},${cy}`} {...dotStyle} />;
  if (shape === 'circle') return <circle key={key} cx={cx} cy={cy} r={5} {...dotStyle} />;
  if (shape === 'square') return <rect key={key} x={cx - 5} y={cy - 5} width={10} height={10} {...dotStyle} />;
  if (shape === 'triangle') return <polygon key={key} points={`${cx},${cy - 6} ${cx + 6},${cy + 6} ${cx - 6},${cy + 6}`} {...dotStyle} />;
  return <circle key={key} cx={cx} cy={cy} r={5} {...dotStyle} />;
};

export const exportToExcel = (data, filename) => {
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Data");
  XLSX.writeFile(wb, `${filename}.xlsx`);
};

export const exportToPNG = async (elementRef, filename) => {
  if (!elementRef.current) return;
  const el = elementRef.current;

  const scrollContainers = Array.from(el.querySelectorAll('.overflow-x-auto, .overflow-y-auto, .export-expand'));
  const savedContainerStyles = scrollContainers.map(node => ({
    node,
    overflow: node.style.overflow,
    overflowX: node.style.overflowX,
    overflowY: node.style.overflowY,
    maxHeight: node.style.maxHeight,
    width: node.style.width
  }));

  const savedRootStyle = {
    width: el.style.width,
    maxWidth: el.style.maxWidth,
    height: el.style.height,
    overflow: el.style.overflow
  };

  try {
    scrollContainers.forEach(node => {
      node.style.overflow = 'visible';
      node.style.overflowX = 'visible';
      node.style.overflowY = 'visible';
      node.style.maxHeight = 'none';
    });

    let targetWidth = el.getBoundingClientRect().width;
    el.querySelectorAll('table').forEach(tbl => {
      if (tbl.scrollWidth + 48 > targetWidth) {
        targetWidth = tbl.scrollWidth + 48;
      }
    });

    el.style.width = `${Math.ceil(targetWidth)}px`;
    el.style.maxWidth = 'none';
    el.style.height = 'auto';
    el.style.overflow = 'visible';

    await new Promise(resolve => setTimeout(resolve, 120));

    const dataUrl = await toPng(el, {
      backgroundColor: '#ffffff',
      pixelRatio: 2,
      width: el.scrollWidth,
      height: el.scrollHeight,
      filter: (node) => {
        if (node && node.classList && node.classList.contains('no-export')) {
          return false;
        }
        return true;
      }
    });

    const link = document.createElement('a');
    link.download = `${filename}.png`;
    link.href = dataUrl;
    link.click();
  } catch (err) {
    console.error("圖片匯出失敗：", err);
  } finally {
    savedContainerStyles.forEach(s => {
      s.node.style.overflow = s.overflow;
      s.node.style.overflowX = s.overflowX;
      s.node.style.overflowY = s.overflowY;
      s.node.style.maxHeight = s.maxHeight;
      s.node.style.width = s.width;
    });
    el.style.width = savedRootStyle.width;
    el.style.maxWidth = savedRootStyle.maxWidth;
    el.style.height = savedRootStyle.height;
    el.style.overflow = savedRootStyle.overflow;
  }
};

// 子頁面（MapD1 ~ MapD4）共用黃色系頂部導覽列與標題元件
export function MapDSubpageHeader({ activeId }) {
  const navigate = useNavigate();
  const currentMeta = MAPD_SUBPAGES.find(p => p.id === activeId) || MAPD_SUBPAGES[0];

  const handleGo = (path) => {
    navigate(path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <div className="w-full max-w-7xl bg-white px-3.5 sm:px-5 py-3.5 rounded-2xl shadow-sm border-2 border-[#08090B]/10 mb-5 sm:mb-6 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <button
          onClick={() => handleGo('/mapD')}
          className="self-start lg:self-auto px-4 py-2 rounded-xl text-xs sm:text-sm font-black bg-[#F1C922] text-[#08090B] border-2 border-[#08090B] shadow-[2px_2px_0px_#08090B] hover:-translate-y-0.5 transition-transform flex items-center gap-1.5 whitespace-nowrap"
        >
          ← 返回總覽首頁
        </button>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-center gap-1.5 sm:gap-2 w-full lg:w-auto">
          {MAPD_SUBPAGES.map(tab => {
            const isActive = tab.id === activeId;
            return (
              <button
                key={tab.id}
                onClick={() => handleGo(tab.path)}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all text-center ${
                  isActive
                    ? 'bg-[#EA580C] text-white shadow-sm border border-[#EA580C]'
                    : 'bg-amber-50/80 text-amber-950 border border-amber-200 hover:bg-[#F1C922]/40'
                }`}
              >
                {tab.title}
              </button>
            );
          })}
        </div>
      </div>

      <header className="text-center mb-6 sm:mb-7 w-full max-w-7xl px-2">
        <span className="inline-block text-xs font-extrabold text-amber-900 bg-[#FEF3C7] border border-amber-400 px-3.5 py-1 rounded-full mb-2">
          {currentMeta.badge}
        </span>
        <h1 className="text-xl sm:text-3xl md:text-4xl font-black text-[#08090B] leading-snug">
          {currentMeta.title}
        </h1>
      </header>
    </>
  );
}

// ============================================================================
// 共用資料運算 Hook（供 MapD 與 MapD1 ~ MapD4 統一取得清洗後資料）
// ============================================================================
export function useMapDData() {
  // 巢狀資料正規化：一間幼兒園一筆，幼兒園ID（名錄帳號）為區隔依據；
  // 無 ID 者（115 名錄查無帳號）以現在名稱組成內部 key，介面顯示「幼兒園ID：—」。
  const schools = useMemo(() => {
    const list = Array.isArray(overviewData) ? overviewData : [];
    return list.map(item => {
      const id = item.幼兒園ID ? String(item.幼兒園ID) : null;
      const name = String(item.現在名稱 || '').trim();
      const aliases = Array.isArray(item.曾用名稱) ? item.曾用名稱.filter(Boolean) : [];
      const yearRecords = (Array.isArray(item.年度資料) ? item.年度資料 : [])
        .filter(d => Number(cleanYear(d.年份)) <= 114)
        .sort((a, b) => Number(cleanYear(a.年份)) - Number(cleanYear(b.年份)));
      return {
        key: id || `NAME:${name}`,
        id,
        name,
        district: String(item.鄉鎮 || '').trim(),
        aliases,
        yearRecords,
        hasData: yearRecords.length > 0,
        hasSurveyData: yearRecords.some(d => d.核定人數 !== null && d.核定人數 !== undefined)
      };
    }).filter(school => school.name);
  }, []);

  // 介面顯示用園所清單：維持原本篩選規則（職場互助教保服務中心僅保留臺北捷運一間），
  // 且不顯示無年度資料的園所（115 新設立與中央機關共 6 間，JSON 資料保留、日後有資料即自動顯示）
  const allSchools = useMemo(
    () => schools
      .filter(school => isValidInstitution(school.name) && school.hasData)
      .sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant')),
    [schools]
  );

  const schoolByKey = useMemo(() => {
    const map = {};
    schools.forEach(school => { map[school.key] = school; });
    return map;
  }, [schools]);

  // 以 key / 幼兒園ID / 現在名稱 / 曾用名稱 / 當年度名稱 解析出園所 key
  const resolveSchoolKey = useMemo(() => {
    const lookup = new Map();
    schools.forEach(school => {
      lookup.set(school.key, school.key);
      if (school.id) lookup.set(school.id, school.key);
      lookup.set(norm(school.name), school.key);
      school.aliases.forEach(a => lookup.set(norm(a), school.key));
      school.yearRecords.forEach(d => {
        if (d.當年度名稱) lookup.set(norm(d.當年度名稱), school.key);
      });
    });
    PRESET_RENAMED_SCHOOLS.forEach(({ canonical, aliases }) => {
      const key = lookup.get(norm(canonical));
      if (key) aliases.forEach(a => lookup.set(norm(a), key));
    });
    return (input) => {
      if (!input) return null;
      const s = String(input).trim();
      return lookup.get(s) || lookup.get(norm(s)) || null;
    };
  }, [schools]);

  const getSchoolByKey = useMemo(
    () => (input) => {
      const key = resolveSchoolKey(input);
      return key ? (schoolByKey[key] || null) : null;
    },
    [resolveSchoolKey, schoolByKey]
  );

  // 名稱統一為現在名稱（舊名、當年度名稱、ID、key 皆可傳入）
  const unifySchoolName = useMemo(
    () => (name) => {
      const school = getSchoolByKey(name);
      return school ? school.name : String(name || '').trim();
    },
    [getSchoolByKey]
  );

  const is114TwentyFormat = useMemo(
    () => schools.some(school => school.yearRecords.some(
      d => cleanYear(d.年份) === '114' && (d.Q18 !== undefined || d.Q19 !== undefined || d.Q20 !== undefined)
    )),
    [schools]
  );

  // 展開巢狀資料為問卷紀錄清單（僅含有問卷數據之學年度，維持原本統計口徑）
  const allRecords = useMemo(() => {
    const records = [];
    schools.forEach(school => {
      if (!isValidInstitution(school.name)) return;
      school.yearRecords.forEach(d => {
        const hasSurvey = d.核定人數 !== null && d.核定人數 !== undefined;
        if (!hasSurvey) return;
        const yr = cleanYear(d.年份);
        const rawName = String(d.當年度名稱 || school.name).trim();
        const rawRate = safeNum(d.問卷回收率);
        const responseRatePct = rawRate !== null
          ? (rawRate <= 1.5 ? Number((rawRate * 100).toFixed(2)) : Number(rawRate.toFixed(2)))
          : null;
        records.push({
          ...d,
          年份: `${yr}學年度`,
          鄉鎮: school.district,
          幼兒園名稱: rawName,
          cleanYear: yr,
          yearLabel: `${yr}學年度`,
          district: school.district,
          rawSchoolName: rawName,
          schoolName: school.name,
          schoolId: school.id,
          schoolKey: school.key,
          approved: safeNum(d.核定人數) ?? 0,
          enrolled: safeNum(d.招生人數 ?? d.入園人數) ?? 0,
          responseRate: responseRatePct,
          overallScore: safeNum(d.機構平均得分),
          pctScore: safeNum(d.機構百分制得分)
        });
      });
    });
    return records;
  }, [schools]);

  const globalAvailableYears = useMemo(() => {
    const set = new Set();
    allRecords.forEach(r => {
      const y = Number(r.cleanYear);
      if (!isNaN(y)) set.add(y);
    });
    return Array.from(set).sort((a, b) => a - b);
  }, [allRecords]);

  const schoolClosureYearMap = useMemo(() => {
    const yearsBySchool = {};
    allRecords.forEach(r => {
      const yNum = Number(r.cleanYear);
      if (!isNaN(yNum)) {
        if (!yearsBySchool[r.schoolKey]) yearsBySchool[r.schoolKey] = new Set();
        yearsBySchool[r.schoolKey].add(yNum);
      }
    });

    const maxGlobalYear = globalAvailableYears.length > 0 ? Math.max(...globalAvailableYears) : 114;
    const closureMap = {};

    Object.entries(yearsBySchool).forEach(([key, yrSet]) => {
      const presentYears = Array.from(yrSet).sort((a, b) => a - b);
      const lastPresent = presentYears[presentYears.length - 1];
      if (lastPresent < maxGlobalYear) {
        const nextLoadedYear = globalAvailableYears.find(y => y > lastPresent);
        if (nextLoadedYear) {
          closureMap[key] = nextLoadedYear;
        }
      }
    });

    return closureMap;
  }, [allRecords, globalAvailableYears]);

  const getClosureText = (schoolKeyOrName, yrStr) => {
    if (!schoolKeyOrName || schoolKeyOrName === 'ALL' || schoolKeyOrName === '__NONE__') return null;
    const key = resolveSchoolKey(schoolKeyOrName);
    const closedYear = key ? schoolClosureYearMap[key] : null;
    const yNum = Number(yrStr);
    if (closedYear && !isNaN(yNum) && yNum >= closedYear) {
      return `已於${closedYear}學年度停辦`;
    }
    return null;
  };

  const normalizedOrgRecords = useMemo(() => {
    const records = [];
    schools.forEach(school => {
      if (!isValidInstitution(school.name)) return;
      school.yearRecords.forEach(d => {
        const orgName = String(d.法人 || '').trim();
        if (!orgName) return;
        records.push({
          schoolKey: school.key,
          schoolId: school.id,
          rawSchoolName: String(d.當年度名稱 || school.name).trim(),
          schoolName: school.name,
          orgName,
          cleanYear: cleanYear(d.年份)
        });
      });
    });
    return records;
  }, [schools]);

  const schoolOrgHistoryMap = useMemo(() => {
    const map = {};
    normalizedOrgRecords.forEach(item => {
      if (!map[item.schoolKey]) {
        map[item.schoolKey] = { displayName: item.schoolName, schoolId: item.schoolId, byYear: {}, rawList: [] };
      }
      map[item.schoolKey].byYear[item.cleanYear] = item.orgName;
      map[item.schoolKey].rawList.push({ year: item.cleanYear, orgName: item.orgName });
    });
    return map;
  }, [normalizedOrgRecords]);

  const schoolDistrictLookup = useMemo(() => {
    const map = {};
    allSchools.forEach(school => {
      if (school.district) map[school.key] = school.district;
    });
    return map;
  }, [allSchools]);

  const allUniqueSchools = allSchools;

  const getRecordQuestionScore = (record, qMeta) => {
    if (!record) return null;
    if (record.cleanYear === '114') {
      if (HIDE_IN_114_IDS.includes(qMeta.id)) return null;
      if (is114TwentyFormat) return safeNum(record[qMeta.id]);
      return qMeta.gov114Key ? safeNum(record[qMeta.gov114Key]) : null;
    }
    return safeNum(record[qMeta.id]);
  };

  const calcTargetYearSummary = useMemo(() => {
    const districtNormSet = new Set(districtsMapping.map(d => norm(d.name)));

    return (targetName, yr) => {
      const nTarget = norm(targetName);
      const isTaipei = nTarget === '台北市';
      const isDistrict = districtNormSet.has(nTarget);
      const schoolKey = (!isTaipei && !isDistrict) ? resolveSchoolKey(targetName) : null;

      const rows = allRecords.filter(r => {
        if (r.cleanYear !== yr) return false;
        if (isTaipei) return true;
        if (isDistrict) return norm(r.district) === nTarget;
        return schoolKey !== null && r.schoolKey === schoolKey;
      });

      const count = rows.length;
      const approved = rows.reduce((acc, r) => acc + r.approved, 0);
      const enrolled = rows.reduce((acc, r) => acc + r.enrolled, 0);
      const enrollRate = count > 0 && approved > 0 ? Number(((enrolled / approved) * 100).toFixed(2)) : null;

      const validResp = rows.filter(r => r.responseRate !== null);
      const respRate = validResp.length > 0
        ? Number((validResp.reduce((acc, r) => acc + r.responseRate, 0) / validResp.length).toFixed(2))
        : null;

      const validOverall = rows.filter(r => r.overallScore !== null);
      const overallScore = validOverall.length > 0
        ? Number((validOverall.reduce((acc, r) => acc + r.overallScore, 0) / validOverall.length).toFixed(2))
        : null;

      const validPct = rows.filter(r => r.pctScore !== null);
      const pctScore = validPct.length > 0
        ? Number((validPct.reduce((acc, r) => acc + r.pctScore, 0) / validPct.length).toFixed(1))
        : null;

      const qScores = {};
      NONPROFIT_QUESTIONS.forEach(qMeta => {
        const vals = rows.map(r => getRecordQuestionScore(r, qMeta)).filter(v => v !== null);
        qScores[qMeta.id] = vals.length > 0
          ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2))
          : null;
      });

      return {
        isSchool: !isTaipei && !isDistrict,
        count,
        approved: count > 0 ? approved : null,
        enrolled: count > 0 ? enrolled : null,
        enrollRate,
        respRate,
        overallScore,
        pctScore,
        qScores
      };
    };
  }, [allRecords, is114TwentyFormat, resolveSchoolKey]);

  return {
    is114TwentyFormat,
    unifySchoolName,
    resolveSchoolKey,
    getSchoolByKey,
    allSchools,
    allRecords,
    globalAvailableYears,
    schoolClosureYearMap,
    getClosureText,
    normalizedOrgRecords,
    schoolOrgHistoryMap,
    schoolDistrictLookup,
    allUniqueSchools,
    getRecordQuestionScore,
    calcTargetYearSummary
  };
}

// ============================================================================
// 首頁專用元件：縮小版圓圈消長標籤 / 五星評價卡消長標籤 / 多實例安全五顆星星
// ============================================================================

// 小圓圈內部雙行緊湊版「與前學年度比」標籤（無前學年度資料時不顯示任何字樣）
const renderCircleYoYBadge = (diffVal, hasPrevYear, decimals = 0, unit = '') => {
  if (!hasPrevYear || diffVal === null || diffVal === undefined || isNaN(diffVal)) {
    return null;
  }

  const rounded = Number(diffVal.toFixed(decimals));
  const formatted = decimals > 0 ? Math.abs(rounded).toFixed(decimals) : Math.abs(rounded).toLocaleString();

  if (rounded > 0) {
    return (
      <div className="flex flex-col items-center bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-xl mt-1 leading-tight">
        <span className="text-[11px] font-black text-emerald-600">▲ +{formatted}{unit}</span>
        <span className="text-[9px] sm:text-[10px] font-bold text-slate-500">與前學年度比</span>
      </div>
    );
  }
  if (rounded < 0) {
    return (
      <div className="flex flex-col items-center bg-rose-50 border border-rose-200 px-2.5 py-0.5 rounded-xl mt-1 leading-tight">
        <span className="text-[11px] font-black text-rose-600">▼ -{formatted}{unit}</span>
        <span className="text-[9px] sm:text-[10px] font-bold text-slate-500">與前學年度比</span>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-xl mt-1 leading-tight">
      <span className="text-[11px] font-black text-amber-600">－ 持平</span>
      <span className="text-[9px] sm:text-[10px] font-bold text-slate-500">與前學年度比</span>
    </div>
  );
};

// 五星評價方卡專用單行版「與前學年度比」標籤（無前學年度資料時不顯示任何字樣）
const renderStarCardYoYBadge = (diffVal, hasPrevYear, decimals = 2, unit = '') => {
  if (!hasPrevYear || diffVal === null || diffVal === undefined || isNaN(diffVal)) {
    return null;
  }

  const rounded = Number(diffVal.toFixed(decimals));
  const formatted = decimals > 0 ? Math.abs(rounded).toFixed(decimals) : Math.abs(rounded).toLocaleString();

  if (rounded > 0) {
    return (
      <div className="inline-flex flex-wrap items-center justify-center gap-1.5 text-xs font-black text-emerald-600 bg-emerald-50 border border-emerald-200 px-3 py-0.5 rounded-full mt-2">
        <span>▲ +{formatted}{unit}</span>
        <span className="text-[11px] font-bold text-slate-500">與前學年度比</span>
      </div>
    );
  }
  if (rounded < 0) {
    return (
      <div className="inline-flex flex-wrap items-center justify-center gap-1.5 text-xs font-black text-rose-600 bg-rose-50 border border-rose-200 px-3 py-0.5 rounded-full mt-2">
        <span>▼ -{formatted}{unit}</span>
        <span className="text-[11px] font-bold text-slate-500">與前學年度比</span>
      </div>
    );
  }
  return (
    <div className="inline-flex flex-wrap items-center justify-center gap-1.5 text-xs font-black text-amber-600 bg-amber-50 border border-amber-200 px-3 py-0.5 rounded-full mt-2">
      <span>－ 持平</span>
      <span className="text-[11px] font-bold text-slate-500">與前學年度比</span>
    </div>
  );
};

// 支援同頁多組渲染（獨立 idPrefix 避免 SVG 漸層衝突）之五顆星星元件
const StarRatingDisplay = ({ score = 0, idPrefix = 'star', size = 26 }) => {
  const safeScore = Math.max(0, Math.min(5, Number(score) || 0));
  return (
    <div className="flex items-center gap-1" aria-label={`評分 ${safeScore} 顆星`}>
      {[0, 1, 2, 3, 4].map((starIdx) => {
        const fillPct = Math.max(0, Math.min(1, safeScore - starIdx)) * 100;
        const gradId = `mapd-star-grad-${idPrefix}-${starIdx}`;
        return (
          <svg key={starIdx} width={size} height={size} viewBox="0 0 24 24" className="drop-shadow-sm shrink-0">
            <defs>
              <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset={`${fillPct}%`} stopColor="#F1C922" />
                <stop offset={`${fillPct}%`} stopColor="#E5E7EB" />
              </linearGradient>
            </defs>
            <path
              fill={`url(#${gradId})`}
              stroke="#08090B"
              strokeWidth="1.5"
              strokeLinejoin="round"
              d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"
            />
          </svg>
        );
      })}
    </div>
  );
};

// ============================================================================
// MapD 小主頁元件（預設匯出）
// ============================================================================
export default function MapD() {
  const navigate = useNavigate();
  const heroSectionRef = useRef(null);
  const { globalAvailableYears, calcTargetYearSummary } = useMapDData();

  // 一次計算所有學年度（112、113、114）之統計數據與前學年度消長
  const allYearsSummaries = useMemo(() => {
    const yearsToShow = globalAvailableYears.length > 0 ? globalAvailableYears : [112, 113, 114];
    return yearsToShow.map((yrNum, idx) => {
      const yrStr = String(yrNum);
      const prevYrStr = idx > 0 ? String(yearsToShow[idx - 1]) : null;
      const curr = calcTargetYearSummary('臺北市', yrStr);
      const prev = prevYrStr ? calcTargetYearSummary('臺北市', prevYrStr) : null;

      return {
        year: yrStr,
        yearLabel: `${yrStr}學年度`,
        hasPrevYear: Boolean(prevYrStr),
        count: curr.count ?? 0,
        countDiff: prev && prev.count > 0 ? curr.count - prev.count : null,
        approved: curr.approved ?? 0,
        approvedDiff: prev && prev.approved !== null && curr.approved !== null ? curr.approved - prev.approved : null,
        enrolled: curr.enrolled ?? 0,
        enrolledDiff: prev && prev.enrolled !== null && curr.enrolled !== null ? curr.enrolled - prev.enrolled : null,
        overallScore: curr.overallScore ?? 0,
        overallScoreDiff: prev && prev.overallScore !== null && curr.overallScore !== null
          ? Number((curr.overallScore - prev.overallScore).toFixed(2))
          : null
      };
    });
  }, [globalAvailableYears, calcTargetYearSummary]);

  // 首頁 Hero 背景漂浮幾何圓動畫
  useEffect(() => {
    if (!heroSectionRef.current) return;
    const hero = heroSectionRef.current;
    const circles = [];
    let animId = null;

    let heroWidth = hero.offsetWidth;
    let heroHeight = hero.offsetHeight;

    const circleSpecs = [
      {
        ratio: 0.42,
        style: 'background: #F69D83; opacity: 0.55;',
        initXRatio: -0.06,
        initYRatio: -0.06,
        vx: 0.22
      },
      {
        ratio: 0.35,
        style: 'background: #FFFFFF; opacity: 0.82; box-shadow: 0 10px 35px rgba(0,0,0,0.06);',
        initXRatio: 0.35,
        initYRatio: 0.42,
        vx: -0.18
      },
      {
        ratio: 0.40,
        style: 'background: transparent; border: 24px solid rgba(255,255,255,0.8); opacity: 0.88;',
        initXRatio: 0.68,
        initYRatio: 0.04,
        vx: 0.16
      }
    ];

    const calcSize = (w, ratio) => Math.max(240, Math.min(640, w * ratio));

    circleSpecs.forEach((spec) => {
      const el = document.createElement('div');
      const size = calcSize(heroWidth, spec.ratio);
      el.style.cssText = `position:absolute; border-radius:50%; top:0; left:0; pointer-events:none; will-change:transform; width:${size}px; height:${size}px; z-index:1; ${spec.style}`;
      hero.appendChild(el);

      const startY = heroHeight * spec.initYRatio;
      circles.push({
        el,
        ratio: spec.ratio,
        size,
        x: heroWidth * spec.initXRatio,
        y: startY,
        baseY: startY,
        vx: spec.vx,
        repelX: 0,
        repelY: 0
      });
    });

    const handleResize = () => {
      if (!hero) return;
      heroWidth = hero.offsetWidth;
      heroHeight = hero.offsetHeight;
      circles.forEach((c, idx) => {
        const newSize = calcSize(heroWidth, c.ratio);
        c.size = newSize;
        c.el.style.width = `${newSize}px`;
        c.el.style.height = `${newSize}px`;
        c.baseY = heroHeight * circleSpecs[idx].initYRatio;
      });
    };
    window.addEventListener('resize', handleResize);

    let mouseX = -2000;
    let mouseY = -2000;

    const handleMouseMove = (e) => {
      const rect = hero.getBoundingClientRect();
      mouseX = e.clientX - rect.left;
      mouseY = e.clientY - rect.top;
    };
    const handleMouseLeave = () => {
      mouseX = -2000;
      mouseY = -2000;
    };

    hero.addEventListener('mousemove', handleMouseMove);
    hero.addEventListener('mouseleave', handleMouseLeave);

    const animate = () => {
      circles.forEach(c => {
        c.x += c.vx;
        const buffer = c.size * 0.85;
        if (c.x > heroWidth + buffer * 0.35) c.x = -buffer;
        if (c.x < -buffer) c.x = heroWidth + buffer * 0.35;

        const centerX = c.x + c.size / 2;
        const centerY = c.y + c.size / 2;
        const dx = centerX - mouseX;
        const dy = centerY - mouseY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const repelRadius = Math.max(280, c.size * 0.65);

        if (dist < repelRadius && dist > 0) {
          const force = (repelRadius - dist) / repelRadius;
          c.repelX += (dx / dist) * force * 7;
          c.repelY += (dy / dist) * force * 7;
        }

        c.repelX *= 0.93;
        c.repelY *= 0.93;
        c.y += (c.baseY - c.y) * 0.02 + c.repelY;

        c.el.style.transform = `translate(${c.x + c.repelX}px, ${c.y}px)`;
      });
      animId = requestAnimationFrame(animate);
    };

    animate();

    return () => {
      if (animId) cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      hero.removeEventListener('mousemove', handleMouseMove);
      hero.removeEventListener('mouseleave', handleMouseLeave);
      circles.forEach(c => c.el.remove());
    };
  }, []);

  const handleNavigateSubpage = (path) => {
    navigate(path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const yearRangeBannerText = allYearsSummaries.length > 1
    ? `${allYearsSummaries[0].year} ～ ${allYearsSummaries[allYearsSummaries.length - 1].year} 學年度全貌總覽`
    : `${allYearsSummaries[0]?.year || '114'} 學年度總覽`;

  return (
    <div className="min-h-screen flex flex-col font-sans overflow-x-hidden" style={{ backgroundColor: '#F7F3EC', color: '#08090B' }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;700;900&family=Poppins:wght@700;900&display=swap');
        .mapd-landing-font h1, .mapd-landing-font h2, .mapd-landing-font h3, .mapd-num-font {
          font-family: 'Poppins', 'Noto Sans TC', sans-serif;
        }
        @keyframes mapdFadeUp {
          from { opacity: 0; transform: translateY(24px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .mapd-anim-up {
          animation: mapdFadeUp 0.65s cubic-bezier(0.2, 0.8, 0.2, 1) forwards;
        }

        /*
          大標題三段式響應式規則：
          - 窄螢幕 / 手機 / 平板直向 (小於 1024px)：固定拆為三段，且依螢幕寬度自動縮小字體，每段鎖定不換行（絕不產生第四段）
          - 寬螢幕桌機 (1024px 以上)：排成單行，且所有斷點間距完全等寬
        */
        .mapd-hero-title {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 0.15rem;
          font-size: clamp(1.15rem, 6.3vw, 2.3rem);
          line-height: 1.28;
        }
        .mapd-title-seg {
          white-space: nowrap;
          display: block;
        }
        @media (min-width: 1024px) {
          .mapd-hero-title {
            flex-direction: row;
            flex-wrap: nowrap;
            gap: 0;
            font-size: clamp(1.75rem, 2.75vw, 2.65rem);
            line-height: 1.2;
          }
        }
      `}</style>

      <div className="mapd-landing-font flex-grow flex flex-col">
        {/* ================= Hero 頂部活力黃區塊：全學年度 9 圓圈 + 3 組五星評價 ================= */}
        <header
          ref={heroSectionRef}
          className="relative overflow-hidden py-9 sm:py-12 md:py-14 px-3 sm:px-6 md:px-8 border-b-2 border-[#08090B]"
          style={{ backgroundColor: '#F1C922' }}
        >
          <div className="relative z-10 max-w-7xl mx-auto flex flex-col items-center text-center mapd-anim-up">
            {/* 頂部無需篩選之歷年總覽膠囊標籤 */}
            <div className="inline-flex items-center gap-2 bg-white/95 border-2 border-[#08090B] px-3.5 sm:px-4 py-1.5 rounded-full mb-4 sm:mb-5 shadow-[3px_3px_0px_#08090B]">
              <span className="text-xs sm:text-sm font-black tracking-wide text-[#08090B]">
                📊 統計基準學年度：{yearRangeBannerText}
              </span>
            </div>

            {/* 三段式響應式大標題（所有空格寬度完全一致） */}
            <h1 className="mapd-hero-title font-black tracking-wide text-[#08090B] mb-3 w-full">
              <span className="mapd-title-seg">臺北市非營利教保機構</span>
              <span className="mapd-title-seg">
                <span className="inline-block lg:mx-3">家長滿意度</span>
                <span className="inline-block ml-2 sm:ml-3 lg:ml-0">與</span>
              </span>
              <span className="mapd-title-seg">
                <span className="inline-block mr-2 sm:mr-3 lg:mx-3">招生整合</span>儀表板
              </span>
            </h1>

            {/* 電腦版拉成單行一排，手機版自動換行 */}
            <p className="text-xs sm:text-sm md:text-[clamp(0.85rem,1.25vw,1rem)] font-medium text-[#08090B]/85 w-full md:whitespace-nowrap mb-7 sm:mb-9 px-2 leading-relaxed">
              整合臺北市非營利幼兒園（含臺北捷運職場互助教保服務中心）歷年供給量能、實際入園規模與家長調查回饋
            </p>

            {/* 全學年度一覽矩陣（112、113、114 統一與 114 學年度相同樣式） */}
            <div className="w-full flex flex-col gap-5 sm:gap-6">
              {allYearsSummaries.map((yrStat) => (
                <div
                  key={yrStat.year}
                  className="w-full rounded-3xl border-2 border-[#08090B] p-4 sm:p-5 xl:px-6 xl:py-5 transition-all bg-white/80 shadow-[7px_7px_0px_#08090B] backdrop-blur-[2px] flex flex-col xl:flex-row items-center justify-between gap-4 sm:gap-5 xl:gap-6"
                >
                  {/* 左側（手機/平板置頂）：學年度標章（全年度統一暖橘紅底白字黑框樣式） */}
                  <div className="xl:w-32 shrink-0 flex xl:flex-col items-center justify-center">
                    <span className="mapd-num-font text-sm sm:text-base xl:text-lg font-black px-4 py-1.5 rounded-full xl:rounded-2xl border-2 border-[#08090B] whitespace-nowrap bg-[#EB5C3E] text-white shadow-[3px_3px_0px_#08090B]">
                      {yrStat.yearLabel}
                    </span>
                  </div>

                  {/* 中間：該學年度 3 個縮小版統計圓圈（手機品字形、平板以上橫排三圓） */}
                  <div className="flex flex-wrap sm:flex-nowrap items-center justify-center gap-3 sm:gap-4 md:gap-5 xl:gap-6">
                    {/* 圓圈 1：非營利機構數 */}
                    <div className="w-[136px] h-[136px] sm:w-[156px] sm:h-[156px] xl:w-[166px] xl:h-[166px] aspect-square shrink-0 rounded-full bg-white border-[2.5px] border-[#08090B] shadow-[5px_5px_0px_#08090B] flex flex-col items-center justify-center p-2.5 transition-transform duration-300 hover:-translate-y-1.5">
                      <span className="text-[9px] sm:text-[10px] font-black tracking-wider uppercase text-[#EB5C3E] leading-none">
                        INSTITUTIONS
                      </span>
                      <span className="text-xs sm:text-[13px] font-black text-[#08090B] mt-0.5">
                        非營利機構數
                      </span>
                      <div className="mapd-num-font text-2xl sm:text-3xl font-black text-[#08090B] leading-none my-0.5">
                        {yrStat.count.toLocaleString()}
                        <span className="text-xs font-bold ml-0.5">間</span>
                      </div>
                      {renderCircleYoYBadge(yrStat.countDiff, yrStat.hasPrevYear, 0, ' 間')}
                    </div>

                    {/* 圓圈 2：核定招生人數 */}
                    <div className="w-[136px] h-[136px] sm:w-[156px] sm:h-[156px] xl:w-[166px] xl:h-[166px] aspect-square shrink-0 rounded-full bg-white border-[2.5px] border-[#08090B] shadow-[5px_5px_0px_#EB5C3E] flex flex-col items-center justify-center p-2.5 transition-transform duration-300 hover:-translate-y-1.5">
                      <span className="text-[9px] sm:text-[10px] font-black tracking-wider uppercase text-[#EB5C3E] leading-none">
                        APPROVED QUOTA
                      </span>
                      <span className="text-xs sm:text-[13px] font-black text-[#08090B] mt-0.5">
                        核定招生人數
                      </span>
                      <div className="mapd-num-font text-2xl sm:text-3xl font-black text-[#08090B] leading-none my-0.5">
                        {yrStat.approved.toLocaleString()}
                        <span className="text-xs font-bold ml-0.5">人</span>
                      </div>
                      {renderCircleYoYBadge(yrStat.approvedDiff, yrStat.hasPrevYear, 0, ' 人')}
                    </div>

                    {/* 圓圈 3：實際招生人數 */}
                    <div className="w-[136px] h-[136px] sm:w-[156px] sm:h-[156px] xl:w-[166px] xl:h-[166px] aspect-square shrink-0 rounded-full bg-white border-[2.5px] border-[#08090B] shadow-[5px_5px_0px_#08090B] flex flex-col items-center justify-center p-2.5 transition-transform duration-300 hover:-translate-y-1.5">
                      <span className="text-[9px] sm:text-[10px] font-black tracking-wider uppercase text-[#EB5C3E] leading-none">
                        ACTUAL ENROLLED
                      </span>
                      <span className="text-xs sm:text-[13px] font-black text-[#08090B] mt-0.5">
                        實際招生人數
                      </span>
                      <div className="mapd-num-font text-2xl sm:text-3xl font-black text-[#08090B] leading-none my-0.5">
                        {yrStat.enrolled.toLocaleString()}
                        <span className="text-xs font-bold ml-0.5">人</span>
                      </div>
                      {renderCircleYoYBadge(yrStat.enrolledDiff, yrStat.hasPrevYear, 0, ' 人')}
                    </div>
                  </div>

                  {/* 右側（手機/平板置底）：該學年度五星級滿意度評價卡 */}
                  <div className="w-full sm:max-w-md xl:max-w-none xl:w-[340px] shrink-0 bg-white border-[2.5px] border-[#08090B] shadow-[5px_5px_0px_#08090B] rounded-2xl px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col items-center justify-center">
                    <span className="text-[10px] font-black tracking-widest uppercase text-[#EB5C3E]">
                      AVERAGE SATISFACTION
                    </span>
                    <h2 className="text-sm sm:text-base font-black text-[#08090B] mt-0.5 mb-2">
                      家長滿意度平均分數
                    </h2>

                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      <StarRatingDisplay
                        score={yrStat.overallScore}
                        idPrefix={`yr-${yrStat.year}`}
                        size={25}
                      />
                      <div className="mapd-num-font text-2xl sm:text-3xl font-black text-[#08090B] whitespace-nowrap">
                        {yrStat.overallScore ? yrStat.overallScore.toFixed(2) : '-'}
                        <span className="text-xs font-bold text-slate-500 ml-1">/ 5.00</span>
                      </div>
                    </div>

                    {renderStarCardYoYBadge(yrStat.overallScoreDiff, yrStat.hasPrevYear, 2, ' 分')}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </header>

        {/* ================= 下方四大功能頁面入口卡片區 ================= */}
        <section className="max-w-6xl w-full mx-auto py-12 sm:py-16 px-5 sm:px-6 md:px-8 flex-grow">
          <div className="text-center mb-10 sm:mb-12">
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-black text-[#EB5C3E] mb-2">
              查看更多資料
            </h2>
            <p className="text-xs sm:text-sm md:text-base text-[#555555] font-medium">
              請點選下方任一主題面板，進入互動式地圖與跨學年度圖表分析
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 sm:gap-10">
            {MAPD_SUBPAGES.map((card) => (
              <div
                key={card.id}
                onClick={() => handleNavigateSubpage(card.path)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && handleNavigateSubpage(card.path)}
                className="relative group cursor-pointer h-full"
              >
                {/* 傾斜色塊背景 */}
                <div
                  className={`absolute inset-0 transition-transform duration-300 ease-out ${card.hoverRotate}`}
                  style={{
                    backgroundColor: card.accentBg,
                    transform: card.bgRotate
                  }}
                />
                {/* 直角黑框白底主卡片 */}
                <div className="relative z-10 bg-white border-2 border-[#08090B] p-6 sm:p-7 md:p-8 h-full flex flex-col justify-between transition-transform duration-300 group-hover:-translate-y-2">
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <span
                        className="mapd-num-font text-xs font-black px-3 py-1 border border-[#08090B]"
                        style={{ backgroundColor: '#F7F3EC' }}
                      >
                        {card.tag}
                      </span>
                      <span className="mapd-num-font text-2xl sm:text-3xl font-black text-[#08090B]/15 group-hover:text-[#EB5C3E] transition-colors">
                        {card.num}
                      </span>
                    </div>
                    <h3 className="text-xl sm:text-2xl font-black text-[#08090B] mb-3 leading-snug">
                      {card.title}
                    </h3>
                    <p className="text-xs sm:text-sm md:text-base text-[#555555] leading-relaxed">
                      {card.desc}
                    </p>
                  </div>

                  <div className="mt-6 sm:mt-7 pt-4 border-t border-slate-200 flex items-center justify-between">
                    <span className="text-sm font-black text-[#08090B] group-hover:text-[#EB5C3E] transition-colors">
                      立即前往查看
                    </span>
                    <span className="w-9 h-9 rounded-full bg-[#08090B] text-white flex items-center justify-center font-black group-hover:bg-[#EB5C3E] transition-colors">
                      →
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ================= Footer ================= */}
        <footer className="bg-[#08090B] text-[#999999] text-center py-7 sm:py-8 px-4 text-xs sm:text-sm leading-relaxed">
          <div className="max-w-3xl mx-auto">
            <p className="text-[#F1C922] font-bold flex flex-wrap justify-center">
              <span className="whitespace-nowrap">臺北市非營利教保機構</span>
              <span className="whitespace-nowrap">
                <span className="inline-block mx-1.5">家長滿意度</span>與
              </span>
              <span className="whitespace-nowrap">
                <span className="inline-block mx-1.5">招生整合</span>儀表板
              </span>
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}