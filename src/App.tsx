import { Visit } from "./growth/Visit";
import { Suspense, lazy } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { AuthProvider } from "@/contexts/AuthContext";
import Index from "./pages/Index";
import { WorkerOnboardingGate } from "@/components/app/WorkerOnboardingGate";
import { ProUpsellPopup } from "@/components/ProUpsellPopup";
import { CountryPrompt } from "@/components/app/CountryPrompt";
import { ErrorBoundary } from "@/components/ErrorBoundary";

const About = lazy(() => import("./pages/About"));
const TeamLogin = lazy(() => import("./pages/TeamLogin"));
const Auth = lazy(() => import("./pages/Auth"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Admin = lazy(() => import("./pages/Admin"));
const Wallet = lazy(() => import("./pages/Wallet"));
const AccountSettings = lazy(() => import("./pages/AccountSettings"));
const PayoutSetup = lazy(() => import("./pages/PayoutSetup"));
const Legal = lazy(() => import("./pages/Legal"));
const Home = lazy(() => import("./pages/Home"));
const Workers = lazy(() => import("./pages/Workers"));
const WorkerProfile = lazy(() => import("./pages/WorkerProfile"));
const MyProfile = lazy(() => import("./pages/WorkerProfile").then(m => ({ default: m.MyProfile })));
const Quotes = lazy(() => import("./pages/Quotes"));
const Messages = lazy(() => import("./pages/Messages"));
const FastTasks = lazy(() => import("./pages/FastTasks"));
const Suggestions = lazy(() => import("./pages/Suggestions"));
const AdminSuggestions = lazy(() => import("./pages/Suggestions").then(m => ({ default: m.AdminSuggestions })));
const Connecting = lazy(() => import("./pages/Connecting"));
const Explore = lazy(() => import("./pages/Explore"));
const Dto = lazy(() => import("./pages/Dto"));
const UpgradePro = lazy(() => import("./pages/UpgradePro"));
const Support = lazy(() => import("./pages/Support"));
const NotFound = lazy(() => import("./pages/NotFound"));

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: 1 } } });

const App = () => (
  <ThemeProvider attribute="class" defaultTheme="dark" enableSystem storageKey="ffo-theme-v2">
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Visit />
          <ErrorBoundary>
          <Suspense fallback={<div className="min-h-screen bg-dark-base" />}>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/scaling" element={<Navigate to="/#how-it-works" replace />} />
              <Route path="/about" element={<About />} />
              <Route path="/book-call" element={<Navigate to="/auth?mode=signup" replace />} />
              <Route path="/explore" element={<Explore />} />
              <Route path="/explore/task/:publicId" element={<Explore />} />
              <Route path="/explore/journey/:shareId" element={<Explore />} />
              <Route path="/team-login" element={<TeamLogin />} />
              <Route path="/team/login" element={<Navigate to="/team-login" replace />} />
              <Route path="/auth" element={<Auth />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route element={<WorkerOnboardingGate />}>
              <Route path="/home" element={<Home />} />
              <Route path="/connecting" element={<Connecting />} />
              <Route path="/workers" element={<Workers />} />
              <Route path="/workers/:id" element={<WorkerProfile />} />
              <Route path="/profile" element={<MyProfile />} />
              <Route path="/quotes" element={<Quotes />} />
              <Route path="/messages" element={<Messages />} />
              <Route path="/fast" element={<FastTasks />} />
              <Route path="/suggestions" element={<Suggestions />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/client-tools" element={<Dashboard toolsOnly />} />
              <Route path="/wallet" element={<Wallet />} />
              <Route path="/dto" element={<Dto />} />
              <Route path="/upgrade" element={<UpgradePro />} />
              </Route>
              <Route path="/admin/suggestions" element={<AdminSuggestions />} />
              <Route path="/admin" element={<Admin />} />
              <Route path="/admin/:section" element={<Admin />} />
              <Route path="/settings" element={<AccountSettings />} />
              <Route path="/support" element={<Support />} />
              <Route path="/payout-setup" element={<PayoutSetup />} />
              <Route path="/payout-setup/complete" element={<PayoutSetup />} />
              <Route path="/guide" element={<Navigate to="/" replace />} />
              <Route path="/faq" element={<Navigate to="/" replace />} />
              <Route path="/terms" element={<Legal />} />
              <Route path="/privacy" element={<Legal />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
          </ErrorBoundary>
          <ProUpsellPopup />
          <CountryPrompt />
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
  </ThemeProvider>
);

export default App;
