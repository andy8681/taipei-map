import React, { useState, useMemo, useEffect, useRef } from 'react';
import TaipeiMap from './TaipeiMap';
import {
  LineChart, Bar, ComposedChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, ReferenceLine
} from 'recharts';
import { toPng } from 'html-to-image';
import * as XLSX from 'xlsx';

// 引入 112 ~ 114 學年度非營利資料與法人對照檔 (請確認 src/data/ 下檔名一致)
import data112 from '../data/112_非營利.json';
import data113 from '../data/113_非營利.json';
import data114 from '../data/114_非營利.json';
import orgData from '../data/非營利_法人.json';

const districtsMapping = [
  { id: "台北市", name: "臺北市" },
  { id: "北投", name: "北投區" },
  { id: "士林", name: "士林區" },
  { id: "內湖", name: "內湖區" },
  { id: "中山", name: "中山區" },
  { id: "大同", name: "大同區" },
  { id: "松山", name: "松山區" },
  { id: "萬華", name: "萬華區" },
  { id: "中正", name: "中正區" },
  { id: "大安", name: "大安區" },
  { id: "信義", name: "信義區" },
  { id: "南港", name: "南港區" },
  { id: "文山", name: "文山區" }
];

// 114學年度不顯示（僅看 112~113 變化）之題號
const HIDE_IN_114_IDS = ['Q13', 'Q15', 'Q17'];

// 依據新舊版問卷建立 Q1 ~ Q20 題目對照表
const NONPROFIT_QUESTIONS = [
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

// 自訂比較區塊的指標分類
const CUSTOM_CATEGORY_OPTIONS = [
  { value: 'questions', label: '⭐ 問卷逐題滿意度 (Q1 ~ Q20)' },
  { value: 'overview', label: '📊 招生與總體得分概況' }
];

const CUSTOM_OVERVIEW_SUB_OPTIONS = [
  { id: 'avgScore', name: '平均滿意度(5分制)', axisId: 'score' },
  { id: 'pctScore', name: '平均百分制得分(100分)', axisId: 'pctScore' },
  { id: 'approved', name: '核定招生人數', axisId: 'people' },
  { id: 'enrolled', name: '實際招生人數', axisId: 'people' },
  { id: 'enrollRate', name: '招生率(%)', axisId: 'percent' },
  { id: 'respRate', name: '問卷回收率(%)', axisId: 'percent' }
];

const YEARS_LIST = ['112學年度', '113學年度', '114學年度'];
const RAW_YEARS = ['112', '113', '114'];

const EXTENDED_COLORS = [
  '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899',
  '#06b6d4', '#f97316', '#6366f1', '#14b8a6', '#84cc16', '#d946ef'
];

const LINE_STYLES = [
  { shape: 'diamond', dash: '' },
  { shape: 'circle', dash: '5 5' },
  { shape: 'square', dash: '3 3' },
  { shape: 'triangle', dash: '10 5' }
];

const norm = (str) => String(str || '').replace(/臺/g, '台').trim();
const cleanYear = (yr) => String(yr || '').replace(/學年度|年/g, '').trim();

const safeNum = (val) => {
  if (val === null || val === undefined || val === '' || val === '-') return null;
  const n = Number(String(val).replace(/,|%/g, ''));
  return isNaN(n) ? null : n;
};

/**
 * 將承辦法人與年份陣列依「連續學年度且同法人」合併：
 * 例如 112, 113, 114, 115 皆為同法人 -> "112~115學年度：社團法人臺北市幼兒園協會"
 * 若中間斷開或換法人，則自動分成多筆區間呈現
 */
const groupConsecutiveOrgYears = (entries) => {
  // entries 格式: [{ year: '112', orgName: '...' }, ...] 或 Object.entries(byYear)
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
      // 同一學年度重複資料直接略過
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

// 顯示於分數正下方的紅綠消長小字（上升綠字、下降紅字）
const renderInlineSubDiff = (diffVal) => {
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

// 直接針對已知數值陣列計算上下各留 1/10 空間的動態 [min, max]
const calcDynamicDomainFromValues = (values, { minLimit = 0, maxLimit = Infinity, decimals = 2, flatFallback = 0.1 } = {}) => {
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

const renderShapeDot = (props, shape, opacity = 1) => {
  const { cx, cy, stroke, key } = props;
  if (cx === undefined || cy === undefined || isNaN(cx) || isNaN(cy)) return null;
  const dotStyle = { stroke, strokeWidth: 2, fill: '#ffffff', opacity };

  if (shape === 'diamond') return <polygon key={key} points={`${cx},${cy - 6} ${cx + 6},${cy} ${cx},${cy + 6} ${cx - 6},${cy}`} {...dotStyle} />;
  if (shape === 'circle') return <circle key={key} cx={cx} cy={cy} r={5} {...dotStyle} />;
  if (shape === 'square') return <rect key={key} x={cx - 5} y={cy - 5} width={10} height={10} {...dotStyle} />;
  if (shape === 'triangle') return <polygon key={key} points={`${cx},${cy - 6} ${cx + 6},${cy + 6} ${cx - 6},${cy + 6}`} {...dotStyle} />;
  return <circle key={key} cx={cx} cy={cy} r={5} {...dotStyle} />;
};

const exportToExcel = (data, filename) => {
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Data");
  XLSX.writeFile(wb, `${filename}.xlsx`);
};

/**
 * 強化版圖片匯出函式：
 * 1. 自動過濾掉含有 .no-export 類別的互動按鈕（例如「返回」鍵）
 * 2. 暫時解除內部所有捲軸容器的 overflow 與 max-height 限制，確保完整表格不被裁切、不出現滾輪
 */
const exportToPNG = async (elementRef, filename) => {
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

export default function MapD() {
  // 左側檢視模式切換：'map' (行政區地圖) | 'org' (承辦法人搜尋幼兒園)
  const [leftMode, setLeftMode] = useState('map');

  // 地圖模式狀態
  const [selectedDistrict, setSelectedDistrict] = useState(districtsMapping[0]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTargetSchool, setSelectedTargetSchool] = useState('ALL');

  // 法人搜尋模式狀態
  const [orgSearchText, setOrgSearchText] = useState('');
  const [selectedOrgName, setSelectedOrgName] = useState('ALL');
  const [orgSelectedSchool, setOrgSelectedSchool] = useState('');

  // 右側主面板共用狀態：'questions' | 'overview' | 'all20'
  const [activeTab, setActiveTab] = useState('questions');
  const [selectedQuestionId, setSelectedQuestionId] = useState('Q1');

  // 下半部：自訂比較狀態（支援「臺北市/各行政區」與「個別幼兒園」同時加入比較）
  const [customSelectedYears, setCustomSelectedYears] = useState(['112學年度', '113學年度', '114學年度']);
  const [customSelectedTargets, setCustomSelectedTargets] = useState(['臺北市']);
  const [regionPickerValue, setRegionPickerValue] = useState('');
  const [customSchoolDistFilter, setCustomSchoolDistFilter] = useState('ALL');
  const [customSchoolSearch, setCustomSchoolSearch] = useState('');
  const [schoolPickerValue, setSchoolPickerValue] = useState('');

  const [customCategory, setCustomCategory] = useState('questions');
  const [customSubItem, setCustomSubItem] = useState('Q1');
  const [hoveredSeriesKey, setHoveredSeriesKey] = useState(null);

  const [activeMetrics, setActiveMetrics] = useState([
    { id: 'questions___Q1', name: 'Q1.重要訊息提供', axisId: 'score', color: '#3b82f6', chartType: 'line' },
    { id: 'questions___Q20', name: 'Q20.整體教保服務滿意', axisId: 'score', color: '#10b981', chartType: 'line' }
  ]);

  const overviewChartRef = useRef(null);
  const scoreChartRef = useRef(null);
  const questionChartRef = useRef(null);
  const all20TableRef = useRef(null);
  const customChartRef = useRef(null);

  // 當切換行政區時，自動將地圖模式的檢視範圍重設回「整個行政區 (ALL)」
  useEffect(() => {
    setSelectedTargetSchool('ALL');
  }, [selectedDistrict]);

  // 偵測 114 資料檔為 20 題格式或 17 題格式
  const is114TwentyFormat = useMemo(() => {
    if (!Array.isArray(data114) || data114.length === 0) return true;
    return data114.some(d => d.Q18 !== undefined || d.Q19 !== undefined || d.Q20 !== undefined);
  }, []);

  // 偵測哪些學年度在系統中確實有匯入資料
  const globalAvailableYears = useMemo(() => {
    const yrs = [];
    if (Array.isArray(data112) && data112.length > 0) yrs.push(112);
    if (Array.isArray(data113) && data113.length > 0) yrs.push(113);
    if (Array.isArray(data114) && data114.length > 0) yrs.push(114);
    return yrs;
  }, []);

  // 合併 112 ~ 114 原始資料
  const allRecords = useMemo(() => {
    const combined = [
      ...(Array.isArray(data112) ? data112.map(d => ({ ...d, 年份: d.年份 || '112學年度' })) : []),
      ...(Array.isArray(data113) ? data113.map(d => ({ ...d, 年份: d.年份 || '113學年度' })) : []),
      ...(Array.isArray(data114) ? data114.map(d => ({ ...d, 年份: d.年份 || '114學年度' })) : [])
    ];

    return combined.map(item => {
      const yr = cleanYear(item.年份);
      const dist = item.鄉鎮 || item.行政區 || '';
      const schoolName = String(item.幼兒園名稱 || item.機構名稱 || '').trim();
      const rawRate = safeNum(item.問卷回收率);
      const responseRatePct = rawRate !== null
        ? (rawRate <= 1.5 ? Number((rawRate * 100).toFixed(2)) : Number(rawRate.toFixed(2)))
        : null;

      return {
        ...item,
        cleanYear: yr,
        yearLabel: `${yr}學年度`,
        district: dist,
        schoolName,
        approved: safeNum(item.核定人數) ?? 0,
        enrolled: safeNum(item.招生人數 ?? item.入園人數) ?? 0,
        responseRate: responseRatePct,
        avgScore: safeNum(item.機構平均得分),
        pctScore: safeNum(item.機構百分制得分)
      };
    });
  }, []);

  // 智慧計算各幼兒園停辦學年度
  const schoolClosureYearMap = useMemo(() => {
    const yearsBySchool = {};
    allRecords.forEach(r => {
      if (!r.schoolName) return;
      const key = norm(r.schoolName);
      const yNum = Number(r.cleanYear);
      if (!isNaN(yNum)) {
        if (!yearsBySchool[key]) yearsBySchool[key] = new Set();
        yearsBySchool[key].add(yNum);
      }
    });

    const maxGlobalYear = globalAvailableYears.length > 0 ? Math.max(...globalAvailableYears) : 112;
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

  const getClosureText = (schoolName, yrStr) => {
    if (!schoolName || schoolName === 'ALL' || schoolName === '__NONE__') return null;
    const closedYear = schoolClosureYearMap[norm(schoolName)];
    const yNum = Number(yrStr);
    if (closedYear && !isNaN(yNum) && yNum >= closedYear) {
      return `已於${closedYear}學年度停辦`;
    }
    return null;
  };

  // 標準化「非營利_法人.json」資料並建立索引
  const normalizedOrgRecords = useMemo(() => {
    if (!Array.isArray(orgData)) return [];
    return orgData
      .map(d => ({
        schoolName: String(d.幼兒園 || d.幼兒園名稱 || '').trim(),
        orgName: String(d.法人 || d.承辦法人 || '').trim(),
        cleanYear: cleanYear(d.年份)
      }))
      .filter(d => d.schoolName && d.orgName);
  }, []);

  const schoolOrgHistoryMap = useMemo(() => {
    const map = {};
    normalizedOrgRecords.forEach(item => {
      const key = norm(item.schoolName);
      if (!map[key]) {
        map[key] = { displayName: item.schoolName, byYear: {}, rawList: [] };
      }
      map[key].byYear[item.cleanYear] = item.orgName;
      map[key].rawList.push({ year: item.cleanYear, orgName: item.orgName });
    });
    return map;
  }, [normalizedOrgRecords]);

  const schoolDistrictLookup = useMemo(() => {
    const map = {};
    allRecords.forEach(r => {
      if (r.schoolName && r.district) {
        map[norm(r.schoolName)] = r.district;
      }
    });
    return map;
  }, [allRecords]);

  // 全市所有不重複幼兒園清單（供底部自訂比較選單使用）
  const allUniqueSchools = useMemo(() => {
    const map = new Map();
    allRecords.forEach(r => {
      if (r.schoolName) {
        const key = norm(r.schoolName);
        if (!map.has(key)) {
          map.set(key, { name: r.schoolName, district: r.district || '' });
        }
      }
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'));
  }, [allRecords]);

  const customFilteredSchools = useMemo(() => {
    const kw = norm(customSchoolSearch);
    return allUniqueSchools.filter(s => {
      const matchDist = customSchoolDistFilter === 'ALL' || norm(s.district) === norm(customSchoolDistFilter);
      const matchKw = !kw || norm(s.name).includes(kw);
      return matchDist && matchKw;
    });
  }, [allUniqueSchools, customSchoolDistFilter, customSchoolSearch]);

  const filteredOrgList = useMemo(() => {
    const set = new Set(normalizedOrgRecords.map(d => d.orgName));
    const list = Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-Hant'));
    if (!orgSearchText.trim()) return list;
    const kw = norm(orgSearchText);
    return list.filter(org => norm(org).includes(kw));
  }, [normalizedOrgRecords, orgSearchText]);

  // 根據目前「法人關鍵字」與「選定法人下拉選單」篩選出的幼兒園清單
  const filteredSchoolsByOrg = useMemo(() => {
    const kw = norm(orgSearchText);
    const schoolMap = new Map();

    normalizedOrgRecords.forEach(rec => {
      const matchDropdown = selectedOrgName === 'ALL' || norm(rec.orgName) === norm(selectedOrgName);
      const matchKeyword = !kw || norm(rec.orgName).includes(kw) || norm(rec.schoolName).includes(kw);

      if (matchDropdown && matchKeyword) {
        const key = norm(rec.schoolName);
        if (!schoolMap.has(key)) {
          const matchedRecord = allRecords.find(r => norm(r.schoolName) === key);
          schoolMap.set(key, {
            schoolName: matchedRecord ? matchedRecord.schoolName : rec.schoolName,
            district: schoolDistrictLookup[key] || '',
            orgYears: []
          });
        }
        schoolMap.get(key).orgYears.push({ year: rec.cleanYear, orgName: rec.orgName });
      }
    });

    return Array.from(schoolMap.values())
      .map(item => {
        item.groupedOrgs = groupConsecutiveOrgYears(item.orgYears);
        return item;
      })
      .sort((a, b) => a.schoolName.localeCompare(b.schoolName, 'zh-Hant'));
  }, [normalizedOrgRecords, selectedOrgName, orgSearchText, allRecords, schoolDistrictLookup]);

  useEffect(() => {
    if (leftMode === 'org') {
      if (filteredSchoolsByOrg.length > 0) {
        const exists = filteredSchoolsByOrg.some(s => norm(s.schoolName) === norm(orgSelectedSchool));
        if (!exists) {
          setOrgSelectedSchool(filteredSchoolsByOrg[0].schoolName);
        }
      } else {
        setOrgSelectedSchool('');
      }
    }
  }, [leftMode, filteredSchoolsByOrg, orgSelectedSchool]);

  const getRecordQuestionScore = (record, qMeta) => {
    if (!record) return null;
    if (record.cleanYear === '114') {
      if (HIDE_IN_114_IDS.includes(qMeta.id)) return null;
      if (is114TwentyFormat) return safeNum(record[qMeta.id]);
      return qMeta.gov114Key ? safeNum(record[qMeta.gov114Key]) : null;
    }
    return safeNum(record[qMeta.id]);
  };

  const districtSchoolOptions = useMemo(() => {
    const isTaipei = selectedDistrict.id === '台北市';
    const namesSet = new Set();
    allRecords.forEach(r => {
      if (r.schoolName && (isTaipei || norm(r.district) === norm(selectedDistrict.name))) {
        namesSet.add(r.schoolName);
      }
    });
    return Array.from(namesSet).sort((a, b) => a.localeCompare(b, 'zh-Hant'));
  }, [allRecords, selectedDistrict]);

  // 通用聚合函式：支援傳入「臺北市」、「各行政區名稱」或「單一幼兒園名稱」
  const calcTargetYearSummary = useMemo(() => {
    const districtNormSet = new Set(districtsMapping.map(d => norm(d.name)));

    return (targetName, yr) => {
      const nTarget = norm(targetName);
      const isTaipei = nTarget === '台北市';
      const isDistrict = districtNormSet.has(nTarget);

      const rows = allRecords.filter(r => {
        if (r.cleanYear !== yr) return false;
        if (isTaipei) return true;
        if (isDistrict) return norm(r.district) === nTarget;
        return norm(r.schoolName) === nTarget;
      });

      const count = rows.length;
      const approved = rows.reduce((acc, r) => acc + r.approved, 0);
      const enrolled = rows.reduce((acc, r) => acc + r.enrolled, 0);
      const enrollRate = count > 0 && approved > 0 ? Number(((enrolled / approved) * 100).toFixed(2)) : null;

      const validResp = rows.filter(r => r.responseRate !== null);
      const respRate = validResp.length > 0
        ? Number((validResp.reduce((acc, r) => acc + r.responseRate, 0) / validResp.length).toFixed(2))
        : null;

      const validAvg = rows.filter(r => r.avgScore !== null);
      const avgScore = validAvg.length > 0
        ? Number((validAvg.reduce((acc, r) => acc + r.avgScore, 0) / validAvg.length).toFixed(2))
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
        avgScore,
        pctScore,
        qScores
      };
    };
  }, [allRecords, is114TwentyFormat]);

  const filteredDistricts = useMemo(() => {
    if (!searchQuery.trim()) return districtsMapping;
    return districtsMapping.filter(d => d.name.includes(searchQuery.trim()) || d.id.includes(searchQuery.trim()));
  }, [searchQuery]);

  const handleSelectDistrict = (id) => {
    const found = districtsMapping.find(item => item.id === id);
    if (found) setSelectedDistrict(found);
  };

  const activeSingleSchoolName = useMemo(() => {
    if (leftMode === 'org') {
      return orgSelectedSchool || '__NONE__';
    }
    return selectedTargetSchool !== 'ALL' ? selectedTargetSchool : null;
  }, [leftMode, orgSelectedSchool, selectedTargetSchool]);

  const activeSchoolOrgByYear = useMemo(() => {
    if (!activeSingleSchoolName || activeSingleSchoolName === '__NONE__') return {};
    return schoolOrgHistoryMap[norm(activeSingleSchoolName)]?.byYear || {};
  }, [activeSingleSchoolName, schoolOrgHistoryMap]);

  // 將單一幼兒園的承辦法人紀錄做連續學年度合併（例如 112~115學年度：社團法人...）
  const activeSchoolGroupedOrgs = useMemo(() => {
    if (!activeSingleSchoolName || activeSingleSchoolName === '__NONE__') return [];
    const rawList = schoolOrgHistoryMap[norm(activeSingleSchoolName)]?.rawList || [];
    return groupConsecutiveOrgYears(rawList);
  }, [activeSingleSchoolName, schoolOrgHistoryMap]);

  const activeSchoolClosedYear = useMemo(() => {
    if (!activeSingleSchoolName || activeSingleSchoolName === '__NONE__') return null;
    return schoolClosureYearMap[norm(activeSingleSchoolName)] || null;
  }, [activeSingleSchoolName, schoolClosureYearMap]);

  const rightPanelHeaderTitle = useMemo(() => {
    if (leftMode === 'org') {
      return orgSelectedSchool || '請從左側選擇幼兒園';
    }
    return selectedDistrict.name;
  }, [leftMode, orgSelectedSchool, selectedDistrict]);

  const currentTargetDisplayName = useMemo(() => {
    if (leftMode === 'org') {
      return orgSelectedSchool || '未選擇幼兒園';
    }
    return selectedTargetSchool === 'ALL'
      ? `${selectedDistrict.name} (全區平均)`
      : selectedTargetSchool;
  }, [leftMode, orgSelectedSchool, selectedTargetSchool, selectedDistrict]);

  // ==================== 分頁 B：招生與總分概況資料 ====================
  const mainOverviewStats = useMemo(() => {
    if (activeSingleSchoolName) {
      if (activeSingleSchoolName === '__NONE__') return [];
      return RAW_YEARS.map(yr => {
        const rec = allRecords.find(
          r => r.cleanYear === yr && norm(r.schoolName) === norm(activeSingleSchoolName)
        );
        const enrollRate = rec && rec.approved > 0
          ? Number(((rec.enrolled / rec.approved) * 100).toFixed(2))
          : null;
        const orgName = activeSchoolOrgByYear[yr] || '-';
        const closureNote = !rec ? getClosureText(activeSingleSchoolName, yr) : null;

        return {
          year: `${yr}學年度`,
          承辦法人: orgName,
          機構數: rec ? 1 : 0,
          核定人數: rec ? rec.approved : null,
          招生人數: rec ? rec.enrolled : null,
          招生率: enrollRate,
          平均回收率: rec ? rec.responseRate : null,
          平均滿意度: rec ? rec.avgScore : null,
          平均百分制得分: rec ? rec.pctScore : null,
          closureNote
        };
      });
    }

    return RAW_YEARS.map(yr => {
      const stat = calcTargetYearSummary(selectedDistrict.name, yr);
      return {
        year: `${yr}學年度`,
        機構數: stat.count,
        核定人數: stat.approved,
        招生人數: stat.enrolled,
        招生率: stat.enrollRate,
        平均回收率: stat.respRate,
        平均滿意度: stat.avgScore,
        平均百分制得分: stat.pctScore,
        closureNote: null
      };
    });
  }, [activeSingleSchoolName, allRecords, activeSchoolOrgByYear, selectedDistrict, calcTargetYearSummary, schoolClosureYearMap]);

  const overviewPeopleDomain = useMemo(() => {
    const vals = mainOverviewStats.flatMap(d => [d.核定人數, d.招生人數]);
    return calcDynamicDomainFromValues(vals, { minLimit: 0, decimals: 0, flatFallback: 10 });
  }, [mainOverviewStats]);

  const overviewScoreDomain = useMemo(() => {
    const vals = mainOverviewStats.map(d => d.平均滿意度);
    return calcDynamicDomainFromValues(vals, { minLimit: 0, maxLimit: 5, decimals: 2, flatFallback: 0.05 });
  }, [mainOverviewStats]);

  // ==================== 分頁 A：單題滿意度變化資料 ====================
  const currentQuestionMeta = useMemo(
    () => NONPROFIT_QUESTIONS.find(q => q.id === selectedQuestionId) || NONPROFIT_QUESTIONS[0],
    [selectedQuestionId]
  );

  const singleQuestionTrendData = useMemo(() => {
    const targetYears = HIDE_IN_114_IDS.includes(selectedQuestionId)
      ? ['112', '113']
      : ['112', '113', '114'];

    return targetYears.map(yr => {
      if (!activeSingleSchoolName) {
        const stat = calcTargetYearSummary(selectedDistrict.name, yr);
        return {
          year: `${yr}學年度`,
          機構數: stat.count,
          滿意度得分: stat.qScores[selectedQuestionId],
          closureNote: null
        };
      } else {
        const schoolRec = activeSingleSchoolName === '__NONE__'
          ? null
          : allRecords.find(r => r.cleanYear === yr && norm(r.schoolName) === norm(activeSingleSchoolName));
        const score = getRecordQuestionScore(schoolRec, currentQuestionMeta);
        const orgName = activeSchoolOrgByYear[yr] || '-';
        const closureNote = !schoolRec ? getClosureText(activeSingleSchoolName, yr) : null;

        return {
          year: `${yr}學年度`,
          承辦法人: orgName,
          核定人數: schoolRec ? schoolRec.approved : null,
          招生人數: schoolRec ? schoolRec.enrolled : null,
          問卷回收率: schoolRec && schoolRec.responseRate !== null ? `${schoolRec.responseRate}%` : '-',
          滿意度得分: score,
          closureNote
        };
      }
    });
  }, [
    selectedDistrict,
    selectedQuestionId,
    activeSingleSchoolName,
    calcTargetYearSummary,
    allRecords,
    currentQuestionMeta,
    activeSchoolOrgByYear,
    schoolClosureYearMap
  ]);

  const singleQuestionDomain = useMemo(() => {
    const vals = singleQuestionTrendData.map(d => d.滿意度得分);
    return calcDynamicDomainFromValues(vals, { minLimit: 0, maxLimit: 5, decimals: 2, flatFallback: 0.05 });
  }, [singleQuestionTrendData]);

  // ==================== 分頁 C：20題全覽與歷年消長（純表格、數字下方標註紅綠漲跌） ====================
  const all20ComparisonData = useMemo(() => {
    const targetKey = activeSingleSchoolName
      ? (activeSingleSchoolName === '__NONE__' ? null : activeSingleSchoolName)
      : selectedDistrict.name;

    const s112 = targetKey ? calcTargetYearSummary(targetKey, '112') : null;
    const s113 = targetKey ? calcTargetYearSummary(targetKey, '113') : null;
    const s114 = targetKey ? calcTargetYearSummary(targetKey, '114') : null;

    return NONPROFIT_QUESTIONS.map(qMeta => {
      const v112 = s112 ? s112.qScores[qMeta.id] : null;
      const v113 = s113 ? s113.qScores[qMeta.id] : null;
      const v114 = HIDE_IN_114_IDS.includes(qMeta.id) ? null : (s114 ? s114.qScores[qMeta.id] : null);

      const diff112_113 = (v112 !== null && v113 !== null) ? Number((v113 - v112).toFixed(2)) : null;
      const diff113_114 = (v113 !== null && v114 !== null) ? Number((v114 - v113).toFixed(2)) : null;

      return {
        id: qMeta.id,
        short: qMeta.short,
        hideIn114: HIDE_IN_114_IDS.includes(qMeta.id),
        '112學年度': v112,
        '113學年度': v113,
        '114學年度': v114,
        diff112_113,
        diff113_114
      };
    });
  }, [activeSingleSchoolName, selectedDistrict, calcTargetYearSummary]);

  // ==================== 下半部：自訂比較區塊邏輯 ====================
  const toggleCustomYear = (yr) => {
    setCustomSelectedYears(prev => {
      if (prev.includes(yr)) {
        return prev.length > 1 ? prev.filter(y => y !== yr) : prev;
      }
      return [...prev, yr].sort();
    });
  };

  const handleCategoryChange = (e) => {
    const cat = e.target.value;
    setCustomCategory(cat);
    if (cat === 'questions') setCustomSubItem('Q1');
    else setCustomSubItem(CUSTOM_OVERVIEW_SUB_OPTIONS[0].id);
  };

  const handleAddCustomMetric = () => {
    let metricId = '';
    let metricName = '';
    let axisId = 'score';

    if (customCategory === 'questions') {
      const qObj = NONPROFIT_QUESTIONS.find(q => q.id === customSubItem);
      if (!qObj) return;
      metricId = `questions___${qObj.id}`;
      metricName = qObj.short;
      axisId = 'score';
    } else {
      const oObj = CUSTOM_OVERVIEW_SUB_OPTIONS.find(o => o.id === customSubItem);
      if (!oObj) return;
      metricId = `overview___${oObj.id}`;
      metricName = oObj.name;
      axisId = oObj.axisId;
    }

    if (activeMetrics.some(m => m.id === metricId)) return;

    setActiveMetrics(prev => [
      ...prev,
      {
        id: metricId,
        name: metricName,
        axisId,
        color: EXTENDED_COLORS[prev.length % EXTENDED_COLORS.length],
        chartType: 'line'
      }
    ]);
  };

  const updateMetricChartType = (id, chartType) => {
    setActiveMetrics(prev => prev.map(m => m.id === id ? { ...m, chartType } : m));
  };

  // 產生自訂比較圖表資料
  const customChartData = useMemo(() => {
    return customSelectedYears.map(yearLabel => {
      const yr = cleanYear(yearLabel);
      const entry = { name: yearLabel, year: yearLabel, _closures: {} };

      customSelectedTargets.forEach(targetName => {
        const stat = calcTargetYearSummary(targetName, yr);
        if (stat.isSchool && stat.count === 0) {
          const cText = getClosureText(targetName, yr);
          if (cText) entry._closures[targetName] = cText;
        }

        activeMetrics.forEach(metric => {
          const dataKey = `${metric.id}___${targetName}`;
          const [cat, subId] = metric.id.split('___');

          if (cat === 'questions') {
            entry[dataKey] = stat.qScores[subId];
          } else {
            entry[dataKey] = stat.count > 0 ? (stat[subId] ?? null) : null;
          }
        });
      });

      return entry;
    });
  }, [customSelectedYears, customSelectedTargets, activeMetrics, calcTargetYearSummary, schoolClosureYearMap]);

  // 整理自訂圖表中若有選到已停辦幼兒園，於曲線圖內顯示停辦標記之資訊
  const customChartClosureMarkers = useMemo(() => {
    const byYear = {};
    customSelectedTargets.forEach(t => {
      const cYr = schoolClosureYearMap[norm(t)];
      if (cYr) {
        const yLabel = `${cYr}學年度`;
        if (customSelectedYears.includes(yLabel)) {
          if (!byYear[yLabel]) byYear[yLabel] = [];
          byYear[yLabel].push(`${t}：已於${cYr}學年度停辦`);
        }
      }
    });
    return Object.entries(byYear).map(([yearLabel, texts]) => ({
      yearLabel,
      label: texts.join(' ｜ ')
    }));
  }, [customSelectedTargets, schoolClosureYearMap, customSelectedYears]);

  // 展開所有對比數列
  const seriesList = useMemo(() => {
    const list = [];
    let idx = 0;
    activeMetrics.forEach(m => {
      customSelectedTargets.forEach(target => {
        const dataKey = `${m.id}___${target}`;
        const displayName = `${target} - ${m.name}`;
        const color = EXTENDED_COLORS[idx % EXTENDED_COLORS.length];
        const style = LINE_STYLES[idx % LINE_STYLES.length];
        list.push({
          dataKey,
          targetName: target,
          displayName,
          metric: m,
          color,
          shape: style.shape,
          dash: style.dash
        });
        idx++;
      });
    });
    return list;
  }, [activeMetrics, customSelectedTargets]);

  const sortedActiveAxisIds = useMemo(() => {
    const ids = [...new Set(activeMetrics.map(m => m.axisId))];
    const order = { score: 1, pctScore: 2, people: 3, percent: 4 };
    return ids.sort((a, b) => order[a] - order[b]);
  }, [activeMetrics]);

  const customAxisDomains = useMemo(() => {
    const domains = {};
    sortedActiveAxisIds.forEach(axisId => {
      const relevantKeys = seriesList
        .filter(s => s.metric.axisId === axisId)
        .map(s => s.dataKey);

      const vals = [];
      customChartData.forEach(row => {
        relevantKeys.forEach(k => {
          if (typeof row[k] === 'number' && Number.isFinite(row[k])) {
            vals.push(row[k]);
          }
        });
      });

      if (axisId === 'score') {
        domains[axisId] = calcDynamicDomainFromValues(vals, { minLimit: 0, maxLimit: 5, decimals: 2, flatFallback: 0.05 });
      } else if (axisId === 'pctScore') {
        domains[axisId] = calcDynamicDomainFromValues(vals, { minLimit: 0, maxLimit: 100, decimals: 1, flatFallback: 1 });
      } else if (axisId === 'percent') {
        domains[axisId] = calcDynamicDomainFromValues(vals, { minLimit: 0, maxLimit: 100, decimals: 1, flatFallback: 2 });
      } else {
        domains[axisId] = calcDynamicDomainFromValues(vals, { minLimit: 0, maxLimit: Infinity, decimals: 0, flatFallback: 10 });
      }
    });
    return domains;
  }, [sortedActiveAxisIds, seriesList, customChartData]);

  const axisSettings = {
    score: { name: '滿意度 (0-5分)', color: '#10b981' },
    pctScore: { name: '百分制 (分)', color: '#6366f1' },
    people: { name: '人數 (人)', color: '#3b82f6' },
    percent: { name: '百分比 (%)', color: '#f59e0b' }
  };

  const handleExportCustomExcel = () => {
    const rows = customChartData.map(row => {
      const obj = { '學年度': row.name };
      seriesList.forEach(s => {
        const val = row[s.dataKey];
        const closureNote = row._closures?.[s.targetName];
        obj[s.displayName] = val !== null && val !== undefined ? val : (closureNote || '-');
      });
      return obj;
    });
    exportToExcel(rows, '自訂圖表比較分析');
  };

  const renderCustomChartLegend = ({ payload }) => {
    if (!payload) return null;
    return (
      <div className="flex flex-wrap justify-center gap-4 text-[13px] font-bold pt-3 cursor-pointer">
        {payload.map((entry, index) => {
          const seriesConfig = seriesList.find(s => s.dataKey === entry.dataKey);
          if (!seriesConfig) return null;
          const isHovered = hoveredSeriesKey === entry.dataKey;
          const isLine = seriesConfig.metric.chartType === 'line';
          const shape = seriesConfig.shape;

          return (
            <div
              key={`legend-${index}`}
              className="flex items-center"
              onMouseEnter={() => setHoveredSeriesKey(entry.dataKey)}
              onMouseLeave={() => setHoveredSeriesKey(null)}
              style={{ opacity: hoveredSeriesKey && !isHovered ? 0.25 : 1 }}
            >
              {!isLine ? (
                <div style={{ width: 14, height: 14, backgroundColor: seriesConfig.color, borderRadius: 3, marginRight: 6 }} />
              ) : (
                <svg width="14" height="14" viewBox="0 0 14 14" className="mr-1.5" style={{ overflow: 'visible' }}>
                  {shape === 'diamond' && <polygon points="7,1 13,7 7,13 1,7" fill="#ffffff" stroke={seriesConfig.color} strokeWidth={2} />}
                  {shape === 'circle' && <circle cx="7" cy="7" r="5.5" fill="#ffffff" stroke={seriesConfig.color} strokeWidth={2} />}
                  {shape === 'square' && <rect x="1.5" y="1.5" width="11" height="11" fill="#ffffff" stroke={seriesConfig.color} strokeWidth={2} />}
                  {shape === 'triangle' && <polygon points="7,1.5 13.5,12 0.5,12" fill="#ffffff" stroke={seriesConfig.color} strokeWidth={2} />}
                </svg>
              )}
              <span className="text-slate-700">{seriesConfig.displayName}</span>
            </div>
          );
        })}
      </div>
    );
  };

  const CustomCompareTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      const items = hoveredSeriesKey ? payload.filter(p => p.dataKey === hoveredSeriesKey) : payload;
      const rowData = customChartData.find(d => d.name === label);
      const closuresInYear = rowData?._closures ? Object.entries(rowData._closures) : [];

      return (
        <div className="bg-white p-3 border border-slate-200 rounded-xl shadow-lg text-xs md:text-sm z-50">
          <p className="font-bold text-slate-800 mb-1.5">{label}</p>
          {items.map((entry, idx) => {
            let unit = ' 分';
            if (entry.name.includes('人數')) unit = ' 人';
            else if (entry.name.includes('%') || entry.name.includes('率')) unit = ' %';
            return (
              <div key={idx} className="font-bold py-0.5" style={{ color: entry.color }}>
                {entry.name}：{entry.value ?? '無資料'}{entry.value != null ? unit : ''}
              </div>
            );
          })}
          {closuresInYear.map(([tName, cText]) => (
            <div key={tName} className="font-bold text-rose-600 pt-1 mt-1 border-t border-rose-100">
              ⚠️ {tName}：{cText}
            </div>
          ))}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-8 flex flex-col items-center font-sans">
      {/* 標題 */}
      <header className="text-center mb-8 w-full max-w-7xl">
        <h1 className="text-3xl md:text-4xl font-extrabold text-slate-800 mb-2">
          臺北市非營利教保機構 家長滿意度 與招生整合儀表板
        </h1>
        <p className="text-slate-500 text-sm md:text-base">
          資料學年度：112學年度 ～ 114學年度 ｜ 支援行政區地圖與承辦法人雙模式查詢個別幼兒園
        </p>
      </header>

      {/* 上半部：左面板（地圖 / 法人搜尋切換） + 右側數據面板 */}
      <div className="w-full max-w-7xl grid grid-cols-1 lg:grid-cols-12 gap-6 mb-10">
        {/* 左側區域 */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          {/* 模式切換按鈕列 */}
          <div className="bg-white p-2 rounded-2xl shadow-sm border border-slate-200 flex gap-2">
            <button
              onClick={() => setLeftMode('map')}
              className={`flex-1 py-2.5 px-3 rounded-xl text-xs md:text-sm font-extrabold transition-all flex items-center justify-center gap-1.5 ${
                leftMode === 'map'
                  ? 'bg-emerald-600 text-white shadow'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              🗺️ 行政區地圖選取
            </button>
            <button
              onClick={() => setLeftMode('org')}
              className={`flex-1 py-2.5 px-3 rounded-xl text-xs md:text-sm font-extrabold transition-all flex items-center justify-center gap-1.5 ${
                leftMode === 'org'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              🏢 依承辦法人搜尋幼兒園
            </button>
          </div>

          {leftMode === 'map' ? (
            /* ===== 模式 1：行政區按鈕 + 互動地圖 ===== */
            <>
              <div className="bg-white p-5 rounded-3xl shadow-md border border-slate-100 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-extrabold text-slate-600 uppercase tracking-wider">選擇行政區</label>
                  <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                    對應：{selectedDistrict.name}
                  </span>
                </div>

                <button
                  onClick={() => handleSelectDistrict('台北市')}
                  className={`w-full py-3 flex items-center justify-center gap-2 rounded-xl text-sm font-bold transition-all border text-center shadow-sm ${
                    selectedDistrict?.id === '台北市'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50 hover:text-emerald-600'
                  }`}
                >
                  臺北市 (全區平均)
                </button>

                <div className="flex flex-col gap-2 mt-2">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="搜尋區名..."
                    className="w-full pl-3 pr-4 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-slate-50"
                  />
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-1 max-h-52 overflow-y-auto">
                    {filteredDistricts.filter(d => d.id !== '台北市').map(item => (
                      <button
                        key={item.id}
                        onClick={() => handleSelectDistrict(item.id)}
                        className={`py-2 px-2.5 rounded-xl text-xs font-bold transition-all duration-200 border text-center ${
                          selectedDistrict?.id === item.id
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50 hover:text-emerald-600'
                        }`}
                      >
                        {item.name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className={`bg-white p-4 rounded-3xl shadow-md border border-slate-100 flex-grow flex items-center justify-center min-h-[360px] taipei-map-container ${selectedDistrict?.id === '台北市' ? 'highlight-all' : ''}`}>
                {selectedDistrict?.id === '台北市' && (
                  <style>{`
                    .taipei-map-container.highlight-all svg path {
                      fill: #6ee7b7 !important;
                      stroke: #ffffff !important;
                      transition: all 0.3s ease;
                    }
                    .taipei-map-container.highlight-all svg path:hover {
                      fill: #10b981 !important;
                    }
                  `}</style>
                )}
                <TaipeiMap
                  selectedId={selectedDistrict?.id}
                  selectedName={selectedDistrict?.name}
                  activeId={selectedDistrict?.id}
                  selectedDistrict={selectedDistrict}
                  onSelect={handleSelectDistrict}
                />
              </div>
            </>
          ) : (
            /* ===== 模式 2：依承辦法人打字或清單搜尋幼兒園 ===== */
            <div className="bg-white p-5 rounded-3xl shadow-md border border-slate-100 flex flex-col gap-4 flex-grow">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <label className="text-xs font-extrabold text-indigo-700 uppercase tracking-wider">
                  依承辦法人查詢幼兒園
                </label>
                <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-full border border-indigo-200">
                  符合幼兒園：{filteredSchoolsByOrg.length} 間
                </span>
              </div>

              {/* 步驟 1：打字搜尋法人或幼兒園關鍵字 */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-slate-600">
                  1. 關鍵字搜尋（可輸入法人名稱或幼兒園名稱）：
                </label>
                <div className="relative flex items-center">
                  <input
                    type="text"
                    value={orgSearchText}
                    onChange={(e) => {
                      setOrgSearchText(e.target.value);
                      setSelectedOrgName('ALL');
                    }}
                    placeholder="例如：公共托育、實踐大學..."
                    className="w-full pl-3.5 pr-16 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50 font-medium"
                  />
                  {(orgSearchText || selectedOrgName !== 'ALL') && (
                    <button
                      onClick={() => {
                        setOrgSearchText('');
                        setSelectedOrgName('ALL');
                      }}
                      className="absolute right-2 text-xs bg-slate-200 hover:bg-slate-300 text-slate-700 px-2 py-1 rounded-lg font-bold"
                    >
                      清除
                    </button>
                  )}
                </div>
              </div>

              {/* 步驟 2：直接從下拉清單選擇承辦法人 */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-slate-600">
                  2. 或從清單選擇承辦法人（共 {filteredOrgList.length} 個法人）：
                </label>
                <select
                  value={selectedOrgName}
                  onChange={(e) => setSelectedOrgName(e.target.value)}
                  className="w-full p-2.5 border border-slate-300 rounded-xl text-sm font-bold text-slate-800 bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="ALL">📋 全部承辦法人</option>
                  {filteredOrgList.map(org => (
                    <option key={org} value={org}>{org}</option>
                  ))}
                </select>
              </div>

              {/* 步驟 3：點選幼兒園呈現右側歷年資料 */}
              <div className="flex flex-col gap-2 flex-grow min-h-[320px]">
                <label className="text-xs font-bold text-slate-600">
                  3. 點選幼兒園檢視歷年滿意度與招生資料：
                </label>
                <div className="flex flex-col gap-2 overflow-y-auto max-h-[420px] pr-1">
                  {filteredSchoolsByOrg.length > 0 ? (
                    filteredSchoolsByOrg.map(item => {
                      const isSelected = norm(orgSelectedSchool) === norm(item.schoolName);
                      const closedYr = schoolClosureYearMap[norm(item.schoolName)];

                      return (
                        <button
                          key={item.schoolName}
                          onClick={() => setOrgSelectedSchool(item.schoolName)}
                          className={`text-left p-3.5 rounded-2xl border transition-all flex flex-col gap-1.5 ${
                            isSelected
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-md'
                              : 'bg-slate-50 hover:bg-indigo-50/70 text-slate-800 border-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="font-extrabold text-sm">{item.schoolName}</span>
                            <div className="flex items-center gap-1">
                              {closedYr && (
                                <span className={`text-[11px] px-2 py-0.5 rounded-full font-bold whitespace-nowrap ${
                                  isSelected ? 'bg-rose-500 text-white' : 'bg-rose-100 text-rose-700'
                                }`}>
                                  已於{closedYr}學年度停辦
                                </span>
                              )}
                              {item.district && (
                                <span className={`text-[11px] px-2 py-0.5 rounded-full font-bold whitespace-nowrap ${
                                  isSelected ? 'bg-indigo-500 text-white' : 'bg-white text-slate-600 border border-slate-200'
                                }`}>
                                  {item.district}
                                </span>
                              )}
                            </div>
                          </div>
                          {/* 連續年度同法人自動合併顯示 */}
                          <div className="flex flex-col gap-0.5">
                            {item.groupedOrgs.map((g, gIdx) => (
                              <span
                                key={gIdx}
                                className={`text-xs font-medium ${isSelected ? 'text-indigo-100' : 'text-slate-500'}`}
                              >
                                🏢 {g.yearRangeText}：{g.orgName}
                              </span>
                            ))}
                          </div>
                        </button>
                      );
                    })
                  ) : (
                    <div className="flex-grow flex items-center justify-center text-slate-400 text-sm border border-dashed border-slate-200 rounded-2xl p-6 text-center">
                      查無符合條件之承辦法人或幼兒園
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 右側：選定行政區或幼兒園之統整圖表 */}
        <div className="lg:col-span-7 bg-white p-6 md:p-8 rounded-3xl shadow-md border border-slate-100 flex flex-col gap-5">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between pb-4 border-b gap-4">
            <div>
              <span className={`text-xs font-bold uppercase tracking-wider ${leftMode === 'org' ? 'text-indigo-600' : 'text-emerald-600'}`}>
                {leftMode === 'org' ? 'SELECTED PRESCHOOL BY ORGANIZATION' : 'SELECTED DISTRICT'}
              </span>
              <h2 className="text-2xl md:text-3xl font-bold text-slate-800 mt-0.5">
                {rightPanelHeaderTitle}
              </h2>

              {/* 單一幼兒園承辦法人（連續學年度自動合併，若有斷開則分列）與停辦提示 */}
              {activeSingleSchoolName && activeSingleSchoolName !== '__NONE__' && (
                <div className="flex flex-col gap-1 mt-2">
                  {activeSchoolGroupedOrgs.map((g, idx) => (
                    <div key={idx} className="flex items-center">
                      <span className="text-xs bg-indigo-50 text-indigo-700 border border-indigo-200 px-2.5 py-0.5 rounded-full font-bold">
                        {g.yearRangeText}：{g.orgName}
                      </span>
                    </div>
                  ))}
                  {activeSchoolClosedYear && (
                    <div className="flex items-center mt-0.5">
                      <span className="text-xs bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-0.5 rounded-full font-bold">
                        ⚠️ 已於{activeSchoolClosedYear}學年度停辦
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 三大分頁切換列 */}
            <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-bold gap-1 flex-wrap self-start xl:self-center">
              <button
                onClick={() => setActiveTab('questions')}
                className={`px-3 py-2 rounded-lg transition-all ${activeTab === 'questions' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                逐題滿意度變化
              </button>
              <button
                onClick={() => setActiveTab('overview')}
                className={`px-3 py-2 rounded-lg transition-all ${activeTab === 'overview' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                {leftMode === 'org' ? '幼兒園招生與總分概況' : '區域招生與總分概況'}
              </button>
              <button
                onClick={() => setActiveTab('all20')}
                className={`px-3 py-2 rounded-lg transition-all ${activeTab === 'all20' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                20題全覽與歷年消長
              </button>
            </div>
          </div>

          {/* 地圖模式下共用之「全區平均 vs 個別幼兒園」選擇器 */}
          {leftMode === 'map' && (
            <div className="bg-emerald-50/50 p-3.5 rounded-2xl border border-emerald-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex-1">
                <label className="text-xs font-bold text-slate-600 block mb-1">
                  選擇檢視範圍（預設為整個行政區平均，拉開可檢視個別幼兒園）：
                </label>
                <select
                  value={selectedTargetSchool}
                  onChange={(e) => setSelectedTargetSchool(e.target.value)}
                  className="w-full p-2.5 border border-emerald-300 rounded-xl text-sm font-bold text-emerald-900 bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="ALL">
                    📍 整個 {selectedDistrict.name} (全區平均，共 {districtSchoolOptions.length} 間幼兒園)
                  </option>
                  {districtSchoolOptions.length > 0 && (
                    <optgroup label={`🏫 ${selectedDistrict.name} 個別幼兒園歷年追蹤`}>
                      {districtSchoolOptions.map(schoolName => {
                        const cYr = schoolClosureYearMap[norm(schoolName)];
                        return (
                          <option key={schoolName} value={schoolName}>
                            {schoolName}{cYr ? ` (已於${cYr}學年度停辦)` : ''}
                          </option>
                        );
                      })}
                    </optgroup>
                  )}
                </select>
              </div>
              {selectedTargetSchool !== 'ALL' && (
                <button
                  onClick={() => setSelectedTargetSchool('ALL')}
                  className="text-xs text-emerald-700 bg-white hover:bg-emerald-100 border border-emerald-300 px-3 py-2 rounded-xl font-bold whitespace-nowrap self-end sm:self-center shadow-sm"
                >
                  ↩ 返回整個{selectedDistrict.name}平均
                </button>
              )}
            </div>
          )}

          {/* ==================== 分頁 A：逐題滿意度變化 (Q1~Q20) ==================== */}
          {activeTab === 'questions' && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="flex-1">
                  <label className="text-xs font-bold text-slate-500 block mb-1">
                    選擇欲檢視之問卷題項：
                  </label>
                  <select
                    value={selectedQuestionId}
                    onChange={(e) => setSelectedQuestionId(e.target.value)}
                    className="w-full p-2.5 border border-slate-300 rounded-xl text-sm font-bold text-slate-800 bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {NONPROFIT_QUESTIONS.map(q => (
                      <option key={q.id} value={q.id}>
                        {q.short}{HIDE_IN_114_IDS.includes(q.id) ? '（僅 112～113 學年度）' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex gap-2 self-end">
                  <button
                    onClick={() => exportToExcel(
                      singleQuestionTrendData.map(r => !activeSingleSchoolName
                        ? { 學年度: r.year, 納入統計幼兒園數: r.機構數, 區域平均滿意度: r.滿意度得分 ?? '-' }
                        : {
                            學年度: r.year,
                            承辦法人: r.承辦法人,
                            核定人數: r.closureNote || (r.核定人數 ?? '-'),
                            招生人數: r.closureNote || (r.招生人數 ?? '-'),
                            問卷回收率: r.closureNote || r.問卷回收率,
                            本題得分: r.closureNote || (r.滿意度得分 ?? '-')
                          }
                      ),
                      `${currentTargetDisplayName}_${currentQuestionMeta.short}`
                    )}
                    className="text-xs bg-green-500 text-white px-3 py-2 rounded-lg shadow hover:bg-green-600 font-bold whitespace-nowrap"
                  >
                    輸出 Excel
                  </button>
                  <button
                    onClick={() => exportToPNG(questionChartRef, `${currentTargetDisplayName}_${currentQuestionMeta.short}`)}
                    className="text-xs bg-blue-500 text-white px-3 py-2 rounded-lg shadow hover:bg-blue-600 font-bold whitespace-nowrap"
                  >
                    輸出 PNG
                  </button>
                </div>
              </div>

              {/* 新舊版題目內容提示框 */}
              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 flex flex-col gap-2 text-xs md:text-sm">
                <div className="p-2.5 rounded-lg bg-indigo-50/70 border border-indigo-100">
                  <span className="font-bold text-indigo-700">【112～113學年度題目】：</span>
                  <span className="text-slate-700">{currentQuestionMeta.text112_113}</span>
                </div>
                {currentQuestionMeta.text114 ? (
                  <div className="p-2.5 rounded-lg bg-amber-50/70 border border-amber-100">
                    <span className="font-bold text-amber-800">【114學年度題目】：</span>
                    <span className="text-slate-700">{currentQuestionMeta.text114}</span>
                  </div>
                ) : (
                  <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-bold">
                    💡 此題於 114 學年度新版考評未列入計分，故僅呈現 112 ～ 113 學年度之分數變化。
                  </div>
                )}
              </div>

              {/* 單題歷年曲線圖 + 表格 */}
              <div className="bg-slate-50 p-4 md:p-5 rounded-2xl border border-slate-200">
                <div ref={questionChartRef} className="bg-white p-4 md:p-5 rounded-xl">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                    <h3 className="text-sm md:text-base font-bold text-slate-800">
                      {currentTargetDisplayName} — {currentQuestionMeta.short} 歷年變化
                    </h3>
                    {leftMode === 'map' && selectedTargetSchool !== 'ALL' && (
                      <button
                        onClick={() => setSelectedTargetSchool('ALL')}
                        className="no-export text-xs text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded-lg font-bold self-start sm:self-auto"
                      >
                        ↩ 返回整個{selectedDistrict.name}平均
                      </button>
                    )}
                  </div>

                  <div className="h-64">
                    {singleQuestionTrendData.some(d => d.滿意度得分 !== null) ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={singleQuestionTrendData} margin={{ top: 24, right: 30, bottom: 5, left: 5 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                          <XAxis dataKey="year" tickLine={false} tick={{ fill: '#334155', fontSize: 13, fontWeight: 'bold' }} />
                          <YAxis
                            domain={singleQuestionDomain}
                            tickLine={false}
                            tick={{ fill: '#64748b', fontSize: 12 }}
                            tickFormatter={(v) => typeof v === 'number' && !Number.isInteger(v) ? Number(v.toFixed(2)) : v}
                          />
                          <Tooltip
                            formatter={(val) => [
                              `${val ?? '無資料'} 分`,
                              !activeSingleSchoolName ? '區域平均滿意度' : '幼兒園該題得分'
                            ]}
                          />
                          <Legend />
                          {/* 若該幼兒園有停辦紀錄且該年份在 X 軸上，直接在曲線圖中顯示停辦標記 */}
                          {activeSchoolClosedYear && singleQuestionTrendData.some(d => d.year === `${activeSchoolClosedYear}學年度`) && (
                            <ReferenceLine
                              x={`${activeSchoolClosedYear}學年度`}
                              stroke="#e11d48"
                              strokeWidth={2}
                              strokeDasharray="4 4"
                              label={{
                                value: `⚠️ 已於${activeSchoolClosedYear}學年度停辦`,
                                position: 'insideTopRight',
                                fill: '#e11d48',
                                fontSize: 12,
                                fontWeight: 'bold'
                              }}
                            />
                          )}
                          <Line
                            isAnimationActive={false}
                            type="monotone"
                            dataKey="滿意度得分"
                            name={!activeSingleSchoolName ? '區域平均滿意度 (0-5分)' : '幼兒園該題得分 (0-5分)'}
                            stroke="#10b981"
                            strokeWidth={3}
                            connectNulls
                            dot={(props) => renderShapeDot({ ...props, stroke: '#10b981' }, 'circle', 1)}
                            activeDot={{ r: 6 }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400 font-medium">
                        {activeSchoolClosedYear
                          ? `此幼兒園已於 ${activeSchoolClosedYear} 學年度停辦，尚無此題資料`
                          : '目前所選範圍尚無此題之問卷資料'}
                      </div>
                    )}
                  </div>

                  {/* 數據表格 */}
                  <div className="mt-5 overflow-x-auto border border-slate-200 rounded-xl export-expand">
                    {!activeSingleSchoolName ? (
                      <table className="w-full text-sm text-center text-slate-600">
                        <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                          <tr>
                            <th className="px-4 py-3 text-left border-r border-slate-100">學年度</th>
                            <th className="px-4 py-3 border-r border-slate-100">納入統計幼兒園數</th>
                            <th className="px-4 py-3">區域平均滿意度 (滿分 5 分)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {singleQuestionTrendData.map(row => (
                            <tr key={row.year} className="border-b last:border-b-0 hover:bg-slate-50">
                              <td className="px-4 py-3 font-bold text-left border-r border-slate-100 text-slate-800">{row.year}</td>
                              <td className="px-4 py-3 border-r border-slate-100">{row.機構數} 間</td>
                              <td className="px-4 py-3 font-extrabold text-emerald-600">
                                {row.滿意度得分 !== null ? `${row.滿意度得分} 分` : '-'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <table className="w-full text-xs md:text-sm text-center text-slate-600">
                        <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                          <tr>
                            <th className="px-3 py-3 text-left border-r border-slate-100 whitespace-nowrap">學年度</th>
                            <th className="px-3 py-3 text-left border-r border-slate-100 whitespace-nowrap">承辦法人</th>
                            <th className="px-3 py-3 border-r border-slate-100 whitespace-nowrap">核定／招生</th>
                            <th className="px-3 py-3 border-r border-slate-100 whitespace-nowrap">問卷回收率</th>
                            <th className="px-3 py-3 whitespace-nowrap">本題得分 (5分)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {singleQuestionTrendData.map(row => (
                            <tr key={row.year} className="border-b last:border-b-0 hover:bg-slate-50">
                              <td className="px-3 py-3 font-bold text-left border-r border-slate-100 text-slate-800 whitespace-nowrap">{row.year}</td>
                              <td className="px-3 py-3 text-left border-r border-slate-100 font-medium text-indigo-700">{row.承辦法人}</td>
                              {row.closureNote ? (
                                <td colSpan={3} className="px-3 py-3 font-bold text-rose-600 bg-rose-50/60">
                                  {row.closureNote}
                                </td>
                              ) : (
                                <>
                                  <td className="px-3 py-3 border-r border-slate-100 whitespace-nowrap">
                                    {row.核定人數 !== null ? `${row.核定人數} / ${row.招生人數} 人` : '-'}
                                  </td>
                                  <td className="px-3 py-3 border-r border-slate-100 text-purple-600 font-semibold">
                                    {row.問卷回收率}
                                  </td>
                                  <td className="px-3 py-3 font-extrabold text-emerald-600 whitespace-nowrap">
                                    {row.滿意度得分 !== null ? `${row.滿意度得分} 分` : '-'}
                                  </td>
                                </>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ==================== 分頁 B：招生與整體總分概況 ==================== */}
          {activeTab === 'overview' && (
            <div className="flex flex-col gap-5">
              {/* 圖表 1：核定與實際招生規模 */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-bold text-slate-500">
                    {activeSingleSchoolName ? '幼兒園核定與實際招生規模' : '行政區核定與實際招生規模'}
                  </span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => exportToExcel(
                        mainOverviewStats.map(({ year, 承辦法人, 機構數, 核定人數, 招生人數, 招生率, closureNote }) => ({
                          學年度: year,
                          ...(activeSingleSchoolName ? { 承辦法人 } : { 幼兒園數: 機構數 }),
                          核定人數: closureNote || (核定人數 ?? '-'),
                          招生人數: closureNote || (招生人數 ?? '-'),
                          '招生率(%)': closureNote || (招生率 ?? '-')
                        })),
                        `非營利招生規模_${currentTargetDisplayName}`
                      )}
                      className="text-xs bg-green-500 text-white px-2.5 py-1 rounded shadow hover:bg-green-600 font-bold"
                    >
                      輸出 Excel
                    </button>
                    <button
                      onClick={() => exportToPNG(overviewChartRef, `非營利招生規模_${currentTargetDisplayName}`)}
                      className="text-xs bg-blue-500 text-white px-2.5 py-1 rounded shadow hover:bg-blue-600 font-bold"
                    >
                      輸出 PNG
                    </button>
                  </div>
                </div>

                <div ref={overviewChartRef} className="bg-white p-4 rounded-xl">
                  <h3 className="text-sm font-bold text-slate-700 mb-3">
                    {currentTargetDisplayName} 歷年核定招生 vs. 實際招生人數
                  </h3>
                  <div className="h-56">
                    {mainOverviewStats.some(d => d.機構數 > 0) ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={mainOverviewStats} margin={{ top: 24, right: 30, bottom: 5, left: 5 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                          <XAxis dataKey="year" tickLine={false} tick={{ fill: '#334155', fontSize: 12, fontWeight: 'bold' }} />
                          <YAxis
                            domain={overviewPeopleDomain}
                            tickLine={false}
                            tick={{ fill: '#64748b', fontSize: 12 }}
                          />
                          <Tooltip formatter={(val, name) => [`${val ?? '-'} 人`, name]} />
                          <Legend />
                          {activeSchoolClosedYear && mainOverviewStats.some(d => d.year === `${activeSchoolClosedYear}學年度`) && (
                            <ReferenceLine
                              x={`${activeSchoolClosedYear}學年度`}
                              stroke="#e11d48"
                              strokeWidth={2}
                              strokeDasharray="4 4"
                              label={{
                                value: `⚠️ 已於${activeSchoolClosedYear}學年度停辦`,
                                position: 'insideTopRight',
                                fill: '#e11d48',
                                fontSize: 12,
                                fontWeight: 'bold'
                              }}
                            />
                          )}
                          <Line
                            isAnimationActive={false}
                            type="monotone"
                            dataKey="核定人數"
                            name="核定招生人數"
                            stroke="#f59e0b"
                            strokeWidth={3}
                            connectNulls
                            dot={(props) => renderShapeDot({ ...props, stroke: '#f59e0b' }, 'diamond', 1)}
                            activeDot={{ r: 6 }}
                          />
                          <Line
                            isAnimationActive={false}
                            type="monotone"
                            dataKey="招生人數"
                            name="實際招生人數"
                            stroke="#3b82f6"
                            strokeWidth={3}
                            connectNulls
                            dot={(props) => renderShapeDot({ ...props, stroke: '#3b82f6' }, 'circle', 1)}
                            activeDot={{ r: 6 }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-full flex items-center justify-center text-slate-400">尚無資料</div>
                    )}
                  </div>
                </div>
              </div>

              {/* 圖表 2：整體平均滿意度變化 */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-bold text-slate-500">
                    {activeSingleSchoolName ? '幼兒園整體滿意度變化' : '行政區整體平均滿意度變化'}
                  </span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => exportToExcel(
                        mainOverviewStats.map(r => ({
                          學年度: r.year,
                          ...(activeSingleSchoolName ? { 承辦法人: r.承辦法人 } : { 幼兒園數: r.機構數 }),
                          核定人數: r.closureNote || (r.核定人數 ?? '-'),
                          招生人數: r.closureNote || (r.招生人數 ?? '-'),
                          '招生率(%)': r.closureNote || (r.招生率 ?? '-'),
                          '回收率(%)': r.closureNote || (r.平均回收率 ?? '-'),
                          '平均得分(5分)': r.closureNote || (r.平均滿意度 ?? '-'),
                          百分制: r.closureNote || (r.平均百分制得分 ?? '-')
                        })),
                        `非營利整體滿意度_${currentTargetDisplayName}`
                      )}
                      className="text-xs bg-green-500 text-white px-2.5 py-1 rounded shadow hover:bg-green-600 font-bold"
                    >
                      輸出 Excel
                    </button>
                    <button
                      onClick={() => exportToPNG(scoreChartRef, `非營利整體滿意度_${currentTargetDisplayName}`)}
                      className="text-xs bg-blue-500 text-white px-2.5 py-1 rounded shadow hover:bg-blue-600 font-bold"
                    >
                      輸出 PNG
                    </button>
                  </div>
                </div>

                <div ref={scoreChartRef} className="bg-white p-4 rounded-xl">
                  <h3 className="text-sm font-bold text-slate-700 mb-3">
                    {currentTargetDisplayName} 歷年整體平均滿意度 (5分制)
                  </h3>
                  <div className="h-52">
                    {mainOverviewStats.some(d => d.平均滿意度 !== null) ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={mainOverviewStats} margin={{ top: 24, right: 30, bottom: 5, left: 5 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                          <XAxis dataKey="year" tickLine={false} tick={{ fill: '#334155', fontSize: 12, fontWeight: 'bold' }} />
                          <YAxis
                            domain={overviewScoreDomain}
                            tickLine={false}
                            tick={{ fill: '#64748b', fontSize: 12 }}
                            tickFormatter={(v) => typeof v === 'number' && !Number.isInteger(v) ? Number(v.toFixed(2)) : v}
                          />
                          <Tooltip formatter={(val) => [`${val ?? '-'} 分`, '整體平均滿意度']} />
                          <Legend />
                          {activeSchoolClosedYear && mainOverviewStats.some(d => d.year === `${activeSchoolClosedYear}學年度`) && (
                            <ReferenceLine
                              x={`${activeSchoolClosedYear}學年度`}
                              stroke="#e11d48"
                              strokeWidth={2}
                              strokeDasharray="4 4"
                              label={{
                                value: `⚠️ 已於${activeSchoolClosedYear}學年度停辦`,
                                position: 'insideTopRight',
                                fill: '#e11d48',
                                fontSize: 12,
                                fontWeight: 'bold'
                              }}
                            />
                          )}
                          <Line
                            isAnimationActive={false}
                            type="monotone"
                            dataKey="平均滿意度"
                            name="整體平均滿意度"
                            stroke="#10b981"
                            strokeWidth={3}
                            connectNulls
                            dot={(props) => renderShapeDot({ ...props, stroke: '#10b981' }, 'circle', 1)}
                            activeDot={{ r: 6 }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-full flex items-center justify-center text-slate-400">尚無滿意度資料</div>
                    )}
                  </div>

                  <div className="mt-5 overflow-x-auto border border-slate-200 rounded-xl export-expand">
                    <table className="w-full text-xs md:text-sm text-center text-slate-600">
                      <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                        <tr>
                          <th className="px-3 py-2.5 text-left whitespace-nowrap">學年度</th>
                          {activeSingleSchoolName ? (
                            <th className="px-3 py-2.5 text-left whitespace-nowrap">承辦法人</th>
                          ) : (
                            <th className="px-3 py-2.5 whitespace-nowrap">幼兒園數</th>
                          )}
                          <th className="px-3 py-2.5 whitespace-nowrap">核定人數</th>
                          <th className="px-3 py-2.5 whitespace-nowrap">招生人數</th>
                          <th className="px-3 py-2.5 whitespace-nowrap">招生率</th>
                          <th className="px-3 py-2.5 whitespace-nowrap">回收率</th>
                          <th className="px-3 py-2.5 whitespace-nowrap">平均得分(5分)</th>
                          <th className="px-3 py-2.5 whitespace-nowrap">百分制</th>
                        </tr>
                      </thead>
                      <tbody>
                        {mainOverviewStats.map(row => (
                          <tr key={row.year} className="border-b last:border-b-0 hover:bg-slate-50">
                            <td className="px-3 py-2.5 font-bold text-left text-slate-800 whitespace-nowrap">{row.year}</td>
                            {activeSingleSchoolName ? (
                              <td className="px-3 py-2.5 text-left font-medium text-indigo-700">{row.承辦法人}</td>
                            ) : (
                              <td className="px-3 py-2.5">{row.機構數}</td>
                            )}
                            {row.closureNote ? (
                              <td colSpan={6} className="px-3 py-2.5 font-bold text-rose-600 bg-rose-50/60">
                                {row.closureNote}
                              </td>
                            ) : (
                              <>
                                <td className="px-3 py-2.5">{row.核定人數 ?? '-'}</td>
                                <td className="px-3 py-2.5">{row.招生人數 ?? '-'}</td>
                                <td className="px-3 py-2.5 text-blue-600 font-semibold">{row.招生率 !== null ? `${row.招生率}%` : '-'}</td>
                                <td className="px-3 py-2.5 text-purple-600 font-semibold">{row.平均回收率 !== null ? `${row.平均回收率}%` : '-'}</td>
                                <td className="px-3 py-2.5 text-emerald-600 font-bold">{row.平均滿意度 ?? '-'}</td>
                                <td className="px-3 py-2.5 font-bold">{row.平均百分制得分 ?? '-'}</td>
                              </>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ==================== 分頁 C：20題全覽與歷年消長（純表格、每年數字下方標註漲跌紅綠字） ==================== */}
          {activeTab === 'all20' && (
            <div className="flex flex-col gap-4">
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => exportToExcel(
                    all20ComparisonData.map(q => {
                      const fmtWithDiff = (val, diff) => {
                        if (val === null || val === undefined) return null;
                        if (diff === null || diff === undefined) return `${val}`;
                        const sign = diff > 0 ? '+' : '';
                        return `${val} (${sign}${diff.toFixed(2)})`;
                      };
                      return {
                        題項名稱: q.short,
                        '112學年度': q['112學年度'] ?? (getClosureText(activeSingleSchoolName, '112') || '-'),
                        '113學年度': fmtWithDiff(q['113學年度'], q.diff112_113) ?? (getClosureText(activeSingleSchoolName, '113') || '-'),
                        '114學年度': q.hideIn114
                          ? '114不計分'
                          : (fmtWithDiff(q['114學年度'], q.diff113_114) ?? (getClosureText(activeSingleSchoolName, '114') || '-'))
                      };
                    }),
                    `20題全覽與消長_${currentTargetDisplayName}`
                  )}
                  className="text-xs bg-green-500 text-white px-3 py-1.5 rounded-lg shadow hover:bg-green-600 font-bold"
                >
                  輸出 Excel
                </button>
                <button
                  onClick={() => exportToPNG(all20TableRef, `20題全覽與消長_${currentTargetDisplayName}`)}
                  className="text-xs bg-blue-500 text-white px-3 py-1.5 rounded-lg shadow hover:bg-blue-600 font-bold"
                >
                  輸出 PNG
                </button>
              </div>

              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200">
                <div ref={all20TableRef} className="bg-white p-4 rounded-xl flex flex-col gap-4">
                  <div>
                    <h3 className="text-sm md:text-base font-bold text-slate-800">
                      {currentTargetDisplayName} — Q1～Q20 各題成績總覽與歷年消長
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">
                      註：113、114學年度分數下方數字為「較前一學年度之消長幅度」（綠字 ▲ 為上升、紅字 ▼ 為下降）；Q13、Q15、Q17 於 114 學年度未列入計分。
                    </p>
                  </div>

                  {/* 20 題完整成績與各年度下方消長標註表 */}
                  <div className="overflow-x-auto border border-slate-200 rounded-xl export-expand">
                    <table className="w-full text-xs md:text-sm text-center text-slate-600">
                      <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                        <tr>
                          <th className="px-4 py-3 text-left border-r border-slate-200 whitespace-nowrap">題項名稱</th>
                          <th className="px-4 py-3 border-r border-slate-200 whitespace-nowrap text-indigo-700">112學年度</th>
                          <th className="px-4 py-3 border-r border-slate-200 whitespace-nowrap text-emerald-700">
                            113學年度
                            <div className="text-[10px] font-normal text-slate-500 mt-0.5">(較112消長)</div>
                          </th>
                          <th className="px-4 py-3 whitespace-nowrap text-amber-700">
                            114學年度
                            <div className="text-[10px] font-normal text-slate-500 mt-0.5">(較113消長)</div>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {all20ComparisonData.map(q => {
                          const c113 = getClosureText(activeSingleSchoolName, '113');
                          const c114 = getClosureText(activeSingleSchoolName, '114');
                          return (
                            <tr key={q.id} className="border-b last:border-b-0 hover:bg-slate-50">
                              <td className="px-4 py-2.5 font-bold text-left text-slate-800 border-r border-slate-100 whitespace-nowrap">
                                {q.short}
                              </td>
                              <td className="px-4 py-2.5 font-bold text-slate-700 border-r border-slate-100 align-middle">
                                {q['112學年度'] ?? '-'}
                              </td>
                              <td className="px-4 py-2.5 border-r border-slate-100 align-middle">
                                {q['113學年度'] !== null ? (
                                  <div className="flex flex-col items-center justify-center">
                                    <span className="font-bold text-slate-800">{q['113學年度']}</span>
                                    {renderInlineSubDiff(q.diff112_113)}
                                  </div>
                                ) : c113 ? (
                                  <span className="text-xs text-rose-600 font-bold">{c113}</span>
                                ) : (
                                  '-'
                                )}
                              </td>
                              <td className="px-4 py-2.5 align-middle">
                                {q.hideIn114 ? (
                                  <span className="text-xs text-slate-400">不計分</span>
                                ) : q['114學年度'] !== null ? (
                                  <div className="flex flex-col items-center justify-center">
                                    <span className="font-bold text-slate-800">{q['114學年度']}</span>
                                    {renderInlineSubDiff(q.diff113_114)}
                                  </div>
                                ) : c114 ? (
                                  <span className="text-xs text-rose-600 font-bold">{c114}</span>
                                ) : (
                                  '-'
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ==================== 下半部：自訂圖表比較分析（支援行政區 + 個別幼兒園比較） ==================== */}
      <div className="w-full max-w-7xl bg-white p-6 md:p-8 rounded-3xl shadow-md border border-slate-200 flex flex-col gap-6">
        <div className="flex justify-between items-center border-b pb-4 flex-wrap gap-3">
          <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            🛠️ 自訂圖表比較分析
          </h2>
          <div className="flex gap-2">
            <button onClick={handleExportCustomExcel} className="text-xs bg-green-500 text-white px-4 py-2 rounded-lg shadow hover:bg-green-600 transition-colors font-bold">
              輸出 Excel
            </button>
            <button onClick={() => exportToPNG(customChartRef, '自訂圖表比較分析')} className="text-xs bg-blue-500 text-white px-4 py-2 rounded-lg shadow hover:bg-blue-600 transition-colors font-bold">
              輸出 PNG
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* 1. 選擇基礎變數 (學年度 + 行政區 / 單獨各幼兒園) */}
          <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 flex flex-col gap-4">
            <h3 className="font-bold text-slate-700 text-sm border-b border-slate-200 pb-2">
              1. 選擇基礎變數（年份、行政區或個別幼兒園）
            </h3>

            {/* 學年度多選 */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-slate-500">📅 選擇對比學年度 (可多選)：</span>
              <div className="flex gap-2 flex-wrap">
                {YEARS_LIST.map(y => (
                  <button
                    key={y}
                    onClick={() => toggleCustomYear(y)}
                    className={`px-3.5 py-1.5 text-xs font-bold rounded-lg border transition-all ${
                      customSelectedYears.includes(y)
                        ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm'
                        : 'bg-white text-slate-600 hover:bg-indigo-50 border-slate-300'
                    }`}
                  >
                    {y}
                  </button>
                ))}
              </div>
            </div>

            {/* 加入行政區（已移除「方式 A」字樣） */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-slate-500">📍 加入臺北市或各行政區平均：</span>
              <select
                className="p-2.5 border border-slate-300 rounded-lg text-sm bg-white font-semibold text-slate-700"
                value={regionPickerValue}
                onChange={(e) => {
                  const val = e.target.value;
                  setRegionPickerValue('');
                  if (val && !customSelectedTargets.includes(val)) {
                    setCustomSelectedTargets(prev => [...prev, val]);
                  }
                }}
              >
                <option value="">-- 點此選擇行政區加入比較 --</option>
                <option value="臺北市">臺北市 (全區平均)</option>
                {districtsMapping.filter(d => d.id !== '台北市').map(d => (
                  <option key={d.id} value={d.name}>{d.name}</option>
                ))}
              </select>
            </div>

            {/* 加入個別幼兒園（已移除「方式 B」字樣，且字體與邊框色與上方完全一致） */}
            <div className="flex flex-col gap-2 bg-white p-3 rounded-xl border border-slate-200">
              <span className="text-xs font-bold text-slate-500">🏫 加入單獨各幼兒園進行比較：</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={customSchoolDistFilter}
                  onChange={(e) => setCustomSchoolDistFilter(e.target.value)}
                  className="p-2 border border-slate-300 rounded-lg text-xs font-bold text-slate-700 bg-slate-50"
                >
                  <option value="ALL">全部行政區幼兒園</option>
                  {districtsMapping.filter(d => d.id !== '台北市').map(d => (
                    <option key={d.id} value={d.name}>{d.name}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={customSchoolSearch}
                  onChange={(e) => setCustomSchoolSearch(e.target.value)}
                  placeholder="打字篩選幼兒園名稱..."
                  className="p-2 border border-slate-300 rounded-lg text-xs bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <select
                className="p-2.5 border border-slate-300 rounded-lg text-sm bg-white font-semibold text-slate-700"
                value={schoolPickerValue}
                onChange={(e) => {
                  const val = e.target.value;
                  setSchoolPickerValue('');
                  if (val && !customSelectedTargets.includes(val)) {
                    setCustomSelectedTargets(prev => [...prev, val]);
                  }
                }}
              >
                <option value="">-- 點此選擇個別幼兒園加入比較 ({customFilteredSchools.length} 間) --</option>
                {customFilteredSchools.map(s => {
                  const cYr = schoolClosureYearMap[norm(s.name)];
                  return (
                    <option key={s.name} value={s.name}>
                      [{s.district}] {s.name}{cYr ? ` (已於${cYr}學年度停辦)` : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* 已選比較對象標籤列 */}
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold text-slate-600">已加入比較之對象 ({customSelectedTargets.length})：</span>
                <button
                  onClick={() => setCustomSelectedTargets([])}
                  className="text-xs bg-slate-200 text-slate-600 px-2 py-0.5 rounded font-bold hover:bg-slate-300 transition-colors"
                >
                  一鍵清空
                </button>
              </div>
              <div className="flex gap-2 flex-wrap">
                {customSelectedTargets.map(t => {
                  const isDist = districtsMapping.some(d => norm(d.name) === norm(t));
                  return (
                    <span
                      key={t}
                      className="px-3 py-1 text-xs font-bold rounded-lg flex items-center gap-1.5 shadow-sm border bg-white text-indigo-700 border-indigo-200"
                    >
                      {isDist ? '📍' : '🏫'} {t}
                      <button
                        onClick={() => setCustomSelectedTargets(prev => prev.filter(item => item !== t))}
                        className="text-slate-400 hover:text-red-500"
                      >
                        ✖
                      </button>
                    </span>
                  );
                })}
                {customSelectedTargets.length === 0 && (
                  <span className="text-xs text-slate-400">尚未選擇任何行政區或幼兒園</span>
                )}
              </div>
            </div>
          </div>

          {/* 2. 選擇資料指標 (題數 Q1~Q20 或整體招生指標) */}
          <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 flex flex-col gap-5">
            <h3 className="font-bold text-slate-700 text-sm border-b border-slate-200 pb-2">2. 選擇比較題數或指標</h3>
            <div className="flex flex-col gap-3">
              <select
                value={customCategory}
                onChange={handleCategoryChange}
                className="p-2.5 border border-slate-300 rounded-lg text-sm bg-white font-bold text-slate-700 shadow-sm w-full"
              >
                {CUSTOM_CATEGORY_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>

              <select
                value={customSubItem}
                onChange={(e) => setCustomSubItem(e.target.value)}
                className="p-2.5 border border-slate-300 rounded-lg text-sm bg-white font-semibold text-slate-700 w-full"
              >
                {customCategory === 'questions'
                  ? NONPROFIT_QUESTIONS.map(q => (
                      <option key={q.id} value={q.id}>
                        {q.short}{HIDE_IN_114_IDS.includes(q.id) ? ' (僅112~113)' : ''}
                      </option>
                    ))
                  : CUSTOM_OVERVIEW_SUB_OPTIONS.map(opt => (
                      <option key={opt.id} value={opt.id}>{opt.name}</option>
                    ))}
              </select>

              <button
                onClick={handleAddCustomMetric}
                className="px-4 py-2.5 bg-indigo-600 text-white font-bold text-sm rounded-lg hover:bg-indigo-700 shadow-sm transition-all w-full mt-1"
              >
                ➕ 加入比較圖表
              </button>
            </div>
          </div>
        </div>

        {/* 3. 已選擇之對比指標 (可個別切換柱狀圖 / 曲線圖) */}
        <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200">
          <div className="flex justify-between items-center mb-3">
            <span className="text-sm font-bold text-slate-700">3. 已加入之比較題項 / 指標（可切換曲線圖或柱狀圖）：</span>
            <button
              onClick={() => setActiveMetrics([])}
              className="text-xs bg-slate-200 text-slate-600 px-3 py-1 rounded font-bold hover:bg-slate-300 transition-colors"
            >
              一鍵清空
            </button>
          </div>

          <div className="flex gap-3 flex-wrap">
            {activeMetrics.length === 0 ? (
              <span className="text-sm text-slate-400 bg-white px-3 py-1.5 rounded">尚未加入任何比較指標</span>
            ) : (
              activeMetrics.map(m => (
                <div key={m.id} className="flex flex-col border-2 rounded-xl p-2.5 bg-white shadow-sm" style={{ borderColor: m.color }}>
                  <div className="flex justify-between items-center mb-2 gap-3">
                    <span className="text-xs font-bold" style={{ color: m.color }}>{m.name}</span>
                    <button
                      onClick={() => setActiveMetrics(prev => prev.filter(item => item.id !== m.id))}
                      className="text-slate-400 hover:text-red-500 text-xs font-bold bg-slate-50 px-1.5 py-0.5 rounded"
                    >
                      ✖
                    </button>
                  </div>
                  <div className="flex gap-1 bg-slate-100 p-1 rounded-lg">
                    <button
                      onClick={() => updateMetricChartType(m.id, 'line')}
                      className={`flex-1 text-[11px] font-bold px-2.5 py-1 rounded transition-all ${
                        m.chartType === 'line' ? 'bg-slate-700 text-white shadow' : 'text-slate-500 hover:bg-slate-200'
                      }`}
                    >
                      曲線圖
                    </button>
                    <button
                      onClick={() => updateMetricChartType(m.id, 'bar')}
                      className={`flex-1 text-[11px] font-bold px-2.5 py-1 rounded transition-all ${
                        m.chartType === 'bar' ? 'bg-slate-700 text-white shadow' : 'text-slate-500 hover:bg-slate-200'
                      }`}
                    >
                      柱狀圖
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* 4 & 5. 自訂比較視覺化圖表 + 明細資料表 */}
        <div className="bg-slate-50 p-4 md:p-5 rounded-2xl border border-slate-200">
          <div ref={customChartRef} className="bg-white p-4 md:p-5 rounded-xl flex flex-col gap-6">
            <div className="flex justify-center">
              <div
                className="h-[420px] w-full transition-all duration-500"
                style={{
                  maxWidth: customChartData.length > 0 && customChartData.length <= 3 && seriesList.length <= 4
                    ? `${Math.max(420, customChartData.length * 240 + 160)}px`
                    : '100%'
                }}
              >
                {customChartData.length > 0 && customSelectedTargets.length > 0 && activeMetrics.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={customChartData}
                      margin={{ top: 28, right: 30, bottom: 20, left: 25 }}
                      onMouseLeave={() => setHoveredSeriesKey(null)}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                      <XAxis dataKey="name" tickLine={false} tick={{ fill: '#475569', fontSize: 13, fontWeight: 'bold' }} />

                      {sortedActiveAxisIds.map((axisId, idx) => {
                        const orientation = idx % 2 === 0 ? 'left' : 'right';
                        return (
                          <YAxis
                            key={`yaxis-${axisId}`}
                            yAxisId={axisId}
                            orientation={orientation}
                            width={68}
                            tickLine={false}
                            axisLine={{ stroke: axisSettings[axisId].color, strokeWidth: 2 }}
                            tick={{ fill: axisSettings[axisId].color, fontSize: 11, fontWeight: 'bold' }}
                            tickFormatter={(v) => typeof v === 'number' && !Number.isInteger(v) ? Number(v.toFixed(2)) : v}
                            label={{
                              value: axisSettings[axisId].name,
                              angle: -90,
                              position: orientation === 'left' ? 'insideLeft' : 'insideRight',
                              offset: 12,
                              fill: axisSettings[axisId].color,
                              fontSize: 11,
                              fontWeight: 'bold'
                            }}
                            domain={customAxisDomains[axisId] || ['auto', 'auto']}
                          />
                        );
                      })}

                      <Tooltip content={<CustomCompareTooltip />} cursor={{ fill: '#f1f5f9' }} />
                      <Legend content={renderCustomChartLegend} />

                      {/* 若自訂比較對象中包含已停辦幼兒園，直接在對應學年度座標顯示停辦警示線 */}
                      {sortedActiveAxisIds.length > 0 && customChartClosureMarkers.map(marker => (
                        <ReferenceLine
                          key={`closure-${marker.yearLabel}`}
                          yAxisId={sortedActiveAxisIds[0]}
                          x={marker.yearLabel}
                          stroke="#e11d48"
                          strokeWidth={2}
                          strokeDasharray="4 4"
                          label={{
                            value: `⚠️ ${marker.label}`,
                            position: 'top',
                            fill: '#e11d48',
                            fontSize: 11,
                            fontWeight: 'bold'
                          }}
                        />
                      ))}

                      {seriesList.map(series => {
                        const isHovered = hoveredSeriesKey === series.dataKey;
                        const dimOthers = hoveredSeriesKey && !isHovered;

                        if (series.metric.chartType === 'line') {
                          return (
                            <Line
                              key={series.dataKey}
                              isAnimationActive={false}
                              yAxisId={series.metric.axisId}
                              type="monotone"
                              dataKey={series.dataKey}
                              name={series.displayName}
                              stroke={series.color}
                              strokeDasharray={series.dash}
                              strokeWidth={isHovered ? 4.5 : 2.5}
                              opacity={dimOthers ? 0.2 : 1}
                              connectNulls={false}
                              dot={(props) => renderShapeDot({ ...props, stroke: series.color }, series.shape, dimOthers ? 0.2 : 1)}
                              activeDot={{ r: 6 }}
                              onMouseEnter={() => setHoveredSeriesKey(series.dataKey)}
                            />
                          );
                        }

                        return (
                          <Bar
                            key={series.dataKey}
                            isAnimationActive={false}
                            yAxisId={series.metric.axisId}
                            dataKey={series.dataKey}
                            name={series.displayName}
                            fill={series.color}
                            radius={[4, 4, 0, 0]}
                            barSize={32}
                            opacity={dimOthers ? 0.2 : 1}
                            onMouseEnter={() => setHoveredSeriesKey(series.dataKey)}
                          />
                        );
                      })}
                    </ComposedChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-400 font-bold">
                    請至少選擇一個比較對象（行政區或幼兒園）、學年度與比較題項
                  </div>
                )}
              </div>
            </div>

            {/* 自訂比較明細資料表 */}
            {customChartData.length > 0 && customSelectedTargets.length > 0 && activeMetrics.length > 0 && (
              <div className="overflow-x-auto bg-white border border-slate-200 rounded-xl shadow-sm export-expand">
                <table className="w-full text-sm text-center text-slate-600">
                  <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 text-left border-r border-slate-100 whitespace-nowrap">學年度</th>
                      {seriesList.map(s => (
                        <th key={s.dataKey} className="px-4 py-3 border-r border-slate-100 last:border-r-0 whitespace-nowrap" style={{ color: s.color }}>
                          {s.displayName}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {customChartData.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50 border-b border-slate-100 last:border-b-0">
                        <td className="px-4 py-3 font-bold text-left border-r border-slate-100 whitespace-nowrap text-slate-800">
                          {row.name}
                        </td>
                        {seriesList.map(s => {
                          const val = row[s.dataKey];
                          const closureNote = row._closures?.[s.targetName];
                          return (
                            <td key={s.dataKey} className="px-4 py-3 font-semibold border-r border-slate-100 last:border-r-0 whitespace-nowrap">
                              {val !== null && val !== undefined ? (
                                val
                              ) : closureNote ? (
                                <span className="text-xs text-rose-600 font-bold">{closureNote}</span>
                              ) : (
                                '-'
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}