import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import "../fleet.css";

type Screen = "home" | "trip" | "reports" | "history" | "help" | "account";
type DataState = "sample" | "offline" | "permission" | "stale" | "missing";
type Trip = {
  id: string;
  startedAt: number;
};
type HistoryTrip = {
  id: string;
  date: string;
  route: string;
  distance: number;
  duration: string;
  status: "Complete" | "Review";
};

const initialTrips: HistoryTrip[] = [
  { id: "DEMO-241", date: "Nov 28, 2026 · 07:12", route: "North depot → Riverside", distance: 42.6, duration: "1h 18m", status: "Complete" },
  { id: "DEMO-240", date: "Nov 27, 2026 · 06:48", route: "Riverside → Central yard", distance: 28.3, duration: "52m", status: "Complete" },
  { id: "DEMO-239", date: "Nov 26, 2026 · 08:04", route: "North depot → Lakeside", distance: 36.1, duration: "1h 06m", status: "Review" },
  { id: "DEMO-238", date: "Nov 25, 2026 · 07:26", route: "Central yard → East market", distance: 19.8, duration: "41m", status: "Complete" },
  { id: "DEMO-237", date: "Nov 24, 2026 · 06:55", route: "North depot → Riverside", distance: 40.2, duration: "1h 11m", status: "Complete" },
];

const dataStateCopy: Record<DataState, { title: string; detail: string; symbol: string }> = {
  sample: { title: "Demo data", detail: "Illustrative samples only · no vehicle or fleet-service connection.", symbol: "i" },
  offline: { title: "Offline demo", detail: "Connection unavailable in this simulation. Demo samples remain visible; try again when connected.", symbol: "!" },
  permission: { title: "Permission needed", detail: "Location access is not granted. Location-derived values are unavailable; review device permissions with your administrator.", symbol: "!" },
  stale: { title: "Stale sample", detail: "The last illustrative sample is older than expected. Refresh or confirm the vehicle connection with your fleet administrator.", symbol: "!" },
  missing: { title: "Sample unavailable", detail: "This value was not provided. Check the connection or ask your fleet administrator; it is not zero.", symbol: "—" },
};

function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const paths: Record<string, ReactNode> = {
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
    trip: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3 2" /></>,
    reports: <><path d="M4 19V5M4 19h17" /><path d="m7 15 4-4 3 2 5-6" /></>,
    history: <><path d="M3 12a9 9 0 1 0 2.64-6.36L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></>,
    help: <><circle cx="12" cy="12" r="9" /><path d="M9.6 9a2.5 2.5 0 1 1 4.1 1.9c-1 .8-1.7 1.3-1.7 2.6M12 17h.01" /></>,
    account: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20a7 7 0 0 1 14 0" /></>,
    van: <><path d="M3 7h11v10H3zM14 10h4l3 3v4h-7z" /><circle cx="7.5" cy="18" r="1.5" /><circle cx="17.5" cy="18" r="1.5" /></>,
    pin: <><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></>,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name] ?? paths.help}</svg>;
}

function formatDuration(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  return hours > 0
    ? `${hours}h ${String(minutes).padStart(2, "0")}m`
    : `${minutes}m ${String(remainder).padStart(2, "0")}s`;
}

function formatDateRange(month: boolean, now: Date) {
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = month ? new Date(now.getFullYear(), now.getMonth() + 1, 0) : new Date(now);
  if (!month) {
    const weekday = (now.getDay() + 6) % 7;
    start.setDate(now.getDate() - weekday);
  }
  const format = (date: Date) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(date);
  return `${format(start)} – ${format(end)}, ${end.getFullYear()}`;
}

export default function FleetPrototype() {
  const [screen, setScreen] = useState<Screen>("home");
  const [trip, setTrip] = useState<Trip | null>(null);
  const [now, setNow] = useState(Date.now());
  const [parked, setParked] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signedIn, setSignedIn] = useState(true);
  const [dataState, setDataState] = useState<DataState>("sample");
  const [monthReport, setMonthReport] = useState(false);
  const [search, setSearch] = useState("");
  const [historyFilter, setHistoryFilter] = useState("all");
  const [historyTrips, setHistoryTrips] = useState(initialTrips);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Waypoint — Fleet App Prototype";
    return () => { document.title = previousTitle; };
  }, []);

  useEffect(() => {
    if (!trip) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [trip]);

  useEffect(() => {
    if (!confirmEnd && !confirmSignOut) return;
    cancelButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setConfirmEnd(false);
        setConfirmSignOut(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmEnd, confirmSignOut]);

  const filteredTrips = useMemo(() => {
    const query = search.trim().toLowerCase();
    return historyTrips.filter((item) => {
      const matchesQuery = !query || `${item.id} ${item.date} ${item.route} ${item.status}`.toLowerCase().includes(query);
      const matchesFilter = historyFilter === "all" || item.status.toLowerCase() === historyFilter;
      return matchesQuery && matchesFilter;
    });
  }, [historyFilter, historyTrips, search]);

  const unavailable = dataState === "permission" || dataState === "missing";
  const period = monthReport ? "Month" : "Week";
  const range = formatDateRange(monthReport, new Date(now));
  const report = monthReport
    ? { score: 91, trend: "+3 pts", distance: "684 km", trips: "32", duration: "41h 20m", efficiency: "8.7 / 10" }
    : { score: 88, trend: "+4 pts", distance: "167 km", trips: "8", duration: "9h 42m", efficiency: "8.4 / 10" };

  function startTrip() {
    if (!parked || trip) return;
    const startedAt = Date.now();
    setTrip({ id: `DEMO-${Math.floor(startedAt / 1000)}`, startedAt });
    setNow(startedAt);
    setParked(false);
    setScreen("trip");
    resetMainScroll();
  }

  function endTrip() {
    if (!trip || !parked) return;
    const endTime = new Date(now);
    setHistoryTrips((current) => [{
      id: trip.id,
      date: `${new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(endTime)} · ${new Intl.DateTimeFormat("en-US", { hour: "2-digit", minute: "2-digit" }).format(new Date(trip.startedAt))}`,
      route: "Illustrative local demo loop",
      distance: 18.4,
      duration: formatDuration(Math.floor((now - trip.startedAt) / 1000)),
      status: "Complete",
    }, ...current]);
    setTrip(null);
    setConfirmEnd(false);
    setParked(false);
    setScreen("history");
    resetMainScroll();
  }

  function selectScreen(next: Screen) {
    setScreen(next);
    if (next !== "trip") setParked(false);
    resetMainScroll();
  }

  function resetMainScroll() {
    if (document.scrollingElement) document.scrollingElement.scrollTop = 0;
  }

  const navItems: { key: Screen; label: string }[] = [
    { key: "home", label: "Home" },
    { key: "trip", label: "Active trip" },
    { key: "reports", label: "Reports" },
    { key: "history", label: "History" },
    { key: "help", label: "Help & privacy" },
    { key: "account", label: "Account" },
  ];

  return (
    <div className="fleet-app">
      <a className="fleet-skip-link" href="#fleet-main">Skip to main content</a>
      <header className="fleet-header">
        <div className="fleet-brand-wrap">
          <Link className="fleet-brand" to="/" aria-label="Return to Scholar home">
            <span className="fleet-brand-mark"><Icon name="van" size={19} /></span>
            <span>waypoint<span className="fleet-brand-dot">.</span></span>
          </Link>
          <span className="fleet-demo-badge"><span aria-hidden="true">●</span> DEMO DATA</span>
        </div>
        <div className="fleet-header-context">
          <span className="fleet-shift-indicator"><span className="status-dot" /> SHIFT · 06:00–14:00</span>
          <button className="fleet-avatar" type="button" onClick={() => selectScreen("account")} aria-label="Open account for Maya Chen">MC</button>
        </div>
      </header>

      <div className="fleet-layout">
        <aside className="fleet-sidebar" aria-label="Fleet app navigation">
          <div className="fleet-driver-card">
            <span className="fleet-avatar fleet-avatar-large" aria-hidden="true">MC</span>
            <span><strong>Maya Chen</strong><small>Driver · North depot</small></span>
          </div>
          <nav className="fleet-nav" aria-label="Main navigation">
            {navItems.map((item) => (
              <button key={item.key} type="button" className={`fleet-nav-item${screen === item.key ? " is-active" : ""}`} aria-current={screen === item.key ? "page" : undefined} onClick={() => selectScreen(item.key)}>
                <Icon name={item.key === "account" ? "account" : item.key} size={19} />
                <span>{item.label}</span>
                {item.key === "trip" && trip && <span className="fleet-nav-live">ACTIVE</span>}
              </button>
            ))}
          </nav>
          <div className="fleet-sidebar-foot"><Icon name="shield" size={16} /><span>Designed for parked use</span></div>
        </aside>

        <main className="fleet-main" id="fleet-main">
          <div className={`fleet-data-banner fleet-data-${dataState}`} role="status">
            <span className="fleet-data-symbol" aria-hidden="true">{dataStateCopy[dataState].symbol}</span>
            <span><strong>{dataStateCopy[dataState].title}</strong><span>{dataStateCopy[dataState].detail}</span></span>
            <span className="fleet-updated">Updated just now · simulated</span>
          </div>

          {screen === "home" && (
            <section aria-labelledby="home-heading">
              <div className="fleet-page-heading">
                <div><p className="fleet-eyebrow">{new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" }).format(new Date(now)).toUpperCase()} · SAMPLE SHIFT</p><h1 id="home-heading">Your shift, at a glance</h1><p>Check your demo assignment before setting off.</p></div>
                <span className="fleet-status-pill"><span className="status-dot" /> DEMO SHIFT</span>
              </div>
              <div className="fleet-home-grid">
                <article className="fleet-card fleet-vehicle-card">
                  <div className="fleet-card-heading"><div><p className="fleet-eyebrow">VEHICLE · DEMO ASSIGNMENT</p><h2>Sample vehicle details</h2></div><span className="fleet-icon-tile"><Icon name="van" size={23} /></span></div>
                  <div className="fleet-vehicle-info">
                    <div className="fleet-vehicle-illustration" aria-hidden="true"><Icon name="van" size={49} /></div>
                    <div><strong>Unit 204</strong><span>2023 Ford Transit · White</span><span>Plate <b>DEMO · 4KJ 218</b></span></div>
                    <span className="fleet-ready-label"><span className="status-dot" /> Sample only</span>
                  </div>
                  <div className="fleet-card-divider" />
                  <div className="fleet-shift-row"><span>Shift window</span><strong>06:00 – 14:00</strong></div>
                  <div className="fleet-shift-row"><span>Depot</span><strong>North depot</strong></div>
                </article>
                <article className={`fleet-card fleet-trip-card${trip ? " is-running" : ""}`}>
                  <div className="fleet-card-heading"><div><p className="fleet-eyebrow">TRIP STATUS</p><h2>{trip ? "Trip in progress" : "No active trip"}</h2></div><span className={`fleet-trip-status-icon${trip ? " active" : ""}`}><Icon name="trip" size={22} /></span></div>
                  {trip ? (
                    <>
                      <p className="fleet-trip-copy">Started at {new Intl.DateTimeFormat("en-US", { hour: "2-digit", minute: "2-digit" }).format(new Date(trip.startedAt))} · {formatDuration(Math.floor((now - trip.startedAt) / 1000))} elapsed</p>
                      <button className="fleet-button fleet-button-danger" type="button" onClick={() => setConfirmEnd(true)} disabled={!parked}>End trip</button>
                    </>
                  ) : (
                    <>
                      <p className="fleet-trip-copy">Start when you’re in your assigned vehicle and safely parked.</p>
                      <button className="fleet-button fleet-button-primary" type="button" onClick={startTrip} disabled={!parked}>Start trip <Icon name="arrow" size={17} /></button>
                    </>
                  )}
                  <ParkedControl parked={parked} onChange={setParked} id="home-parked" />
                </article>
              </div>
              <div className="fleet-section-title"><div><p className="fleet-eyebrow">A QUICK CHECK-IN</p><h2>Driving snapshot</h2></div><button className="fleet-text-link" type="button" onClick={() => selectScreen("reports")}>See reports <Icon name="arrow" size={16} /></button></div>
              <div className="fleet-metric-grid">
                <MetricCard label="Distance this week" value={unavailable ? "Not available" : "167 km"} note="Illustrative sample" icon="pin" />
                <MetricCard label="Trips completed" value={unavailable ? "Not available" : "8"} note="Illustrative sample" icon="trip" />
                <MetricCard label="Driving score" value={unavailable ? "Not available" : "88 / 100"} note="Demo calculation" icon="shield" />
              </div>
              <p className="fleet-footnote">All driver, vehicle, route and performance details on this screen are invented demo examples.</p>
            </section>
          )}

          {screen === "trip" && (
            <section aria-labelledby="trip-heading">
              <div className="fleet-page-heading">
                <div><p className="fleet-eyebrow">UNIT 204 · DEMO TRIP</p><h1 id="trip-heading">Active trip</h1><p>Trip controls are available only after confirming you are safely parked.</p></div>
                <span className={`fleet-status-pill${trip ? " fleet-status-active" : ""}`}><span className="status-dot" /> {trip ? "IN PROGRESS" : "NOT STARTED"}</span>
              </div>
              <div className="fleet-trip-hero">
                <div className="fleet-trip-hero-top"><span className={`fleet-trip-indicator${trip ? " running" : ""}`}><span className="status-dot" /> {trip ? "TRIP IN PROGRESS" : "NO ACTIVE TRIP"}</span><span className="fleet-demo-badge">SIMULATED</span></div>
                {trip ? (
                  <>
                    <p className="fleet-eyebrow">TIME ELAPSED</p>
                    <p className="fleet-elapsed" aria-live="off">{formatDuration(Math.floor((now - trip.startedAt) / 1000))}</p>
                    <div className="fleet-trip-detail-grid">
                      <div><span>Started</span><strong>{new Intl.DateTimeFormat("en-US", { hour: "2-digit", minute: "2-digit" }).format(new Date(trip.startedAt))}</strong></div>
                      <div><span>Distance sample</span><strong>{unavailable ? "Not available" : "18.4 km"}</strong></div>
                      <div><span>Vehicle</span><strong>Unit 204</strong></div>
                    </div>
                    <p className="fleet-sample-note">18.4 km is a fixed illustrative sample, not live GPS or odometer data.</p>
                    <button className="fleet-button fleet-button-danger fleet-end-button" type="button" onClick={() => setConfirmEnd(true)} disabled={!parked} aria-describedby="trip-parked-cue">End trip</button>
                  </>
                ) : (
                  <div className="fleet-inactive-message">
                    <span className="fleet-inactive-icon"><Icon name="trip" size={28} /></span>
                    <h2>Ready when you are</h2>
                    <p>Start a trip after your vehicle is stationary in a safe location.</p>
                    <button className="fleet-button fleet-button-primary" type="button" onClick={startTrip} disabled={!parked} aria-describedby="trip-parked-cue">Start trip <Icon name="arrow" size={17} /></button>
                  </div>
                )}
              </div>
              <ParkedControl parked={parked} onChange={setParked} id="trip-parked" />
              <div className="fleet-safety-note" id="trip-parked-cue"><Icon name="shield" size={18} /><p><strong>Please use this app only while safely parked.</strong> Never interact with trip controls while driving. This prototype does not detect vehicle motion or confirm that it is safe to use.</p></div>
              <div className="fleet-info-row"><span><strong>Data freshness</strong><span>{dataState === "stale" ? "Last sample: earlier today (simulated)" : "Sample refreshed just now (simulated)"}</span></span><span><strong>Connection</strong><span>{dataState === "offline" ? "Offline demo mode" : "No live service connected"}</span></span></div>
            </section>
          )}

          {screen === "reports" && (
            <section aria-labelledby="reports-heading">
              <div className="fleet-page-heading fleet-report-heading">
                <div><p className="fleet-eyebrow">YOUR DRIVING SUMMARY · DEMO</p><h1 id="reports-heading">Reports</h1><p>Sample trends to help you understand your driving activity.</p></div>
                <div className="fleet-segmented" role="group" aria-label="Report period">
                  <button type="button" aria-pressed={!monthReport} onClick={() => setMonthReport(false)}>Week</button>
                  <button type="button" aria-pressed={monthReport} onClick={() => setMonthReport(true)}>Month</button>
                </div>
              </div>
              <div className="fleet-report-range"><Icon name="history" size={17} /><span>{range}</span><span className="fleet-report-date-note">Date range · demo data</span></div>
              <article className="fleet-card fleet-score-card">
                <div className="fleet-score-main"><span className="fleet-score-label">DRIVING SCORE <span className="fleet-demo-mini">DEMO</span></span><strong>{unavailable ? "—" : report.score}<small>{unavailable ? "" : "/ 100"}</small></strong><span className="fleet-score-trend">{unavailable ? "Trend unavailable" : `${report.trend} vs previous ${period.toLowerCase()}`}</span></div>
                <div className="fleet-chart-wrap">
                  <div className="fleet-chart-header"><strong>{monthReport ? "Daily score sample" : "Daily distance sample"}</strong><span>Illustrative only</span></div>
                  {unavailable ? <p className="fleet-missing-chart">Chart unavailable — no sample data was provided. This is not a zero-value report.</p> : <div className="fleet-bars" role="img" aria-label={monthReport ? "Demo score trend by week: 82, 86, 89, 91" : "Demo distance by day: 18, 24, 12, 31, 26, 34, 22 kilometres"}>
                    {(monthReport ? [48, 62, 70, 80] : [46, 61, 38, 78, 64, 88, 57]).map((height, index) => <span className="fleet-bar-column" key={index}><i style={{ height: `${height}%` }} /><small>{monthReport ? `W${index + 1}` : ["M", "T", "W", "T", "F", "S", "S"][index]}</small></span>)}
                  </div>}
                </div>
              </article>
              <div className="fleet-metric-grid fleet-report-metrics">
                <MetricCard label="Distance driven" value={unavailable ? "Not available" : report.distance} note={`${period} · illustrative sample`} icon="pin" />
                <MetricCard label="Trips completed" value={unavailable ? "Not available" : report.trips} note={`${period} · illustrative sample`} icon="trip" />
                <MetricCard label="Time driving" value={unavailable ? "Not available" : report.duration} note={`${period} · illustrative sample`} icon="history" />
                <MetricCard label="Efficiency index" value={unavailable ? "Not available" : report.efficiency} note="Demo-only index · not fuel data" icon="reports" />
              </div>
              <div className="fleet-help-callout"><span><strong>What do these metrics mean?</strong><small>See definitions, limitations and data notes.</small></span><button type="button" className="fleet-text-link" onClick={() => selectScreen("help")}>Metric guide <Icon name="arrow" size={16} /></button></div>
              <p className="fleet-footnote">All report values, scores and trends are invented and are not an assessment of a real driver.</p>
            </section>
          )}

          {screen === "history" && (
            <section aria-labelledby="history-heading">
              <div className="fleet-page-heading">
                <div><p className="fleet-eyebrow">PAST ACTIVITY · DEMO</p><h1 id="history-heading">Trip history</h1><p>Search sample trips by route, date, status or trip ID.</p></div>
                <span className="fleet-count-pill">{historyTrips.length} sample trips</span>
              </div>
              <div className="fleet-history-tools">
                <label className="fleet-search"><Icon name="search" size={19} /><span className="fleet-visually-hidden">Search trips</span><input type="search" aria-label="Search trips" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search trips, routes or dates" /><span className="fleet-search-count">{filteredTrips.length} found</span></label>
                <label className="fleet-filter"><span>Filter</span><select value={historyFilter} onChange={(event) => setHistoryFilter(event.target.value)} aria-label="Filter trips by status"><option value="all">All trips</option><option value="complete">Completed</option><option value="review">Needs review</option></select></label>
              </div>
              {filteredTrips.length > 0 ? (
                <div className="fleet-history-list" aria-live="polite">
                  {filteredTrips.map((item) => <article className="fleet-history-row" key={item.id}>
                    <span className="fleet-history-route-icon"><Icon name="pin" size={19} /></span>
                    <div className="fleet-history-copy"><strong>{item.route}</strong><span>{item.date} <i aria-hidden="true">·</i> {item.id}</span></div>
                    <div className="fleet-history-distance"><strong>{unavailable ? "Not available" : `${item.distance.toFixed(1)} km`}</strong><span>{item.duration}</span></div>
                    <span className={`fleet-trip-result fleet-result-${item.status.toLowerCase()}`}><span aria-hidden="true">{item.status === "Complete" ? "✓" : "!"}</span>{item.status}</span>
                  </article>)}
                </div>
              ) : (
                <div className="fleet-empty-state" role="status"><span className="fleet-empty-icon"><Icon name="search" size={24} /></span><h2>No matching trips</h2><p>{search ? `Nothing matched “${search}”. Try a route, date, ID or status.` : "There are no trips in this filter yet."}</p><button className="fleet-button fleet-button-secondary" type="button" onClick={() => { setSearch(""); setHistoryFilter("all"); }}>Clear search and filters</button></div>
              )}
              {(search || historyFilter !== "all") && filteredTrips.length > 0 && <button className="fleet-reset-link" type="button" onClick={() => { setSearch(""); setHistoryFilter("all"); }}>Clear search and filters</button>}
              <p className="fleet-footnote">Seeded trips are demo examples. A trip you end in this session is added here as a sample record.</p>
            </section>
          )}

          {screen === "help" && (
            <section aria-labelledby="help-heading">
              <div className="fleet-page-heading"><div><p className="fleet-eyebrow">SUPPORT & TRANSPARENCY</p><h1 id="help-heading">Help & privacy</h1><p>Understand the sample data, current states and what a real fleet app should explain.</p></div><span className="fleet-icon-tile"><Icon name="help" size={22} /></span></div>
              <div className="fleet-help-layout">
                <div className="fleet-help-content">
                  <article className="fleet-card fleet-help-card"><p className="fleet-eyebrow">METRIC DEFINITIONS</p><h2>What the numbers mean</h2><dl className="fleet-definitions">
                    <div><dt>Distance</dt><dd>A sample distance for a trip or selected report period. A real value requires a declared, authorized data source.</dd></div>
                    <div><dt>Driving score</dt><dd>An illustrative 0–100 summary used only in this demo. No real scoring formula, safety assessment or employment decision is represented.</dd></div>
                    <div><dt>Efficiency index</dt><dd>A made-up comparison index for the prototype. It is not fuel consumption, vehicle efficiency or a verified benchmark.</dd></div>
                    <div><dt>Trip duration</dt><dd>Time between the demo start and end action, or an invented sample for seeded history entries.</dd></div>
                    <div><dt>Data freshness</dt><dd>A UI example indicating when a sample might have been received. The timestamps here are simulated, not service telemetry.</dd></div>
                  </dl></article>
                  <article className="fleet-card fleet-help-card"><p className="fleet-eyebrow">DEMO DATA CONTROLS</p><h2>Preview data conditions</h2><p className="fleet-help-intro">Choose a state to see how the app explains unavailable or delayed information. These are local simulations, not device permissions or network checks.</p>
                    <label className="fleet-select-label" htmlFor="fleet-data-state">Data condition</label>
                    <select id="fleet-data-state" className="fleet-state-select" value={dataState} onChange={(event) => setDataState(event.target.value as DataState)}>
                      <option value="sample">Demo sample available</option><option value="offline">Offline</option><option value="permission">Permission denied</option><option value="stale">Stale data</option><option value="missing">Missing sample</option>
                    </select>
                    <div className="fleet-next-step"><strong>What to try</strong><span>{dataState === "sample" ? "Continue with sample data, or choose another state to preview its message." : dataState === "offline" ? "Check connectivity, then retry. If offline, use only information the real app clearly identifies as saved." : dataState === "permission" ? "Review the device permission in settings and ask your fleet administrator if location access is required." : dataState === "stale" ? "This prototype does not fetch data. Select “Demo sample available” to return to samples, or ask your fleet administrator to confirm the source and its last update." : "Check the selected range, connection and authorized source; ask your fleet administrator to investigate."}</span></div>
                  </article>
                  <article className="fleet-card fleet-help-card"><p className="fleet-eyebrow">PRIVACY & REAL-WORLD USE</p><h2>What an operator must disclose</h2><ul className="fleet-privacy-list">
                    <li>Which data is collected (for example location, trip times, vehicle signals or driver-entered details), and the source of each value.</li>
                    <li>Why it is collected, who can view it, whether it affects evaluation, and how long it is retained.</li>
                    <li>Applicable consent or notice, access/correction routes, deletion or appeal process, and contact for questions.</li>
                    <li>How permissions, offline periods, data gaps, stale records and inaccurate vehicle assignments are handled.</li>
                    <li>Applicable jurisdiction, labor agreements, organizational policies and legal review. This prototype offers no legal conclusion.</li>
                  </ul></article>
                </div>
                <aside className="fleet-help-aside"><div className="fleet-safety-note"><Icon name="shield" size={19} /><p><strong>Park before using.</strong> Don’t interact with the app while driving. This prototype does not sense motion.</p></div><div className="fleet-contact-card"><Icon name="help" size={20} /><strong>Need help?</strong><p>In a real deployment, provide a verified fleet-support contact. No support service is connected in this demo.</p></div><div className="fleet-contact-card"><strong>Prototype limitations</strong><p>No GPS, odometer, vehicle, dispatch, telematics, identity or fleet-service integration. No information is sent to an operator.</p></div></aside>
              </div>
            </section>
          )}

          {screen === "account" && (
            <section aria-labelledby="account-heading">
              <div className="fleet-page-heading"><div><p className="fleet-eyebrow">YOUR PROFILE · DEMO</p><h1 id="account-heading">Account</h1><p>Prototype account controls only. This app does not authenticate anyone.</p></div><span className="fleet-icon-tile"><Icon name="account" size={22} /></span></div>
              <article className="fleet-card fleet-account-card">
                <div className="fleet-account-profile"><span className="fleet-avatar fleet-avatar-large">MC</span><div><h2>Maya Chen</h2><p>Driver · North depot</p><span className={`fleet-account-state${signedIn ? "" : " is-signed-out"}`}><span className="status-dot" /> {signedIn ? "Demo session active" : "Demo session signed out"}</span></div></div>
                <div className="fleet-card-divider" />
                <div className="fleet-account-row"><span>Assigned vehicle</span><strong>Unit 204 · Demo assignment</strong></div>
                <div className="fleet-account-row"><span>Shift</span><strong>06:00 – 14:00 · Demo schedule</strong></div>
                <p className="fleet-account-note">{trip ? "Your demo trip is active. Signing out will not end it; it remains marked active in this browser session." : "No live account or profile information is stored by this prototype."}</p>
                {signedIn
                  ? <button className="fleet-button fleet-button-secondary fleet-signout-button" type="button" onClick={() => setConfirmSignOut(true)}>Sign out</button>
                  : <button className="fleet-button fleet-button-primary fleet-signout-button" type="button" onClick={() => setSignedIn(true)}>Return to demo session</button>}
              </article>
              <p className="fleet-footnote">Demo controls do not sign in or out of Scholar or any external service.</p>
            </section>
          )}

          <footer className="fleet-footer"><span>WAYPOINT · FLEET APP PROTOTYPE</span><Link to="/">Return to Scholar</Link><span>All data is simulated</span></footer>
        </main>
      </div>

      <nav className="fleet-mobile-nav" aria-label="Main navigation">
        {navItems.slice(0, 5).map((item) => <button key={item.key} type="button" className={screen === item.key ? "is-active" : ""} aria-current={screen === item.key ? "page" : undefined} onClick={() => selectScreen(item.key)}><Icon name={item.key} size={20} /><span>{item.key === "help" ? "Help" : item.label}</span>{item.key === "trip" && trip && <i aria-label="Trip active" />}</button>)}
      </nav>

      {confirmEnd && <div className="fleet-modal-backdrop"><section className="fleet-modal" role="dialog" aria-modal="true" aria-labelledby="end-dialog-title" aria-describedby="end-dialog-copy">
        <span className="fleet-modal-icon"><Icon name="trip" size={23} /></span><p className="fleet-eyebrow">END CURRENT TRIP</p><h2 id="end-dialog-title">Finish this trip?</h2><p id="end-dialog-copy">This ends the demo trip and adds an illustrative trip record to History. You can cancel and keep the trip active.</p>
        {!parked && <p className="fleet-modal-warning">Confirm you are safely parked before ending a trip.</p>}
        <div className="fleet-modal-actions"><button ref={cancelButtonRef} className="fleet-button fleet-button-secondary" type="button" onClick={() => setConfirmEnd(false)}>Keep trip active</button><button className="fleet-button fleet-button-danger" type="button" onClick={endTrip} disabled={!parked}>End trip</button></div>
      </section></div>}

      {confirmSignOut && <div className="fleet-modal-backdrop"><section className="fleet-modal" role="dialog" aria-modal="true" aria-labelledby="signout-dialog-title" aria-describedby="signout-dialog-copy">
        <span className="fleet-modal-icon"><Icon name="account" size={23} /></span><p className="fleet-eyebrow">DEMO ACCOUNT</p><h2 id="signout-dialog-title">{trip ? "Your trip is still active" : "Sign out of this demo?"}</h2><p id="signout-dialog-copy">{trip ? "Signing out does not end this trip. It will remain marked active in this browser session; return to the demo session to manage it. This prototype does not track your location." : "You can return to this local demo session at any time. No external account will be affected."}</p>
        <div className="fleet-modal-actions"><button ref={cancelButtonRef} className="fleet-button fleet-button-secondary" type="button" onClick={() => setConfirmSignOut(false)}>Stay signed in</button><button className="fleet-button fleet-button-danger" type="button" onClick={() => { setSignedIn(false); setConfirmSignOut(false); }}>Sign out</button></div>
      </section></div>}
    </div>
  );
}

function ParkedControl({ parked, onChange, id }: { parked: boolean; onChange: (value: boolean) => void; id: string }) {
  return <div className="fleet-parked-control">
    <input id={id} type="checkbox" checked={parked} onChange={(event) => onChange(event.target.checked)} />
    <label htmlFor={id}><span className={`fleet-parked-check${parked ? " checked" : ""}`}>{parked ? "✓" : ""}</span><span><strong>I’m safely parked</strong><small>Required to enable trip controls</small></span></label>
  </div>;
}

function MetricCard({ label, value, note, icon }: { label: string; value: string; note: string; icon: string }) {
  return <article className="fleet-metric-card"><span className="fleet-metric-icon"><Icon name={icon} size={18} /></span><span className="fleet-metric-label">{label}</span><strong className={value === "Not available" ? "is-unavailable" : ""}>{value}</strong><small>{note}</small></article>;
}
