import React, { useState, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import TaipeiMap from './TaipeiMap';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer
} from 'recharts';

import {
  districtsMapping,
  HIDE_IN_114_IDS,
  NONPROFIT_QUESTIONS,
  RAW_YEARS,
  renderInlineSubDiff,
  calcDynamicDomainFromValues,
  renderShapeDot,
  exportToExcel,
  exportToPNG,
  MapDSubpageHeader,
  useMapDData
} from './MapD';

export default function MapD1() {
  const navigate = useNavigate();
  const { allRecords, calcTargetYearSummary } = useMapDData();

  // 右側三大分頁：'questions' | 'all20' | 'overview'
  const [activeTab, setActiveTab] = useState('questions');
  const [selectedQuestionId, setSelectedQuestionId] = useState('Q1');
  const [showOnlyDeclined, setShowOnlyDeclined] = useState(false);

  const overviewChartRef = useRef(null);
  const scoreChartRef = useRef(null);
  const questionChartRef = useRef(null);
  const all20TableRef = useRef(null);

  const cityDistrict = districtsMapping[0]; // 臺北市
  const currentTargetDisplayName = '臺北市 (全區平均)';

  // 全市有效非營利機構總數（跨年度不重複）
  const citySchoolCount = useMemo(() => {
    const namesSet = new Set();
    allRecords.forEach(r => {
      if (r.schoolName) namesSet.add(r.schoolName);
    });
    return namesSet.size;
  }, [allRecords]);

  // 全市歷年招生與家長滿意度平均概況
  const mainOverviewStats = useMemo(() => {
    return RAW_YEARS.map(yr => {
      const stat = calcTargetYearSummary(cityDistrict.name, yr);
      return {
        year: `${yr}學年度`,
        機構數: stat.count,
        核定人數: stat.approved,
        招生人數: stat.enrolled,
        招生率: stat.enrollRate,
        問卷回收率: stat.respRate,
        家長滿意度平均分數: stat.overallScore,
        家長滿意度百分制: stat.pctScore
      };
    });
  }, [cityDistrict.name, calcTargetYearSummary]);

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
      const stat = calcTargetYearSummary(cityDistrict.name, yr);
      return {
        year: `${yr}學年度`,
        機構數: stat.count,
        滿意度得分: stat.qScores[selectedQuestionId]
      };
    });
  }, [cityDistrict.name, selectedQuestionId, calcTargetYearSummary]);

  const singleQuestionDomain = useMemo(() => {
    const vals = singleQuestionTrendData.map(d => d.滿意度得分);
    return calcDynamicDomainFromValues(vals, { minLimit: 0, maxLimit: 5, decimals: 2, flatFallback: 0.05 });
  }, [singleQuestionTrendData]);

  // 20題全覽與與前學年度比消長資料（113 vs 114）
  const all20ComparisonData = useMemo(() => {
    const s113 = calcTargetYearSummary(cityDistrict.name, '113');
    const s114 = calcTargetYearSummary(cityDistrict.name, '114');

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
  }, [cityDistrict.name, calcTargetYearSummary]);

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
      {/* MapD1 專屬柔和淺黃地圖樣式：純白區界線 */}
      <style>{`
        .taipei-map-city-static svg {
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
        .taipei-map-city-static svg text {
          fill: #334155 !important;
          font-weight: 700 !important;
          paint-order: stroke;
          stroke: rgba(255, 255, 255, 0.85);
          stroke-width: 2px;
          stroke-linejoin: round;
        }
      `}</style>

      {/* 共用頂部黃色系導覽列與標題 */}
      <MapDSubpageHeader activeId="city" />

      <div className="w-full max-w-7xl grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 mb-10">
        {/* ==================== 左側面板：鎖定全臺北市淺黃色地圖展示 ==================== */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="bg-white p-4 sm:p-5 rounded-3xl shadow-sm border-2 border-[#08090B]/10 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[11px] sm:text-xs font-extrabold text-amber-700 uppercase tracking-wider block">
                CURRENT SCOPE
              </span>
              <h2 className="text-lg sm:text-xl font-black text-[#08090B] mt-0.5">
                臺北市（全區總覽）
              </h2>
            </div>
            <span className="text-xs font-extrabold text-amber-950 bg-[#FEF3C7] px-3 py-1.5 rounded-full border border-amber-400 whitespace-nowrap">
              共 {citySchoolCount} 間機構
            </span>
          </div>

          <div className="bg-white p-4 sm:p-5 rounded-3xl shadow-sm border-2 border-[#08090B]/10 flex-grow flex flex-col items-center justify-center min-h-[260px] sm:min-h-[360px] lg:min-h-[420px]">
            <div className="w-full flex items-center justify-center taipei-map-city-static pointer-events-none">
              <TaipeiMap
                selectedId="台北市"
                selectedName="臺北市"
                activeId="台北市"
                selectedDistrict={cityDistrict}
                onSelect={() => {}}
              />
            </div>
            <button
              type="button"
              onClick={() => {
                navigate('/mapD2');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="mt-3 text-xs text-amber-800 hover:text-[#EB5C3E] font-bold underline underline-offset-4 transition-colors text-center"
            >
              如需切換單一行政區或個別幼兒園，請點此前往「臺北市各行政區數據」 →
            </button>
          </div>
        </div>

        {/* ==================== 右側數據面板：三大分頁 ==================== */}
        <div className="lg:col-span-7 bg-white p-4 sm:p-6 md:p-8 rounded-3xl shadow-sm border-2 border-[#08090B]/10 flex flex-col gap-5">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between pb-4 border-b border-amber-200/70 gap-3.5">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-wider text-amber-700">
                SELECTED REGION
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-[#08090B] mt-0.5 leading-snug">
                臺北市
              </h2>
            </div>

            <div className="w-full xl:w-auto grid grid-cols-1 sm:grid-cols-3 xl:flex bg-amber-50/90 border border-amber-200 p-1 rounded-xl text-xs font-extrabold gap-1">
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
                      singleQuestionTrendData.map(r => ({
                        學年度: r.year,
                        納入統計幼兒園數: r.機構數,
                        該題全市平均滿意度: r.滿意度得分 ?? '-'
                      })),
                      `${currentTargetDisplayName}_${currentQuestionMeta.short}`
                    )}
                    className="text-xs bg-amber-600 text-white px-3 py-2 rounded-lg shadow hover:bg-amber-700 font-bold whitespace-nowrap"
                  >
                    輸出 Excel
                  </button>
                  <button
                    onClick={() => exportToPNG(questionChartRef, `${currentTargetDisplayName}_${currentQuestionMeta.short}`)}
                    className="text-xs bg-[#08090B] text-[#F1C922] px-3 py-2 rounded-lg shadow hover:bg-slate-800 font-bold whitespace-nowrap"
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
                  <h3 className="text-sm sm:text-base font-extrabold text-[#08090B] mb-4">
                    {currentTargetDisplayName} — {currentQuestionMeta.short} 歷年變化
                  </h3>

                  <div className="h-60 sm:h-64">
                    {singleQuestionTrendData.some(d => d.滿意度得分 !== null) ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={singleQuestionTrendData} margin={{ top: 20, right: 20, bottom: 5, left: -10 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#fde68a" />
                          <XAxis dataKey="year" tickLine={false} tick={{ fill: '#08090B', fontSize: 12, fontWeight: 'bold' }} />
                          <YAxis
                            width={46}
                            domain={singleQuestionDomain}
                            tickLine={false}
                            tick={{ fill: '#78350f', fontSize: 12 }}
                            tickFormatter={(v) => typeof v === 'number' && !Number.isInteger(v) ? Number(v.toFixed(2)) : v}
                          />
                          <Tooltip formatter={(val) => [`${val ?? '無資料'} 分`, '本題全市平均滿意度']} />
                          <Legend wrapperStyle={{ fontSize: '12px', fontWeight: 700 }} />
                          <Line
                            isAnimationActive={false}
                            type="monotone"
                            dataKey="滿意度得分"
                            name="本題全市平均滿意度 (0-5分)"
                            stroke="#D97706"
                            strokeWidth={3.2}
                            connectNulls
                            dot={(props) => renderShapeDot({ ...props, stroke: '#D97706' }, 'circle', 1)}
                            activeDot={{ r: 6, fill: '#F1C922', stroke: '#08090B', strokeWidth: 2 }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400 font-medium text-sm">
                        目前尚無此題之問卷資料
                      </div>
                    )}
                  </div>

                  <div className="mt-5 overflow-x-auto border border-amber-200 rounded-xl export-expand">
                    <table className="w-full text-xs sm:text-sm text-center text-slate-700">
                      <thead className="bg-[#FEF3C7]/70 text-amber-950 font-extrabold border-b border-amber-200">
                        <tr>
                          <th className="px-3 sm:px-4 py-3 text-left border-r border-amber-200/60 whitespace-nowrap">學年度</th>
                          <th className="px-3 sm:px-4 py-3 border-r border-amber-200/60 whitespace-nowrap">納入統計幼兒園數</th>
                          <th className="px-3 sm:px-4 py-3 whitespace-nowrap">本題全市平均滿意度 (滿分 5 分)</th>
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
                        ? 'bg-[#08090B] text-[#F1C922] border-[#08090B] shadow-sm'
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
                          '113學年度': q['113學年度'] ?? '-',
                          '114學年度(與前學年度比)': q.hideIn114
                            ? '114不計分'
                            : (fmtWithDiff(q['114學年度'], q.diff113_114) ?? '-')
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
                    className="text-xs bg-[#08090B] text-[#F1C922] px-3 py-1.5 rounded-lg shadow hover:bg-slate-800 font-bold whitespace-nowrap"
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
                          displayedAll20Data.map(q => (
                            <tr key={q.id} className="border-b border-amber-100 last:border-b-0 hover:bg-amber-50/40">
                              <td className="px-3 sm:px-4 py-2.5 font-bold text-left text-[#08090B] border-r border-amber-100 whitespace-nowrap">
                                {q.short}
                              </td>
                              <td className="px-3 sm:px-4 py-2.5 font-bold text-[#08090B] border-r border-amber-100 align-middle">
                                {q['113學年度'] !== null ? q['113學年度'] : '-'}
                              </td>
                              <td className="px-3 sm:px-4 py-2.5 align-middle">
                                {q.hideIn114 ? (
                                  <span className="text-xs text-slate-400">不計分</span>
                                ) : q['114學年度'] !== null ? (
                                  <div className="flex flex-col items-center justify-center">
                                    <span className="font-bold text-[#08090B]">{q['114學年度']}</span>
                                    {renderInlineSubDiff(q.diff113_114)}
                                  </div>
                                ) : (
                                  '-'
                                )}
                              </td>
                            </tr>
                          ))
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
                    全市核定與實際招生規模
                  </span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => exportToExcel(
                        mainOverviewStats.map(({ year, 機構數, 核定人數, 招生人數, 招生率 }) => ({
                          學年度: year,
                          幼兒園數: 機構數,
                          核定人數: 核定人數 ?? '-',
                          招生人數: 招生人數 ?? '-',
                          '招生率(%)': 招生率 ?? '-'
                        })),
                        `非營利招生規模_${currentTargetDisplayName}`
                      )}
                      className="text-xs bg-amber-600 text-white px-2.5 py-1 rounded-lg shadow hover:bg-amber-700 font-bold"
                    >
                      輸出 Excel
                    </button>
                    <button
                      onClick={() => exportToPNG(overviewChartRef, `非營利招生規模_${currentTargetDisplayName}`)}
                      className="text-xs bg-[#08090B] text-[#F1C922] px-2.5 py-1 rounded-lg shadow hover:bg-slate-800 font-bold"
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
                        <LineChart data={mainOverviewStats} margin={{ top: 20, right: 20, bottom: 5, left: -5 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#fde68a" />
                          <XAxis dataKey="year" tickLine={false} tick={{ fill: '#08090B', fontSize: 12, fontWeight: 'bold' }} />
                          <YAxis
                            width={52}
                            domain={overviewPeopleDomain}
                            tickLine={false}
                            tick={{ fill: '#78350f', fontSize: 11 }}
                          />
                          <Tooltip formatter={(val, name) => [`${val ?? '-'} 人`, name]} />
                          <Legend wrapperStyle={{ fontSize: '12px', fontWeight: 700 }} />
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
                      <div className="h-full flex items-center justify-center text-slate-400">尚無資料</div>
                    )}
                  </div>
                </div>
              </div>

              {/* 圖表 2：歷年家長滿意度平均分數 (5分制) */}
              <div className="bg-[#FFFBEB]/60 p-3 sm:p-4 rounded-2xl border border-amber-200">
                <div className="flex flex-wrap justify-between items-center gap-2 mb-2.5">
                  <span className="text-xs font-extrabold text-amber-900">
                    全市歷年家長滿意度平均分數變化
                  </span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => exportToExcel(
                        mainOverviewStats.map(r => ({
                          學年度: r.year,
                          幼兒園數: r.機構數,
                          核定人數: r.核定人數 ?? '-',
                          招生人數: r.招生人數 ?? '-',
                          '招生率(%)': r.招生率 ?? '-',
                          '回收率(%)': r.問卷回收率 ?? '-',
                          '歷年家長滿意度平均分數(5分)': r.家長滿意度平均分數 ?? '-',
                          家長滿意度百分制: r.家長滿意度百分制 ?? '-'
                        })),
                        `非營利家長滿意度平均分數_${currentTargetDisplayName}`
                      )}
                      className="text-xs bg-amber-600 text-white px-2.5 py-1 rounded-lg shadow hover:bg-amber-700 font-bold"
                    >
                      輸出 Excel
                    </button>
                    <button
                      onClick={() => exportToPNG(scoreChartRef, `非營利家長滿意度平均分數_${currentTargetDisplayName}`)}
                      className="text-xs bg-[#08090B] text-[#F1C922] px-2.5 py-1 rounded-lg shadow hover:bg-slate-800 font-bold"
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
                        <LineChart data={mainOverviewStats} margin={{ top: 20, right: 20, bottom: 5, left: -10 }}>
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
                      <div className="h-full flex items-center justify-center text-slate-400">尚無家長滿意度資料</div>
                    )}
                  </div>

                  <div className="mt-5 overflow-x-auto border border-amber-200 rounded-xl export-expand">
                    <table className="w-full text-xs sm:text-sm text-center text-slate-700">
                      <thead className="bg-[#FEF3C7]/70 text-amber-950 font-extrabold border-b border-amber-200">
                        <tr>
                          <th className="px-3 py-2.5 text-left whitespace-nowrap">學年度</th>
                          <th className="px-3 py-2.5 whitespace-nowrap">幼兒園數</th>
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
                            <td className="px-3 py-2.5">{row.機構數}</td>
                            <td className="px-3 py-2.5">{row.核定人數 ?? '-'}</td>
                            <td className="px-3 py-2.5">{row.招生人數 ?? '-'}</td>
                            <td className="px-3 py-2.5 text-amber-800 font-bold">{row.招生率 !== null ? `${row.招生率}%` : '-'}</td>
                            <td className="px-3 py-2.5 text-[#EB5C3E] font-bold">{row.問卷回收率 !== null ? `${row.問卷回收率}%` : '-'}</td>
                            <td className="px-3 py-2.5 text-amber-700 font-black">{row.家長滿意度平均分數 ?? '-'}</td>
                            <td className="px-3 py-2.5 font-bold text-[#08090B]">{row.家長滿意度百分制 ?? '-'}</td>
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