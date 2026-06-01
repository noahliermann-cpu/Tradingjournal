import { useState, useMemo } from "react";

const SETUP_TYPES = ["Breakout", "Pullback", "Reversal", "Range", "News", "Sonstiges"];
const SYMBOLS = ["EUR/USD", "GBP/USD", "USD/JPY", "XAU/USD", "BTC/EUR", "ETH/EUR", "US30", "NAS100", "DAX", "Sonstiges"];

const initialTrades = [
  { id: 1, date: "2026-05-28", symbol: "EUR/USD", direction: "LONG", result: 85.50, notes: "Sauberer Breakout", setup: "Breakout" },
  { id: 2, date: "2026-05-27", symbol: "XAU/USD", direction: "SHORT", result: -42.00, notes: "Stop zu eng gesetzt", setup: "Reversal" },
  { id: 3, date: "2026-05-26", symbol: "NAS100", direction: "LONG", result: 210.00, notes: "Starker Trend", setup: "Pullback" },
  { id: 4, date: "2026-05-22", symbol: "BTC/EUR", direction: "LONG", result: -65.00, notes: "", setup: "Breakout" },
  { id: 5, date: "2026-05-20", symbol: "GBP/USD", direction: "SHORT", result: 38.75, notes: "News-Trade", setup: "News" },
];

function fmt(val) {
  const abs = Math.abs(val).toFixed(2);
  return (val >= 0 ? "+" : "−") + abs + " €";
}

function fmtDate(dateStr) {
  const d = new Date(dateStr);
  return d.toLocaleDateString("de-DE", { day: "2-digit", month: "short", year: "numeric" });
}

function getDaysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfMonth(year, month) {
  let d = new Date(year, month, 1).getDay();
  return d === 0 ? 6 : d - 1; // Mo=0
}

const MONTH_NAMES = ["Januar","Februar","März","April","Mai","Juni","Juli","August","September","Oktober","November","Dezember"];
const DAY_NAMES = ["Mo","Di","Mi","Do","Fr","Sa","So"];

export default function TradingJournal() {
  const [trades, setTrades] = useState(initialTrades);
  const [activeTab, setActiveTab] = useState("kalender");
  const [showModal, setShowModal] = useState(false);
  const [editingTrade, setEditingTrade] = useState(null);
  const [calDate, setCalDate] = useState({ year: 2026, month: 4 }); // May 2026
  const [startBalance, setStartBalance] = useState(1000);
  const [form, setForm] = useState({ date: new Date().toISOString().slice(0,10), symbol: "EUR/USD", direction: "LONG", result: "", notes: "", setup: "Breakout" });
  const [filterMonth, setFilterMonth] = useState("all");

  const openNew = () => {
    setForm({ date: new Date().toISOString().slice(0,10), symbol: "EUR/USD", direction: "LONG", result: "", notes: "", setup: "Breakout" });
    setEditingTrade(null);
    setShowModal(true);
  };

  const openEdit = (trade) => {
    setForm({ ...trade, result: String(trade.result) });
    setEditingTrade(trade.id);
    setShowModal(true);
  };

  const saveTrade = () => {
    if (!form.date || !form.result) return;
    const parsed = parseFloat(form.result);
    if (isNaN(parsed)) return;
    if (editingTrade) {
      setTrades(t => t.map(tr => tr.id === editingTrade ? { ...form, result: parsed, id: editingTrade } : tr));
    } else {
      setTrades(t => [...t, { ...form, result: parsed, id: Date.now() }]);
    }
    setShowModal(false);
  };

  const deleteTrade = (id) => setTrades(t => t.filter(tr => tr.id !== id));

  // CSV Export
  const exportCSV = () => {
    const header = "id,date,symbol,direction,result,setup,notes";
    const rows = trades.map(t =>
      `${t.id},${t.date},${t.symbol},${t.direction},${t.result},${t.setup},"${(t.notes || "").replace(/"/g, '""')}"`
    );
    const csv = [header, ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `trading-journal-${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // CSV Import
  const [importError, setImportError] = useState("");
  const [importSuccess, setImportSuccess] = useState("");
  const importCSV = (e) => {
    setImportError("");
    setImportSuccess("");
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const lines = ev.target.result.trim().split("\n");
        if (lines.length < 2) { setImportError("Datei leer oder ungültig."); return; }
        const header = lines[0].split(",");
        const idxDate = header.indexOf("date");
        const idxSym = header.indexOf("symbol");
        const idxDir = header.indexOf("direction");
        const idxRes = header.indexOf("result");
        const idxSetup = header.indexOf("setup");
        const idxNotes = header.indexOf("notes");
        if (idxDate < 0 || idxSym < 0 || idxDir < 0 || idxRes < 0) {
          setImportError("Ungültiges Format. Benötigt: date, symbol, direction, result");
          return;
        }
        const imported = [];
        for (let i = 1; i < lines.length; i++) {
          const line = lines[i];
          // handle quoted fields
          const cols = [];
          let inQ = false, cur = "";
          for (let c = 0; c < line.length; c++) {
            if (line[c] === '"') { inQ = !inQ; continue; }
            if (line[c] === "," && !inQ) { cols.push(cur); cur = ""; continue; }
            cur += line[c];
          }
          cols.push(cur);
          const result = parseFloat(cols[idxRes]);
          if (!cols[idxDate] || isNaN(result)) continue;
          imported.push({
            id: Date.now() + i,
            date: cols[idxDate].trim(),
            symbol: cols[idxSym]?.trim() || "Sonstiges",
            direction: cols[idxDir]?.trim() || "LONG",
            result,
            setup: cols[idxSetup]?.trim() || "Sonstiges",
            notes: cols[idxNotes]?.trim() || "",
          });
        }
        if (imported.length === 0) { setImportError("Keine gültigen Trades gefunden."); return; }
        setTrades(t => {
          const existingIds = new Set(t.map(tr => tr.date + tr.symbol + tr.result));
          const newOnes = imported.filter(tr => !existingIds.has(tr.date + tr.symbol + tr.result));
          return [...t, ...newOnes];
        });
        setImportSuccess(`${imported.length} Trades importiert!`);
      } catch {
        setImportError("Fehler beim Lesen der Datei.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  // Stats
  const stats = useMemo(() => {
    const wins = trades.filter(t => t.result > 0);
    const losses = trades.filter(t => t.result < 0);
    const totalPnL = trades.reduce((a, t) => a + t.result, 0);
    const winRate = trades.length ? (wins.length / trades.length) * 100 : 0;
    const avgWin = wins.length ? wins.reduce((a,t) => a+t.result,0)/wins.length : 0;
    const avgLoss = losses.length ? losses.reduce((a,t) => a+t.result,0)/losses.length : 0;
    const bestTrade = trades.length ? trades.reduce((a,t) => t.result > a.result ? t : a, trades[0]) : null;
    const worstTrade = trades.length ? trades.reduce((a,t) => t.result < a.result ? t : a, trades[0]) : null;
    const currentBalance = startBalance + totalPnL;

    // Drawdown
    let peak = startBalance, maxDD = 0, running = startBalance;
    const sorted = [...trades].sort((a,b) => a.date.localeCompare(b.date));
    sorted.forEach(t => {
      running += t.result;
      if (running > peak) peak = running;
      const dd = peak - running;
      if (dd > maxDD) maxDD = dd;
    });

    // Symbol breakdown
    const symbolMap = {};
    trades.forEach(t => {
      if (!symbolMap[t.symbol]) symbolMap[t.symbol] = { pnl: 0, count: 0 };
      symbolMap[t.symbol].pnl += t.result;
      symbolMap[t.symbol].count++;
    });

    // Daily PnL for chart
    const dailyMap = {};
    sorted.forEach(t => {
      dailyMap[t.date] = (dailyMap[t.date] || 0) + t.result;
    });

    return { wins: wins.length, losses: losses.length, totalPnL, winRate, avgWin, avgLoss, bestTrade, worstTrade, currentBalance, maxDD, symbolMap, dailyMap };
  }, [trades, startBalance]);

  // Calendar
  const calTradeMap = useMemo(() => {
    const map = {};
    trades.forEach(t => {
      if (!map[t.date]) map[t.date] = 0;
      map[t.date] += t.result;
    });
    return map;
  }, [trades]);

  const daysInMonth = getDaysInMonth(calDate.year, calDate.month);
  const firstDay = getFirstDayOfMonth(calDate.year, calDate.month);

  // Journal filter
  const filteredTrades = useMemo(() => {
    if (filterMonth === "all") return [...trades].sort((a,b) => b.date.localeCompare(a.date));
    return [...trades].filter(t => t.date.startsWith(filterMonth)).sort((a,b) => b.date.localeCompare(a.date));
  }, [trades, filterMonth]);

  const months = useMemo(() => {
    const set = new Set(trades.map(t => t.date.slice(0,7)));
    return Array.from(set).sort().reverse();
  }, [trades]);

  // Equity curve data
  const equityCurve = useMemo(() => {
    const sorted = [...trades].sort((a,b) => a.date.localeCompare(b.date));
    let bal = startBalance;
    const points = [{ label: "Start", val: bal }];
    sorted.forEach(t => {
      bal += t.result;
      points.push({ label: t.date.slice(5), val: bal });
    });
    return points;
  }, [trades, startBalance]);

  const minEq = Math.min(...equityCurve.map(p => p.val));
  const maxEq = Math.max(...equityCurve.map(p => p.val));
  const eqRange = maxEq - minEq || 1;
  const chartH = 120;
  const chartW = 340;

  return (
    <div style={{
      minHeight: "100vh",
      background: "#0a0c10",
      color: "#e8eaf0",
      fontFamily: "'DM Mono', 'Courier New', monospace",
      maxWidth: 480,
      margin: "0 auto",
      paddingBottom: 80,
      position: "relative",
    }}>
      {/* Header */}
      <div style={{
        padding: "24px 20px 12px",
        borderBottom: "1px solid #1e2230",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        background: "linear-gradient(180deg, #0d1020 0%, #0a0c10 100%)",
      }}>
        <div>
          <div style={{ fontSize: 11, color: "#4a6080", letterSpacing: 3, textTransform: "uppercase" }}>Trading</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: "#c8d8f0", letterSpacing: 1 }}>Journal</div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: 11, color: "#4a6080" }}>Kontostand</div>
          <div style={{ fontSize: 20, fontWeight: 700, color: stats.currentBalance >= startBalance ? "#3de89a" : "#e84a6e" }}>
            {stats.currentBalance.toFixed(2)} €
          </div>
        </div>
      </div>

      {/* Tab Bar */}
      <div style={{
        display: "flex",
        background: "#0d0f18",
        borderBottom: "1px solid #1e2230",
        padding: "0 4px",
      }}>
        {[
          { key: "kalender", label: "📅 Kalender" },
          { key: "journal", label: "📝 Journal" },
          { key: "stats", label: "📊 Stats" },
          { key: "konto", label: "💰 Konto" },
        ].map(tab => (
          <button key={tab.key} onClick={() => setActiveTab(tab.key)} style={{
            flex: 1,
            padding: "12px 2px",
            background: "none",
            border: "none",
            color: activeTab === tab.key ? "#5ba8ff" : "#4a6080",
            fontSize: 11,
            fontFamily: "inherit",
            cursor: "pointer",
            borderBottom: activeTab === tab.key ? "2px solid #5ba8ff" : "2px solid transparent",
            transition: "all 0.2s",
          }}>{tab.label}</button>
        ))}
      </div>

      {/* KALENDER */}
      {activeTab === "kalender" && (
        <div style={{ padding: 16 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
            <button onClick={() => setCalDate(d => {
              let m = d.month - 1, y = d.year;
              if (m < 0) { m = 11; y--; }
              return { year: y, month: m };
            })} style={navBtnStyle}>‹</button>
            <span style={{ fontSize: 15, color: "#c8d8f0", fontWeight: 600 }}>
              {MONTH_NAMES[calDate.month]} {calDate.year}
            </span>
            <button onClick={() => setCalDate(d => {
              let m = d.month + 1, y = d.year;
              if (m > 11) { m = 0; y++; }
              return { year: y, month: m };
            })} style={navBtnStyle}>›</button>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 2, marginBottom: 4 }}>
            {DAY_NAMES.map(d => (
              <div key={d} style={{ textAlign: "center", fontSize: 10, color: "#4a6080", padding: "4px 0" }}>{d}</div>
            ))}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 2 }}>
            {Array(firstDay).fill(null).map((_, i) => <div key={`e${i}`} />)}
            {Array(daysInMonth).fill(null).map((_, i) => {
              const day = i + 1;
              const dateStr = `${calDate.year}-${String(calDate.month+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
              const pnl = calTradeMap[dateStr];
              const isToday = dateStr === new Date().toISOString().slice(0,10);
              return (
                <div key={day} style={{
                  aspectRatio: "1",
                  borderRadius: 6,
                  background: pnl !== undefined
                    ? pnl > 0 ? "rgba(61,232,154,0.15)" : "rgba(232,74,110,0.15)"
                    : "#131620",
                  border: isToday ? "1px solid #5ba8ff" : "1px solid transparent",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  padding: 2,
                }} onClick={() => {
                  if (pnl !== undefined) {
                    setActiveTab("journal");
                    setFilterMonth(dateStr.slice(0,7));
                  }
                }}>
                  <span style={{ fontSize: 11, color: isToday ? "#5ba8ff" : "#8090a8" }}>{day}</span>
                  {pnl !== undefined && (
                    <span style={{ fontSize: 8, color: pnl > 0 ? "#3de89a" : "#e84a6e", fontWeight: 700 }}>
                      {pnl > 0 ? "+" : ""}{pnl.toFixed(0)}€
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Month summary */}
          <div style={{ marginTop: 16, padding: 14, background: "#131620", borderRadius: 10, border: "1px solid #1e2230" }}>
            <div style={{ fontSize: 11, color: "#4a6080", marginBottom: 8 }}>Monatsübersicht</div>
            {(() => {
              const prefix = `${calDate.year}-${String(calDate.month+1).padStart(2,"0")}`;
              const monthTrades = trades.filter(t => t.date.startsWith(prefix));
              const pnl = monthTrades.reduce((a,t) => a+t.result, 0);
              const w = monthTrades.filter(t => t.result > 0).length;
              return (
                <div style={{ display: "flex", gap: 12 }}>
                  <Stat label="Trades" val={monthTrades.length} />
                  <Stat label="Gewonnen" val={w} color="#3de89a" />
                  <Stat label="Verloren" val={monthTrades.length - w} color="#e84a6e" />
                  <Stat label="P&L" val={(pnl >= 0 ? "+" : "") + pnl.toFixed(2) + " €"} color={pnl >= 0 ? "#3de89a" : "#e84a6e"} />
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* JOURNAL */}
      {activeTab === "journal" && (
        <div style={{ padding: 16 }}>
          <div style={{ display: "flex", gap: 8, marginBottom: 14, alignItems: "center" }}>
            <select value={filterMonth} onChange={e => setFilterMonth(e.target.value)} style={selectStyle}>
              <option value="all">Alle Trades</option>
              {months.map(m => {
                const [y, mo] = m.split("-");
                return <option key={m} value={m}>{MONTH_NAMES[parseInt(mo)-1]} {y}</option>;
              })}
            </select>
          </div>

          {filteredTrades.length === 0 && (
            <div style={{ textAlign: "center", color: "#4a6080", marginTop: 40, fontSize: 13 }}>Noch keine Trades eingetragen</div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {filteredTrades.map(trade => (
              <div key={trade.id} style={{
                background: "#131620",
                borderRadius: 10,
                padding: 14,
                border: `1px solid ${trade.result > 0 ? "rgba(61,232,154,0.2)" : "rgba(232,74,110,0.2)"}`,
                display: "flex",
                alignItems: "center",
                gap: 10,
              }}>
                <div style={{
                  width: 36, height: 36, borderRadius: 8,
                  background: trade.result > 0 ? "rgba(61,232,154,0.12)" : "rgba(232,74,110,0.12)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 14, flexShrink: 0,
                }}>
                  {trade.direction === "LONG" ? "▲" : "▼"}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 14, fontWeight: 700, color: "#c8d8f0" }}>{trade.symbol}</span>
                    <span style={{ fontSize: 14, fontWeight: 700, color: trade.result > 0 ? "#3de89a" : "#e84a6e" }}>
                      {fmt(trade.result)}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: "#4a6080", marginTop: 2 }}>
                    {fmtDate(trade.date)} · {trade.setup} · {trade.direction}
                  </div>
                  {trade.notes && <div style={{ fontSize: 11, color: "#6080a0", marginTop: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{trade.notes}</div>}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <button onClick={() => openEdit(trade)} style={iconBtnStyle}>✏️</button>
                  <button onClick={() => deleteTrade(trade.id)} style={iconBtnStyle}>🗑️</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STATISTIKEN */}
      {activeTab === "stats" && (
        <div style={{ padding: 16 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 12 }}>
            <StatCard label="Win Rate" val={stats.winRate.toFixed(1) + "%"} color={stats.winRate >= 50 ? "#3de89a" : "#e84a6e"} />
            <StatCard label="Gesamt P&L" val={fmt(stats.totalPnL)} color={stats.totalPnL >= 0 ? "#3de89a" : "#e84a6e"} />
            <StatCard label="Ø Gewinn" val={fmt(stats.avgWin)} color="#3de89a" />
            <StatCard label="Ø Verlust" val={fmt(stats.avgLoss)} color="#e84a6e" />
            <StatCard label="Trades gesamt" val={trades.length} />
            <StatCard label="Max Drawdown" val={"−" + stats.maxDD.toFixed(2) + " €"} color="#e8a840" />
          </div>

          {/* Equity Curve */}
          <div style={{ background: "#131620", borderRadius: 10, padding: 14, border: "1px solid #1e2230", marginBottom: 12 }}>
            <div style={{ fontSize: 11, color: "#4a6080", marginBottom: 10 }}>Equity Kurve</div>
            <svg width="100%" viewBox={`0 0 ${chartW} ${chartH + 20}`} style={{ overflow: "visible" }}>
              {equityCurve.map((p, i) => {
                if (i === 0) return null;
                const x1 = ((i-1) / (equityCurve.length - 1)) * chartW;
                const x2 = (i / (equityCurve.length - 1)) * chartW;
                const y1 = chartH - ((equityCurve[i-1].val - minEq) / eqRange) * chartH;
                const y2 = chartH - ((p.val - minEq) / eqRange) * chartH;
                const col = p.val >= equityCurve[i-1].val ? "#3de89a" : "#e84a6e";
                return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={col} strokeWidth={1.5} />;
              })}
              {equityCurve.map((p, i) => {
                const x = (i / (equityCurve.length - 1)) * chartW;
                const y = chartH - ((p.val - minEq) / eqRange) * chartH;
                return <circle key={i} cx={x} cy={y} r={3} fill={p.val >= startBalance ? "#3de89a" : "#e84a6e"} />;
              })}
            </svg>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "#4a6080", marginTop: 4 }}>
              <span>{minEq.toFixed(0)} €</span>
              <span>{maxEq.toFixed(0)} €</span>
            </div>
          </div>

          {/* Symbol breakdown */}
          <div style={{ background: "#131620", borderRadius: 10, padding: 14, border: "1px solid #1e2230" }}>
            <div style={{ fontSize: 11, color: "#4a6080", marginBottom: 10 }}>Performance nach Symbol</div>
            {Object.entries(stats.symbolMap).sort((a,b) => b[1].pnl - a[1].pnl).map(([sym, data]) => (
              <div key={sym} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                <span style={{ fontSize: 12, color: "#8090a8", width: 80, flexShrink: 0 }}>{sym}</span>
                <div style={{ flex: 1, height: 6, background: "#0d0f18", borderRadius: 3, overflow: "hidden" }}>
                  <div style={{
                    height: "100%",
                    width: Math.min(100, Math.abs(data.pnl) / Math.max(...Object.values(stats.symbolMap).map(d => Math.abs(d.pnl))) * 100) + "%",
                    background: data.pnl >= 0 ? "#3de89a" : "#e84a6e",
                    borderRadius: 3,
                  }} />
                </div>
                <span style={{ fontSize: 12, color: data.pnl >= 0 ? "#3de89a" : "#e84a6e", width: 70, textAlign: "right" }}>{fmt(data.pnl)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* KONTO */}
      {activeTab === "konto" && (
        <div style={{ padding: 16 }}>
          <div style={{ background: "#131620", borderRadius: 10, padding: 14, border: "1px solid #1e2230", marginBottom: 12 }}>
            <div style={{ fontSize: 11, color: "#4a6080", marginBottom: 8 }}>Startkapital anpassen</div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input
                type="number"
                value={startBalance}
                onChange={e => setStartBalance(parseFloat(e.target.value) || 0)}
                style={{ ...inputStyle, flex: 1 }}
              />
              <span style={{ color: "#4a6080", fontSize: 12 }}>€</span>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 12 }}>
            <StatCard label="Startkapital" val={startBalance.toFixed(2) + " €"} />
            <StatCard label="Aktuell" val={stats.currentBalance.toFixed(2) + " €"} color={stats.currentBalance >= startBalance ? "#3de89a" : "#e84a6e"} />
            <StatCard label="Gesamt P&L" val={fmt(stats.totalPnL)} color={stats.totalPnL >= 0 ? "#3de89a" : "#e84a6e"} />
            <StatCard label="Rendite" val={(((stats.currentBalance - startBalance) / startBalance) * 100).toFixed(2) + "%"} color={stats.currentBalance >= startBalance ? "#3de89a" : "#e84a6e"} />
            <StatCard label="Max Drawdown" val={"−" + stats.maxDD.toFixed(2) + " €"} color="#e8a840" />
            <StatCard label="DD in %" val={startBalance ? (stats.maxDD / startBalance * 100).toFixed(2) + "%" : "0%"} color="#e8a840" />
          </div>

          {/* CSV Export/Import */}
          <div style={{ background: "#131620", borderRadius: 10, padding: 14, border: "1px solid #1e2230", marginBottom: 12 }}>
            <div style={{ fontSize: 11, color: "#4a6080", marginBottom: 10 }}>Daten exportieren / importieren</div>
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={exportCSV} style={{
                flex: 1, padding: "11px 8px", borderRadius: 8, border: "1px solid #2a3040",
                background: "#0d0f18", color: "#5ba8ff", fontSize: 12, fontFamily: "inherit",
                cursor: "pointer", fontWeight: 600,
              }}>⬇ CSV Export</button>
              <label style={{
                flex: 1, padding: "11px 8px", borderRadius: 8, border: "1px solid #2a3040",
                background: "#0d0f18", color: "#3de89a", fontSize: 12, fontFamily: "inherit",
                cursor: "pointer", fontWeight: 600, textAlign: "center",
              }}>
                ⬆ CSV Import
                <input type="file" accept=".csv" onChange={importCSV} style={{ display: "none" }} />
              </label>
            </div>
            {importError && <div style={{ fontSize: 11, color: "#e84a6e", marginTop: 8 }}>⚠ {importError}</div>}
            {importSuccess && <div style={{ fontSize: 11, color: "#3de89a", marginTop: 8 }}>✓ {importSuccess}</div>}
            <div style={{ fontSize: 10, color: "#4a6080", marginTop: 8 }}>
              Format: date, symbol, direction, result, setup, notes
            </div>
          </div>

          {/* Balance history */}
          <div style={{ background: "#131620", borderRadius: 10, padding: 14, border: "1px solid #1e2230" }}>
            <div style={{ fontSize: 11, color: "#4a6080", marginBottom: 10 }}>Beste & schlechteste Trades</div>
            {stats.bestTrade && (
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                <span style={{ fontSize: 12, color: "#8090a8" }}>🏆 Bester Trade</span>
                <span style={{ fontSize: 12 }}>
                  <span style={{ color: "#c8d8f0" }}>{stats.bestTrade.symbol}</span>
                  <span style={{ color: "#3de89a", marginLeft: 8 }}>{fmt(stats.bestTrade.result)}</span>
                </span>
              </div>
            )}
            {stats.worstTrade && (
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ fontSize: 12, color: "#8090a8" }}>📉 Schlechtester</span>
                <span style={{ fontSize: 12 }}>
                  <span style={{ color: "#c8d8f0" }}>{stats.worstTrade.symbol}</span>
                  <span style={{ color: "#e84a6e", marginLeft: 8 }}>{fmt(stats.worstTrade.result)}</span>
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* FAB */}
      <button onClick={openNew} style={{
        position: "fixed",
        bottom: 24,
        right: 24,
        width: 56,
        height: 56,
        borderRadius: "50%",
        background: "linear-gradient(135deg, #5ba8ff, #3d7fd4)",
        border: "none",
        color: "#fff",
        fontSize: 26,
        cursor: "pointer",
        boxShadow: "0 4px 20px rgba(91,168,255,0.4)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 100,
      }}>+</button>

      {/* MODAL */}
      {showModal && (
        <div style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)",
          display: "flex", alignItems: "flex-end", justifyContent: "center",
          zIndex: 200,
        }} onClick={e => { if (e.target === e.currentTarget) setShowModal(false); }}>
          <div style={{
            background: "#131620",
            borderRadius: "16px 16px 0 0",
            padding: "20px 20px 36px",
            width: "100%",
            maxWidth: 480,
            border: "1px solid #1e2230",
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
              <span style={{ fontSize: 16, fontWeight: 700, color: "#c8d8f0" }}>
                {editingTrade ? "Trade bearbeiten" : "Neuer Trade"}
              </span>
              <button onClick={() => setShowModal(false)} style={{ background: "none", border: "none", color: "#4a6080", fontSize: 20, cursor: "pointer" }}>✕</button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <div>
                  <label style={labelStyle}>Datum</label>
                  <input type="date" value={form.date} onChange={e => setForm(f => ({...f, date: e.target.value}))} style={inputStyle} />
                </div>
                <div>
                  <label style={labelStyle}>Richtung</label>
                  <div style={{ display: "flex", gap: 6 }}>
                    {["LONG", "SHORT"].map(d => (
                      <button key={d} onClick={() => setForm(f => ({...f, direction: d}))} style={{
                        flex: 1, padding: "9px 4px", borderRadius: 7,
                        border: `1px solid ${form.direction === d ? (d === "LONG" ? "#3de89a" : "#e84a6e") : "#2a3040"}`,
                        background: form.direction === d ? (d === "LONG" ? "rgba(61,232,154,0.12)" : "rgba(232,74,110,0.12)") : "#0d0f18",
                        color: form.direction === d ? (d === "LONG" ? "#3de89a" : "#e84a6e") : "#6080a0",
                        fontSize: 12, fontFamily: "inherit", cursor: "pointer", fontWeight: 700,
                      }}>{d === "LONG" ? "▲ LONG" : "▼ SHORT"}</button>
                    ))}
                  </div>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <div>
                  <label style={labelStyle}>Symbol</label>
                  <select value={form.symbol} onChange={e => setForm(f => ({...f, symbol: e.target.value}))} style={selectStyle}>
                    {SYMBOLS.map(s => <option key={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label style={labelStyle}>Setup</label>
                  <select value={form.setup} onChange={e => setForm(f => ({...f, setup: e.target.value}))} style={selectStyle}>
                    {SETUP_TYPES.map(s => <option key={s}>{s}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label style={labelStyle}>Ergebnis (€) — negativ für Verlust</label>
                <input
                  type="number"
                  placeholder="+85.50 oder -42.00"
                  value={form.result}
                  onChange={e => setForm(f => ({...f, result: e.target.value}))}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Notizen (optional)</label>
                <textarea
                  value={form.notes}
                  onChange={e => setForm(f => ({...f, notes: e.target.value}))}
                  placeholder="Was lief gut? Was lief schlecht?"
                  rows={3}
                  style={{ ...inputStyle, resize: "none", fontFamily: "inherit" }}
                />
              </div>

              <button onClick={saveTrade} style={{
                background: "linear-gradient(135deg, #5ba8ff, #3d7fd4)",
                border: "none", borderRadius: 10, padding: "14px",
                color: "#fff", fontSize: 14, fontWeight: 700,
                fontFamily: "inherit", cursor: "pointer", marginTop: 4,
              }}>
                {editingTrade ? "Speichern" : "Trade hinzufügen"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, val, color }) {
  return (
    <div style={{ textAlign: "center" }}>
      <div style={{ fontSize: 16, fontWeight: 700, color: color || "#c8d8f0" }}>{val}</div>
      <div style={{ fontSize: 10, color: "#4a6080" }}>{label}</div>
    </div>
  );
}

function StatCard({ label, val, color }) {
  return (
    <div style={{ background: "#131620", borderRadius: 10, padding: "12px 14px", border: "1px solid #1e2230" }}>
      <div style={{ fontSize: 11, color: "#4a6080", marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 700, color: color || "#c8d8f0" }}>{val}</div>
    </div>
  );
}

const navBtnStyle = {
  background: "#131620", border: "1px solid #1e2230", borderRadius: 8,
  color: "#8090a8", fontSize: 18, width: 32, height: 32,
  cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
  fontFamily: "inherit",
};

const iconBtnStyle = {
  background: "none", border: "none", cursor: "pointer", fontSize: 14, padding: 2,
};

const inputStyle = {
  width: "100%", background: "#0d0f18", border: "1px solid #2a3040",
  borderRadius: 8, padding: "10px 12px", color: "#c8d8f0",
  fontSize: 13, fontFamily: "'DM Mono', monospace", boxSizing: "border-box",
};

const selectStyle = {
  width: "100%", background: "#0d0f18", border: "1px solid #2a3040",
  borderRadius: 8, padding: "10px 12px", color: "#c8d8f0",
  fontSize: 13, fontFamily: "'DM Mono', monospace", boxSizing: "border-box",
};

const labelStyle = {
  display: "block", fontSize: 11, color: "#4a6080", marginBottom: 5,
};
