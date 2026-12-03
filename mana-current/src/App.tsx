import { lazy, Suspense, useEffect } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import Layout from "./components/Layout";
import Home from "./pages/Home";
import BillCalculatorPage from "./pages/BillCalculatorPage";
import StateCalculatorPage from "./pages/StateCalculatorPage";
import AppliancePage from "./pages/AppliancePage";
import SolarPage from "./pages/SolarPage";
import ComparePage from "./pages/ComparePage";
import TariffsPage from "./pages/TariffsPage";
import AboutPage from "./pages/AboutPage";
import ContactPage from "./pages/ContactPage";
import PrivacyPage from "./pages/PrivacyPage";
import NotFound from "./pages/NotFound";
import { ROUTES } from "./routes";

// The admin dashboard is loaded only when someone opens /admin.
const AdminApp = lazy(() => import("./pages/admin/AdminApp"));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => window.scrollTo(0, 0), [pathname]);
  return null;
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/admin/*" element={<Suspense fallback={<div className="p-10 text-center text-navy-500">Loading…</div>}><AdminApp /></Suspense>} />
        <Route element={<Layout />}>
          <Route path={ROUTES.home} element={<Home />} />
          <Route path={ROUTES.bill} element={<BillCalculatorPage />} />
          <Route path={ROUTES.ap} element={<StateCalculatorPage state="AP" />} />
          <Route path={ROUTES.tg} element={<StateCalculatorPage state="TG" />} />
          <Route path={ROUTES.appliance} element={<AppliancePage />} />
          <Route path={ROUTES.solar} element={<SolarPage />} />
          <Route path={ROUTES.compare} element={<ComparePage />} />
          <Route path={ROUTES.tariffs} element={<TariffsPage />} />
          <Route path={ROUTES.about} element={<AboutPage />} />
          <Route path={ROUTES.contact} element={<ContactPage />} />
          <Route path={ROUTES.privacy} element={<PrivacyPage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </>
  );
}
