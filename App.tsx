import React, { Suspense, lazy } from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
  useLocation,
  useParams,
} from "react-router-dom";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import { AppProvider } from "./context/AppContext";
import { PackagesProvider } from "./context/PackagesContext";
import { TestimonialsProvider } from "./context/TestimonialsContext";
import { SiteSettingsProvider } from "./context/SiteSettingsContext";
import { ModalProvider } from "./context/ModalContext";
import { ThemeProvider } from "./context/ThemeContext";
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import AdminLayout from "./components/admin/AdminLayout";
import Modal from "./components/ui/Modal";
import WhatsAppButton from "./components/WhatsAppButton";
import NewsletterPopup from "./components/NewsletterPopup";
import { API_BASE } from "./lib/constants";

// Skeleton fallbacks
import HomeSkeleton from "./components/skeleton-loaders/home/HomeSkeleton";
import AboutSkeleton from "./components/skeleton-loaders/about/AboutSkeleton";
import ProductSkeleton from "./components/skeleton-loaders/product/ProductSkeleton";
import BlogSkeleton from "./components/skeleton-loaders/blog/BlogSkeleton";
import BlogPostSkeleton from "./components/skeleton-loaders/blog/BlogPostSkeleton";
import ReviewsSkeleton from "./components/skeleton-loaders/reviews/ReviewsSkeleton";
import QuizSkeleton from "./components/skeleton-loaders/quiz/QuizSkeleton";
import ResultsSkeleton from "./components/skeleton-loaders/results/ResultsSkeleton";
import SummarySkeleton from "./components/skeleton-loaders/summary/SummarySkeleton";
import ContactSkeleton from "./components/skeleton-loaders/contact/ContactSkeleton";
import CheckoutSkeleton from "./components/skeleton-loaders/checkout/CheckoutSkeleton";
import ThankYouSkeleton from "./components/skeleton-loaders/thank-you/ThankYouSkeleton";
import DistributorSkeleton from "./components/skeleton-loaders/distributor/DistributorSkeleton";
import AdminSkeleton from "./components/skeleton-loaders/admin/AdminSkeleton";
import Skeleton from "./components/skeleton-loaders/Skeleton";

import { Analytics } from "@vercel/analytics/react";

// Lazy page imports
const Home = lazy(() => import("./pages/Home"));
const About = lazy(() => import("./pages/About"));
const Science = lazy(() => import("./pages/Science"));
const Reviews = lazy(() => import("./pages/Reviews"));
const Quiz = lazy(() => import("./pages/Quiz"));
const Results = lazy(() => import("./pages/Results"));
const Summary = lazy(() => import("./pages/Summary"));
const Contact = lazy(() => import("./pages/Contact"));
const Checkout = lazy(() => import("./pages/Checkout"));
const ThankYou = lazy(() => import("./pages/ThankYou"));
const PaymentStatus = lazy(() => import("./pages/PaymentStatus"));
const Prostanone = lazy(() => import("./pages/Prostanone"));
const Menoset = lazy(() => import("./pages/Menoset"));
const MenosetCheck = lazy(() => import("./pages/MenosetCheck"));
const MenosetResults = lazy(() => import("./pages/MenosetResults"));
const TermsAndConditions = lazy(() => import("./pages/TermsAndConditions"));
const Distributor = lazy(() => import("./pages/Distributor"));
const Blog = lazy(() => import("./pages/Blog"));
const BlogPost = lazy(() => import("./pages/BlogPost"));
const CreateBlog = lazy(() => import("./pages/CreateBlog"));
const AdminLogin = lazy(() => import("./pages/AdminLogin"));
const NotFound = lazy(() => import("./pages/NotFound"));

// Admin dashboard pages
const AdminAnalyticsPage = lazy(() => import("./pages/admin/AdminAnalyticsPage"));
const AdminPackagesPage = lazy(() => import("./pages/admin/AdminPackagesPage"));
const AdminReviewsPage = lazy(() => import("./pages/admin/AdminReviewsPage"));
const AdminBlogPage = lazy(() => import("./pages/admin/AdminBlogPage"));
const AdminAuditLogsPage = lazy(() => import("./pages/admin/AdminAuditLogsPage"));
const AdminSettingsPage = lazy(() => import("./pages/admin/AdminSettingsPage"));

// Wake up Render backend on first load (no-op when API_BASE is empty on Vercel same-origin)
if (API_BASE) {
  fetch(`${API_BASE}/api/ping`).catch(() => {});
}

const ScrollToTop = () => {
  const { pathname, hash } = useLocation();
  React.useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
};

const LegacyBlogEditRedirect: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  return <Navigate to={slug ? `/admin/blog/edit/${slug}` : "/admin/blog"} replace />;
};

const AppShell: React.FC = () => {
  const { pathname } = useLocation();
  const isAdminWorkspace = pathname === "/admin" || pathname.startsWith("/admin/");

  return (
    <div className="flex flex-col min-h-screen">
      {!isAdminWorkspace && <Navbar />}
      {!isAdminWorkspace && <WhatsAppButton />}
      {!isAdminWorkspace && <NewsletterPopup />}
      <main className="grow">
        <Routes>
          <Route
            path="/"
            element={
              <Suspense fallback={<HomeSkeleton />}>
                <Home />
              </Suspense>
            }
          />
          <Route
            path="/about"
            element={
              <Suspense fallback={<AboutSkeleton />}>
                <About />
              </Suspense>
            }
          />
          <Route
            path="/science"
            element={
              <Suspense fallback={<Skeleton className="min-h-screen w-full" />}>
                <Science />
              </Suspense>
            }
          />
          <Route
            path="/reviews"
            element={
              <Suspense fallback={<ReviewsSkeleton />}>
                <Reviews />
              </Suspense>
            }
          />
          <Route
            path="/quiz"
            element={
              <Suspense fallback={<QuizSkeleton />}>
                <Quiz />
              </Suspense>
            }
          />
          <Route
            path="/results"
            element={
              <Suspense fallback={<ResultsSkeleton />}>
                <Results />
              </Suspense>
            }
          />
          <Route
            path="/summary"
            element={
              <Suspense fallback={<SummarySkeleton />}>
                <Summary />
              </Suspense>
            }
          />
          <Route
            path="/contact"
            element={
              <Suspense fallback={<ContactSkeleton />}>
                <Contact />
              </Suspense>
            }
          />
          <Route
            path="/checkout"
            element={
              <Suspense fallback={<CheckoutSkeleton />}>
                <Checkout />
              </Suspense>
            }
          />
          <Route
            path="/thank-you"
            element={
              <Suspense fallback={<ThankYouSkeleton />}>
                <ThankYou />
              </Suspense>
            }
          />
          <Route
            path="/payment-status"
            element={
              <Suspense fallback={<ThankYouSkeleton />}>
                <PaymentStatus />
              </Suspense>
            }
          />
          <Route
            path="/prostanone"
            element={
              <Suspense fallback={<ProductSkeleton />}>
                <Prostanone />
              </Suspense>
            }
          />
          <Route
            path="/menoset"
            element={
              <Suspense fallback={<ProductSkeleton />}>
                <Menoset />
              </Suspense>
            }
          />
          <Route
            path="/menoset-check"
            element={
              <Suspense fallback={<QuizSkeleton />}>
                <MenosetCheck />
              </Suspense>
            }
          />
          <Route
            path="/menoset-results"
            element={
              <Suspense fallback={<ResultsSkeleton />}>
                <MenosetResults />
              </Suspense>
            }
          />
          <Route
            path="/terms"
            element={
              <Suspense fallback={<Skeleton className="min-h-screen w-full" />}>
                <TermsAndConditions />
              </Suspense>
            }
          />
          <Route
            path="/distributor"
            element={
              <Suspense fallback={<DistributorSkeleton />}>
                <Distributor />
              </Suspense>
            }
          />
          <Route
            path="/blog"
            element={
              <Suspense fallback={<BlogSkeleton />}>
                <Blog />
              </Suspense>
            }
          />
          <Route path="/blog/create" element={<Navigate to="/admin/blog/create" replace />} />
          <Route path="/blog/edit/:slug" element={<LegacyBlogEditRedirect />} />
          <Route
            path="/blog/:slug"
            element={
              <Suspense fallback={<BlogPostSkeleton />}>
                <BlogPost />
              </Suspense>
            }
          />
          <Route
            path="/admin-login"
            element={
              <Suspense fallback={<Skeleton className="min-h-screen w-full" />}>
                <AdminLogin />
              </Suspense>
            }
          />

          {/* Consolidated Admin Workspace (no public Navbar/Footer) */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute>
                <AdminLayout />
              </ProtectedRoute>
            }
          >
            <Route
              index
              element={
                <Suspense fallback={<AdminSkeleton />}>
                  <AdminAnalyticsPage />
                </Suspense>
              }
            />
            <Route path="profile" element={<Navigate to="/admin" replace />} />
            <Route
              path="packages"
              element={
                <Suspense fallback={<Skeleton className="min-h-[60vh] w-full" />}>
                  <AdminPackagesPage />
                </Suspense>
              }
            />
            <Route
              path="reviews"
              element={
                <Suspense fallback={<Skeleton className="min-h-[60vh] w-full" />}>
                  <AdminReviewsPage />
                </Suspense>
              }
            />
            <Route
              path="blog"
              element={
                <Suspense fallback={<Skeleton className="min-h-[60vh] w-full" />}>
                  <AdminBlogPage />
                </Suspense>
              }
            />
            <Route
              path="blog/create"
              element={
                <Suspense fallback={<Skeleton className="min-h-[60vh] w-full" />}>
                  <CreateBlog />
                </Suspense>
              }
            />
            <Route
              path="blog/edit/:slug"
              element={
                <Suspense fallback={<Skeleton className="min-h-[60vh] w-full" />}>
                  <CreateBlog />
                </Suspense>
              }
            />
            <Route
              path="audit-logs"
              element={
                <Suspense fallback={<Skeleton className="min-h-[60vh] w-full" />}>
                  <AdminAuditLogsPage />
                </Suspense>
              }
            />
            <Route
              path="settings"
              element={
                <Suspense fallback={<Skeleton className="min-h-[60vh] w-full" />}>
                  <AdminSettingsPage />
                </Suspense>
              }
            />
          </Route>

          <Route
            path="*"
            element={
              <Suspense fallback={<Skeleton className="min-h-screen w-full" />}>
                <NotFound />
              </Suspense>
            }
          />
        </Routes>
      </main>
      {!isAdminWorkspace && <Footer />}
    </div>
  );
};

const App: React.FC = () => {
  return (
    <>
      <ThemeProvider>
        <ModalProvider>
          <AuthProvider>
            <PackagesProvider>
              <TestimonialsProvider>
                <SiteSettingsProvider>
                  <AppProvider>
                    <Router>
                      <ScrollToTop />
                      <AppShell />
                    </Router>
                  </AppProvider>
                </SiteSettingsProvider>
              </TestimonialsProvider>
            </PackagesProvider>
            <Modal />
          </AuthProvider>
        </ModalProvider>
      </ThemeProvider>

      <Analytics />
    </>
  );
};

export default App;
