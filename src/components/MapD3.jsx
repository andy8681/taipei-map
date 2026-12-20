import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, ReferenceLine
} from 'recharts';

import {
  HIDE_IN_114_IDS,
  NONPROFIT_QUESTIONS,
  RAW_YEARS,
  norm,
  groupConsecutiveOrgYears,
  renderInlineSubDiff,
  calcDynamicDomainFromValues,
  renderShapeDot,
  exportToExcel,
  exportToPNG,
  MapDSubpageHeader,
  useMapDData
} from './MapD';

export default function MapD3() {
  const {
    allSchools,
    getSchoolByKey,
    allRecords,
    schoolClosureYearMap,
    getClosureText,
    normalizedOrgRecords,
    schoolOrgHistoryMap,
    getRecordQuestionScore,
    calcTargetYearSummary
  } = useMapDData();

  // 法人檢索與幼兒園選擇狀態
  const [orgSearchText, setOrgSearchText] = useState('');
  const [selectedOrgName, setSelectedOrgName] = useState('ALL');
  const [orgSelectedSchool, setOrgSelectedSchool] = useState('');

  // 右側三大分頁：'questions' | 'all20' | 'overview'
  const [activeTab, setActiveTab] = useState('questions');
  const [selectedQuestionId, setSelectedQuestionId] = useState('Q1');
  const [showOnlyDeclined, setShowOnlyDeclined] = useState(false);

  const rightPanelRef = useRef(null);
  const overviewChartRef = useRef(null);
  const scoreChartRef = useRef(null);
  const questionChartRef = useRef(null);
  const all20TableRef = useRef(null);

  // 依搜尋字詞過濾承辦法人下拉清單
  const filteredOrgList = useMemo(() => {
    const set = new Set(normalizedOrgRecords.map(d => d.orgName));
    const list = Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-Hant'));
    if (!orgSearchText.trim()) return list;
    const kw = norm(orgSearchText);
    return list.filter(org => norm(org).includes(kw));
  }, [normalizedOrgRecords, orgSearchText]);

  const hasNoDataSchools = useMemo(
    () => allSchools.some(school => !school.hasData),
    [allSchools]
  );

  // 依承辦法人下拉選單與關鍵字過濾旗下幼兒園（以幼兒園 key 區隔）
  const filteredSchoolsByOrg = useMemo(() => {
    const kw = norm(orgSearchText);
    const orgYearsByKey = {};
    normalizedOrgRecords.forEach(rec => {
      if (!orgYearsByKey[rec.schoolKey]) orgYearsByKey[rec.schoolKey] = [];
      orgYearsByKey[rec.schoolKey].push({ year: rec.cleanYear, orgName: rec.orgName });
    });

    return allSchools
      .filter(school => {
        const orgYears = orgYearsByKey[school.key] || [];
        const matchDropdown =
          selectedOrgName === 'ALL' ||
          (selectedOrgName === '__NO_DATA__'
            ? !school.hasData
            : orgYears.some(o => norm(o.orgName) === norm(selectedOrgName)));
        if (!matchDropdown) return false;
        if (!kw) return true;
        return (
          norm(school.name).includes(kw) ||
          (school.id && norm(school.id).includes(kw)) ||
          school.aliases.some(a => norm(a).includes(kw)) ||
          orgYears.some(o => norm(o.orgName).includes(kw)) ||
          (!school.hasData && norm('暫無資料').includes(kw))
        );
      })
      .map(school => ({
        key: school.key,
        schoolId: school.id,
        schoolName: school.name,
        district: school.district,
        hasData: school.hasData,
        groupedOrgs: groupConsecutiveOrgYears(orgYearsByKey[school.key] || [])
      }))
      .sort((a, b) => a.schoolName.localeCompare(b.schoolName, 'zh-Hant'));
  }, [allSchools, normalizedOrgRecords, selectedOrgName, orgSearchText]);

  // 當篩選結果變動時，預設自動選中第一間符合之幼兒園
  useEffect(() => {
    if (filteredSchoolsByOrg.length > 0) {
      const exists = filteredSchoolsByOrg.some(s => s.key === orgSelectedSchool);
      if (!exists) {
        setOrgSelectedSchool(filteredSchoolsByOrg[0].key);
      }
    } else {
      setOrgSelectedSchool('');
    }
  }, [filteredSchoolsByOrg, orgSelectedSchool]);

  const handleSelectSchoolCard = (schoolKey) => {
    setOrgSelectedSchool(schoolKey);
    // 手機與平板直向時，點選左側幼兒園後平滑捲動至下方數據面板
    if (typeof window !== 'undefined' && window.innerWidth < 1024 && rightPanelRef.current) {
      setTimeout(() => {
        rightPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    }
  };

  // orgSelectedSchool 存幼兒園 key（幼兒園ID，無 ID 者為內部 key）
  const activeSchool = useMemo(() => {
    return orgSelectedSchool ? getSchoolByKey(orgSelectedSchool) : null;
  }, [orgSelectedSchool, getSchoolByKey]);

  const activeSingleSchoolName = activeSchool ? activeSchool.name : '__NONE__';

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

  const rightPanelHeaderTitle = useMemo(() => {
    return activeSingleSchoolName && activeSingleSchoolName !== '__NONE__'
      ? activeSingleSchoolName
      : '請從左側選擇幼兒園';
  }, [activeSingleSchoolName]);

  const currentTargetDisplayName = useMemo(() => {
    return activeSingleSchoolName && activeSingleSchoolName !== '__NONE__'
      ? activeSingleSchoolName
      : '未選擇幼兒園';
  }, [activeSingleSchoolName]);

  // 幼兒園歷年招生與家長滿意度概況
  const mainOverviewStats = useMemo(() => {
    if (!activeSingleSchoolName || activeSingleSchoolName === '__NONE__') return [];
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
  }, [activeSingleSchoolName, activeSchool, allRecords, activeSchoolOrgByYear, getClosureText]);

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
      const schoolRec = activeSingleSchoolName === '__NONE__'
        ? null
        : allRecords.find(r => r.cleanYear === yr && activeSchool && r.schoolKey === activeSchool.key);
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
    });
  }, [
    selectedQuestionId,
    activeSingleSchoolName,
    activeSchool,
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
    const targetKey = activeSchool ? activeSchool.key : null;
    const s113 = targetKey ? calcTargetYearSummary(targetKey, '113') : null;
    const s114 = targetKey ? calcTargetYearSummary(targetKey, '114') : null;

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
  }, [activeSchool, calcTargetYearSummary]);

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
      {/* 共用頂部黃色系導覽列與標題 */}
      <MapDSubpageHeader activeId="org" />

      <div className="w-full max-w-7xl grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 mb-10">
        {/* ==================== 左側面板：依承辦法人關鍵字或清單檢索幼兒園 ==================== */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="bg-white p-4 sm:p-5 rounded-3xl shadow-sm border-2 border-[#08090B]/10 flex flex-col gap-4 flex-grow">
            <div className="flex items-center justify-between gap-2 flex-wrap border-b border-amber-200/70 pb-3">
              <label className="text-xs font-extrabold text-amber-800 uppercase tracking-wider">
                依承辦法人查詢幼兒園
              </label>
              <span className="text-xs font-extrabold text-amber-950 bg-[#FEF3C7] px-3 py-1 rounded-full border border-amber-400">
                符合幼兒園：{filteredSchoolsByOrg.length} 間
              </span>
            </div>

            {/* 1. 關鍵字搜尋 */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold text-slate-700">
                1. 關鍵字搜尋（可輸入法人名稱或幼兒園新舊名稱）：
              </label>
              <div className="relative flex items-center">
                <input
                  type="text"
                  value={orgSearchText}
                  onChange={(e) => {
                    setOrgSearchText(e.target.value);
                    setSelectedOrgName('ALL');
                  }}
                  placeholder="例如：公共托育、實踐大學、三民、瑠公..."
                  className="w-full pl-3.5 pr-16 py-2.5 border border-amber-300 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#F1C922] bg-[#FFFBEB]/60 font-medium text-[#08090B]"
                />
                {(orgSearchText || selectedOrgName !== 'ALL') && (
                  <button
                    onClick={() => {
                      setOrgSearchText('');
                      setSelectedOrgName('ALL');
                    }}
                    className="absolute right-2 text-xs bg-[#FEF3C7] hover:bg-amber-300 text-amber-950 border border-amber-400 px-2.5 py-1 rounded-lg font-extrabold transition-colors"
                  >
                    清除
                  </button>
                )}
              </div>
            </div>

            {/* 2. 下拉清單選擇承辦法人 */}
            <div className="flex flex-col gap-1.5 min-w-0">
              <label className="text-xs font-bold text-slate-700">
                2. 或從清單選擇承辦法人（共 {filteredOrgList.length} 個法人）：
              </label>
              <select
                value={selectedOrgName}
                onChange={(e) => setSelectedOrgName(e.target.value)}
                className="w-full min-w-0 p-2.5 border border-amber-300 rounded-xl text-xs sm:text-sm font-bold text-[#08090B] bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-[#F1C922]"
              >
                <option value="ALL">📋 全部承辦法人</option>
                {hasNoDataSchools && (
                  <option value="__NO_DATA__">🗂️ 暫無資料（無承辦法人紀錄）</option>
                )}
                {filteredOrgList.map(org => (
                  <option key={org} value={org}>{org}</option>
                ))}
              </select>
            </div>

            {/* 3. 符合條件之幼兒園卡片清單 */}
            <div className="flex flex-col gap-2 flex-grow min-h-[260px] sm:min-h-[340px]">
              <label className="text-xs font-bold text-slate-700">
                3. 點選幼兒園檢視歷年滿意度與招生資料：
              </label>
              <div className="flex flex-col gap-2.5 overflow-y-auto max-h-[360px] sm:max-h-[460px] pr-1 pb-1">
                {filteredSchoolsByOrg.length > 0 ? (
                  filteredSchoolsByOrg.map(item => {
                    const isSelected = orgSelectedSchool === item.key;
                    const closedYr = schoolClosureYearMap[item.key];

                    return (
                      <button
                        key={item.key}
                        onClick={() => handleSelectSchoolCard(item.key)}
                        className={`text-left p-3.5 rounded-2xl transition-all flex flex-col gap-1.5 ${
                          isSelected
                            ? 'bg-[#F1C922] text-[#08090B] border-2 border-[#08090B] shadow-[3px_3px_0px_#08090B]'
                            : 'bg-[#FFFBEB]/60 hover:bg-[#FEF3C7]/80 text-[#08090B] border border-amber-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 flex-wrap">
                          <span className="font-black text-xs sm:text-sm break-words leading-snug">
                            {item.schoolName}
                          </span>
                          <div className="flex items-center gap-1 flex-wrap">
                            {closedYr && (
                              <span
                                className={`text-[11px] px-2 py-0.5 rounded-full font-extrabold whitespace-nowrap ${
                                  isSelected ? 'bg-rose-600 text-white' : 'bg-rose-100 text-rose-700'
                                }`}
                              >
                                已於{closedYr}學年度停辦
                              </span>
                            )}
                            {item.district && (
                              <span
                                className={`text-[11px] px-2 py-0.5 rounded-full font-extrabold whitespace-nowrap ${
                                  isSelected
                                    ? 'bg-[#EA580C] text-white'
                                    : 'bg-white text-amber-950 border border-amber-300'
                                }`}
                              >
                                {item.district}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-col gap-0.5">
                          <span className={`text-xs font-semibold ${isSelected ? 'text-[#08090B]/85' : 'text-slate-600'}`}>
                            幼兒園ID：{item.schoolId || '—'}
                          </span>
                          {!item.hasData && (
                            <span className={`text-xs font-semibold ${isSelected ? 'text-[#08090B]/85' : 'text-slate-600'}`}>
                              暫無資料
                            </span>
                          )}
                          {item.groupedOrgs.map((g, gIdx) => (
                            <span
                              key={gIdx}
                              className={`text-xs font-semibold break-words ${
                                isSelected ? 'text-[#08090B]/85' : 'text-slate-600'
                              }`}
                            >
                              🏢 {g.yearRangeText}：{g.orgName}
                            </span>
                          ))}
                        </div>
                      </button>
                    );
                  })
                ) : (
                  <div className="flex-grow flex items-center justify-center text-slate-400 text-xs sm:text-sm border border-dashed border-amber-300 rounded-2xl p-6 text-center bg-[#FFFBEB]/40">
                    查無符合條件之承辦法人或幼兒園
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ==================== 右側數據面板：所選幼兒園三大分頁 ==================== */}
        <div
          ref={rightPanelRef}
          className="lg:col-span-7 bg-white p-4 sm:p-6 md:p-8 rounded-3xl shadow-sm border-2 border-[#08090B]/10 flex flex-col gap-5"
        >
          <div className="flex flex-col xl:flex-row xl:items-center justify-between pb-4 border-b border-amber-200/70 gap-3.5">
            <div className="min-w-0">
              <span className="text-xs font-extrabold uppercase tracking-wider text-amber-700">
                SELECTED PRESCHOOL BY ORGANIZATION
              </span>
              <h2 className="text-lg sm:text-2xl font-black text-[#08090B] mt-0.5 leading-snug break-words">
                {rightPanelHeaderTitle}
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
                      <span className="text-xs bg-[#FEF3C7] text-amber-950 border border-amber-300 px-2.5 py-0.5 rounded-full font-bold break-words">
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

            <div className="w-full xl:w-auto grid grid-cols-1 sm:grid-cols-3 xl:flex bg-amber-50/90 border border-amber-200 p-1 rounded-xl text-xs font-extrabold gap-1 self-start xl:self-center shrink-0">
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
                幼兒園招生與滿意度概況
              </button>
            </div>
          </div>

          {/* 分頁 A：逐題滿意度變化 */}
          {activeTab === 'questions' && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="flex-1 w-full min-w-0">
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
                      singleQuestionTrendData.map(r => ({
                        學年度: r.year,
                        承辦法人: r.承辦法人,
                        核定人數: r.closureNote || (r.核定人數 ?? '-'),
                        招生人數: r.closureNote || (r.招生人數 ?? '-'),
                        問卷回收率: r.closureNote || r.問卷回收率,
                        本題滿意度得分: r.closureNote || (r.滿意度得分 ?? '-')
                      })),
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
                  <h3 className="text-sm sm:text-base font-extrabold text-[#08090B] mb-4 break-words">
                    {currentTargetDisplayName} — {currentQuestionMeta.short} 歷年變化
                  </h3>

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
                          <Tooltip formatter={(val) => [`${val ?? '無資料'} 分`, '幼兒園本題滿意度得分']} />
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
                            name="幼兒園本題滿意度得分 (0-5分)"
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
                        {activeSingleSchoolName === '__NONE__'
                          ? '請先從左側清單選擇一間幼兒園'
                          : activeSchool && !activeSchool.hasData
                            ? '暫無資料'
                            : activeSchoolClosedYear
                              ? `此幼兒園已於 ${activeSchoolClosedYear} 學年度停辦，尚無此題資料`
                              : '目前所選幼兒園尚無此題之問卷資料'}
                      </div>
                    )}
                  </div>

                  <div className="mt-5 overflow-x-auto border border-amber-200 rounded-xl export-expand">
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
                            <td className="px-3 py-3 text-left border-r border-amber-100 font-semibold text-amber-900 min-w-[140px]">
                              {row.承辦法人}
                            </td>
                            {row.closureNote ? (
                              <td colSpan={3} className="px-3 py-3 font-bold text-rose-600 bg-rose-50/60 whitespace-nowrap">
                                {row.closureNote}
                              </td>
                            ) : (
                              <>
                                <td className="px-3 py-3 border-r border-amber-100 whitespace-nowrap">
                                  {row.核定人數 !== null ? `${row.核定人數} / ${row.招生人數} 人` : '-'}
                                </td>
                                <td className="px-3 py-3 border-r border-amber-100 text-[#EB5C3E] font-bold whitespace-nowrap">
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
                      <h3 className="text-sm sm:text-base font-extrabold text-[#08090B] break-words">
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
                              🎉 目前所選幼兒園無任何題項與前學年度比下降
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

          {/* 分頁 C：幼兒園招生與滿意度概況 */}
          {activeTab === 'overview' && (
            <div className="flex flex-col gap-5">
              {/* 圖表 1：幼兒園核定與實際招生規模 */}
              <div className="bg-[#FFFBEB]/60 p-3 sm:p-4 rounded-2xl border border-amber-200">
                <div className="flex flex-wrap justify-between items-center gap-2 mb-2.5">
                  <span className="text-xs font-extrabold text-amber-900">
                    幼兒園核定與實際招生規模
                  </span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => exportToExcel(
                        mainOverviewStats.map(({ year, 承辦法人, 核定人數, 招生人數, 招生率, closureNote }) => ({
                          學年度: year,
                          承辦法人,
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
                  <h3 className="text-sm font-extrabold text-[#08090B] mb-3 break-words">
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
                      <div className="h-full flex items-center justify-center text-slate-400 text-sm">
                        {activeSingleSchoolName === '__NONE__' ? '請先從左側清單選擇幼兒園' : (activeSchool && !activeSchool.hasData ? '暫無資料' : '尚無招生資料')}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 圖表 2：歷年家長滿意度平均分數 (5分制) */}
              <div className="bg-[#FFFBEB]/60 p-3 sm:p-4 rounded-2xl border border-amber-200">
                <div className="flex flex-wrap justify-between items-center gap-2 mb-2.5">
                  <span className="text-xs font-extrabold text-amber-900">
                    幼兒園歷年家長滿意度平均分數變化
                  </span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => exportToExcel(
                        mainOverviewStats.map(r => ({
                          學年度: r.year,
                          承辦法人: r.承辦法人,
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
                    <h3 className="text-sm font-extrabold text-[#08090B] break-words">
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
                      <div className="h-full flex items-center justify-center text-slate-400 text-sm">
                        {activeSchool && !activeSchool.hasData ? '暫無資料' : '尚無家長滿意度資料'}
                      </div>
                    )}
                  </div>

                  <div className="mt-5 overflow-x-auto border border-amber-200 rounded-xl export-expand">
                    <table className="w-full text-xs sm:text-sm text-center text-slate-700">
                      <thead className="bg-[#FEF3C7]/70 text-amber-950 font-extrabold border-b border-amber-200">
                        <tr>
                          <th className="px-3 py-2.5 text-left whitespace-nowrap">學年度</th>
                          <th className="px-3 py-2.5 text-left whitespace-nowrap">承辦法人</th>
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
                            <td className="px-3 py-2.5 text-left font-semibold text-amber-900 min-w-[140px]">{row.承辦法人}</td>
                            {row.closureNote ? (
                              <td colSpan={6} className="px-3 py-2.5 font-bold text-rose-600 bg-rose-50/60 whitespace-nowrap">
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