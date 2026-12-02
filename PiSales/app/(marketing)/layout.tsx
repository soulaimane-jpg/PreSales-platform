"use client";
import { usePathname } from "next/navigation";
import Link from "next/link";
import Brand from "@/components/Landing/BeforeStack/Brand";
import { AuthProvider, useAuth } from "@/app/context/AuthContext";
import { DianaProvider } from "@/app/context/DianaContext";
import { inter } from "@/app/fonts";
import "@/components/Landing/BeforeStack/beforestack.css";
import "../globals.css";

function SimpleHeader() {
  const { isAuthenticated, logout } = useAuth();

  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-[#0a0a0a]/95 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <Link href="/" className="flex items-center gap-2.5">
            <Brand />
          </Link>
          <nav className="hidden md:flex items-center gap-8">
            <Link
              href="/#features"
              className="text-sm text-gray-400 hover:text-white transition-colors font-medium"
            >
              Features
            </Link>
            <Link
              href="/#pricing"
              className="text-sm text-gray-400 hover:text-white transition-colors font-medium"
            >
              Get started
            </Link>
            <Link
              href="/#use-cases"
              className="text-sm text-gray-400 hover:text-white transition-colors font-medium"
            >
              Use Cases
            </Link>
            <a
              href="https://cal.com/soulaimane-hgbko1/30min?overlayCalendar=true"
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-gray-400 hover:text-white transition-colors font-medium"
            >
              Enterprise
            </a>
          </nav>
          <div className="flex items-center gap-4">
            {isAuthenticated ? (
              <>
                <Link
                  href="/platform"
                  className="text-sm text-gray-400 hover:text-white transition-colors font-medium"
                >
                  Dashboard
                </Link>
                <Link
                  href="/diana/designer"
                  className="px-4 py-2 bg-[#1a1a1a] border border-blue-600 text-blue-400 text-sm font-semibold rounded-lg hover:bg-blue-600/10 hover:text-blue-300 transition-all"
                >
                  Design Architecture
                </Link>
                <button
                  onClick={() => logout()}
                  className="text-sm text-gray-400 hover:text-white transition-colors font-medium"
                >
                  Sign out
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="text-sm text-gray-400 hover:text-white transition-colors font-medium"
                >
                  Login
                </Link>
                <a
                  href="https://cal.com/soulaimane-hgbko1/30min?overlayCalendar=true"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 bg-[#1a1a1a] border border-gray-700 text-white text-sm font-medium rounded-lg hover:bg-[#222] hover:border-gray-600 transition-all"
                >
                  Book a demo
                </a>
                <Link
                  href="/diana"
                  className="px-4 py-2 bg-[#F97316] text-white text-sm font-semibold rounded-lg hover:bg-[#EA580C] transition-all shadow-lg shadow-orange-500/20"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isLandingPage = pathname === "/";
  const isAuthPage = pathname === "/login" || pathname === "/signup";
  // Hide header on all Diana pages (chat and designer)
  const isDianaPage = pathname?.startsWith("/diana");
  const showHeader = !isLandingPage && !isAuthPage && !isDianaPage;

  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${inter.variable} font-sans bg-white text-slate-900 antialiased`}
      >
        <AuthProvider>
          <DianaProvider>
            {showHeader && <SimpleHeader />}
            {isLandingPage ? (
              children
            ) : (
              <main className={showHeader ? "pt-16" : ""}>{children}</main>
            )}
          </DianaProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
