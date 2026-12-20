import React, { useState, useMemo, useEffect, useRef } from 'react';
import TaipeiMap from './TaipeiMap';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, ReferenceLine
} from 'recharts';

import {
  districtsMapping,
  HIDE_IN_114_IDS,
  NONPROFIT_QUESTIONS,
  RAW_YEARS,
  norm,
  detectDistrictFromSvgTarget,
  syncMapDistrictHighlight,
  groupConsecutiveOrgYears,
  renderInlineSubDiff,
  calcDynamicDomainFromValues,
  renderShapeDot,
  exportToExcel,
  exportToPNG,
  MapDSubpageHeader,
  useMapDData
} from './MapD';

export default function MapD2() {
  const {
    allSchools,
    getSchoolByKey,
    allRecords,
    schoolClosureYearMap,
    getClosureText,
    schoolOrgHistoryMap,
    getRecordQuestionScore,
    calcTargetYearSummary
  } = useMapDData();

  // 行政區與個別幼兒園狀態
  const [selectedDistrict, setSelectedDistrict] = useState(districtsMapping[0]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTargetSchool, setSelectedTargetSchool] = useState('ALL');
  const [mapHoverTooltip, setMapHoverTooltip] = useState(null);
  const districtMapWrapRef = useRef(null);

  // 右側三大分頁：'questions' | 'all20' | 'overview'
  const [activeTab, setActiveTab] = useState('questions');
  const [selectedQuestionId, setSelectedQuestionId] = useState('Q1');
  const [showOnlyDeclined, setShowOnlyDeclined] = useState(false);

  const overviewChartRef = useRef(null);
  const scoreChartRef = useRef(null);
  const questionChartRef = useRef(null);
  const all20TableRef = useRef(null);

  // 切換行政區時自動重置為該區全區平均，並同步更新 SVG 地圖選中標記
  useEffect(() => {
    setSelectedTargetSchool('ALL');
  }, [selectedDistrict]);

  useEffect(() => {
    syncMapDistrictHighlight(districtMapWrapRef.current, selectedDistrict);
    const rafId = requestAnimationFrame(() => {
      syncMapDistrictHighlight(districtMapWrapRef.current, selectedDistrict);
    });
    return () => cancelAnimationFrame(rafId);
  }, [selectedDistrict]);

  const districtSchoolOptions = useMemo(() => {
    const isTaipei = selectedDistrict.id === '台北市';
    return allSchools.filter(school =>
      isTaipei || norm(school.district) === norm(selectedDistrict.name)
    );
  }, [allSchools, selectedDistrict]);

  const filteredDistricts = useMemo(() => {
    if (!searchQuery.trim()) return districtsMapping;
    const kw = searchQuery.trim();
    return districtsMapping.filter(d => d.name.includes(kw) || d.id.includes(kw));
  }, [searchQuery]);

  // 同時相容傳入 id（如「北投」）或完整區名（如「北投區」）
  const handleSelectDistrict = (idOrName) => {
    if (!idOrName) return;
    const found = districtsMapping.find(
      item => item.id === idOrName || item.name === idOrName
    );
    if (found) setSelectedDistrict(found);
  };

  // 滑鼠移動浮動提示行政區名稱
  const handleDistrictMapMouseMove = (e) => {
    if (!districtMapWrapRef.current) return;
    const detectedName = detectDistrictFromSvgTarget(e.target, districtMapWrapRef.current);
    if (detectedName) {
      const rect = districtMapWrapRef.current.getBoundingClientRect();
      setMapHoverTooltip({
        name: detectedName,
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      });
    } else {
      setMapHoverTooltip(null);
    }
  };

  // 手機觸控或無屬性 SVG 點擊備援辨識
  const handleDistrictMapClickFallback = (e) => {
    if (!districtMapWrapRef.current) return;
    const detectedName = detectDistrictFromSvgTarget(e.target, districtMapWrapRef.current);
    if (detectedName) {
      handleSelectDistrict(detectedName);
    }
  };

  // selectedTargetSchool 存幼兒園 key（幼兒園ID，無 ID 者為內部 key），'ALL' 為全區平均
  const activeSchool = useMemo(() => {
    return selectedTargetSchool !== 'ALL' ? getSchoolByKey(selectedTargetSchool) : null;
  }, [selectedTargetSchool, getSchoolByKey]);

  const activeSingleSchoolName = activeSchool ? activeSchool.name : null;

  const activeSchoolOrgByYear = useMemo(() => {
    if (!activeSchool) return {};
    return schoolOrgHistoryMap[activeSchool.key]?.byYear || {};
  }, [activeSchool, schoolOrgHistoryMap]);

  const activeSchoolGroupedOrgs = useMemo(() => {
    if (!activeSchool) return [];
    const rawList = schoolOrgHistoryMap[activeSchool.key]?.rawList || [];
    return groupConsecutiveOrgYears(rawList);
  }, [activeSchool, schoolOrgHistoryMap]);

  const activeSchoolClosedYear = useMemo(() => {
    if (!activeSchool) return null;
    return schoolClosureYearMap[activeSchool.key] || null;
  }, [activeSchool, schoolClosureYearMap]);

  const currentTargetDisplayName = useMemo(() => {
    return selectedTargetSchool === 'ALL'
      ? `${selectedDistrict.name} (全區平均)`
      : activeSingleSchoolName;
  }, [selectedTargetSchool, selectedDistrict.name, activeSingleSchoolName]);

  // 區域或單一幼兒園之招生與滿意度概況
  const mainOverviewStats = useMemo(() => {
    if (activeSingleSchoolName) {
      return RAW_YEARS.map(yr => {
        const rec = allRecords.find(
          r => r.cleanYear === yr && activeSchool && r.schoolKey === activeSchool.key
        );
        const enrollRate = rec && rec.approved > 0
          ? Number(((rec.enrolled / rec.approved) * 100).toFixed(2))
          : null;
        const orgName = activeSchoolOrgByYear[yr] || '-';
        const closureNote = !rec ? getClosureText(activeSchool?.key, yr) : null;

        return {
          year: `${yr}學年度`,
          承辦法人: orgName,
          機構數: rec ? 1 : 0,
          核定人數: rec ? rec.approved : null,
          招生人數: rec ? rec.enrolled : null,
          招生率: enrollRate,
          問卷回收率: rec ? rec.responseRate : null,
          家長滿意度平均分數: rec ? rec.overallScore : null,
          家長滿意度百分制: rec ? rec.pctScore : null,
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
        問卷回收率: stat.respRate,
        家長滿意度平均分數: stat.overallScore,
        家長滿意度百分制: stat.pctScore,
        closureNote: null
      };
    });
  }, [activeSingleSchoolName, activeSchool, allRecords, activeSchoolOrgByYear, getClosureText, selectedDistrict.name, calcTargetYearSummary]);

  const overviewPeopleDomain = useMemo(() => {
    const vals = mainOverviewStats.flatMap(d => [d.核定人數, d.招生人數]);
    return calcDynamicDomainFromValues(vals, { minLimit: 0, decimals: 0, flatFallback: 10 });
  }, [mainOverviewStats]);

  const overviewScoreDomain = useMemo(() => {
    const vals = mainOverviewStats.map(d => d.家長滿意度平均分數);
    return calcDynamicDomainFromValues(vals, { minLimit: 0, maxLimit: 5, decimals: 2, flatFallback: 0.05 });
  }, [mainOverviewStats]);

  // 單題滿意度變化資料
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
        const schoolRec = allRecords.find(
          r => r.cleanYear === yr && activeSchool && r.schoolKey === activeSchool.key
        );
        const score = getRecordQuestionScore(schoolRec, currentQuestionMeta);
        const orgName = activeSchoolOrgByYear[yr] || '-';
        const closureNote = !schoolRec ? getClosureText(activeSchool?.key, yr) : null;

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
    selectedDistrict.name,
    selectedQuestionId,
    activeSingleSchoolName,
    activeSchool,
    calcTargetYearSummary,
    allRecords,
    getRecordQuestionScore,
    currentQuestionMeta,
    activeSchoolOrgByYear,
    getClosureText
  ]);

  const singleQuestionDomain = useMemo(() => {
    const vals = singleQuestionTrendData.map(d => d.滿意度得分);
    return calcDynamicDomainFromValues(vals, { minLimit: 0, maxLimit: 5, decimals: 2, flatFallback: 0.05 });
  }, [singleQuestionTrendData]);

  // 20題全覽與與前學年度比消長資料（113 vs 114）
  const all20ComparisonData = useMemo(() => {
    const targetKey = activeSchool ? activeSchool.key : selectedDistrict.name;
    const s113 = calcTargetYearSummary(targetKey, '113');
    const s114 = calcTargetYearSummary(targetKey, '114');

    return NONPROFIT_QUESTIONS.map(qMeta => {
      const v113 = s113 ? s113.qScores[qMeta.id] : null;
      const v114 = HIDE_IN_114_IDS.includes(qMeta.id) ? null : (s114 ? s114.qScores[qMeta.id] : null);
      const diff113_114 = (v113 !== null && v114 !== null) ? Number((v114 - v113).toFixed(2)) : null;

      return {
        id: qMeta.id,
        short: qMeta.short,
        hideIn114: HIDE_IN_114_IDS.includes(qMeta.id),
        '113學年度': v113,
        '114學年度': v114,
        diff113_114
      };
    });
  }, [activeSchool, selectedDistrict.name, calcTargetYearSummary]);

  const declinedQuestionCount = useMemo(
    () => all20ComparisonData.filter(q => q.diff113_114 !== null && q.diff113_114 < 0).length,
    [all20ComparisonData]
  );

  const displayedAll20Data = useMemo(() => {
    if (!showOnlyDeclined) return all20ComparisonData;
    return all20ComparisonData.filter(q => q.diff113_114 !== null && q.diff113_114 < 0);
  }, [all20ComparisonData, showOnlyDeclined]);

  return (
    <div
      className="min-h-screen p-3 sm:p-5 md:p-8 flex flex-col items-center font-sans overflow-x-hidden"
      style={{ backgroundColor: '#F7F3EC', color: '#08090B' }}
    >
      {/* MapD2 專屬柔和淺黃互動地圖樣式：選中變色、所有狀態皆維持純白邊界 */}
      <style>{`
        .taipei-map-interactive svg {
          max-width: 100%;
          height: auto;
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

        /* 全區平均模式：柔和淺暖黃 + 白邊 */
        .taipei-map-interactive.is-all-city svg path,
        .taipei-map-interactive.is-all-city svg polygon {
          fill: #FDE68A !important;
          stroke: #FFFFFF !important;
        }
        .taipei-map-interactive.is-all-city svg path:hover,
        .taipei-map-interactive.is-all-city svg polygon:hover,
        .taipei-map-interactive.is-all-city svg g:hover > path,
        .taipei-map-interactive.is-all-city svg g:hover > polygon {
          fill: #FCD34D !important;
          stroke: #FFFFFF !important;
        }

        /* 單一行政區模式：未選中為淡奶油黃 + 白邊 */
        .taipei-map-interactive:not(.is-all-city) svg path,
        .taipei-map-interactive:not(.is-all-city) svg polygon,
        .taipei-map-interactive:not(.is-all-city) svg path[data-mapd-active="false"],
        .taipei-map-interactive:not(.is-all-city) svg polygon[data-mapd-active="false"] {
          fill: #FEF3C7 !important;
          stroke: #FFFFFF !important;
        }

        /* 單一行政區模式：滑鼠移過未選中區域 */
        .taipei-map-interactive:not(.is-all-city) svg path[data-mapd-active="false"]:hover,
        .taipei-map-interactive:not(.is-all-city) svg polygon[data-mapd-active="false"]:hover,
        .taipei-map-interactive:not(.is-all-city) svg g:hover > path[data-mapd-active="false"],
        .taipei-map-interactive:not(.is-all-city) svg g:hover > polygon[data-mapd-active="false"] {
          fill: #FDE68A !important;
          stroke: #FFFFFF !important;
        }

        /* 單一行政區模式：被選中行政區變為明亮暖黃，邊界依然保持純白 */
        .taipei-map-interactive:not(.is-all-city) svg path[data-mapd-active="true"],
        .taipei-map-interactive:not(.is-all-city) svg polygon[data-mapd-active="true"] {
          fill: #FCD34D !important;
          stroke: #FFFFFF !important;
          stroke-width: 2px !important;
        }
        .taipei-map-interactive:not(.is-all-city) svg path[data-mapd-active="true"]:hover,
        .taipei-map-interactive:not(.is-all-city) svg polygon[data-mapd-active="true"]:hover {
          fill: #FBBF24 !important;
          stroke: #FFFFFF !important;
        }

        .taipei-map-interactive svg text {
          fill: #334155 !important;
          font-weight: 700 !important;
          paint-order: stroke;
          stroke: rgba(255, 255, 255, 0.85);
          stroke-width: 2px;
          stroke-linejoin: round;
          pointer-events: none;
        }
      `}</style>

      {/* 共用頂部黃色系導覽列與標題 */}
      <MapDSubpageHeader activeId="district" />

      <div className="w-full max-w-7xl grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 mb-10">
        {/* ==================== 左側面板：12 行政區選單 + 淺黃色白邊互動地圖 ==================== */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="bg-white p-4 sm:p-5 rounded-3xl shadow-sm border-2 border-[#08090B]/10 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="text-xs font-extrabold text-amber-800 uppercase tracking-wider">
                選擇行政區
              </label>
              <span className="text-xs font-extrabold text-amber-950 bg-[#FEF3C7] px-3 py-1 rounded-full border border-amber-400">
                對應：{selectedDistrict.name}
              </span>
            </div>

            <button
              onClick={() => handleSelectDistrict('台北市')}
              className={`w-full py-2.5 sm:py-3 flex items-center justify-center gap-2 rounded-xl text-xs sm:text-sm font-black transition-all border text-center ${
                selectedDistrict?.id === '台北市'
                  ? 'bg-[#F1C922] text-[#08090B] border-2 border-[#08090B] shadow-[2px_2px_0px_#08090B]'
                  : 'bg-white text-slate-700 border-amber-200 hover:bg-amber-50 hover:text-amber-900'
              }`}
            >
              臺北市 (全區平均)
            </button>

            <div className="flex flex-col gap-2 mt-1">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜尋行政區名..."
                className="w-full pl-3 pr-4 py-2 border border-amber-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#F1C922] bg-[#FFFBEB]/60 font-medium"
              />
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-1 max-h-52 overflow-y-auto pr-0.5">
                {filteredDistricts.filter(d => d.id !== '台北市').map(item => {
                  const isSelected = selectedDistrict?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleSelectDistrict(item.id)}
                      className={`py-2 px-2 rounded-xl text-xs font-extrabold transition-all duration-150 border text-center ${
                        isSelected
                          ? 'bg-[#F1C922] text-[#08090B] border-[#08090B] shadow-[2px_2px_0px_#08090B] font-black'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-amber-50 hover:border-amber-300 hover:text-amber-900'
                      }`}
                    >
                      {item.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 柔和淺黃色白邊互動式臺北市地圖 */}
          <div
            ref={districtMapWrapRef}
            onMouseMove={handleDistrictMapMouseMove}
            onMouseLeave={() => setMapHoverTooltip(null)}
            onClick={handleDistrictMapClickFallback}
            className={`relative bg-white p-4 rounded-3xl shadow-sm border-2 border-[#08090B]/10 flex-grow flex flex-col items-center justify-center min-h-[260px] sm:min-h-[350px] lg:min-h-[380px] taipei-map-interactive ${
              selectedDistrict?.id === '台北市' ? 'is-all-city' : ''
            }`}
          >
            <TaipeiMap
              selectedId={selectedDistrict?.id}
              selectedName={selectedDistrict?.name}
              activeId={selectedDistrict?.id}
              selectedDistrict={selectedDistrict}
              onSelect={handleSelectDistrict}
            />

            <p className="text-[11px] text-amber-800/75 font-semibold mt-2 text-center">
              💡 點選地圖上任一行政區即可即時切換該區數據
            </p>

            {mapHoverTooltip && (
              <div
                className="pointer-events-none absolute z-30 bg-[#08090B]/95 text-white text-xs font-extrabold px-3 py-1.5 rounded-lg shadow-lg border border-[#F1C922]/60 whitespace-nowrap flex items-center gap-1.5 transition-opacity duration-100"
                style={{
                  left: `${mapHoverTooltip.x}px`,
                  top: `${mapHoverTooltip.y - 14}px`,
                  transform: 'translate(-50%, -100%)'
                }}
              >
                <span className="w-2 h-2 rounded-full bg-[#FDE68A] inline-block" />
                <span>{mapHoverTooltip.name}</span>
              </div>
            )}
          </div>
        </div>

        {/* ==================== 右側數據面板：三大分頁 + 個別幼兒園下探 ==================== */}
        <div className="lg:col-span-7 bg-white p-4 sm:p-6 md:p-8 rounded-3xl shadow-sm border-2 border-[#08090B]/10 flex flex-col gap-5">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between pb-4 border-b border-amber-200/70 gap-3.5">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-wider text-amber-700">
                SELECTED REGION
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-[#08090B] mt-0.5 leading-snug">
                {activeSingleSchoolName || selectedDistrict.name}
              </h2>

              {activeSchool && (
                <div className="flex flex-col gap-1 mt-2">
                  <div className="flex items-center">
                    <span className="text-xs bg-white text-amber-950 border border-amber-300 px-2.5 py-0.5 rounded-full font-bold">
                      幼兒園ID：{activeSchool.id || '—'}
                    </span>
                  </div>
                  {activeSchoolGroupedOrgs.map((g, idx) => (
                    <div key={idx} className="flex items-center">
                      <span className="text-xs bg-[#FEF3C7] text-amber-950 border border-amber-300 px-2.5 py-0.5 rounded-full font-bold">
                        🏢 {g.yearRangeText}：{g.orgName}
                      </span>
                    </div>
                  ))}
                  {!activeSchool.hasData && (
                    <div className="flex items-center mt-0.5">
                      <span className="text-xs bg-slate-100 text-slate-600 border border-slate-300 px-2.5 py-0.5 rounded-full font-bold">
                        暫無資料
                      </span>
                    </div>
                  )}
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

            <div className="w-full xl:w-auto grid grid-cols-1 sm:grid-cols-3 xl:flex bg-amber-50/90 border border-amber-200 p-1 rounded-xl text-xs font-extrabold gap-1 self-start xl:self-center">
              <button
                onClick={() => setActiveTab('questions')}
                className={`px-3 py-2 rounded-lg transition-all text-center ${
                  activeTab === 'questions'
                    ? 'bg-[#F1C922] text-[#08090B] shadow-sm font-black'
                    : 'text-amber-900/75 hover:text-[#08090B] hover:bg-amber-100/60'
                }`}
              >
                逐題滿意度變化
              </button>
              <button
                onClick={() => setActiveTab('all20')}
                className={`px-3 py-2 rounded-lg transition-all text-center ${
                  activeTab === 'all20'
                    ? 'bg-[#F1C922] text-[#08090B] shadow-sm font-black'
                    : 'text-amber-900/75 hover:text-[#08090B] hover:bg-amber-100/60'
                }`}
              >
                20題全覽與歷年消長
              </button>
              <button
                onClick={() => setActiveTab('overview')}
                className={`px-3 py-2 rounded-lg transition-all text-center ${
                  activeTab === 'overview'
                    ? 'bg-[#F1C922] text-[#08090B] shadow-sm font-black'
                    : 'text-amber-900/75 hover:text-[#08090B] hover:bg-amber-100/60'
                }`}
              >
                區域招生與滿意度概況
              </button>
            </div>
          </div>

          {/* 下探區內個別幼兒園選單 */}
          <div className="bg-[#FFFBEB] p-3.5 rounded-2xl border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex-1 min-w-0">
              <label className="text-xs font-bold text-amber-950 block mb-1">
                選擇檢視範圍（預設為整個行政區平均，拉開可檢視個別幼兒園）：
              </label>
              <select
                value={selectedTargetSchool}
                onChange={(e) => setSelectedTargetSchool(e.target.value)}
                className="w-full p-2.5 border border-amber-300 rounded-xl text-xs sm:text-sm font-bold text-[#08090B] bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-[#F1C922]"
              >
                <option value="ALL">
                  📍 整個 {selectedDistrict.name} (全區平均，共 {districtSchoolOptions.length} 間幼兒園)
                </option>
                {districtSchoolOptions.length > 0 && (
                  <optgroup label={`🏫 ${selectedDistrict.name} 個別幼兒園歷年追蹤`}>
                    {districtSchoolOptions.map(school => {
                      const cYr = schoolClosureYearMap[school.key];
                      return (
                        <option key={school.key} value={school.key}>
                          {school.name}（幼兒園ID：{school.id || '—'}）{!school.hasData ? ' (暫無資料)' : ''}{cYr ? ` (已於${cYr}學年度停辦)` : ''}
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
                className="text-xs text-[#08090B] bg-[#F1C922] hover:bg-amber-400 border border-[#08090B] px-3 py-2 rounded-xl font-black whitespace-nowrap self-end sm:self-center shadow-[2px_2px_0px_#08090B]"
              >
                ↩ 返回整個{selectedDistrict.name}平均
              </button>
            )}
          </div>

          {/* 分頁 A：逐題滿意度變化 */}
          {activeTab === 'questions' && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="flex-1 w-full">
                  <label className="text-xs font-bold text-slate-600 block mb-1">
                    選擇欲檢視之問卷題項：
                  </label>
                  <select
                    value={selectedQuestionId}
                    onChange={(e) => setSelectedQuestionId(e.target.value)}
                    className="w-full p-2.5 border border-amber-300 rounded-xl text-sm font-bold text-[#08090B] bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-[#F1C922]"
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
                        ? { 學年度: r.year, 納入統計幼兒園數: r.機構數, 該題區域平均滿意度: r.滿意度得分 ?? '-' }
                        : {
                            學年度: r.year,
                            承辦法人: r.承辦法人,
                            核定人數: r.closureNote || (r.核定人數 ?? '-'),
                            招生人數: r.closureNote || (r.招生人數 ?? '-'),
                            問卷回收率: r.closureNote || r.問卷回收率,
                            本題滿意度得分: r.closureNote || (r.滿意度得分 ?? '-')
                          }
                      ),
                      `${currentTargetDisplayName}_${currentQuestionMeta.short}`
                    )}
                    className="text-xs bg-amber-600 text-white px-3 py-2 rounded-lg shadow hover:bg-amber-700 font-bold whitespace-nowrap"
                  >
                    輸出 Excel
                  </button>
                  <button
                    onClick={() => exportToPNG(questionChartRef, `${currentTargetDisplayName}_${currentQuestionMeta.short}`)}
                    className="text-xs bg-[#EA580C] text-white px-3 py-2 rounded-lg shadow hover:bg-[#C2410C] font-bold whitespace-nowrap"
                  >
                    輸出 PNG
                  </button>
                </div>
              </div>

              <div className="bg-[#FFFBEB] p-3.5 rounded-2xl border border-amber-200 flex flex-col gap-2 text-xs sm:text-sm">
                <div className="p-2.5 rounded-lg bg-white border border-amber-200/80">
                  <span className="font-extrabold text-amber-800">【112～113學年度題目】：</span>
                  <span className="text-slate-700">{currentQuestionMeta.text112_113}</span>
                </div>
                {currentQuestionMeta.text114 ? (
                  <div className="p-2.5 rounded-lg bg-[#FEF3C7]/60 border border-amber-300/80">
                    <span className="font-extrabold text-amber-950">【114學年度題目】：</span>
                    <span className="text-slate-800">{currentQuestionMeta.text114}</span>
                  </div>
                ) : (
                  <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-bold">
                    💡 此題於 114 學年度新版考評未列入計分，故僅呈現 112 ～ 113 學年度之分數變化。
                  </div>
                )}
              </div>

              <div className="bg-[#FFFBEB]/60 p-3 sm:p-5 rounded-2xl border border-amber-200">
                <div ref={questionChartRef} className="bg-white p-3.5 sm:p-5 rounded-xl">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                    <h3 className="text-sm sm:text-base font-extrabold text-[#08090B]">
                      {currentTargetDisplayName} — {currentQuestionMeta.short} 歷年變化
                    </h3>
                    {selectedTargetSchool !== 'ALL' && (
                      <button
                        onClick={() => setSelectedTargetSchool('ALL')}
                        className="no-export text-xs text-amber-950 bg-[#FEF3C7] hover:bg-amber-200 border border-amber-400 px-2.5 py-1 rounded-lg font-bold self-start sm:self-auto whitespace-nowrap"
                      >
                        ↩ 返回整個{selectedDistrict.name}平均
                      </button>
                    )}
                  </div>

                  <div className="h-60 sm:h-64">
                    {singleQuestionTrendData.some(d => d.滿意度得分 !== null) ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={singleQuestionTrendData} margin={{ top: 22, right: 20, bottom: 5, left: -10 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#fde68a" />
                          <XAxis dataKey="year" tickLine={false} tick={{ fill: '#08090B', fontSize: 12, fontWeight: 'bold' }} />
                          <YAxis
                            width={46}
                            domain={singleQuestionDomain}
                            tickLine={false}
                            tick={{ fill: '#78350f', fontSize: 12 }}
                            tickFormatter={(v) => typeof v === 'number' && !Number.isInteger(v) ? Number(v.toFixed(2)) : v}
                          />
                          <Tooltip
                            formatter={(val) => [
                              `${val ?? '無資料'} 分`,
                              !activeSingleSchoolName ? '本題區域平均滿意度' : '幼兒園本題滿意度得分'
                            ]}
                          />
                          <Legend wrapperStyle={{ fontSize: '12px', fontWeight: 700 }} />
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
                                fontSize: 11,
                                fontWeight: 'bold'
                              }}
                            />
                          )}
                          <Line
                            isAnimationActive={false}
                            type="monotone"
                            dataKey="滿意度得分"
                            name={!activeSingleSchoolName ? '本題區域平均滿意度 (0-5分)' : '幼兒園本題滿意度得分 (0-5分)'}
                            stroke="#D97706"
                            strokeWidth={3.2}
                            connectNulls
                            dot={(props) => renderShapeDot({ ...props, stroke: '#D97706' }, 'circle', 1)}
                            activeDot={{ r: 6, fill: '#F1C922', stroke: '#08090B', strokeWidth: 2 }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400 font-medium text-sm text-center px-2">
                        {activeSchool && !activeSchool.hasData
                          ? '暫無資料'
                          : activeSchoolClosedYear
                            ? `此幼兒園已於 ${activeSchoolClosedYear} 學年度停辦，尚無此題資料`
                            : '目前所選範圍尚無此題之問卷資料'}
                      </div>
                    )}
                  </div>

                  <div className="mt-5 overflow-x-auto border border-amber-200 rounded-xl export-expand">
                    {!activeSingleSchoolName ? (
                      <table className="w-full text-xs sm:text-sm text-center text-slate-700">
                        <thead className="bg-[#FEF3C7]/70 text-amber-950 font-extrabold border-b border-amber-200">
                          <tr>
                            <th className="px-3 sm:px-4 py-3 text-left border-r border-amber-200/60 whitespace-nowrap">學年度</th>
                            <th className="px-3 sm:px-4 py-3 border-r border-amber-200/60 whitespace-nowrap">納入統計幼兒園數</th>
                            <th className="px-3 sm:px-4 py-3 whitespace-nowrap">本題區域平均滿意度 (滿分 5 分)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {singleQuestionTrendData.map(row => (
                            <tr key={row.year} className="border-b border-amber-100 last:border-b-0 hover:bg-amber-50/40">
                              <td className="px-3 sm:px-4 py-3 font-bold text-left border-r border-amber-100 text-[#08090B] whitespace-nowrap">
                                {row.year}
                              </td>
                              <td className="px-3 sm:px-4 py-3 border-r border-amber-100 whitespace-nowrap">
                                {row.機構數} 間
                              </td>
                              <td className="px-3 sm:px-4 py-3 font-black text-amber-700 whitespace-nowrap">
                                {row.滿意度得分 !== null ? `${row.滿意度得分} 分` : '-'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <table className="w-full text-xs sm:text-sm text-center text-slate-700">
                        <thead className="bg-[#FEF3C7]/70 text-amber-950 font-extrabold border-b border-amber-200">
                          <tr>
                            <th className="px-3 py-3 text-left border-r border-amber-200/60 whitespace-nowrap">學年度</th>
                            <th className="px-3 py-3 text-left border-r border-amber-200/60 whitespace-nowrap">承辦法人</th>
                            <th className="px-3 py-3 border-r border-amber-200/60 whitespace-nowrap">核定／招生</th>
                            <th className="px-3 py-3 border-r border-amber-200/60 whitespace-nowrap">問卷回收率</th>
                            <th className="px-3 py-3 whitespace-nowrap">本題滿意度得分 (5分)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {singleQuestionTrendData.map(row => (
                            <tr key={row.year} className="border-b border-amber-100 last:border-b-0 hover:bg-amber-50/40">
                              <td className="px-3 py-3 font-bold text-left border-r border-amber-100 text-[#08090B] whitespace-nowrap">
                                {row.year}
                              </td>
                              <td className="px-3 py-3 text-left border-r border-amber-100 font-semibold text-amber-900">
                                {row.承辦法人}
                              </td>
                              {row.closureNote ? (
                                <td colSpan={3} className="px-3 py-3 font-bold text-rose-600 bg-rose-50/60">
                                  {row.closureNote}
                                </td>
                              ) : (
                                <>
                                  <td className="px-3 py-3 border-r border-amber-100 whitespace-nowrap">
                                    {row.核定人數 !== null ? `${row.核定人數} / ${row.招生人數} 人` : '-'}
                                  </td>
                                  <td className="px-3 py-3 border-r border-amber-100 text-[#EB5C3E] font-bold">
                                    {row.問卷回收率}
                                  </td>
                                  <td className="px-3 py-3 font-black text-amber-700 whitespace-nowrap">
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

          {/* 分頁 B：20題全覽與歷年消長 */}
          {activeTab === 'all20' && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FFFBEB] p-3.5 rounded-2xl border border-amber-200">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-amber-950">題項篩選：</span>
                  <button
                    onClick={() => setShowOnlyDeclined(false)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border transition-all ${
                      !showOnlyDeclined
                        ? 'bg-[#EA580C] text-white border-[#EA580C] shadow-sm'
                        : 'bg-white text-slate-700 border-amber-300 hover:bg-amber-50'
                    }`}
                  >
                    全部題項 ({all20ComparisonData.length})
                  </button>
                  <button
                    onClick={() => setShowOnlyDeclined(true)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border transition-all flex items-center gap-1 ${
                      showOnlyDeclined
                        ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                        : 'bg-white text-rose-600 border-rose-200 hover:bg-rose-50'
                    }`}
                  >
                    <span>▼ 僅顯示與前學年度比下降</span>
                    <span className={`px-1.5 py-0.2 rounded-full text-[11px] ${showOnlyDeclined ? 'bg-rose-500 text-white' : 'bg-rose-100 text-rose-700'}`}>
                      {declinedQuestionCount}
                    </span>
                  </button>
                </div>

                <div className="flex gap-2 ml-auto">
                  <button
                    onClick={() => exportToExcel(
                      displayedAll20Data.map(q => {
                        const fmtWithDiff = (val, diff) => {
                          if (val === null || val === undefined) return null;
                          if (diff === null || diff === undefined) return `${val}`;
                          const sign = diff > 0 ? '+' : '';
                          return `${val} (${sign}${diff.toFixed(2)})`;
                        };
                        return {
                          題項名稱: q.short,
                          '113學年度': q['113學年度'] ?? (getClosureText(activeSingleSchoolName, '113') || '-'),
                          '114學年度(與前學年度比)': q.hideIn114
                            ? '114不計分'
                            : (fmtWithDiff(q['114學年度'], q.diff113_114) ?? (getClosureText(activeSingleSchoolName, '114') || '-'))
                        };
                      }),
                      `20題全覽與消長${showOnlyDeclined ? '_僅下降題項' : ''}_${currentTargetDisplayName}`
                    )}
                    className="text-xs bg-amber-600 text-white px-3 py-1.5 rounded-lg shadow hover:bg-amber-700 font-bold whitespace-nowrap"
                  >
                    輸出 Excel
                  </button>
                  <button
                    onClick={() => exportToPNG(
                      all20TableRef,
                      `20題全覽與消長${showOnlyDeclined ? '_僅下降題項' : ''}_${currentTargetDisplayName}`
                    )}
                    className="text-xs bg-[#EA580C] text-white px-3 py-1.5 rounded-lg shadow hover:bg-[#C2410C] font-bold whitespace-nowrap"
                  >
                    輸出 PNG
                  </button>
                </div>
              </div>

              <div className="bg-[#FFFBEB]/60 p-3 sm:p-4 rounded-2xl border border-amber-200">
                <div ref={all20TableRef} className="bg-white p-3.5 sm:p-4 rounded-xl flex flex-col gap-4">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm sm:text-base font-extrabold text-[#08090B]">
                        {currentTargetDisplayName} — Q1～Q20 各題成績總覽與歷年消長
                      </h3>
                      {showOnlyDeclined && (
                        <span className="text-xs bg-rose-50 text-rose-600 border border-rose-200 px-2.5 py-0.5 rounded-full font-bold">
                          篩選中：僅顯示與前學年度比下降題項（共 {declinedQuestionCount} 題）
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      註：114學年度分數下方數字為「與前學年度比」之消長幅度（綠字 ▲ 為上升、紅字 ▼ 為下降）；Q13、Q15、Q17 於 114 學年度未列入計分。
                    </p>
                  </div>

                  <div className="overflow-x-auto border border-amber-200 rounded-xl export-expand">
                    <table className="w-full text-xs sm:text-sm text-center text-slate-700">
                      <thead className="bg-[#FEF3C7]/70 text-amber-950 font-extrabold border-b border-amber-200">
                        <tr>
                          <th className="px-3 sm:px-4 py-3 text-left border-r border-amber-200/70 whitespace-nowrap">題項名稱</th>
                          <th className="px-3 sm:px-4 py-3 border-r border-amber-200/70 whitespace-nowrap text-amber-800">
                            113學年度
                          </th>
                          <th className="px-3 sm:px-4 py-3 whitespace-nowrap text-[#B45309]">
                            114學年度
                            <div className="text-[10px] font-bold text-amber-700/80 mt-0.5">與前學年度比</div>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {displayedAll20Data.length > 0 ? (
                          displayedAll20Data.map(q => {
                            const c113 = getClosureText(activeSingleSchoolName, '113');
                            const c114 = getClosureText(activeSingleSchoolName, '114');
                            return (
                              <tr key={q.id} className="border-b border-amber-100 last:border-b-0 hover:bg-amber-50/40">
                                <td className="px-3 sm:px-4 py-2.5 font-bold text-left text-[#08090B] border-r border-amber-100 whitespace-nowrap">
                                  {q.short}
                                </td>
                                <td className="px-3 sm:px-4 py-2.5 font-bold text-[#08090B] border-r border-amber-100 align-middle">
                                  {q['113學年度'] !== null ? (
                                    q['113學年度']
                                  ) : c113 ? (
                                    <span className="text-xs text-rose-600 font-bold">{c113}</span>
                                  ) : (
                                    '-'
                                  )}
                                </td>
                                <td className="px-3 sm:px-4 py-2.5 align-middle">
                                  {q.hideIn114 ? (
                                    <span className="text-xs text-slate-400">不計分</span>
                                  ) : q['114學年度'] !== null ? (
                                    <div className="flex flex-col items-center justify-center">
                                      <span className="font-bold text-[#08090B]">{q['114學年度']}</span>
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
                          })
                        ) : (
                          <tr>
                            <td colSpan={3} className="py-8 text-amber-800 font-bold bg-amber-50/50">
                              🎉 目前所選範圍內無任何題項與前學年度比下降
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 分頁 C：區域招生與滿意度概況 */}
          {activeTab === 'overview' && (
            <div className="flex flex-col gap-5">
              {/* 圖表 1：核定與實際招生規模 */}
              <div className="bg-[#FFFBEB]/60 p-3 sm:p-4 rounded-2xl border border-amber-200">
                <div className="flex flex-wrap justify-between items-center gap-2 mb-2.5">
                  <span className="text-xs font-extrabold text-amber-900">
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
                      className="text-xs bg-amber-600 text-white px-2.5 py-1 rounded-lg shadow hover:bg-amber-700 font-bold"
                    >
                      輸出 Excel
                    </button>
                    <button
                      onClick={() => exportToPNG(overviewChartRef, `非營利招生規模_${currentTargetDisplayName}`)}
                      className="text-xs bg-[#EA580C] text-white px-2.5 py-1 rounded-lg shadow hover:bg-[#C2410C] font-bold"
                    >
                      輸出 PNG
                    </button>
                  </div>
                </div>

                <div ref={overviewChartRef} className="bg-white p-3.5 sm:p-4 rounded-xl">
                  <h3 className="text-sm font-extrabold text-[#08090B] mb-3">
                    {currentTargetDisplayName} 歷年核定招生 vs. 實際招生人數
                  </h3>
                  <div className="h-56">
                    {mainOverviewStats.some(d => d.機構數 > 0) ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={mainOverviewStats} margin={{ top: 22, right: 20, bottom: 5, left: -5 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#fde68a" />
                          <XAxis dataKey="year" tickLine={false} tick={{ fill: '#08090B', fontSize: 12, fontWeight: 'bold' }} />
                          <YAxis
                            width={50}
                            domain={overviewPeopleDomain}
                            tickLine={false}
                            tick={{ fill: '#78350f', fontSize: 11 }}
                          />
                          <Tooltip formatter={(val, name) => [`${val ?? '-'} 人`, name]} />
                          <Legend wrapperStyle={{ fontSize: '12px', fontWeight: 700 }} />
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
                                fontSize: 11,
                                fontWeight: 'bold'
                              }}
                            />
                          )}
                          <Line
                            isAnimationActive={false}
                            type="monotone"
                            dataKey="核定人數"
                            name="核定招生人數"
                            stroke="#D97706"
                            strokeWidth={3}
                            connectNulls
                            dot={(props) => renderShapeDot({ ...props, stroke: '#D97706' }, 'diamond', 1)}
                            activeDot={{ r: 6 }}
                          />
                          <Line
                            isAnimationActive={false}
                            type="monotone"
                            dataKey="招生人數"
                            name="實際招生人數"
                            stroke="#EB5C3E"
                            strokeWidth={3}
                            connectNulls
                            dot={(props) => renderShapeDot({ ...props, stroke: '#EB5C3E' }, 'circle', 1)}
                            activeDot={{ r: 6 }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-full flex items-center justify-center text-slate-400">{activeSchool && !activeSchool.hasData ? '暫無資料' : '尚無資料'}</div>
                    )}
                  </div>
                </div>
              </div>

              {/* 圖表 2：歷年家長滿意度平均分數 (5分制) */}
              <div className="bg-[#FFFBEB]/60 p-3 sm:p-4 rounded-2xl border border-amber-200">
                <div className="flex flex-wrap justify-between items-center gap-2 mb-2.5">
                  <span className="text-xs font-extrabold text-amber-900">
                    {activeSingleSchoolName ? '幼兒園歷年家長滿意度平均分數變化' : '行政區歷年家長滿意度平均分數變化'}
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
                          '回收率(%)': r.closureNote || (r.問卷回收率 ?? '-'),
                          '歷年家長滿意度平均分數(5分)': r.closureNote || (r.家長滿意度平均分數 ?? '-'),
                          家長滿意度百分制: r.closureNote || (r.家長滿意度百分制 ?? '-')
                        })),
                        `非營利家長滿意度平均分數_${currentTargetDisplayName}`
                      )}
                      className="text-xs bg-amber-600 text-white px-2.5 py-1 rounded-lg shadow hover:bg-amber-700 font-bold"
                    >
                      輸出 Excel
                    </button>
                    <button
                      onClick={() => exportToPNG(scoreChartRef, `非營利家長滿意度平均分數_${currentTargetDisplayName}`)}
                      className="text-xs bg-[#EA580C] text-white px-2.5 py-1 rounded-lg shadow hover:bg-[#C2410C] font-bold"
                    >
                      輸出 PNG
                    </button>
                  </div>
                </div>

                <div ref={scoreChartRef} className="bg-white p-3.5 sm:p-4 rounded-xl">
                  <div className="mb-3">
                    <h3 className="text-sm font-extrabold text-[#08090B]">
                      {currentTargetDisplayName} 歷年家長滿意度平均分數 (5分制)
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">
                      💡 說明：「歷年家長滿意度平均分數」為 Q1～Q20 之算術平均數（非問卷第 20 題單題分數）
                    </p>
                  </div>

                  <div className="h-52">
                    {mainOverviewStats.some(d => d.家長滿意度平均分數 !== null) ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={mainOverviewStats} margin={{ top: 22, right: 20, bottom: 5, left: -10 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#fde68a" />
                          <XAxis dataKey="year" tickLine={false} tick={{ fill: '#08090B', fontSize: 12, fontWeight: 'bold' }} />
                          <YAxis
                            width={46}
                            domain={overviewScoreDomain}
                            tickLine={false}
                            tick={{ fill: '#78350f', fontSize: 12 }}
                            tickFormatter={(v) => typeof v === 'number' && !Number.isInteger(v) ? Number(v.toFixed(2)) : v}
                          />
                          <Tooltip formatter={(val) => [`${val ?? '-'} 分`, '歷年家長滿意度平均分數']} />
                          <Legend wrapperStyle={{ fontSize: '12px', fontWeight: 700 }} />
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
                                fontSize: 11,
                                fontWeight: 'bold'
                              }}
                            />
                          )}
                          <Line
                            isAnimationActive={false}
                            type="monotone"
                            dataKey="家長滿意度平均分數"
                            name="歷年家長滿意度平均分數 (5分制)"
                            stroke="#D97706"
                            strokeWidth={3.2}
                            connectNulls
                            dot={(props) => renderShapeDot({ ...props, stroke: '#D97706' }, 'circle', 1)}
                            activeDot={{ r: 6, fill: '#F1C922', stroke: '#08090B', strokeWidth: 2 }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-full flex items-center justify-center text-slate-400">{activeSchool && !activeSchool.hasData ? '暫無資料' : '尚無家長滿意度資料'}</div>
                    )}
                  </div>

                  <div className="mt-5 overflow-x-auto border border-amber-200 rounded-xl export-expand">
                    <table className="w-full text-xs sm:text-sm text-center text-slate-700">
                      <thead className="bg-[#FEF3C7]/70 text-amber-950 font-extrabold border-b border-amber-200">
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
                          <th className="px-3 py-2.5 whitespace-nowrap">家長滿意度平均分數(5分)</th>
                          <th className="px-3 py-2.5 whitespace-nowrap">家長滿意度百分制</th>
                        </tr>
                      </thead>
                      <tbody>
                        {mainOverviewStats.map(row => (
                          <tr key={row.year} className="border-b border-amber-100 last:border-b-0 hover:bg-amber-50/40">
                            <td className="px-3 py-2.5 font-bold text-left text-[#08090B] whitespace-nowrap">{row.year}</td>
                            {activeSingleSchoolName ? (
                              <td className="px-3 py-2.5 text-left font-semibold text-amber-900">{row.承辦法人}</td>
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
                                <td className="px-3 py-2.5 text-amber-800 font-bold">{row.招生率 !== null ? `${row.招生率}%` : '-'}</td>
                                <td className="px-3 py-2.5 text-[#EB5C3E] font-bold">{row.問卷回收率 !== null ? `${row.問卷回收率}%` : '-'}</td>
                                <td className="px-3 py-2.5 text-amber-700 font-black">{row.家長滿意度平均分數 ?? '-'}</td>
                                <td className="px-3 py-2.5 font-bold text-[#08090B]">{row.家長滿意度百分制 ?? '-'}</td>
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
        </div>
      </div>
    </div>
  );
}