import {syncBills} from "./offlineBills";
const uploadPending=()=>{void syncBills().catch(()=>{})};
window.addEventListener("online",uploadPending);
window.addEventListener("focus",uploadPending);
uploadPending();
if(import.meta.env.PROD&&"serviceWorker" in navigator)window.addEventListener("load",()=>{navigator.serviceWorker.register("/sw.js").catch(()=>{})});
import React, { lazy, Suspense } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import "./styles.css";
import "./styles/fineLine.css";
import {AppFrame} from "./components/AppFrame";
import { HomePage } from "./pages/HomePage";
import { WelcomePage } from "./pages/WelcomePage";
// Stilovi stranica koje se učitavaju zasebno ostaju na istom mjestu u kaskadi kao prije podjele paketa.
import "./components/ConfirmationModal.css";
import "./styles/receiptParity.css";
import { lazyPage, prefetchPages } from "./lazyPages";
import { ApiLoadingOverlay } from "./components/ApiLoadingOverlay";
import { AdministrationRouteGuard } from "./administration/AdministrationRouteGuard";

const SettingsPage = lazyPage("settings", "SettingsPage");
const LoginPage = lazyPage("login", "LoginPage");
const CreateGroupPage = lazyPage("createGroup", "CreateGroupPage");
const JoinGroupPage = lazyPage("joinGroup", "JoinGroupPage");
const ActivityPage = lazyPage("activity", "ActivityPage");
const MyGroupsPage = lazyPage("myGroups", "MyGroupsPage");
const SubscriptionsPage = lazyPage("subscriptions", "SubscriptionsPage");
const GroupPage = lazyPage("group", "GroupPage");
const GroupAddExpensePage = lazyPage("addExpense", "GroupAddExpensePage");
const OverallStatsPage = lazyPage("stats", "OverallStatsPage");
const GroupStatsPage = lazyPage("stats", "GroupStatsPage");
const administrationEnabled = import.meta.env.VITE_ENABLE_ADMINISTRATION === "true";
const AdministrationLayout = administrationEnabled
  ? lazy(() => import("./administration/AdministrationLayout").then(({ AdministrationLayout: Page }) => ({ default: Page })))
  : null;
const AdministrationUsersPage = administrationEnabled
  ? lazy(() => import("./administration/AdministrationUsersPage").then(({ AdministrationUsersPage: Page }) => ({ default: Page })))
  : null;
const AdministrationGroupsPage = administrationEnabled
  ? lazy(() => import("./administration/AdministrationGroupsPage").then(({ AdministrationGroupsPage: Page }) => ({ default: Page })))
  : null;
const AdministrationSubscriptionsPage = administrationEnabled
  ? lazy(() => import("./administration/AdministrationSubscriptionsPage").then(({ AdministrationSubscriptionsPage: Page }) => ({ default: Page })))
  : null;
prefetchPages();

const App = () => (
  <BrowserRouter>
    <AppFrame><ApiLoadingOverlay />
    <Suspense fallback={null}>
    <Routes>
      <Route path="/settings" element={<SettingsPage/>}/>
      <Route path="/" element={<HomePage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/welcome" element={<WelcomePage />} />
      <Route path="/new" element={<CreateGroupPage />} />
      <Route path="/join" element={<JoinGroupPage />} />
      <Route path="/activity" element={<ActivityPage />} />
      <Route path="/my-groups" element={<MyGroupsPage />} />
      <Route path="/subscriptions" element={<SubscriptionsPage />} />
      <Route path="/g/:slug" element={<GroupPage />} />
      <Route path="/stats" element={<OverallStatsPage />} />
      <Route path="/g/:slug/stats" element={<GroupStatsPage />} />
      <Route path="/g/:slug/add-expense" element={<GroupAddExpensePage />} />
      {AdministrationLayout && AdministrationUsersPage && AdministrationGroupsPage && AdministrationSubscriptionsPage && (
        <Route path="/administration/protected" element={<AdministrationRouteGuard><AdministrationLayout /></AdministrationRouteGuard>}>
          <Route index element={<AdministrationSubscriptionsPage />} />
          <Route path="users" element={<AdministrationUsersPage />} />
          <Route path="groups" element={<AdministrationGroupsPage />} />
        </Route>
      )}
    </Routes></Suspense></AppFrame>
  </BrowserRouter>
);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
import "./styles/desktopReceiptLayout.css";

import "./styles/palettes.css";
import "./styles/designA.css";
import "./styles/designB.css";
import "./styles/designC.css";
