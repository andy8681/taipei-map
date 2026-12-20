import React, { useState, useMemo, useRef } from 'react';
import {
  ComposedChart, Line, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, ReferenceLine
} from 'recharts';

import {
  districtsMapping,
  HIDE_IN_114_IDS,
  NONPROFIT_QUESTIONS,
  CUSTOM_CATEGORY_OPTIONS,
  CUSTOM_OVERVIEW_SUB_OPTIONS,
  YEARS_LIST,
  EXTENDED_COLORS,
  LINE_STYLES,
  norm,
  cleanYear,
  calcDynamicDomainFromValues,
  renderShapeDot,
  exportToExcel,
  exportToPNG,
  MapDSubpageHeader,
  useMapDData
} from './MapD';

export default function MapD4() {
  const {
    getSchoolByKey,
    schoolClosureYearMap,
    getClosureText,
    allUniqueSchools,
    calcTargetYearSummary
  } = useMapDData();

  // 交叉比對條件狀態
  const [customSelectedYears, setCustomSelectedYears] = useState(['112學年度', '113學年度', '114學年度']);
  const [customSelectedTargets, setCustomSelectedTargets] = useState(['臺北市']);
  const [regionPickerValue, setRegionPickerValue] = useState('');
  const [customSchoolDistFilter, setCustomSchoolDistFilter] = useState('ALL');
  const [customSchoolSearch, setCustomSchoolSearch] = useState('');
  const [schoolPickerValue, setSchoolPickerValue] = useState('');

  const [customCategory, setCustomCategory] = useState('questions');
  const [customSubItem, setCustomSubItem] = useState('Q1');
  const [hoveredSeriesKey, setHoveredSeriesKey] = useState(null);

  // 預設載入兩項暖黃／暖橘色調指標
  const [activeMetrics, setActiveMetrics] = useState([
    { id: 'questions___Q1', name: 'Q1.重要訊息提供', axisId: 'score', color: '#D97706', chartType: 'line' },
    { id: 'questions___Q20', name: 'Q20.整體教保服務滿意', axisId: 'score', color: '#EB5C3E', chartType: 'line' }
  ]);

  const customChartRef = useRef(null);

  // 篩選可加入比較之個別幼兒園
  const customFilteredSchools = useMemo(() => {
    const kw = norm(customSchoolSearch);
    return allUniqueSchools.filter(s => {
      const matchDist = customSchoolDistFilter === 'ALL' || norm(s.district) === norm(customSchoolDistFilter);
      const matchKw =
        !kw ||
        norm(s.name).includes(kw) ||
        (s.id && norm(s.id).includes(kw)) ||
        (s.aliases || []).some(a => norm(a).includes(kw));
      return matchDist && matchKw;
    });
  }, [allUniqueSchools, customSchoolDistFilter, customSchoolSearch]);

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

  const getTargetDisplayName = (target) => {
    const school = getSchoolByKey(target);
    return school ? school.name : target;
  };

  // 組合交叉比對圖表資料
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
  }, [customSelectedYears, customSelectedTargets, activeMetrics, calcTargetYearSummary, getClosureText]);

  // 停辦學年度參考標記線
  const customChartClosureMarkers = useMemo(() => {
    const byYear = {};
    customSelectedTargets.forEach(t => {
      const cYr = schoolClosureYearMap[t];
      if (cYr) {
        const yLabel = `${cYr}學年度`;
        if (customSelectedYears.includes(yLabel)) {
          if (!byYear[yLabel]) byYear[yLabel] = [];
          byYear[yLabel].push(`${getTargetDisplayName(t)}：已於${cYr}學年度停辦`);
        }
      }
    });
    return Object.entries(byYear).map(([yearLabel, texts]) => ({
      yearLabel,
      label: texts.join(' ｜ ')
    }));
  }, [customSelectedTargets, schoolClosureYearMap, customSelectedYears, getSchoolByKey]);

  // 展開所有「比較對象 × 比較指標」序列
  const seriesList = useMemo(() => {
    const list = [];
    let idx = 0;
    activeMetrics.forEach(m => {
      customSelectedTargets.forEach(target => {
        const dataKey = `${m.id}___${target}`;
        const displayName = `${getTargetDisplayName(target)} - ${m.name}`;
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
  }, [activeMetrics, customSelectedTargets, getSchoolByKey]);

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

  // 座標軸配色（以琥珀金、暖橘為主色調，搭配高辨識輔助色區分多軸）
  const axisSettings = {
    score: { name: '滿意度分數 (0-5分)', color: '#D97706' },
    pctScore: { name: '滿意度百分制 (分)', color: '#B45309' },
    people: { name: '人數 (人)', color: '#2563EB' },
    percent: { name: '百分比 (%)', color: '#EB5C3E' }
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
    exportToExcel(rows, '製作交叉比對圖表');
  };

  const renderCustomChartLegend = ({ payload }) => {
    if (!payload) return null;
    return (
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs sm:text-[13px] font-bold pt-3 px-1 cursor-pointer">
        {payload.map((entry, index) => {
          const seriesConfig = seriesList.find(s => s.dataKey === entry.dataKey);
          if (!seriesConfig) return null;
          const isHovered = hoveredSeriesKey === entry.dataKey;
          const isLine = seriesConfig.metric.chartType === 'line';
          const shape = seriesConfig.shape;

          return (
            <div
              key={`legend-${index}`}
              className="flex items-center max-w-full"
              onMouseEnter={() => setHoveredSeriesKey(entry.dataKey)}
              onMouseLeave={() => setHoveredSeriesKey(null)}
              style={{ opacity: hoveredSeriesKey && !isHovered ? 0.25 : 1 }}
            >
              {!isLine ? (
                <div
                  className="shrink-0"
                  style={{ width: 13, height: 13, backgroundColor: seriesConfig.color, borderRadius: 3, marginRight: 6 }}
                />
              ) : (
                <svg width="14" height="14" viewBox="0 0 14 14" className="mr-1.5 shrink-0" style={{ overflow: 'visible' }}>
                  {shape === 'diamond' && <polygon points="7,1 13,7 7,13 1,7" fill="#ffffff" stroke={seriesConfig.color} strokeWidth={2} />}
                  {shape === 'circle' && <circle cx="7" cy="7" r="5.5" fill="#ffffff" stroke={seriesConfig.color} strokeWidth={2} />}
                  {shape === 'square' && <rect x="1.5" y="1.5" width="11" height="11" fill="#ffffff" stroke={seriesConfig.color} strokeWidth={2} />}
                  {shape === 'triangle' && <polygon points="7,1.5 13.5,12 0.5,12" fill="#ffffff" stroke={seriesConfig.color} strokeWidth={2} />}
                </svg>
              )}
              <span className="text-[#08090B] break-words">{seriesConfig.displayName}</span>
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
        <div className="bg-white p-3 border-2 border-amber-300 rounded-xl shadow-lg text-xs sm:text-sm z-50 max-w-[260px] sm:max-w-sm whitespace-normal break-words">
          <p className="font-black text-[#08090B] mb-1.5 border-b border-amber-100 pb-1">{label}</p>
          {items.map((entry, idx) => {
            let unit = ' 分';
            if (entry.name.includes('人數')) unit = ' 人';
            else if (entry.name.includes('%') || entry.name.includes('率')) unit = ' %';
            return (
              <div key={idx} className="font-bold py-0.5 leading-snug" style={{ color: entry.color }}>
                {entry.name}：{entry.value ?? '無資料'}{entry.value != null ? unit : ''}
              </div>
            );
          })}
          {closuresInYear.map(([tName, cText]) => (
            <div key={tName} className="font-bold text-rose-600 pt-1 mt-1 border-t border-rose-100">
              ⚠️ {getTargetDisplayName(tName)}：{cText}
            </div>
          ))}
        </div>
      );
    }
    return null;
  };

  return (
    <div
      className="min-h-screen p-3 sm:p-5 md:p-8 flex flex-col items-center font-sans overflow-x-hidden"
      style={{ backgroundColor: '#F7F3EC', color: '#08090B' }}
    >
      {/* 共用頂部黃色系導覽列與標題 */}
      <MapDSubpageHeader activeId="custom" />

      <div className="w-full max-w-7xl bg-white p-4 sm:p-6 md:p-8 rounded-3xl shadow-sm border-2 border-[#08090B]/10 flex flex-col gap-5 sm:gap-6 mb-12">
        {/* 卡片頂部操作列 */}
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center border-b border-amber-200/80 pb-4 gap-3">
          <h2 className="text-lg sm:text-2xl font-black text-[#08090B] flex items-center gap-2">
            🛠️ 製作交叉比對圖表
          </h2>
          <div className="flex gap-2 self-end sm:self-auto">
            <button
              onClick={handleExportCustomExcel}
              className="text-xs bg-amber-600 text-white px-3.5 sm:px-4 py-2 rounded-lg shadow hover:bg-amber-700 transition-colors font-bold whitespace-nowrap"
            >
              輸出 Excel
            </button>
            <button
              onClick={() => exportToPNG(customChartRef, '製作交叉比對圖表')}
              className="text-xs bg-[#EA580C] text-white px-3.5 sm:px-4 py-2 rounded-lg shadow hover:bg-[#C2410C] transition-colors font-bold whitespace-nowrap"
            >
              輸出 PNG
            </button>
          </div>
        </div>

        {/* 步驟 1 & 2 設定區塊 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
          {/* 1. 選擇基礎變數 */}
          <div className="bg-[#FFFBEB]/70 p-4 sm:p-5 rounded-2xl border border-amber-200 flex flex-col gap-4 min-w-0">
            <h3 className="font-extrabold text-amber-950 text-sm border-b border-amber-200 pb-2">
              1. 選擇基礎變數（年份、行政區或個別幼兒園）
            </h3>

            {/* 學年度多選 */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-slate-700">📅 選擇對比學年度 (可多選)：</span>
              <div className="flex gap-2 flex-wrap">
                {YEARS_LIST.map(y => {
                  const isActive = customSelectedYears.includes(y);
                  return (
                    <button
                      key={y}
                      onClick={() => toggleCustomYear(y)}
                      className={`px-3.5 py-1.5 text-xs font-extrabold rounded-lg transition-all ${
                        isActive
                          ? 'bg-[#F1C922] text-[#08090B] border-2 border-[#08090B] shadow-[2px_2px_0px_#08090B] font-black'
                          : 'bg-white text-slate-700 hover:bg-amber-50 border border-amber-300'
                      }`}
                    >
                      {y}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 加入臺北市或行政區 */}
            <div className="flex flex-col gap-1.5 min-w-0">
              <span className="text-xs font-bold text-slate-700">📍 加入臺北市或各行政區平均：</span>
              <select
                className="w-full min-w-0 p-2.5 border border-amber-300 rounded-xl text-xs sm:text-sm bg-white font-bold text-[#08090B] focus:outline-none focus:ring-2 focus:ring-[#F1C922]"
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

            {/* 加入單獨各幼兒園 */}
            <div className="flex flex-col gap-2 bg-white p-3 sm:p-3.5 rounded-xl border border-amber-200 min-w-0">
              <span className="text-xs font-bold text-slate-700">🏫 加入單獨各幼兒園進行比較：</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={customSchoolDistFilter}
                  onChange={(e) => setCustomSchoolDistFilter(e.target.value)}
                  className="w-full min-w-0 p-2 border border-amber-200 rounded-lg text-xs font-bold text-[#08090B] bg-[#FFFBEB]/60 focus:outline-none focus:ring-2 focus:ring-[#F1C922]"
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
                  placeholder="打字篩選幼兒園名稱(含舊名)..."
                  className="w-full min-w-0 p-2 border border-amber-200 rounded-lg text-xs bg-[#FFFBEB]/60 text-[#08090B] focus:outline-none focus:ring-2 focus:ring-[#F1C922]"
                />
              </div>
              <select
                className="w-full min-w-0 p-2.5 border border-amber-300 rounded-xl text-xs sm:text-sm bg-white font-bold text-[#08090B] focus:outline-none focus:ring-2 focus:ring-[#F1C922]"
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
                  const cYr = schoolClosureYearMap[s.key];
                  return (
                    <option key={s.key} value={s.key}>
                      [{s.district}] {s.name}（幼兒園ID：{s.id || '—'}）{!s.hasData ? ' (暫無資料)' : ''}{cYr ? ` (已於${cYr}學年度停辦)` : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* 已加入比較之對象標籤列 */}
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between items-center gap-2">
                <span className="text-xs font-bold text-amber-950">
                  已加入比較之對象 ({customSelectedTargets.length})：
                </span>
                <button
                  onClick={() => setCustomSelectedTargets([])}
                  className="text-xs bg-[#FEF3C7] text-amber-950 border border-amber-300 px-2.5 py-0.5 rounded-lg font-extrabold hover:bg-amber-300 transition-colors"
                >
                  一鍵清空
                </button>
              </div>
              <div className="flex gap-2 flex-wrap">
                {customSelectedTargets.map(t => {
                  const school = getSchoolByKey(t);
                  const isDist = !school;
                  const displayName = school ? school.name : t;
                  return (
                    <span
                      key={t}
                      className="max-w-full px-3 py-1 text-xs font-extrabold rounded-xl flex items-center gap-1.5 shadow-sm border bg-white text-[#08090B] border-amber-300 break-words"
                    >
                      <span className="shrink-0">{isDist ? '📍' : '🏫'}</span>
                      <span className="break-words">
                        {displayName}
                        {school ? `（幼兒園ID：${school.id || '—'}）` : ''}
                        {school && !school.hasData ? ' (暫無資料)' : ''}
                      </span>
                      <button
                        onClick={() => setCustomSelectedTargets(prev => prev.filter(item => item !== t))}
                        className="text-slate-400 hover:text-rose-600 ml-0.5 shrink-0"
                        aria-label={`移除 ${displayName}`}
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

          {/* 2. 選擇比較題數或指標 */}
          <div className="bg-[#FFFBEB]/70 p-4 sm:p-5 rounded-2xl border border-amber-200 flex flex-col gap-4 sm:gap-5 min-w-0">
            <h3 className="font-extrabold text-amber-950 text-sm border-b border-amber-200 pb-2">
              2. 選擇比較題數或指標
            </h3>
            <div className="flex flex-col gap-3">
              <select
                value={customCategory}
                onChange={handleCategoryChange}
                className="w-full min-w-0 p-2.5 border border-amber-300 rounded-xl text-xs sm:text-sm bg-white font-bold text-[#08090B] shadow-sm focus:outline-none focus:ring-2 focus:ring-[#F1C922]"
              >
                {CUSTOM_CATEGORY_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>

              <select
                value={customSubItem}
                onChange={(e) => setCustomSubItem(e.target.value)}
                className="w-full min-w-0 p-2.5 border border-amber-300 rounded-xl text-xs sm:text-sm bg-white font-bold text-[#08090B] focus:outline-none focus:ring-2 focus:ring-[#F1C922]"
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

              {customCategory === 'overview' && (customSubItem === 'overallScore' || customSubItem === 'pctScore') && (
                <p className="text-xs text-amber-950 bg-white p-2.5 rounded-xl border border-amber-200 leading-relaxed">
                  💡 說明：「家長滿意度平均分數」為 Q1～Q20 之算術平均數（非問卷第 20 題單題分數）
                </p>
              )}

              <button
                onClick={handleAddCustomMetric}
                className="px-4 py-2.5 bg-[#F1C922] text-[#08090B] font-black text-sm rounded-xl border-2 border-[#08090B] shadow-[3px_3px_0px_#08090B] hover:bg-amber-400 hover:-translate-y-0.5 transition-all w-full mt-1"
              >
                ➕ 加入交叉比對圖表
              </button>
            </div>
          </div>
        </div>

        {/* 3. 已選擇之對比指標（可切換曲線圖或柱狀圖） */}
        <div className="bg-[#FFFBEB]/70 p-4 rounded-2xl border border-amber-200">
          <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
            <span className="text-xs sm:text-sm font-extrabold text-amber-950">
              3. 已加入之比較題項 / 指標（可個別切換曲線圖或柱狀圖）：
            </span>
            <button
              onClick={() => setActiveMetrics([])}
              className="text-xs bg-[#FEF3C7] text-amber-950 border border-amber-300 px-3 py-1 rounded-lg font-extrabold hover:bg-amber-300 transition-colors"
            >
              一鍵清空
            </button>
          </div>

          <div className="flex gap-3 flex-wrap">
            {activeMetrics.length === 0 ? (
              <span className="text-xs sm:text-sm text-slate-400 bg-white px-3 py-1.5 rounded-xl border border-amber-100">
                尚未加入任何比較指標
              </span>
            ) : (
              activeMetrics.map(m => (
                <div
                  key={m.id}
                  className="w-full sm:w-auto flex flex-col border-2 rounded-xl p-2.5 bg-white shadow-sm"
                  style={{ borderColor: m.color }}
                >
                  <div className="flex justify-between items-center mb-2 gap-3">
                    <span className="text-xs font-extrabold break-words" style={{ color: m.color }}>
                      {m.name}
                    </span>
                    <button
                      onClick={() => setActiveMetrics(prev => prev.filter(item => item.id !== m.id))}
                      className="text-slate-400 hover:text-rose-600 text-xs font-bold bg-amber-50/70 px-1.5 py-0.5 rounded shrink-0"
                      aria-label={`移除指標 ${m.name}`}
                    >
                      ✖
                    </button>
                  </div>
                  <div className="flex gap-1 bg-amber-50 p-1 rounded-lg border border-amber-200/70">
                    <button
                      onClick={() => updateMetricChartType(m.id, 'line')}
                      className={`flex-1 text-[11px] font-extrabold px-2.5 py-1 rounded transition-all ${
                        m.chartType === 'line'
                          ? 'bg-[#EA580C] text-white shadow'
                          : 'text-amber-900/75 hover:bg-amber-100'
                      }`}
                    >
                      曲線圖
                    </button>
                    <button
                      onClick={() => updateMetricChartType(m.id, 'bar')}
                      className={`flex-1 text-[11px] font-extrabold px-2.5 py-1 rounded transition-all ${
                        m.chartType === 'bar'
                          ? 'bg-[#EA580C] text-white shadow'
                          : 'text-amber-900/75 hover:bg-amber-100'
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

        {/* 4 & 5. 交叉比對視覺化圖表 + 明細資料表 */}
        <div className="bg-[#FFFBEB]/60 p-3 sm:p-5 rounded-2xl border border-amber-200">
          <div ref={customChartRef} className="bg-white p-3 sm:p-5 rounded-xl flex flex-col gap-5 sm:gap-6">
            {activeMetrics.some(m => m.id.includes('overallScore') || m.id.includes('pctScore')) && (
              <div className="text-xs text-amber-950 bg-[#FFFBEB] px-3.5 py-2 rounded-lg border border-amber-200 font-semibold">
                💡 說明：「家長滿意度平均分數」為 Q1～Q20 之算術平均數（非問卷第 20 題單題分數）
              </div>
            )}

            <div className="flex justify-center">
              <div
                className="h-[340px] sm:h-[420px] w-full transition-all duration-500"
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
                      margin={{ top: 26, right: 12, bottom: 16, left: 8 }}
                      onMouseLeave={() => setHoveredSeriesKey(null)}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#fde68a" />
                      <XAxis dataKey="name" tickLine={false} tick={{ fill: '#08090B', fontSize: 12, fontWeight: 'bold' }} />

                      {sortedActiveAxisIds.map((axisId, idx) => {
                        const orientation = idx % 2 === 0 ? 'left' : 'right';
                        return (
                          <YAxis
                            key={`yaxis-${axisId}`}
                            yAxisId={axisId}
                            orientation={orientation}
                            width={58}
                            tickLine={false}
                            axisLine={{ stroke: axisSettings[axisId].color, strokeWidth: 2 }}
                            tick={{ fill: axisSettings[axisId].color, fontSize: 11, fontWeight: 'bold' }}
                            tickFormatter={(v) => typeof v === 'number' && !Number.isInteger(v) ? Number(v.toFixed(2)) : v}
                            label={{
                              value: axisSettings[axisId].name,
                              angle: -90,
                              position: orientation === 'left' ? 'insideLeft' : 'insideRight',
                              offset: 6,
                              fill: axisSettings[axisId].color,
                              fontSize: 10,
                              fontWeight: 'bold'
                            }}
                            domain={customAxisDomains[axisId] || ['auto', 'auto']}
                          />
                        );
                      })}

                      <Tooltip content={<CustomCompareTooltip />} cursor={{ fill: '#fef9c3', opacity: 0.45 }} />
                      <Legend content={renderCustomChartLegend} />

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
                              strokeWidth={isHovered ? 4.5 : 2.8}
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
                            barSize={30}
                            opacity={dimOthers ? 0.2 : 1}
                            onMouseEnter={() => setHoveredSeriesKey(series.dataKey)}
                          />
                        );
                      })}
                    </ComposedChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-400 font-bold text-xs sm:text-sm text-center px-3">
                    請至少選擇一個比較對象（行政區或幼兒園）、學年度與比較題項
                  </div>
                )}
              </div>
            </div>

            {/* 交叉比對明細表 */}
            {customChartData.length > 0 && customSelectedTargets.length > 0 && activeMetrics.length > 0 && (
              <div className="overflow-x-auto bg-white border border-amber-200 rounded-xl shadow-sm export-expand">
                <table className="w-full text-xs sm:text-sm text-center text-slate-700">
                  <thead className="bg-[#FEF3C7]/70 text-amber-950 font-extrabold border-b border-amber-200">
                    <tr>
                      <th className="px-3 sm:px-4 py-3 text-left border-r border-amber-200/70 whitespace-nowrap">學年度</th>
                      {seriesList.map(s => (
                        <th
                          key={s.dataKey}
                          className="px-3 sm:px-4 py-3 border-r border-amber-200/70 last:border-r-0 whitespace-nowrap"
                          style={{ color: s.color }}
                        >
                          {s.displayName}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {customChartData.map((row, idx) => (
                      <tr key={idx} className="hover:bg-amber-50/40 border-b border-amber-100 last:border-b-0">
                        <td className="px-3 sm:px-4 py-3 font-bold text-left border-r border-amber-100 whitespace-nowrap text-[#08090B]">
                          {row.name}
                        </td>
                        {seriesList.map(s => {
                          const val = row[s.dataKey];
                          const closureNote = row._closures?.[s.targetName];
                          return (
                            <td
                              key={s.dataKey}
                              className="px-3 sm:px-4 py-3 font-bold border-r border-amber-100 last:border-r-0 whitespace-nowrap"
                            >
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