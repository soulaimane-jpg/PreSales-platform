"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Menu, X } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { bookingUrl } from "@/lib/marketing/content";
import Brand from "./Brand";

const links = [
  { href: "#product-tour", label: "Product" },
  { href: "#why-beforestack", label: "Why BeforeStack" },
  { href: "#use-cases", label: "For teams" },
  { href: "#faq", label: "FAQs" },
];
export default function LandingNavigation() {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const { isAuthenticated } = useAuth();
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape" && open) {
        setOpen(false);
        toggle.current?.focus();
      }
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [open]);
  return (
    <header className="bs-header">
      <div className="bs-container bs-header-inner">
        <Link className="bs-home" href="/" aria-label="BeforeStack home">
          <Brand priority />
        </Link>
        <nav className="bs-desktop-nav" aria-label="Main navigation">
          {links.map((link) => (
            <a key={link.href} href={link.href}>
              {link.label}
            </a>
          ))}
        </nav>
        <div className="bs-header-actions">
          <Link
            className="bs-signin"
            href={isAuthenticated ? "/platform" : "/login"}
          >
            {isAuthenticated ? "Your workspace" : "Sign in"}
          </Link>
          <a
            className="bs-button bs-button-small bs-button-primary bs-header-cta"
            href={bookingUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Book a walkthrough <ArrowRight size={15} />
          </a>
          <button
            ref={toggle}
            className="bs-mobile-toggle"
            onClick={() => setOpen(!open)}
            aria-label={open ? "Close navigation" : "Open navigation"}
            aria-expanded={open}
            aria-controls="bs-mobile-nav"
          >
            {open ? <X size={23} /> : <Menu size={23} />}
          </button>
        </div>
      </div>
      {open && (
        <nav
          className="bs-mobile-nav"
          id="bs-mobile-nav"
          aria-label="Mobile navigation"
        >
          {links.map((link) => (
            <a key={link.href} href={link.href} onClick={() => setOpen(false)}>
              {link.label}
            </a>
          ))}
          <a
            href={bookingUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
          >
            Book a walkthrough <ArrowRight size={16} />
          </a>
        </nav>
      )}
    </header>
  );
}
