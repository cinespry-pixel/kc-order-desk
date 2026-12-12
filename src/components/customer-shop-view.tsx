"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "motion/react";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Home,
  LayoutGrid,
  MessageCircle,
  Minus,
  Moon,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Sun,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { useTheme } from "@/components/theme-provider";
import { useToast } from "@/components/toast-provider";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { formatIstDateTime } from "@/lib/timezone";
import type {
  CustomerAppConfig,
  CustomerOrderStatusView,
  StorefrontProduct,
} from "@/lib/types";

interface CartItem {
  product_id: string;
  variant_id: string;
  title: string;
  variant_title: string | null;
  sku: string | null;
  image_url: string | null;
  unit_price: number;
  quantity: number;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const ORDER_STEPS = [
  { key: "unassigned", label: "Order Confirmed" },
  { key: "processing", label: "Processing & QC" },
  { key: "packing", label: "Careful Packing" },
  { key: "ready_to_dispatch", label: "Ready to Dispatch" },
  { key: "completed", label: "Dispatched" },
];

function getStepIndex(status: string) {
  if (status === "completed") return 4;
  if (status === "ready_to_dispatch") return 3;
  if (status === "packing") return 2;
  if (status === "processing" || status === "assigned" || status === "on_hold") return 1;
  return 0;
}

export function CustomerShopView({
  initialConfig,
  initialProducts,
  shopifyConnected,
}: {
  initialConfig: CustomerAppConfig;
  initialProducts: StorefrontProduct[];
  shopifyConnected: boolean;
}) {
  const { resolvedTheme, setTheme } = useTheme();
  const { pushToast } = useToast();

  const [config, setConfig] = useState<CustomerAppConfig>(initialConfig);
  const [products, setProducts] = useState<StorefrontProduct[]>(initialProducts);
  const [activeCollection, setActiveCollection] = useState("All");
  const [search, setSearch] = useState("");
  const [mobileTab, setMobileTab] = useState<"home" | "catalog" | "track">("home");

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [trackOpen, setTrackOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<StorefrontProduct | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string>("");
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  // Checkout state
  const [custName, setCustName] = useState("");
  const [custPhone, setCustPhone] = useState("");
  const [custEmail, setCustEmail] = useState("");
  const [address1, setAddress1] = useState("");
  const [city, setCity] = useState("");
  const [province, setProvince] = useState("");
  const [zip, setZip] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<
    "cod" | "shopify_invoice" | "whatsapp_confirm"
  >("cod");
  const [notes, setNotes] = useState("");
  const [checkingOut, setCheckingOut] = useState(false);
  const [lastPlacedOrder, setLastPlacedOrder] = useState<{
    order_number: string;
    invoice_url: string | null;
    total_amount: number;
  } | null>(null);

  // Tracking state
  const [trackOrderNum, setTrackOrderNum] = useState("");
  const [trackContact, setTrackContact] = useState("");
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackedOrder, setTrackedOrder] = useState<CustomerOrderStatusView | null>(null);
  const [recentOrderNumbers, setRecentOrderNumbers] = useState<string[]>([]);

  // Restore saved cart & customer details locally
  useEffect(() => {
    try {
      const savedCart = localStorage.getItem("kc_shop_cart");
      if (savedCart) setCart(JSON.parse(savedCart) as CartItem[]);
      const savedProfile = localStorage.getItem("kc_shop_customer");
      if (savedProfile) {
        const p = JSON.parse(savedProfile) as Record<string, string>;
        if (p.name) setCustName(p.name);
        if (p.phone) {
          setCustPhone(p.phone);
          setTrackContact(p.phone);
        }
        if (p.email) setCustEmail(p.email);
        if (p.address1) setAddress1(p.address1);
        if (p.city) setCity(p.city);
        if (p.province) setProvince(p.province);
        if (p.zip) setZip(p.zip);
      }
      const savedOrders = localStorage.getItem("kc_shop_recent_orders");
      if (savedOrders) {
        const parsed = JSON.parse(savedOrders) as string[];
        setRecentOrderNumbers(parsed);
        if (parsed[0]) setTrackOrderNum(parsed[0]);
      }
    } catch {
      // ignore storage errors
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("kc_shop_cart", JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  // Live Server-Driven Remote Config + Catalog sync (zero reinstalls needed!)
  const refreshLiveStorefront = useCallback(async (forceCatalog = false) => {
    try {
      const res = await fetch(`/api/shop/catalog${forceCatalog ? "?refresh=1" : ""}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        config: CustomerAppConfig;
        products: StorefrontProduct[];
      };
      setConfig(data.config);
      setProducts(data.products);
    } catch {
      // ignore silent sync failures
    }
  }, []);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    const poll = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        refreshLiveStorefront(false);
      }
    }, 25_000);

    if (!supabase) return () => clearInterval(poll);

    const rtChannel = supabase
      .channel("kc-app-live")
      .on("broadcast", { event: "app_config_updated" }, () => {
        refreshLiveStorefront(false);
      })
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "application_settings" },
        () => refreshLiveStorefront(false)
      )
      .subscribe();

    return () => {
      clearInterval(poll);
      supabase.removeChannel(rtChannel);
    };
  }, [refreshLiveStorefront]);

  // Live refresh tracked order when drawer/tab is open
  const runOrderLookup = useCallback(
    async (silent = false) => {
      if (!trackOrderNum.trim() || !trackContact.trim()) return;
      if (!silent) setTrackingLoading(true);
      try {
        const res = await fetch("/api/shop/track", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            order_number: trackOrderNum.trim(),
            contact: trackContact.trim(),
          }),
        });
        const data = (await res.json()) as {
          order?: CustomerOrderStatusView;
          error?: string;
        };
        if (!res.ok) {
          if (!silent) {
            setTrackedOrder(null);
            pushToast("Order lookup notice", {
              description: data.error,
              variant: "info",
            });
          }
          return;
        }
        if (data.order) setTrackedOrder(data.order);
      } finally {
        if (!silent) setTrackingLoading(false);
      }
    },
    [trackOrderNum, trackContact, pushToast]
  );

  useEffect(() => {
    if (!trackOpen && mobileTab !== "track") return;
    if (!trackedOrder) return;
    const id = setInterval(() => runOrderLookup(true), 15_000);
    return () => clearInterval(id);
  }, [trackOpen, mobileTab, trackedOrder, runOrderLookup]);

  const sectionVisible = (type: CustomerAppConfig["sections"][number]["type"]) =>
    config.sections.find((s) => s.type === type)?.is_visible !== false;

  const collectionsList = useMemo(() => {
    const discovered = Array.from(
      new Set([
        ...config.collections,
        ...products.map((p) => p.product_type).filter(Boolean),
      ])
    );
    return ["All", ...discovered];
  }, [config.collections, products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (activeCollection !== "All") {
        const matchCol =
          p.product_type.toLowerCase() === activeCollection.toLowerCase() ||
          p.tags.some((t) => t.toLowerCase() === activeCollection.toLowerCase());
        if (!matchCol) return false;
      }
      if (q) {
        const hay = `${p.title} ${p.description} ${p.product_type} ${p.tags.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, activeCollection, search]);

  const cartCount = useMemo(
    () => cart.reduce((acc, item) => acc + item.quantity, 0),
    [cart]
  );
  const cartSubtotal = useMemo(
    () => cart.reduce((acc, item) => acc + item.unit_price * item.quantity, 0),
    [cart]
  );

  function addToCart(product: StorefrontProduct, variantId?: string) {
    const chosenVariant =
      product.variants.find((v) => v.id === variantId) || product.variants[0];
    if (!chosenVariant) return;

    setCart((prev) => {
      const idx = prev.findIndex((i) => i.variant_id === chosenVariant.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [
        ...prev,
        {
          product_id: product.id,
          variant_id: chosenVariant.id,
          title: product.title,
          variant_title: chosenVariant.title !== "Default Title" ? chosenVariant.title : null,
          sku: chosenVariant.sku,
          image_url: product.image_url,
          unit_price: chosenVariant.price,
          quantity: 1,
        },
      ];
    });
    pushToast(`Added ${product.title} to bag`, { variant: "success" });
  }

  async function submitCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (cart.length === 0) return;
    setCheckingOut(true);
    try {
      const res = await fetch("/api/shop/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: custName,
          customer_phone: custPhone,
          customer_email: custEmail,
          address1,
          city,
          province,
          zip,
          payment_method: paymentMethod,
          notes,
          items: cart,
        }),
      });
      const data = (await res.json()) as {
        order_number?: string;
        invoice_url?: string | null;
        total_amount?: number;
        error?: string;
      };
      if (!res.ok || !data.order_number) {
        throw new Error(data.error || "Checkout failed");
      }

      try {
        localStorage.setItem(
          "kc_shop_customer",
          JSON.stringify({
            name: custName,
            phone: custPhone,
            email: custEmail,
            address1,
            city,
            province,
            zip,
          })
        );
        const nextHistory = [
          data.order_number,
          ...recentOrderNumbers.filter((n) => n !== data.order_number),
        ].slice(0, 8);
        setRecentOrderNumbers(nextHistory);
        localStorage.setItem("kc_shop_recent_orders", JSON.stringify(nextHistory));
      } catch {
        // ignore storage errors
      }

      setLastPlacedOrder({
        order_number: data.order_number,
        invoice_url: data.invoice_url || null,
        total_amount: data.total_amount || cartSubtotal,
      });
      setTrackOrderNum(data.order_number);
      setTrackContact(custPhone);
      setCart([]);
      pushToast(`Order ${data.order_number} confirmed!`, { variant: "success" });

      if (data.invoice_url) {
        window.open(data.invoice_url, "_blank", "noopener,noreferrer");
      } else if (paymentMethod === "whatsapp_confirm" && config.whatsapp_support_number) {
        const msg = encodeURIComponent(
          `Hello ${config.brand_name}, I placed order ${data.order_number} (₹${(
            data.total_amount || cartSubtotal
          ).toLocaleString("en-IN")}) for delivery to ${city}.`
        );
        const cleanWa = config.whatsapp_support_number.replace(/\D/g, "");
        window.open(`https://wa.me/${cleanWa}?text=${msg}`, "_blank", "noopener,noreferrer");
      }
    } catch (err) {
      pushToast("Could not place order", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setCheckingOut(false);
    }
  }

  const cardRadius = config.corner_style === "soft" ? "rounded-[16px]" : "rounded-[10px]";
  const activeBanner = config.banners.find((b) => b.is_active) || config.banners[0];

  if (config.maintenance_mode) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 text-center">
        <div className="max-w-md rounded-[20px] border border-rule bg-surface p-8 shadow-elevated">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[12px] bg-accent-soft text-accent">
            <Sparkles className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-[20px] font-semibold text-ink">{config.brand_name}</h1>
          <p className="mt-2 text-[14px] text-muted">{config.maintenance_message}</p>
          <button
            type="button"
            onClick={() => refreshLiveStorefront(true)}
            className="mt-6 inline-flex h-9 items-center gap-2 rounded-[10px] px-4 text-[13px] font-semibold text-white"
            style={{ backgroundColor: config.accent_color }}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Check Status
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen bg-canvas pb-20 text-ink md:pb-10"
      style={{ ["--shop-accent" as string]: config.accent_color }}
    >
      {/* Live Announcement Bar */}
      {config.announcement_enabled && sectionVisible("announcement") && (
        <div
          className="px-4 py-2 text-center text-[12px] font-medium text-white"
          style={{ backgroundColor: config.accent_color }}
        >
          {config.announcement_text}
        </div>
      )}

      {/* Sticky Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-rule bg-surface">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <BrandMark />
            <div className="hidden min-w-0 sm:block">
              <div className="truncate text-[14px] font-semibold tracking-tight text-ink">
                {config.brand_name}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald" />
                <span>Live App v{config.config_version}</span>
              </div>
            </div>
          </div>

          <div className="relative hidden max-w-md flex-1 md:block">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-subtle" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products, craft, or SKU…"
              className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas pl-9 pr-3 text-[13px]"
            />
          </div>

          <div className="flex items-center gap-2">
            {installPrompt && (
              <button
                type="button"
                onClick={async () => {
                  await installPrompt.prompt();
                  setInstallPrompt(null);
                }}
                className="hidden h-9 items-center gap-1.5 rounded-[10px] border border-rule-strong bg-panel px-3 text-[12px] font-medium text-ink hover:bg-rule/40 sm:inline-flex"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Install App</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setTrackOpen(true)}
              className="hidden h-9 items-center gap-1.5 rounded-[10px] border border-rule bg-surface px-3 text-[12.5px] font-medium text-ink hover:bg-panel sm:inline-flex"
            >
              <Truck className="h-3.5 w-3.5 text-muted" />
              <span>Track Order</span>
            </button>

            <button
              type="button"
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
              aria-label="Toggle theme"
              className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-rule bg-surface text-muted hover:bg-panel hover:text-ink"
            >
              {resolvedTheme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="inline-flex h-9 items-center gap-2 rounded-[10px] px-3.5 text-[12.5px] font-semibold text-white transition-transform active:scale-[0.98]"
              style={{ backgroundColor: config.accent_color }}
            >
              <ShoppingBag className="h-4 w-4" />
              <span>Bag</span>
              <span className="rounded-full bg-black/20 px-1.5 py-0.5 text-[11px] tabular-nums">
                {cartCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-5 sm:px-6 sm:py-7">
        {/* Mobile Search Bar */}
        <div className="relative md:hidden">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-subtle" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products…"
            className="h-9 w-full rounded-[10px] border border-rule-strong bg-surface pl-9 pr-3 text-[13px]"
          />
        </div>

        {/* Mobile Track Tab Shortcut View */}
        {mobileTab === "track" ? (
          <section className="space-y-4">
            <div className={`${cardRadius} border border-rule bg-surface p-5 shadow-card`}>
              <h2 className="text-[17px] font-semibold text-ink">Live Order Tracking</h2>
              <p className="mt-1 text-[12.5px] text-muted">
                Enter your order number and matching phone or email to watch real-time packing &amp; dispatch status.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runOrderLookup(false);
                }}
                className="mt-4 space-y-3"
              >
                <input
                  required
                  value={trackOrderNum}
                  onChange={(e) => setTrackOrderNum(e.target.value)}
                  placeholder="Order Number (e.g. #KC-261212-1042 or #1024)"
                  className="h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px]"
                />
                <input
                  required
                  value={trackContact}
                  onChange={(e) => setTrackContact(e.target.value)}
                  placeholder="Phone number or email used on order"
                  className="h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px]"
                />
                <button
                  type="submit"
                  disabled={trackingLoading}
                  className="h-10 w-full rounded-[10px] text-[13px] font-semibold text-white"
                  style={{ backgroundColor: config.accent_color }}
                >
                  {trackingLoading ? "Checking Desk…" : "Track Live Status"}
                </button>
              </form>
              {trackedOrder && (
                <TrackedOrderTimeline order={trackedOrder} accentColor={config.accent_color} />
              )}
            </div>
          </section>
        ) : (
          <>
            {/* Hero Section */}
            {sectionVisible("hero") && activeBanner && mobileTab === "home" && (
              <section
                className={`${cardRadius} overflow-hidden border p-6 sm:p-9 ${
                  config.hero_tone === "obsidian"
                    ? "border-transparent bg-[#12141a] text-white"
                    : config.hero_tone === "ivory"
                      ? "border-rule bg-white text-[#12141a]"
                      : "border-rule bg-surface text-ink shadow-card"
                }`}
              >
                <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
                  <div className="space-y-3 lg:col-span-8">
                    <span
                      className="inline-block text-[11px] font-bold uppercase tracking-[0.1em]"
                      style={{ color: config.accent_color }}
                    >
                      {activeBanner.eyebrow}
                    </span>
                    <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.02em] sm:text-[36px]">
                      {activeBanner.title}
                    </h1>
                    <p
                      className={`max-w-2xl text-[14px] leading-relaxed sm:text-[15px] ${
                        config.hero_tone === "obsidian" ? "text-white/75" : "text-muted"
                      }`}
                    >
                      {activeBanner.subtitle}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <a
                        href="#catalog-grid"
                        className="inline-flex h-10 items-center rounded-[10px] px-5 text-[13px] font-semibold text-white"
                        style={{ backgroundColor: config.accent_color }}
                      >
                        {activeBanner.cta_label}
                      </a>
                      <button
                        type="button"
                        onClick={() => setTrackOpen(true)}
                        className={`inline-flex h-10 items-center gap-2 rounded-[10px] border px-4 text-[13px] font-medium ${
                          config.hero_tone === "obsidian"
                            ? "border-white/20 text-white hover:bg-white/10"
                            : "border-rule-strong bg-canvas text-ink hover:bg-panel"
                        }`}
                      >
                        <Truck className="h-4 w-4" />
                        Track Order
                      </button>
                    </div>
                  </div>
                  <div className="hidden lg:col-span-4 lg:flex lg:flex-col lg:items-end">
                    <div
                      className={`w-full rounded-[14px] border p-4 text-[12.5px] ${
                        config.hero_tone === "obsidian"
                          ? "border-white/15 bg-white/5 text-white"
                          : "border-rule bg-panel/70 text-ink"
                      }`}
                    >
                      <div className="font-semibold">Direct Brand Desk</div>
                      <div
                        className={`mt-1 text-[12px] ${
                          config.hero_tone === "obsidian" ? "text-white/70" : "text-muted"
                        }`}
                      >
                        {config.brand_tagline}
                      </div>
                      <div className="mt-3 flex items-center gap-2 text-[11.5px]">
                        <span className="h-2 w-2 rounded-full bg-emerald" />
                        <span>
                          {shopifyConnected
                            ? "Synced live with Shopify Inventory"
                            : "Verified Brand Catalog Active"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Collection Filter Chips */}
            {sectionVisible("collections") && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {collectionsList.map((col) => {
                  const active = activeCollection.toLowerCase() === col.toLowerCase();
                  return (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setActiveCollection(col)}
                      className={`shrink-0 rounded-[10px] px-3.5 py-2 text-[12.5px] font-medium transition-colors ${
                        active
                          ? "text-white"
                          : "border border-rule bg-surface text-muted hover:text-ink"
                      }`}
                      style={active ? { backgroundColor: config.accent_color } : undefined}
                    >
                      {col}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Product Catalog Grid */}
            {sectionVisible("catalog") && (
              <section id="catalog-grid" className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-[18px] font-semibold tracking-[-0.015em] text-ink">
                    {activeCollection === "All" ? "Featured Collection" : activeCollection}
                    <span className="ml-2 text-[13px] font-normal text-muted tabular-nums">
                      ({filteredProducts.length})
                    </span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => refreshLiveStorefront(true)}
                    className="inline-flex items-center gap-1.5 text-[12px] font-medium text-muted hover:text-ink"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Refresh</span>
                  </button>
                </div>

                {filteredProducts.length === 0 ? (
                  <div
                    className={`${cardRadius} border border-rule bg-surface p-10 text-center shadow-card`}
                  >
                    <Package className="mx-auto h-9 w-9 text-subtle" />
                    <div className="mt-3 text-[15px] font-semibold text-ink">
                      Catalog Ready for Publishing
                    </div>
                    <p className="mx-auto mt-1 max-w-md text-[13px] text-muted">
                      Connect your Shopify store in Admin or add curated launches in{" "}
                      <strong>App &amp; Store Builder</strong> — products will appear here live across Web, Windows, and Android.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {filteredProducts.map((product) => (
                      <article
                        key={product.id}
                        className={`group flex flex-col overflow-hidden border border-rule bg-surface shadow-card transition-all duration-150 hover:border-rule-strong hover:shadow-elevated ${cardRadius}`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedProduct(product);
                            setSelectedVariantId(product.variants[0]?.id || "");
                          }}
                          className="relative aspect-[4/3] w-full overflow-hidden bg-panel text-left"
                        >
                          {product.image_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={product.image_url}
                              alt={product.title}
                              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                            />
                          ) : (
                            <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-subtle">
                              <Package className="h-7 w-7" />
                              <span className="text-[11px] font-medium">
                                {product.product_type}
                              </span>
                            </div>
                          )}
                          <span className="absolute left-2.5 top-2.5 rounded-[6px] bg-surface px-2 py-0.5 text-[10.5px] font-medium text-ink shadow-card">
                            {product.product_type}
                          </span>
                        </button>

                        <div className="flex flex-1 flex-col justify-between p-4">
                          <div>
                            <h3 className="line-clamp-1 text-[14.5px] font-semibold text-ink">
                              {product.title}
                            </h3>
                            <p className="mt-1 line-clamp-2 text-[12px] text-muted">
                              {product.description || "Authentic K. Chinnadurai & Co. release."}
                            </p>
                          </div>

                          <div className="mt-4 flex items-center justify-between gap-2 pt-2">
                            {config.show_prices ? (
                              <span className="text-[15px] font-semibold text-ink tabular-nums">
                                ₹{product.price_min.toLocaleString("en-IN")}
                              </span>
                            ) : (
                              <span className="text-[12px] text-muted">Inquiry Price</span>
                            )}
                            <button
                              type="button"
                              disabled={!product.available_for_sale}
                              onClick={() => addToCart(product)}
                              className="inline-flex h-8 items-center gap-1 rounded-[8px] px-3 text-[12px] font-semibold text-white disabled:opacity-40"
                              style={{ backgroundColor: config.accent_color }}
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>{product.available_for_sale ? "Add" : "Sold Out"}</span>
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Inline Quick Tracker & Trust Strip */}
            {sectionVisible("trust_strip") && (
              <section className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-3">
                <div className={`${cardRadius} border border-rule bg-surface p-4`}>
                  <ShieldCheck className="h-5 w-5" style={{ color: config.accent_color }} />
                  <div className="mt-2 text-[13.5px] font-semibold text-ink">
                    Verified Authenticity
                  </div>
                  <p className="mt-0.5 text-[12px] text-muted">
                    Every piece inspected and packed directly by our Chennai fulfillment team.
                  </p>
                </div>
                <div className={`${cardRadius} border border-rule bg-surface p-4`}>
                  <Truck className="h-5 w-5" style={{ color: config.accent_color }} />
                  <div className="mt-2 text-[13.5px] font-semibold text-ink">
                    Live Dispatch Milestones
                  </div>
                  <p className="mt-0.5 text-[12px] text-muted">
                    Watch your order move from QC to Packing and Dispatch in real time.
                  </p>
                </div>
                <div className={`${cardRadius} border border-rule bg-surface p-4`}>
                  <MessageCircle className="h-5 w-5" style={{ color: config.accent_color }} />
                  <div className="mt-2 text-[13.5px] font-semibold text-ink">
                    Direct WhatsApp Concierge
                  </div>
                  <p className="mt-0.5 text-[12px] text-muted">
                    {config.whatsapp_support_number
                      ? `Instant support on ${config.whatsapp_support_number}`
                      : "Dedicated customer assistance for all active dispatches."}
                  </p>
                </div>
              </section>
            )}
          </>
        )}
      </main>

      {/* Mobile Native Bottom Tab Navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-rule bg-surface py-1.5 md:hidden">
        {[
          { id: "home" as const, label: "Home", icon: Home, onClick: () => setMobileTab("home") },
          {
            id: "catalog" as const,
            label: "Catalog",
            icon: LayoutGrid,
            onClick: () => setMobileTab("catalog"),
          },
          {
            id: "track" as const,
            label: "Track",
            icon: Truck,
            onClick: () => setMobileTab("track"),
          },
        ].map((t) => {
          const Icon = t.icon;
          const active = mobileTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={t.onClick}
              className="flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-medium"
              style={active ? { color: config.accent_color } : undefined}
            >
              <Icon className="h-4 w-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setCartOpen(true)}
          className="relative flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-medium text-ink"
        >
          <ShoppingBag className="h-4 w-4" />
          <span>Bag ({cartCount})</span>
        </button>
      </nav>

      {/* Product Detail Modal */}
      <Dialog.Root
        open={Boolean(selectedProduct)}
        onOpenChange={(v) => !v && setSelectedProduct(null)}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 kc-scrim" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[calc(100vw-24px)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[20px] border border-rule bg-surface p-5 text-ink shadow-modal animate-kc-pop-in">
            {selectedProduct && (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div
                      className="text-[11px] font-semibold uppercase tracking-[0.06em]"
                      style={{ color: config.accent_color }}
                    >
                      {selectedProduct.product_type}
                    </div>
                    <Dialog.Title className="text-[18px] font-semibold text-ink">
                      {selectedProduct.title}
                    </Dialog.Title>
                  </div>
                  <Dialog.Close className="rounded-[8px] p-1 text-muted hover:bg-panel hover:text-ink">
                    <X className="h-4 w-4" />
                  </Dialog.Close>
                </div>

                {selectedProduct.image_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={selectedProduct.image_url}
                    alt={selectedProduct.title}
                    className="max-h-60 w-full rounded-[12px] border border-rule object-cover"
                  />
                )}

                <p className="text-[13px] leading-relaxed text-muted">
                  {selectedProduct.description}
                </p>

                {selectedProduct.variants.length > 1 && (
                  <div>
                    <label className="mb-1.5 block text-[12px] font-medium text-ink">
                      Select Option
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {selectedProduct.variants.map((v) => {
                        const active = (selectedVariantId || selectedProduct.variants[0]?.id) === v.id;
                        return (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => setSelectedVariantId(v.id)}
                            className={`rounded-[8px] border px-3 py-1.5 text-[12px] font-medium ${
                              active
                                ? "text-white border-transparent"
                                : "border-rule bg-panel text-ink"
                            }`}
                            style={active ? { backgroundColor: config.accent_color } : undefined}
                          >
                            {v.title} · ₹{v.price.toLocaleString("en-IN")}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-rule pt-4">
                  <span className="text-[18px] font-semibold tabular-nums text-ink">
                    ₹
                    {(
                      selectedProduct.variants.find((v) => v.id === selectedVariantId)?.price ??
                      selectedProduct.price_min
                    ).toLocaleString("en-IN")}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      addToCart(selectedProduct, selectedVariantId);
                      setSelectedProduct(null);
                      setCartOpen(true);
                    }}
                    className="inline-flex h-10 items-center gap-2 rounded-[10px] px-5 text-[13px] font-semibold text-white"
                    style={{ backgroundColor: config.accent_color }}
                  >
                    <ShoppingBag className="h-4 w-4" />
                    <span>Add to Bag</span>
                  </button>
                </div>
              </div>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Slide-Over Cart & Checkout Drawer */}
      <Dialog.Root open={cartOpen} onOpenChange={setCartOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 kc-scrim" />
          <Dialog.Content className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-rule bg-surface text-ink shadow-modal">
            <div className="flex items-center justify-between border-b border-rule px-5 py-4">
              <Dialog.Title className="flex items-center gap-2 text-[16px] font-semibold">
                <ShoppingBag className="h-4 w-4" style={{ color: config.accent_color }} />
                <span>Your Shopping Bag ({cartCount})</span>
              </Dialog.Title>
              <Dialog.Close className="rounded-[8px] p-1 text-muted hover:bg-panel hover:text-ink">
                <X className="h-4 w-4" />
              </Dialog.Close>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {lastPlacedOrder && cart.length === 0 ? (
                <div className="rounded-[14px] border border-emerald/40 bg-emerald-soft p-5 text-center">
                  <CheckCircle2 className="mx-auto h-9 w-9 text-emerald" />
                  <h3 className="mt-2 text-[16px] font-semibold text-ink">
                    Order Confirmed: {lastPlacedOrder.order_number}
                  </h3>
                  <p className="mt-1 text-[12.5px] text-muted">
                    Your order is now live on K. Chinnadurai &amp; Co.&apos;s dispatch desk.
                  </p>
                  <div className="mt-4 flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCartOpen(false);
                        setTrackOpen(true);
                        runOrderLookup(false);
                      }}
                      className="h-9 rounded-[10px] text-[12.5px] font-semibold text-white"
                      style={{ backgroundColor: config.accent_color }}
                    >
                      Track Order Live
                    </button>
                    {lastPlacedOrder.invoice_url && (
                      <a
                        href={lastPlacedOrder.invoice_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] border border-rule-strong bg-surface text-[12.5px] font-medium text-ink"
                      >
                        <span>Complete Payment on Shopify</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              ) : cart.length === 0 ? (
                <div className="py-12 text-center text-muted">
                  <ShoppingBag className="mx-auto h-9 w-9 text-subtle" />
                  <p className="mt-2 text-[13px]">Your bag is empty.</p>
                </div>
              ) : (
                <>
                  <div className="divide-y divide-rule rounded-[12px] border border-rule">
                    {cart.map((item) => (
                      <div key={item.variant_id} className="flex items-center justify-between gap-3 p-3">
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-semibold text-ink">
                            {item.title}
                          </div>
                          {item.variant_title && (
                            <div className="text-[11px] text-muted">{item.variant_title}</div>
                          )}
                          <div className="mt-1 text-[12px] font-medium tabular-nums text-ink">
                            ₹{(item.unit_price * item.quantity).toLocaleString("en-IN")}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setCart((prev) =>
                                prev
                                  .map((c) =>
                                    c.variant_id === item.variant_id
                                      ? { ...c, quantity: c.quantity - 1 }
                                      : c
                                  )
                                  .filter((c) => c.quantity > 0)
                              )
                            }
                            className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-rule hover:bg-panel"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-6 text-center text-[12px] font-semibold tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setCart((prev) =>
                                prev.map((c) =>
                                  c.variant_id === item.variant_id
                                    ? { ...c, quantity: c.quantity + 1 }
                                    : c
                                )
                              )
                            }
                            className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-rule hover:bg-panel"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setCart((prev) =>
                                prev.filter((c) => c.variant_id !== item.variant_id)
                              )
                            }
                            className="ml-1 inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-muted hover:bg-crimson-soft hover:text-crimson"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <form id="shop-checkout-form" onSubmit={submitCheckout} className="space-y-3">
                    <div className="text-[13px] font-semibold text-ink">Delivery Details</div>
                    <input
                      required
                      value={custName}
                      onChange={(e) => setCustName(e.target.value)}
                      placeholder="Full Name *"
                      className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px]"
                    />
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <input
                        required
                        value={custPhone}
                        onChange={(e) => setCustPhone(e.target.value)}
                        placeholder="Phone Number *"
                        className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px]"
                      />
                      <input
                        type="email"
                        value={custEmail}
                        onChange={(e) => setCustEmail(e.target.value)}
                        placeholder="Email (optional)"
                        className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px]"
                      />
                    </div>
                    <input
                      required
                      value={address1}
                      onChange={(e) => setAddress1(e.target.value)}
                      placeholder="Street Address / Door No *"
                      className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px]"
                    />
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        required
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="City *"
                        className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-2.5 text-[12.5px]"
                      />
                      <input
                        value={province}
                        onChange={(e) => setProvince(e.target.value)}
                        placeholder="State"
                        className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-2.5 text-[12.5px]"
                      />
                      <input
                        required
                        value={zip}
                        onChange={(e) => setZip(e.target.value)}
                        placeholder="PIN *"
                        className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-2.5 text-[12.5px]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[12px] font-medium text-ink">Order Method</div>
                      <select
                        value={paymentMethod}
                        onChange={(e) =>
                          setPaymentMethod(
                            e.target.value as "cod" | "shopify_invoice" | "whatsapp_confirm"
                          )
                        }
                        className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[12.5px]"
                      >
                        {config.allow_cod_orders && (
                          <option value="cod">Cash on Delivery / Direct Desk Order</option>
                        )}
                        {shopifyConnected && (
                          <option value="shopify_invoice">Shopify Online Checkout</option>
                        )}
                        {config.allow_whatsapp_checkout && (
                          <option value="whatsapp_confirm">Confirm via WhatsApp</option>
                        )}
                      </select>
                    </div>

                    <input
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Delivery instructions or gift note (optional)"
                      className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[12.5px]"
                    />
                  </form>
                </>
              )}
            </div>

            {cart.length > 0 && (
              <div className="border-t border-rule bg-panel/50 p-5">
                <div className="mb-3 flex items-center justify-between text-[14px] font-semibold">
                  <span>Total</span>
                  <span className="tabular-nums">₹{cartSubtotal.toLocaleString("en-IN")}</span>
                </div>
                <button
                  type="submit"
                  form="shop-checkout-form"
                  disabled={checkingOut}
                  className="h-10 w-full rounded-[10px] text-[13.5px] font-semibold text-white disabled:opacity-50"
                  style={{ backgroundColor: config.accent_color }}
                >
                  {checkingOut ? "Placing Order…" : "Place Order Now"}
                </button>
              </div>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Desktop Track Order Drawer */}
      <Dialog.Root open={trackOpen} onOpenChange={setTrackOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 kc-scrim" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[calc(100vw-24px)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[20px] border border-rule bg-surface p-6 text-ink shadow-modal animate-kc-pop-in">
            <div className="flex items-center justify-between">
              <Dialog.Title className="flex items-center gap-2 text-[17px] font-semibold">
                <Truck className="h-4 w-4" style={{ color: config.accent_color }} />
                <span>Live Order Tracking</span>
              </Dialog.Title>
              <Dialog.Close className="rounded-[8px] p-1 text-muted hover:bg-panel hover:text-ink">
                <X className="h-4 w-4" />
              </Dialog.Close>
            </div>
            <p className="mt-1 text-[12.5px] text-muted">
              Verified updates synced in real time with K. Chinnadurai &amp; Co.&apos;s dispatch desk.
            </p>

            {recentOrderNumbers.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {recentOrderNumbers.map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setTrackOrderNum(num)}
                    className="rounded-[6px] border border-rule bg-panel px-2 py-0.5 text-[11px] font-medium text-ink hover:border-rule-strong"
                  >
                    {num}
                  </button>
                ))}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runOrderLookup(false);
              }}
              className="mt-4 space-y-3"
            >
              <input
                required
                value={trackOrderNum}
                onChange={(e) => setTrackOrderNum(e.target.value)}
                placeholder="Order Number (e.g. #KC-261212-1042)"
                className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px]"
              />
              <input
                required
                value={trackContact}
                onChange={(e) => setTrackContact(e.target.value)}
                placeholder="Matching Phone Number or Email"
                className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px]"
              />
              <button
                type="submit"
                disabled={trackingLoading}
                className="h-9 w-full rounded-[10px] text-[13px] font-semibold text-white"
                style={{ backgroundColor: config.accent_color }}
              >
                {trackingLoading ? "Looking up…" : "Track Live Status"}
              </button>
            </form>

            <AnimatePresence>
              {trackedOrder && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                >
                  <TrackedOrderTimeline
                    order={trackedOrder}
                    accentColor={config.accent_color}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}

function TrackedOrderTimeline({
  order,
  accentColor,
}: {
  order: CustomerOrderStatusView;
  accentColor: string;
}) {
  const activeIdx = getStepIndex(order.internal_status);

  return (
    <div className="mt-5 space-y-4 rounded-[14px] border border-rule bg-panel/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-3">
        <div>
          <div className="text-[14px] font-semibold text-ink">{order.order_number}</div>
          <div className="text-[11.5px] text-muted">
            Placed {formatIstDateTime(order.created_at)}
            {order.shipping_city ? ` · ${order.shipping_city}` : ""}
          </div>
        </div>
        <span className="text-[14px] font-semibold tabular-nums text-ink">
          ₹{order.total_amount.toLocaleString("en-IN")}
        </span>
      </div>

      {order.is_cancelled ? (
        <div className="rounded-[8px] bg-crimson-soft px-3 py-2 text-[12.5px] font-medium text-crimson">
          This order was cancelled. Contact support if you have questions.
        </div>
      ) : (
        <div className="space-y-2.5">
          {ORDER_STEPS.map((st, idx) => {
            const done = idx <= activeIdx;
            return (
              <div key={st.key} className="flex items-center gap-3 text-[12.5px]">
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                    done ? "text-white" : "border border-rule bg-surface text-subtle"
                  }`}
                  style={done ? { backgroundColor: accentColor } : undefined}
                >
                  {done ? "✓" : idx + 1}
                </span>
                <span className={done ? "font-medium text-ink" : "text-muted"}>
                  {st.label}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {order.tracking_number && (
        <div className="flex items-center justify-between rounded-[8px] border border-rule bg-surface px-3 py-2 text-[12px]">
          <span>
            {order.tracking_company || "Courier"}:{" "}
            <strong className="font-mono">{order.tracking_number}</strong>
          </span>
          {order.tracking_url && (
            <a
              href={order.tracking_url}
              target="_blank"
              rel="noreferrer"
              className="font-semibold hover:underline"
              style={{ color: accentColor }}
            >
              Track Carrier
            </a>
          )}
        </div>
      )}

      <div className="space-y-1 border-t border-rule pt-2.5 text-[12px] text-muted">
        {order.items.map((it, i) => (
          <div key={i} className="flex justify-between gap-2">
            <span className="truncate">
              {it.quantity}× {it.title}
            </span>
            <span className="tabular-nums text-ink">
              ₹{(it.unit_price * it.quantity).toLocaleString("en-IN")}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
