import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { MaintenanceGuard } from "@/components/MaintenanceGuard";
import AppLayout from "@/components/AppLayout";
import Landing from "./pages/Landing";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import NewProject from "./pages/NewProject";
import ProjectPreview from "./pages/ProjectPreview";
import Pricing from "./pages/Pricing";
import NotFound from "./pages/NotFound";
import AdminLayout from "./pages/admin/AdminLayout";
import AdminOverview from "./pages/admin/AdminOverview";
import AdminUsers from "./pages/admin/AdminUsers";
import AdminProjects from "./pages/admin/AdminProjects";
import AdminPlans from "./pages/admin/AdminPlans";
import AdminPaymentMethods from "./pages/admin/AdminPaymentMethods";
import AdminBlockedUsers from "./pages/admin/AdminBlockedUsers";
import AdminTransactions from "./pages/admin/AdminTransactions";
import AdminBehaviour from "./pages/admin/AdminBehaviour";
import AdminTickets from "./pages/admin/AdminTickets";
import { SiteVisitTracker } from "./components/SiteVisitTracker";
import { PresenceTracker } from "./components/PresenceTracker";
import PublicLanding from "./pages/PublicLanding";
import ChoosePlan from "./pages/ChoosePlan";
import FastSpringCheckout from "./pages/FastSpringCheckout";
import WhopCheckout from "./pages/WhopCheckout";
import Terms from "./pages/Terms";
import Privacy from "./pages/Privacy";
import RefundPolicy from "./pages/RefundPolicy";
import AboutUs from "./pages/AboutUs";
import Profile from "./pages/Profile";
import Settings from "./pages/Settings";
import HelpCenter from "./pages/HelpCenter";
import { AdminRoute } from "./components/AdminRoute";
import { WhatsAppButton } from "./components/WhatsAppButton";
import { TikTokPixel } from "./components/TikTokPixel";
import { FacebookPixel } from "./components/FacebookPixel";
import { ReferralTracker } from "./components/ReferralTracker";
import Affiliate from "./pages/Affiliate";
import Orders from "./pages/Orders";
import AdminAffiliate from "./pages/admin/AdminAffiliate";
import AdminEmails from "./pages/admin/AdminEmails";
import Unsubscribe from "./pages/Unsubscribe";


const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 1000 * 60 * 2, // 2 minutes
    },
  },
});

/** Forces NewProject to fully remount on every navigation to /new */
function NewProjectResettable() {
  const location = useLocation();
  return <NewProject key={location.key} />;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider>
    <AuthProvider>
      <LanguageProvider>
      <TooltipProvider>
        
        <Toaster />
        <Sonner />
        <TikTokPixel />
        <FacebookPixel />
        <BrowserRouter>
          
          <MaintenanceGuard>
          <Routes>
            {/* Public pages (no sidebar) */}
            <Route path="/" element={<Landing />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/project/:id" element={<ProjectPreview />} />
            <Route path="/p/:slug" element={<PublicLanding />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/refund-policy" element={<RefundPolicy />} />
            <Route path="/about" element={<AboutUs />} />
            <Route path="/unsubscribe" element={<Unsubscribe />} />

            {/* Public pages with sidebar (no auth required) */}
            <Route element={<AppLayout />}>
              <Route path="/new" element={<NewProjectResettable />} />
              <Route path="/pricing" element={<Pricing />} />
            </Route>

            {/* Authenticated pages with sidebar */}
            <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/choose-plan" element={<ChoosePlan />} />
              <Route path="/checkout/fastspring/:planId" element={<FastSpringCheckout />} />
              <Route path="/checkout/whop/credits" element={<WhopCheckout />} />
              <Route path="/checkout/whop/:planId" element={<WhopCheckout />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/help" element={<HelpCenter />} />
              <Route path="/affiliate" element={<Affiliate />} />
              <Route path="/orders" element={<Orders />} />
            </Route>

            {/* Admin */}
            <Route path="/admin" element={<AdminRoute><AdminLayout /></AdminRoute>}>
              <Route index element={<AdminOverview />} />
              <Route path="users" element={<AdminUsers />} />
              <Route path="projects" element={<AdminProjects />} />
              <Route path="plans" element={<AdminPlans />} />
              <Route path="payments" element={<AdminPaymentMethods />} />
              <Route path="blocked" element={<AdminBlockedUsers />} />
              <Route path="transactions" element={<AdminTransactions />} />
              <Route path="behaviour" element={<AdminBehaviour />} />
              <Route path="tickets" element={<AdminTickets />} />
              <Route path="affiliate" element={<AdminAffiliate />} />
              <Route path="emails" element={<AdminEmails />} />
            </Route>

            <Route path="*" element={<NotFound />} />
          </Routes>
          <SiteVisitTracker />
          <PresenceTracker />
          <ReferralTracker />
          </MaintenanceGuard>
        </BrowserRouter>
        <WhatsAppButton />
      </TooltipProvider>
      </LanguageProvider>
    </AuthProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
