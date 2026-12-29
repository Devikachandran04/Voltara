import { Link } from 'react-router-dom';
import { ArrowRight, BatteryCharging, MapPin, Navigation, RefreshCw } from 'lucide-react';
import { VoltaraLogo } from '../components/AppShell.tsx';
import { useVoltara } from '../context/VoltaraContext.tsx';

export function LandingPage() {
  const { isAuthenticated, stations } = useVoltara();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar Contract: exactly 3 zones */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-[1200px] mx-auto h-16 px-6 flex items-center justify-between gap-8">
          <Link to="/" className="whitespace-nowrap shrink-0">
            <VoltaraLogo />
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600" aria-label="Primary">
            <Link to="/plan" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Plan Trip
            </Link>
            <Link to="/map" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Charging Map
            </Link>
            <Link to="/traffic" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Traffic
            </Link>
            <Link to="/simulation" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Simulation
            </Link>
          </nav>

          <div className="flex items-center shrink-0">
            <Link
              to={isAuthenticated ? '/plan' : '/auth'}
              className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              {isAuthenticated ? 'Open Planner' : 'Sign In'}
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-[1200px] mx-auto px-6 py-14 lg:py-20 grid lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center">
            <p className="text-sm font-medium text-blue-700">
              Thiruvananthapuram · Kerala EV Companion
            </p>
            <h1
              className="mt-3 font-display font-bold tracking-tight text-slate-900 leading-[1.08]"
              style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', textWrap: 'balance' }}
            >
              Plan Smarter. Charge Better. Travel Further.
            </h1>
            <p className="mt-5 text-base text-slate-600 leading-relaxed max-w-prose">
              Voltara pairs your electric vehicle&apos;s real battery specs and connector type with
              predicted road traffic and station demand forecasts — recommending only charging stops
              you can safely reach.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/plan"
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap"
              >
                Plan Your Trip
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/map"
                className="text-sm font-medium text-slate-700 hover:text-slate-900 underline underline-offset-4 decoration-slate-300 hover:decoration-slate-600 whitespace-nowrap"
              >
                Explore Charging Map
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7 relative rounded-2xl overflow-hidden bg-slate-200 min-h-[280px] lg:min-h-[420px]">
            <img
              src="/src/assets/images/hero_ev_kerala_1798544923773.jpg"
              alt="White electric SUV parked at a modern EV charging pavilion surrounded by palms in Kerala"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        {/* Full-width factual snapshot strip below hero split */}
        <div className="border-t border-slate-200 bg-slate-50/70">
          <div className="max-w-[1200px] mx-auto px-6 py-6 grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {stations.length || 9}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">Reference stations mapped in Trivandrum</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">ST-GNN</p>
              <p className="mt-0.5 text-xs text-slate-600">Road-graph traffic forecast interface</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">XGBoost</p>
              <p className="mt-0.5 text-xs text-slate-600">Session-demand proxy model interface</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">MARL</p>
              <p className="mt-0.5 text-xs text-slate-600">Simulated charging coordination lab</p>
            </div>
          </div>
        </div>
      </section>

      {/* Core Feature Highlights (asymmetric editorial bento) */}
      <section className="max-w-[1200px] mx-auto px-6 py-20">
        <div className="max-w-2xl">
          <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900">
            Built for practical, battery-safe journeys
          </h2>
          <p className="mt-3 text-base text-slate-600 leading-relaxed">
            Every recommendation is checked against your minimum reserve floor and connector type
            before comparing arrival-time charging demand.
          </p>
        </div>

        <div className="mt-10 grid md:grid-cols-12 gap-6">
          <article className="md:col-span-7 rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col">
            <div className="h-60 bg-slate-200 overflow-hidden">
              <img
                src="/src/assets/images/feature_route_corridor_1798544923440.jpg"
                alt="Electric sedan driving along a sunlit coastal highway in Kerala"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 flex-1 flex flex-col justify-between">
              <div>
                <h3 className="font-display text-lg font-semibold text-slate-900 flex items-center gap-2">
                  <Navigation className="h-4 w-4 text-blue-700 shrink-0" />
                  01. Predictive traffic intelligence
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Estimates future corridor speeds across NH66 Bypass, Pattom, Palayam, and coastal
                  roads using a Spatial-Temporal Graph Neural Network interface alongside optional
                  HERE and TomTom traffic feeds.
                </p>
              </div>
              <div className="mt-4 pt-4 border-t border-slate-100 text-xs text-slate-500">
                Current observation and predicted traffic clearly separated on the map
              </div>
            </div>
          </article>

          <article className="md:col-span-5 rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col">
            <div className="h-60 bg-slate-200 overflow-hidden">
              <img
                src="/src/assets/images/feature_charging_connector_1798544924077.jpg"
                alt="DC fast charging connector plugged into an electric vehicle"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 flex-1 flex flex-col justify-between">
              <div>
                <h3 className="font-display text-lg font-semibold text-slate-900 flex items-center gap-2">
                  <BatteryCharging className="h-4 w-4 text-teal-700 shrink-0" />
                  02. Smart charging recommendations
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Matches CCS2, Type 2, and Bharat connectors with estimated arrival-window session
                  demand proxies to highlight a primary stop and feasible backups.
                </p>
              </div>
              <div className="mt-4 pt-4 border-t border-slate-100 text-xs text-slate-500">
                Plain-language rationale backed by calculated figures only
              </div>
            </div>
          </article>

          <article className="md:col-span-6 rounded-2xl border border-slate-200 bg-white p-6">
            <h3 className="font-display text-lg font-semibold text-slate-900 flex items-center gap-2">
              <MapPin className="h-4 w-4 text-blue-700 shrink-0" />
              03. Battery-aware trip planning
            </h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Configure your own EV battery capacity, kWh/km efficiency, starting state of charge,
              and minimum reserve floor. Voltara refuses to recommend stations that drop below your
              reserve threshold.
            </p>
            <Link
              to="/profile"
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:text-blue-800"
            >
              Configure EV profile
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </article>

          <article className="md:col-span-6 rounded-2xl border border-slate-200 bg-white p-6">
            <h3 className="font-display text-lg font-semibold text-slate-900 flex items-center gap-2">
              <RefreshCw className="h-4 w-4 text-teal-700 shrink-0" />
              04. Dynamic route replanning
            </h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              When traffic conditions, vehicle location, or remaining battery percentage change
              mid-trip, Voltara recalculates travel time, arrival SoC, and station demand to update
              your primary and backup stops.
            </p>
            <Link
              to="/route"
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-teal-700 hover:text-teal-800"
            >
              Open route workspace
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </article>
        </div>
      </section>

      {/* About Voltara */}
      <section className="bg-white border-y border-slate-200">
        <div className="max-w-[1200px] mx-auto px-6 py-20 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 rounded-2xl overflow-hidden bg-slate-200 aspect-[4/3]">
            <img
              src="/src/assets/images/about_urban_mobility_1798544925060.jpg"
              alt="Calm tree-lined civic boulevard in Thiruvananthapuram at twilight"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="lg:col-span-6 space-y-5">
            <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900">
              About Voltara
            </h2>
            <p className="text-base text-slate-600 leading-relaxed">
              Voltara is a research-grounded EV trip-planning platform focused initially on
              Thiruvananthapuram, Kerala. Rather than claiming unverified live occupancy or
              fabricating charger availability, every screen distinguishes static reference station
              directories, optional live traffic feeds, and labelled demonstration forecasts.
            </p>
            <p className="text-sm text-slate-600 leading-relaxed">
              The codebase keeps routing, feasibility rules, REST APIs, and machine learning
              modules (ST-GNN traffic forecasting, XGBoost demand prediction, and a simulated MARL
              coordination environment) cleanly separated so trained models and operator datasets
              can be plugged in as they become available.
            </p>
            <div className="pt-2 flex flex-wrap gap-6 text-sm font-medium">
              <Link to="/plan" className="text-blue-700 hover:text-blue-800 inline-flex items-center gap-1.5">
                Start planning
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/simulation" className="text-slate-700 hover:text-slate-900">
                Explore MARL simulation
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="bg-slate-900 text-slate-300">
        <div className="max-w-[1200px] mx-auto px-6 py-12 flex flex-col md:flex-row md:items-center md:justify-between gap-8">
          <div className="space-y-2 max-w-md">
            <VoltaraLogo inverted />
            <p className="text-xs text-slate-400 leading-relaxed">
              Predictive EV Trip Planning and Charging Demand Forecasting · Thiruvananthapuram,
              Kerala, India. Reference stations sourced from public directories; demonstration
              forecasts are explicitly labelled.
            </p>
          </div>
          <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <Link to="/plan" className="hover:text-white transition-colors">
              Trip Planner
            </Link>
            <Link to="/map" className="hover:text-white transition-colors">
              Charging Map
            </Link>
            <Link to="/traffic" className="hover:text-white transition-colors">
              Traffic Monitor
            </Link>
            <Link to="/profile" className="hover:text-white transition-colors">
              EV Profile
            </Link>
            <Link to="/history" className="hover:text-white transition-colors">
              Trip History
            </Link>
          </nav>
        </div>
        <div className="border-t border-slate-800">
          <div className="max-w-[1200px] mx-auto px-6 py-4 text-xs text-slate-500">
            &copy; {new Date().getFullYear()} Voltara Project · OpenStreetMap map tiles
          </div>
        </div>
      </footer>
    </div>
  );
}
