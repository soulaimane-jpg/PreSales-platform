"use client";
import { usePathname } from "next/navigation";
import Link from "next/link";
import Brand from "@/components/Landing/BeforeStack/Brand";
import { AuthProvider, useAuth } from "@/app/context/AuthContext";
import { DianaProvider } from "@/app/context/DianaContext";
import { inter, poppins } from "@/app/fonts";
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
              Pricing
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

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <title>BeforeStack - AI-Powered Solution Architecture Platform</title>
        <meta
          name="description"
          content="Meet Diana, your AI architect. Design multi-cloud architectures across GCP, AWS, Azure in minutes. Automated diagrams, BOM estimation, and instant proposals."
        />
        <meta
          name="keywords"
          content="cloud architecture, solution architect, diagramming tool, AI architect, GCP, AWS, Azure, BOM estimation, proposal generation"
        />
        <link rel="icon" href="/brand/beforestack-mark.png" type="image/png" />

        {/* Open Graph */}
        <meta property="og:type" content="website" />
        <meta
          property="og:title"
          content="BeforeStack - AI-Powered Solution Architecture Platform"
        />
        <meta
          property="og:description"
          content="Meet Diana, your AI architect. Design multi-cloud solutions across GCP, AWS, Azure. Automated diagrams, BOM estimation, and instant proposals."
        />
        <meta property="og:site_name" content="BeforeStack" />
        <meta property="og:locale" content="en_US" />

        {/* Twitter Card */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta
          name="twitter:title"
          content="BeforeStack - AI-Powered Cloud Presales Platform"
        />
        <meta
          name="twitter:description"
          content="Meet Diana, your AI architect. Design multi-cloud architectures in minutes with real-time pricing."
        />

        {/* Additional SEO */}
        <meta name="robots" content="index, follow" />
        <meta name="author" content="BeforeStack" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body
        className={`${inter.variable} ${poppins.variable} font-sans bg-white text-slate-900 antialiased`}
      >
        <AuthProvider>
          <DianaProvider>
            {!isLandingPage && !isAuthPage && !isDianaPage && <SimpleHeader />}
            <main
              className={
                !isLandingPage && !isAuthPage && !isDianaPage ? "pt-16" : ""
              }
            >
              {children}
            </main>
          </DianaProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
