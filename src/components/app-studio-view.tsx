"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  Eye,
  Laptop,
  Layers,
  Package,
  Palette,
  Plus,
  Rocket,
  Smartphone,
  Sparkles,
  Trash2,
} from "lucide-react";
import { ReadOnlyBanner } from "@/components/read-only-banner";
import { useToast } from "@/components/toast-provider";
import {
  Button,
  PageHeader,
  PageTransition,
  SectionHeader,
  SurfaceCard,
} from "@/components/ui/primitives";
import { formatIstDateTime } from "@/lib/timezone";
import type {
  CustomerAppBanner,
  CustomerAppConfig,
  StorefrontProduct,
  UserRole,
} from "@/lib/types";

const ACCENT_PRESETS = [
  { label: "KC Rose", hex: "#cf1872" },
  { label: "Obsidian Ink", hex: "#18181b" },
  { label: "Temple Brass", hex: "#b45309" },
  { label: "Deep Emerald", hex: "#0f766e" },
  { label: "Royal Indigo", hex: "#4338ca" },
];

export function AppStudioView({
  initialConfig,
  shopifyProductCount,
  shopifyConnected,
  userRole,
}: {
  initialConfig: CustomerAppConfig;
  shopifyProductCount: number;
  shopifyConnected: boolean;
  userRole: UserRole;
}) {
  const { pushToast } = useToast();
  const [config, setConfig] = useState<CustomerAppConfig>(initialConfig);
  const [collectionsDraft, setCollectionsDraft] = useState(
    initialConfig.collections.join(", ")
  );
  const [saving, setSaving] = useState(false);

  // Curated product quick-add form
  const [newProdTitle, setNewProdTitle] = useState("");
  const [newProdType, setNewProdType] = useState("Brassware");
  const [newProdPrice, setNewProdPrice] = useState("1490");
  const [newProdImage, setNewProdImage] = useState("");
  const [newProdDesc, setNewProdDesc] = useState("");

  const canEdit = userRole === "team_lead" || userRole === "ecommerce_manager";

  async function publishLive(overrideConfig?: CustomerAppConfig) {
    if (!canEdit) return;
    setSaving(true);
    const payloadConfig = overrideConfig || config;
    const parsedCollections = collectionsDraft
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      const res = await fetch("/api/app-config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brand_name: payloadConfig.brand_name,
          brand_tagline: payloadConfig.brand_tagline,
          announcement_enabled: payloadConfig.announcement_enabled,
          announcement_text: payloadConfig.announcement_text,
          accent_color: payloadConfig.accent_color,
          hero_tone: payloadConfig.hero_tone,
          corner_style: payloadConfig.corner_style,
          whatsapp_support_number: payloadConfig.whatsapp_support_number,
          maintenance_mode: payloadConfig.maintenance_mode,
          maintenance_message: payloadConfig.maintenance_message,
          show_prices: payloadConfig.show_prices,
          allow_cod_orders: payloadConfig.allow_cod_orders,
          allow_whatsapp_checkout: payloadConfig.allow_whatsapp_checkout,
          min_shell_version: payloadConfig.min_shell_version,
          collections: parsedCollections.length > 0 ? parsedCollections : ["Featured"],
          banners: payloadConfig.banners,
          sections: payloadConfig.sections,
          curated_products: payloadConfig.curated_products,
        }),
      });
      const data = (await res.json()) as { config?: CustomerAppConfig; error?: string };
      if (!res.ok) throw new Error(data.error || "Publish failed");
      if (data.config) {
        setConfig(data.config);
        setCollectionsDraft(data.config.collections.join(", "));
      }
      pushToast(`Published v${data.config?.config_version ?? config.config_version + 1} live!`, {
        description:
          "Customer Web, Windows (.exe), and Android App update automatically without re-installing.",
        variant: "success",
      });
    } catch (err) {
      pushToast("Could not publish live changes", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  function addBanner() {
    const nextBanner: CustomerAppBanner = {
      id: `banner-${Date.now()}`,
      eyebrow: "Seasonal Release",
      title: "New Handcrafted Arrivals",
      subtitle: "Explore authentic heritage craft with real-time order dispatch tracking.",
      cta_label: "Shop Now",
      collection_tag: "All",
      image_url: null,
      is_active: true,
    };
    setConfig((prev) => ({ ...prev, banners: [...prev.banners, nextBanner] }));
  }

  function addCuratedProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!newProdTitle.trim()) return;
    const priceNum = Math.max(0, Number(newProdPrice) || 0);
    const id = `curated-${Date.now()}`;
    const handle = newProdTitle
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const nextItem: StorefrontProduct = {
      id,
      handle: handle || id,
      title: newProdTitle.trim(),
      description: newProdDesc.trim() || "Authentic piece curated by K. Chinnadurai & Co.",
      product_type: newProdType.trim() || "Signature Collection",
      tags: [newProdType.trim() || "Signature"],
      image_url: newProdImage.trim() || null,
      currency: "INR",
      price_min: priceNum,
      available_for_sale: true,
      source: "curated",
      variants: [
        {
          id: `${id}-std`,
          title: "Standard Edition",
          sku: `KC-${String(Date.now()).slice(-4)}`,
          price: priceNum,
          compare_at_price: null,
          available_for_sale: true,
          inventory_quantity: 25,
        },
      ],
    };
    setConfig((prev) => ({
      ...prev,
      curated_products: [nextItem, ...(prev.curated_products || [])],
    }));
    setNewProdTitle("");
    setNewProdDesc("");
    setNewProdImage("");
  }

  const activeBanner = config.banners.find((b) => b.is_active) || config.banners[0];

  return (
    <PageTransition>
      <PageHeader
        eyebrow={`Server-Driven Live App Config · Schema v${config.config_version}`}
        title="App & Storefront Live Builder"
        description="Edit branding, banners, theme accent, catalog items, and checkout rules once — every open Windows (.exe), Android (.apk), and Web client updates live."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/shop"
              target="_blank"
              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-rule-strong bg-surface px-3.5 text-[12.5px] font-medium text-ink transition-colors hover:bg-panel"
            >
              <Eye className="h-3.5 w-3.5 text-accent" />
              <span>Open Customer App</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted" />
            </Link>
            {canEdit && (
              <Button variant="primary" size="md" onClick={() => publishLive()} disabled={saving}>
                <Rocket className="h-3.5 w-3.5" />
                <span>{saving ? "Publishing…" : "Publish Live Changes"}</span>
              </Button>
            )}
          </div>
        }
      />

      {!canEdit && <ReadOnlyBanner userRole={userRole} />}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left Builder Controls */}
        <div className="space-y-5 xl:col-span-7 min-w-0">
          {/* 1. Brand & Theme Controls */}
          <SurfaceCard padding="none">
            <SectionHeader
              title="Brand Identity & Live Theme"
              subtitle={`Last published ${formatIstDateTime(config.updated_at)}`}
              action={<Palette className="h-4 w-4 text-accent" />}
            />
            <div className="space-y-4 p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-ink">
                    Customer Storefront Title
                  </label>
                  <input
                    disabled={!canEdit}
                    value={config.brand_name}
                    onChange={(e) => setConfig({ ...config, brand_name: e.target.value })}
                    className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px] disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-ink">
                    WhatsApp Support Number (E.164)
                  </label>
                  <input
                    disabled={!canEdit}
                    value={config.whatsapp_support_number}
                    onChange={(e) =>
                      setConfig({ ...config, whatsapp_support_number: e.target.value })
                    }
                    placeholder="+919840010000"
                    className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px] disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-medium text-ink">
                  Brand Tagline
                </label>
                <input
                  disabled={!canEdit}
                  value={config.brand_tagline}
                  onChange={(e) => setConfig({ ...config, brand_tagline: e.target.value })}
                  className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px] disabled:opacity-60"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-ink">
                    Accent Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      disabled={!canEdit}
                      value={config.accent_color}
                      onChange={(e) => setConfig({ ...config, accent_color: e.target.value })}
                      className="h-9 w-11 cursor-pointer rounded-[8px] border border-rule bg-canvas p-0.5"
                    />
                    <input
                      disabled={!canEdit}
                      value={config.accent_color}
                      onChange={(e) => setConfig({ ...config, accent_color: e.target.value })}
                      className="h-9 min-w-0 flex-1 rounded-[10px] border border-rule-strong bg-canvas px-2.5 text-[12.5px] font-mono"
                    />
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {ACCENT_PRESETS.map((p) => (
                      <button
                        key={p.hex}
                        type="button"
                        disabled={!canEdit}
                        onClick={() => setConfig({ ...config, accent_color: p.hex })}
                        className="h-5 w-5 rounded-full border border-rule transition-transform hover:scale-110"
                        style={{ backgroundColor: p.hex }}
                        title={p.label}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[12px] font-medium text-ink">
                    Hero Surface Tone
                  </label>
                  <select
                    disabled={!canEdit}
                    value={config.hero_tone}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        hero_tone: e.target.value as CustomerAppConfig["hero_tone"],
                      })
                    }
                    className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px]"
                  >
                    <option value="editorial">Editorial Warm Paper</option>
                    <option value="obsidian">Obsidian Dark Studio</option>
                    <option value="ivory">Clean Ivory</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[12px] font-medium text-ink">
                    Corner Radius Style
                  </label>
                  <select
                    disabled={!canEdit}
                    value={config.corner_style}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        corner_style: e.target.value as CustomerAppConfig["corner_style"],
                      })
                    }
                    className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px]"
                  >
                    <option value="soft">Soft Editorial (16px)</option>
                    <option value="balanced">Balanced Precision (10px)</option>
                  </select>
                </div>
              </div>
            </div>
          </SurfaceCard>

          {/* 2. Announcement, Collections & Storefront Rules */}
          <SurfaceCard padding="none">
            <SectionHeader
              title="Storefront Behavior & Checkout Rules"
              subtitle="Instant toggles synced to Desktop & Android"
              action={<Layers className="h-4 w-4 text-accent" />}
            />
            <div className="space-y-4 p-4">
              <div className="space-y-2 rounded-[12px] border border-rule bg-panel/40 p-3">
                <label className="flex items-center gap-2 text-[13px] font-medium text-ink">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={config.announcement_enabled}
                    onChange={(e) =>
                      setConfig({ ...config, announcement_enabled: e.target.checked })
                    }
                  />
                  Show Top Announcement Strip
                </label>
                <input
                  disabled={!canEdit || !config.announcement_enabled}
                  value={config.announcement_text}
                  onChange={(e) => setConfig({ ...config, announcement_text: e.target.value })}
                  placeholder="Offer or dispatch notice text"
                  className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[12.5px] disabled:opacity-50"
                />
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-medium text-ink">
                  Featured Collection Filter Tabs (comma-separated)
                </label>
                <input
                  disabled={!canEdit}
                  value={collectionsDraft}
                  onChange={(e) => setCollectionsDraft(e.target.value)}
                  className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px]"
                />
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <label className="flex items-center gap-2.5 rounded-[10px] border border-rule px-3 py-2 text-[12.5px]">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={config.show_prices}
                    onChange={(e) => setConfig({ ...config, show_prices: e.target.checked })}
                  />
                  Display product pricing publicly
                </label>
                <label className="flex items-center gap-2.5 rounded-[10px] border border-rule px-3 py-2 text-[12.5px]">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={config.allow_cod_orders}
                    onChange={(e) =>
                      setConfig({ ...config, allow_cod_orders: e.target.checked })
                    }
                  />
                  Enable Direct / COD Order Placement
                </label>
                <label className="flex items-center gap-2.5 rounded-[10px] border border-rule px-3 py-2 text-[12.5px]">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={config.allow_whatsapp_checkout}
                    onChange={(e) =>
                      setConfig({ ...config, allow_whatsapp_checkout: e.target.checked })
                    }
                  />
                  Enable WhatsApp Order Confirmation
                </label>
                <label className="flex items-center gap-2.5 rounded-[10px] border border-rule px-3 py-2 text-[12.5px]">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={config.maintenance_mode}
                    onChange={(e) =>
                      setConfig({ ...config, maintenance_mode: e.target.checked })
                    }
                  />
                  Maintenance Notice Mode
                </label>
              </div>

              {config.maintenance_mode && (
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-crimson">
                    Maintenance Message Shown to Customers
                  </label>
                  <input
                    disabled={!canEdit}
                    value={config.maintenance_message}
                    onChange={(e) =>
                      setConfig({ ...config, maintenance_message: e.target.value })
                    }
                    className="h-9 w-full rounded-[10px] border border-crimson/40 bg-canvas px-3 text-[12.5px]"
                  />
                </div>
              )}

              <div>
                <div className="mb-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">
                  Section Visibility
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {config.sections.map((sec) => (
                    <label
                      key={sec.id}
                      className="flex items-center justify-between rounded-[10px] bg-panel/60 px-3 py-2 text-[12.5px]"
                    >
                      <span>{sec.label}</span>
                      <input
                        type="checkbox"
                        disabled={!canEdit}
                        checked={sec.is_visible}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            sections: config.sections.map((s) =>
                              s.id === sec.id ? { ...s, is_visible: e.target.checked } : s
                            ),
                          })
                        }
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </SurfaceCard>

          {/* 3. Hero Banners Builder */}
          <SurfaceCard padding="none">
            <SectionHeader
              title={`Hero Banners (${config.banners.length})`}
              subtitle="First active banner displays in the Customer hero slot"
              action={
                canEdit ? (
                  <Button size="sm" variant="secondary" onClick={addBanner}>
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Banner</span>
                  </Button>
                ) : null
              }
            />
            <div className="space-y-3 p-4">
              {config.banners.map((banner, idx) => (
                <div
                  key={banner.id}
                  className="space-y-2.5 rounded-[12px] border border-rule bg-panel/40 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-[12.5px] font-semibold text-ink">
                      <input
                        type="checkbox"
                        disabled={!canEdit}
                        checked={banner.is_active}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            banners: config.banners.map((b) =>
                              b.id === banner.id ? { ...b, is_active: e.target.checked } : b
                            ),
                          })
                        }
                      />
                      Banner {idx + 1} Active
                    </label>
                    {canEdit && config.banners.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfig({
                            ...config,
                            banners: config.banners.filter((b) => b.id !== banner.id),
                          })
                        }
                        className="rounded-[6px] p-1 text-muted hover:bg-crimson-soft hover:text-crimson"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      disabled={!canEdit}
                      value={banner.eyebrow}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          banners: config.banners.map((b) =>
                            b.id === banner.id ? { ...b, eyebrow: e.target.value } : b
                          ),
                        })
                      }
                      placeholder="Eyebrow"
                      className="h-8 rounded-[8px] border border-rule-strong bg-canvas px-2.5 text-[12px]"
                    />
                    <input
                      disabled={!canEdit}
                      value={banner.cta_label}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          banners: config.banners.map((b) =>
                            b.id === banner.id ? { ...b, cta_label: e.target.value } : b
                          ),
                        })
                      }
                      placeholder="CTA button label"
                      className="h-8 rounded-[8px] border border-rule-strong bg-canvas px-2.5 text-[12px]"
                    />
                  </div>
                  <input
                    disabled={!canEdit}
                    value={banner.title}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        banners: config.banners.map((b) =>
                          b.id === banner.id ? { ...b, title: e.target.value } : b
                        ),
                      })
                    }
                    placeholder="Headline"
                    className="h-8 w-full rounded-[8px] border border-rule-strong bg-canvas px-2.5 text-[12.5px] font-medium"
                  />
                  <input
                    disabled={!canEdit}
                    value={banner.subtitle}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        banners: config.banners.map((b) =>
                          b.id === banner.id ? { ...b, subtitle: e.target.value } : b
                        ),
                      })
                    }
                    placeholder="Subtitle"
                    className="h-8 w-full rounded-[8px] border border-rule-strong bg-canvas px-2.5 text-[12px]"
                  />
                </div>
              ))}
            </div>
          </SurfaceCard>

          {/* 4. Curated Storefront Catalog (In addition to live Shopify Products) */}
          <SurfaceCard padding="none">
            <SectionHeader
              title="Storefront Product Catalog"
              subtitle={
                shopifyConnected
                  ? `${shopifyProductCount} live Shopify products synced + ${(config.curated_products || []).length} curated launches`
                  : "Add curated products or connect Shopify to populate live items"
              }
              action={<Package className="h-4 w-4 text-accent" />}
            />
            <div className="space-y-4 p-4">
              {canEdit && (
                <form
                  onSubmit={addCuratedProduct}
                  className="grid grid-cols-1 gap-2.5 rounded-[12px] border border-rule bg-panel/40 p-3 sm:grid-cols-12"
                >
                  <input
                    value={newProdTitle}
                    onChange={(e) => setNewProdTitle(e.target.value)}
                    placeholder="Product title (e.g. Thanjavur Brass Deepam)"
                    className="h-9 rounded-[8px] border border-rule-strong bg-canvas px-3 text-[12.5px] sm:col-span-5"
                  />
                  <input
                    value={newProdType}
                    onChange={(e) => setNewProdType(e.target.value)}
                    placeholder="Collection tag"
                    className="h-9 rounded-[8px] border border-rule-strong bg-canvas px-3 text-[12.5px] sm:col-span-3"
                  />
                  <input
                    type="number"
                    min={0}
                    value={newProdPrice}
                    onChange={(e) => setNewProdPrice(e.target.value)}
                    placeholder="Price INR"
                    className="h-9 rounded-[8px] border border-rule-strong bg-canvas px-3 text-[12.5px] sm:col-span-2"
                  />
                  <Button type="submit" variant="secondary" size="sm" className="sm:col-span-2">
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add</span>
                  </Button>
                  <input
                    value={newProdImage}
                    onChange={(e) => setNewProdImage(e.target.value)}
                    placeholder="Optional image URL (https://...)"
                    className="h-8 rounded-[8px] border border-rule-strong bg-canvas px-3 text-[12px] sm:col-span-6"
                  />
                  <input
                    value={newProdDesc}
                    onChange={(e) => setNewProdDesc(e.target.value)}
                    placeholder="Short product description"
                    className="h-8 rounded-[8px] border border-rule-strong bg-canvas px-3 text-[12px] sm:col-span-6"
                  />
                </form>
              )}

              {(config.curated_products || []).length > 0 ? (
                <div className="divide-y divide-rule rounded-[12px] border border-rule">
                  {(config.curated_products || []).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[12.5px]"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-ink">{item.title}</div>
                        <div className="text-[11px] text-muted">
                          {item.product_type} · ₹{item.price_min.toLocaleString("en-IN")}
                        </div>
                      </div>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfig({
                              ...config,
                              curated_products: (config.curated_products || []).filter(
                                (x) => x.id !== item.id
                              ),
                            })
                          }
                          className="rounded-[6px] p-1 text-muted hover:bg-crimson-soft hover:text-crimson"
                          title="Remove curated item"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[12.5px] text-muted">
                  No curated items added yet. Remember to click <strong>Publish Live Changes</strong> after adding items.
                </p>
              )}
            </div>
          </SurfaceCard>
        </div>

        {/* Right Live Mobile Preview + Native App Shells Info */}
        <div className="space-y-5 xl:col-span-5">
          <SurfaceCard padding="md" className="xl:sticky xl:top-20">
            <div className="flex items-center justify-between border-b border-rule pb-3">
              <div>
                <div className="text-[13px] font-semibold text-ink">Live Customer App Preview</div>
                <div className="text-[11.5px] text-muted">
                  Real-time layout synced to /shop, Desktop .exe &amp; Android .apk
                </div>
              </div>
              <span className="inline-flex items-center gap-1 rounded-[6px] bg-emerald-soft px-2 py-0.5 text-[11px] font-semibold text-emerald">
                <Sparkles className="h-3 w-3" />
                v{config.config_version}
              </span>
            </div>

            {/* Simulated Mobile Phone Frame */}
            <div className="mx-auto mt-4 max-w-[320px] overflow-hidden rounded-[22px] border border-rule-strong bg-canvas shadow-elevated">
              {config.announcement_enabled && (
                <div
                  className="px-3 py-1.5 text-center text-[10.5px] font-medium text-white"
                  style={{ backgroundColor: config.accent_color }}
                >
                  {config.announcement_text}
                </div>
              )}

              <div className="flex items-center justify-between border-b border-rule bg-surface px-3.5 py-2.5">
                <div className="truncate text-[13px] font-bold tracking-tight text-ink">
                  {config.brand_name}
                </div>
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                  style={{ backgroundColor: config.accent_color }}
                >
                  Bag (0)
                </span>
              </div>

              {activeBanner && (
                <div
                  className={`m-3 p-3.5 ${
                    config.corner_style === "soft" ? "rounded-[14px]" : "rounded-[8px]"
                  } ${
                    config.hero_tone === "obsidian"
                      ? "bg-[#12141a] text-white"
                      : config.hero_tone === "ivory"
                        ? "border border-rule bg-white text-[#12141a]"
                        : "border border-rule bg-panel text-ink"
                  }`}
                >
                  <div
                    className="text-[9.5px] font-bold uppercase tracking-[0.08em]"
                    style={{ color: config.accent_color }}
                  >
                    {activeBanner.eyebrow}
                  </div>
                  <div className="mt-1 text-[15px] font-semibold leading-snug">
                    {activeBanner.title}
                  </div>
                  <div className="mt-1 text-[11px] opacity-80 line-clamp-2">
                    {activeBanner.subtitle}
                  </div>
                  <span
                    className="mt-2.5 inline-block rounded-[8px] px-2.5 py-1 text-[10.5px] font-semibold text-white"
                    style={{ backgroundColor: config.accent_color }}
                  >
                    {activeBanner.cta_label}
                  </span>
                </div>
              )}

              <div className="flex gap-1.5 overflow-x-auto px-3 pb-2">
                {["All", ...collectionsDraft.split(",").map((c) => c.trim()).filter(Boolean).slice(0, 3)].map(
                  (c, idx) => (
                    <span
                      key={c}
                      className={`shrink-0 rounded-[8px] px-2.5 py-1 text-[10.5px] font-medium ${
                        idx === 0
                          ? "text-white"
                          : "border border-rule bg-surface text-muted"
                      }`}
                      style={idx === 0 ? { backgroundColor: config.accent_color } : undefined}
                    >
                      {c}
                    </span>
                  )
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 p-3">
                {[0, 1].map((slot) => {
                  const p = (config.curated_products || [])[slot];
                  return (
                    <div
                      key={slot}
                      className="rounded-[10px] border border-rule bg-surface p-2 text-[11px]"
                    >
                      <div className="h-14 rounded-[6px] bg-panel" />
                      <div className="mt-1.5 truncate font-semibold text-ink">
                        {p ? p.title : slot === 0 ? "Shopify Product" : "Heritage Piece"}
                      </div>
                      {config.show_prices && (
                        <div className="text-[10.5px] font-medium text-muted tabular-nums">
                          {p ? `₹${p.price_min.toLocaleString("en-IN")}` : "₹2,450"}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Native Shells Status */}
            <div className="mt-5 space-y-2.5 border-t border-rule pt-4 text-[12px]">
              <div className="flex items-start gap-2.5">
                <Laptop className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                <div>
                  <div className="font-semibold text-ink">
                    Windows Desktop Software (Admin.exe &amp; Shop.exe)
                  </div>
                  <div className="text-muted">
                    Electron wrappers in <code className="text-ink">apps/desktop/</code> stream directly from your live cloud backend — publishing here updates all desktop windows live.
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                <div>
                  <div className="font-semibold text-ink">
                    Android Native App (.apk) &amp; Mobile PWA
                  </div>
                  <div className="text-muted">
                    Capacitor Android project in <code className="text-ink">apps/mobile/</code> + automated GitHub Actions builder generate installable APKs with zero rebuild needed on backend edits.
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 rounded-[8px] bg-emerald-soft px-2.5 py-1.5 text-[11.5px] font-medium text-emerald">
                <Check className="h-3.5 w-3.5 shrink-0" />
                <span>Realtime Live Config Stream Active across all devices</span>
              </div>
            </div>
          </SurfaceCard>
        </div>
      </div>
    </PageTransition>
  );
}
