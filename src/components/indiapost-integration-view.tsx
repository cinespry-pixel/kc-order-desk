"use client";

import React, { useEffect, useState } from "react";
import {
  Calculator,
  CheckCircle2,
  Download,
  ExternalLink,
  MapPin,
  Package,
  Plug,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Truck,
  Wallet,
} from "lucide-react";
import { useToast } from "@/components/toast-provider";
import {
  Button,
  PageHeader,
  PageTransition,
  SectionHeader,
  SurfaceCard,
} from "@/components/ui/primitives";
import type {
  IndiaPostShipmentRecord,
  MaskedIndiaPostConfig,
} from "@/lib/integrations/indiapost-store";
import type { UserRole } from "@/lib/types";

type TabId = "book" | "shipments" | "tools" | "config";

interface OrderOption {
  id: string;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  city: string;
  state: string;
  pincode: string;
  address: string;
  address2?: string;
  total_amount: number;
  payment_status: string;
  cod_amount?: number | null;
  cod_needs_confirmation?: boolean;
}

const SANDBOX_URL = "https://test.cept.gov.in/beextcustomer";
const PRODUCTION_URL = "https://app.indiapost.gov.in/beextcustomer";

export function IndiaPostIntegrationView({
  initialConfig,
  initialShipments,
  unfulfilledOrders,
  userRole,
  initialOrderId = "",
  initialTab,
}: {
  initialConfig: MaskedIndiaPostConfig;
  initialShipments: Omit<IndiaPostShipmentRecord, "label_base64">[];
  unfulfilledOrders: OrderOption[];
  userRole: UserRole;
  initialOrderId?: string;
  initialTab?: TabId;
}) {
  const { pushToast } = useToast();
  const [tab, setTab] = useState<TabId>(
    initialTab || (initialOrderId ? "book" : initialConfig.is_configured ? "book" : "config")
  );
  const [config, setConfig] = useState(initialConfig);
  const [shipments, setShipments] = useState(initialShipments);

  // Connection form state
  const [environment, setEnvironment] = useState<"sandbox" | "production">(
    initialConfig.environment
  );
  const [baseUrl, setBaseUrl] = useState(initialConfig.base_url);
  const [username, setUsername] = useState(initialConfig.username);
  const [password, setPassword] = useState("");
  const [customId, setCustomId] = useState(initialConfig.custom_id);
  const [contractId, setContractId] = useState(initialConfig.contract_id);
  const [defaultArticleType, setDefaultArticleType] = useState(
    initialConfig.default_article_type
  );
  const [defaultWeight, setDefaultWeight] = useState(
    String(initialConfig.default_weight_grams)
  );
  const [defaultLength, setDefaultLength] = useState(
    String(initialConfig.default_length_cm)
  );
  const [defaultBreadth, setDefaultBreadth] = useState(
    String(initialConfig.default_breadth_cm)
  );
  const [defaultHeight, setDefaultHeight] = useState(
    String(initialConfig.default_height_cm)
  );
  const [sender, setSender] = useState(initialConfig.sender);
  const [savingConfig, setSavingConfig] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [walletInfo, setWalletInfo] = useState<Record<string, unknown> | null>(null);

  // Booking form state
  const [selectedOrderId, setSelectedOrderId] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [receiverName, setReceiverName] = useState("");
  const [receiverMobile, setReceiverMobile] = useState("");
  const [receiverAdd1, setReceiverAdd1] = useState("");
  const [receiverAdd2, setReceiverAdd2] = useState("");
  const [receiverCity, setReceiverCity] = useState("");
  const [receiverState, setReceiverState] = useState("");
  const [receiverPincode, setReceiverPincode] = useState("");
  const [destOfficeId, setDestOfficeId] = useState("");
  const [articleType, setArticleType] = useState(initialConfig.default_article_type);
  const [weight, setWeight] = useState(String(initialConfig.default_weight_grams));
  const [length, setLength] = useState(String(initialConfig.default_length_cm));
  const [breadth, setBreadth] = useState(String(initialConfig.default_breadth_cm));
  const [height, setHeight] = useState(String(initialConfig.default_height_cm));
  const [codAmount, setCodAmount] = useState("0");
  const [insuranceValue, setInsuranceValue] = useState("0");
  const [autoFulfillShopify, setAutoFulfillShopify] = useState(true);
  const [booking, setBooking] = useState(false);
  const [lastBooking, setLastBooking] = useState<{
    barcode: string;
    tariff?: number;
    labelUrl: string;
    labelAvailable: boolean;
    shopifyFulfilled: boolean;
  } | null>(null);

  // Tariff & Pincode lookup state
  const [tariffLoading, setTariffLoading] = useState(false);
  const [tariffResult, setTariffResult] = useState<{
    speed_post?: { ok: boolean; data?: Record<string, unknown>; error?: string };
    business_parcel?: { ok: boolean; data?: Record<string, unknown>; error?: string };
  } | null>(null);
  const [lookupPin, setLookupPin] = useState("");
  const [pinLoading, setPinLoading] = useState(false);
  const [pinResults, setPinResults] = useState<Array<Record<string, unknown>>>([]);

  // Tracking state
  const [trackInput, setTrackInput] = useState("");
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingResult, setTrackingResult] = useState<unknown>(null);

  const canManage = userRole !== "staff";

  function handleSelectOrder(orderId: string, silent = false) {
    setSelectedOrderId(orderId);
    const o = unfulfilledOrders.find((x) => x.id === orderId);
    if (!o) return;
    setOrderNumber(o.order_number);
    setReceiverName(o.customer_name);
    setReceiverMobile((o.customer_phone || "").replace(/\D/g, "").slice(-10));
    setReceiverAdd1(o.address || "");
    setReceiverAdd2(o.address2 || "");
    setReceiverCity(o.city || "");
    setReceiverState(o.state || "");
    setReceiverPincode((o.pincode || "").replace(/\D/g, "").slice(0, 6));
    if (o.cod_needs_confirmation && o.cod_amount == null) {
      setCodAmount("");
    } else if (o.cod_amount != null) {
      setCodAmount(String(o.cod_amount));
    } else if (
      o.payment_status.toLowerCase().includes("pending") ||
      o.payment_status.toLowerCase().includes("cod")
    ) {
      setCodAmount(String(o.total_amount || ""));
    } else {
      setCodAmount("0");
    }
    if (!silent) {
      pushToast(`Loaded ${o.order_number}`, {
        description: o.cod_needs_confirmation
          ? "Verify shipping address, weight, and confirm COD amount."
          : "All details auto-filled. Verify weight & tariff before booking.",
        variant: "info",
      });
    }
  }

  useEffect(() => {
    if (initialOrderId) {
      handleSelectOrder(initialOrderId, true);
      setTab("book");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialOrderId]);

  async function saveConfig() {
    setSavingConfig(true);
    try {
      const res = await fetch("/api/integrations/indiapost/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          environment,
          base_url: baseUrl,
          username,
          password: password || undefined,
          custom_id: customId,
          contract_id: contractId,
          default_article_type: defaultArticleType,
          default_weight_grams: Number(defaultWeight || 500),
          default_length_cm: Number(defaultLength || 30),
          default_breadth_cm: Number(defaultBreadth || 24),
          default_height_cm: Number(defaultHeight || 5),
          sender,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save config");
      setConfig(data.config);
      setPassword("");
      pushToast("India Post settings saved", { variant: "success" });
    } catch (err) {
      pushToast("Save failed", {
        description: err instanceof Error ? err.message : "Error",
        variant: "error",
      });
    } finally {
      setSavingConfig(false);
    }
  }

  async function testConnection() {
    setTestingConn(true);
    try {
      const res = await fetch("/api/integrations/indiapost/test", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Connection test failed");
      if (data.balance) setWalletInfo(data.balance);
      pushToast("Connected to India Post API", {
        description: data.balance_error
          ? `Auth OK. Wallet note: ${data.balance_error}`
          : "JWT token generated successfully.",
        variant: "success",
      });
    } catch (err) {
      pushToast("Authentication failed", {
        description: err instanceof Error ? err.message : "Check credentials",
        variant: "error",
      });
    } finally {
      setTestingConn(false);
    }
  }

  async function checkTariff() {
    if (!/^\d{6}$/.test(receiverPincode.trim())) {
      pushToast("Enter a valid 6-digit destination PIN code", {
        variant: "error",
      });
      return;
    }
    setTariffLoading(true);
    try {
      const qs = new URLSearchParams({
        source_pincode: sender.sender_pincode,
        destination_pincode: receiverPincode,
        weight,
        length,
        width: breadth,
        height,
        ins: insuranceValue,
        cod_amount: codAmount,
      });
      const res = await fetch(`/api/integrations/indiapost/tariff?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Tariff lookup failed");
      setTariffResult(data);
    } catch (err) {
      pushToast("Tariff lookup failed", {
        description: err instanceof Error ? err.message : "Error",
        variant: "error",
      });
    } finally {
      setTariffLoading(false);
    }
  }

  async function lookupPincode(pin: string) {
    if (!/^\d{6}$/.test(pin.trim())) {
      pushToast("Enter a 6-digit PIN code", { variant: "error" });
      return;
    }
    setPinLoading(true);
    try {
      const res = await fetch(
        `/api/integrations/indiapost/pincode?pincode=${encodeURIComponent(pin.trim())}`
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lookup failed");
      const rows = Array.isArray(data.data) ? data.data : [];
      setPinResults(rows);
      if (rows.length > 0 && tab === "book") {
        const first = rows[0] as Record<string, unknown>;
        if (first.office_id) setDestOfficeId(String(first.office_id));
        if (first.district && !receiverCity) setReceiverCity(String(first.district));
        if (first.state && !receiverState) setReceiverState(String(first.state));
        pushToast(`Found ${rows.length} post office(s)`, {
          description: `Office ID: ${first.office_id || "—"}`,
          variant: "success",
        });
      }
    } catch (err) {
      pushToast("PIN lookup failed", {
        description: err instanceof Error ? err.message : "Error",
        variant: "error",
      });
    } finally {
      setPinLoading(false);
    }
  }

  async function bookOrder() {
    setBooking(true);
    setLastBooking(null);
    try {
      const codNum = Number(codAmount || 0);
      const res = await fetch("/api/integrations/indiapost/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_id: selectedOrderId || undefined,
          order_number: orderNumber || undefined,
          article_type: articleType,
          physical_weight: Number(weight || 500),
          length,
          breadth_diameter: breadth,
          height,
          receiver_name: receiverName,
          receiver_mobile_no: receiverMobile,
          receiver_add_line_1: receiverAdd1,
          receiver_add_line_2: receiverAdd2,
          receiver_city: receiverCity,
          receiver_state: receiverState,
          receiver_pincode: receiverPincode,
          destination_office_id: destOfficeId || undefined,
          codr_cod: codNum > 0 ? "COD" : "",
          value_for_codr_cod: codNum,
          value_of_insurance: insuranceValue || "0",
          auto_fulfill_shopify: autoFulfillShopify && Boolean(selectedOrderId),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Booking failed");

      setShipments((prev) => [data.shipment, ...prev]);
      setLastBooking({
        barcode: data.shipment.barcode_no,
        tariff: data.shipment.calculated_tariff,
        labelUrl: data.label_download_url,
        labelAvailable: Boolean(data.label_available),
        shopifyFulfilled: Boolean(data.shopify_fulfilled),
      });

      pushToast(`Booked ${data.shipment.barcode_no}`, {
        description: data.label_warning
          ? data.label_warning
          : data.shopify_fulfilled
          ? "PDF label ready & Shopify order fulfilled!"
          : "PDF label generated and ready to download.",
        variant: "success",
      });
    } catch (err) {
      pushToast("Booking failed", {
        description: err instanceof Error ? err.message : "Error",
        variant: "error",
      });
    } finally {
      setBooking(false);
    }
  }

  async function runTracking(numOverride?: string) {
    const raw = (numOverride ?? trackInput).trim();
    if (!raw) return;
    setTrackingLoading(true);
    try {
      const list = raw
        .split(/[\s,;]+/)
        .map((x) => x.trim())
        .filter(Boolean);
      if (list.length > 1) {
        const res = await fetch("/api/integrations/indiapost/tracking", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ numbers: list }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Bulk tracking failed");
        setTrackingResult(data);
      } else {
        const res = await fetch(
          `/api/integrations/indiapost/tracking?number=${encodeURIComponent(list[0])}`
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Tracking failed");
        setTrackingResult(data);
      }
      setTab("tools");
    } catch (err) {
      pushToast("Tracking failed", {
        description: err instanceof Error ? err.message : "Error",
        variant: "error",
      });
    } finally {
      setTrackingLoading(false);
    }
  }

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        title="India Post Dispatch & API"
        description="Unified domestic booking, PDF shipping labels, tariff calculator, PIN lookup, live tracking, and automatic Shopify fulfillment."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
                config.is_configured
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : "bg-amber-50 text-amber-700 border border-amber-200"
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {config.is_configured
                ? `Configured (${config.environment})`
                : "Setup Required"}
            </span>
            <a
              href="https://app.indiapost.gov.in/developer-portal/api-docs"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              API Docs <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: "book" as TabId, label: "Book & Dispatch", icon: Send },
          {
            id: "shipments" as TabId,
            label: `Shipments (${shipments.length})`,
            icon: Package,
          },
          { id: "tools" as TabId, label: "Tracking & PIN Lookup", icon: Search },
          { id: "config" as TabId, label: "Connection & Sender", icon: Plug },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
              tab === id
                ? "bg-[#ce0570] text-white shadow-sm"
                : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: BOOK & DISPATCH */}
      {tab === "book" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <SurfaceCard className="p-5 lg:col-span-2 space-y-5">
            <SectionHeader
              title="Book Domestic Parcel (Unified API)"
              subtitle="Creates booking, generates barcode, downloads PDF label, and optionally fulfills the Shopify order."
            />

            {unfulfilledOrders.length > 0 && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Pull from Unfulfilled Shopify Order (optional)
                </label>
                <select
                  value={selectedOrderId}
                  onChange={(e) => handleSelectOrder(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">— Select an order or enter manually —</option>
                  {unfulfilledOrders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.order_number} · {o.customer_name} · {o.city} ({o.pincode})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Order Number / Reference
                </label>
                <input
                  value={orderNumber}
                  onChange={(e) => setOrderNumber(e.target.value)}
                  placeholder="#KC-1024"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Service / Article Type
                </label>
                <select
                  value={articleType}
                  onChange={(e) => setArticleType(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="SP_INLAND_PARCEL">Speed Post Parcel (SP_INLAND_PARCEL)</option>
                  <option value="SP_INLAND_DOCUMENT">Speed Post Document</option>
                  <option value="BUSINESS_PARCEL">Business Parcel</option>
                  <option value="REGISTER_PARCEL">Registered Parcel</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Receiver Name *
                </label>
                <input
                  value={receiverName}
                  onChange={(e) => setReceiverName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Receiver Mobile (10 digits) *
                </label>
                <input
                  value={receiverMobile}
                  onChange={(e) => setReceiverMobile(e.target.value)}
                  placeholder="9876543210"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Address Line 1 *
                </label>
                <input
                  value={receiverAdd1}
                  onChange={(e) => setReceiverAdd1(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Address Line 2
                </label>
                <input
                  value={receiverAdd2}
                  onChange={(e) => setReceiverAdd2(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Destination PIN Code *
                </label>
                <div className="flex gap-2">
                  <input
                    value={receiverPincode}
                    onChange={(e) => setReceiverPincode(e.target.value)}
                    placeholder="600073"
                    maxLength={6}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => lookupPincode(receiverPincode)}
                    disabled={pinLoading}
                  >
                    <MapPin className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Destination Office ID (optional)
                </label>
                <input
                  value={destOfficeId}
                  onChange={(e) => setDestOfficeId(e.target.value)}
                  placeholder="Auto-filled by PIN lookup"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  City *
                </label>
                <input
                  value={receiverCity}
                  onChange={(e) => setReceiverCity(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  State *
                </label>
                <input
                  value={receiverState}
                  onChange={(e) => setReceiverState(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-6 border-t border-slate-100 pt-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Weight (g)</label>
                <input
                  type="number"
                  value={weight}
                  onChange={(e) => setWeight(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">L (cm)</label>
                <input
                  type="number"
                  value={length}
                  onChange={(e) => setLength(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">W (cm)</label>
                <input
                  type="number"
                  value={breadth}
                  onChange={(e) => setBreadth(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">H (cm)</label>
                <input
                  type="number"
                  value={height}
                  onChange={(e) => setHeight(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">COD (₹)</label>
                <input
                  type="number"
                  value={codAmount}
                  onChange={(e) => setCodAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Insure (₹)</label>
                <input
                  type="number"
                  value={insuranceValue}
                  onChange={(e) => setInsuranceValue(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                />
              </div>
            </div>

            {selectedOrderId && (
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={autoFulfillShopify}
                  onChange={(e) => setAutoFulfillShopify(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Automatically mark Shopify order as fulfilled with India Post barcode & tracking link
              </label>
            )}

            <div className="flex flex-wrap gap-3 pt-2">
              <Button
                type="button"
                variant="secondary"
                onClick={checkTariff}
                disabled={tariffLoading}
              >
                <Calculator className="h-4 w-4 mr-1.5" />
                {tariffLoading ? "Calculating..." : "Calculate Tariff"}
              </Button>
              <Button
                type="button"
                onClick={bookOrder}
                disabled={booking || !canManage || !config.is_configured}
              >
                <Truck className="h-4 w-4 mr-1.5" />
                {booking ? "Booking..." : "Book & Generate PDF Label"}
              </Button>
            </div>
          </SurfaceCard>

          <div className="space-y-5">
            {lastBooking && (
              <SurfaceCard className="p-5 border-emerald-200 bg-emerald-50/50 space-y-3">
                <div className="flex items-center gap-2 text-emerald-800 font-semibold text-sm">
                  <CheckCircle2 className="h-4 w-4" /> Booking Confirmed
                </div>
                <div className="text-lg font-mono font-bold text-slate-900">
                  {lastBooking.barcode}
                </div>
                {lastBooking.tariff != null && (
                  <p className="text-xs text-slate-600">
                    Calculated Tariff: <strong>₹{lastBooking.tariff}</strong>
                  </p>
                )}
                {lastBooking.shopifyFulfilled && (
                  <p className="text-xs text-emerald-700 font-medium">
                    ✓ Shopify order fulfilled with tracking
                  </p>
                )}
                {lastBooking.labelAvailable && (
                  <a
                    href={lastBooking.labelUrl}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-800"
                  >
                    <Download className="h-3.5 w-3.5" /> Download Shipping Label (PDF)
                  </a>
                )}
              </SurfaceCard>
            )}

            <SurfaceCard className="p-5 space-y-3">
              <SectionHeader
                title="Live Tariff Estimate"
                subtitle={`From ${sender.sender_pincode} → ${receiverPincode || "—"}`}
              />
              {!tariffResult ? (
                <p className="text-xs text-slate-500">
                  Click &ldquo;Calculate Tariff&rdquo; to compare Speed Post and Business Parcel rates.
                </p>
              ) : (
                <div className="space-y-3 text-xs">
                  <div className="rounded-lg border border-slate-200 p-3">
                    <div className="font-semibold text-slate-800">Speed Post (SP)</div>
                    {tariffResult.speed_post?.ok ? (
                      <div className="mt-1 text-base font-bold text-[#ce0570]">
                        ₹{String(tariffResult.speed_post.data?.final_amount ?? "—")}
                      </div>
                    ) : (
                      <div className="mt-1 text-rose-600">
                        {tariffResult.speed_post?.error || "Unavailable"}
                      </div>
                    )}
                  </div>
                  <div className="rounded-lg border border-slate-200 p-3">
                    <div className="font-semibold text-slate-800">Business Parcel (BP)</div>
                    {tariffResult.business_parcel?.ok ? (
                      <div className="mt-1 text-base font-bold text-slate-900">
                        ₹{String(tariffResult.business_parcel.data?.final_amount ?? "—")}
                      </div>
                    ) : (
                      <div className="mt-1 text-rose-600">
                        {tariffResult.business_parcel?.error || "Unavailable"}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </SurfaceCard>
          </div>
        </div>
      )}

      {/* TAB 2: SHIPMENTS */}
      {tab === "shipments" && (
        <SurfaceCard className="p-5">
          <SectionHeader
            title="Booked India Post Shipments"
            subtitle="Download printable PDF labels and check tracking status."
          />
          {shipments.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              No shipments booked yet. Use &ldquo;Book &amp; Dispatch&rdquo; to book your first parcel.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2 pr-4">Barcode</th>
                    <th className="py-2 pr-4">Order</th>
                    <th className="py-2 pr-4">Receiver</th>
                    <th className="py-2 pr-4">Weight</th>
                    <th className="py-2 pr-4">Tariff</th>
                    <th className="py-2 pr-4">Shopify</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {shipments.map((s) => (
                    <tr key={s.id} className="border-b border-slate-100">
                      <td className="py-2.5 pr-4 font-mono text-xs font-semibold">{s.barcode_no}</td>
                      <td className="py-2.5 pr-4">{s.order_number || "—"}</td>
                      <td className="py-2.5 pr-4">
                        {s.receiver_name}
                        <div className="text-xs text-slate-500">
                          {s.receiver_city} · {s.receiver_pincode}
                        </div>
                      </td>
                      <td className="py-2.5 pr-4">{s.physical_weight} g</td>
                      <td className="py-2.5 pr-4">
                        {s.calculated_tariff != null ? `₹${s.calculated_tariff}` : "—"}
                      </td>
                      <td className="py-2.5 pr-4 text-xs">
                        {s.shopify_fulfilled ? (
                          <span className="text-emerald-700 font-medium">Fulfilled</span>
                        ) : (
                          <span className="text-slate-400">Pending</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-4 text-xs">{s.tracking_status || "Booked"}</td>
                      <td className="py-2.5 text-right space-x-2">
                        {s.label_available && (
                          <a
                            href={`/api/integrations/indiapost/shipments?barcode=${encodeURIComponent(
                              s.barcode_no
                            )}&download=pdf`}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50"
                          >
                            <Download className="h-3 w-3" /> PDF
                          </a>
                        )}
                        <button
                          onClick={() => {
                            setTrackInput(s.barcode_no);
                            runTracking(s.barcode_no);
                          }}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50"
                        >
                          <RefreshCw className="h-3 w-3" /> Track
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SurfaceCard>
      )}

      {/* TAB 3: TRACKING & PIN LOOKUP */}
      {tab === "tools" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <SurfaceCard className="p-5 space-y-4">
            <SectionHeader
              title="Single or Bulk Tracking Lookup"
              subtitle="Enter one barcode or multiple separated by commas/spaces."
            />
            <div className="flex gap-2">
              <input
                value={trackInput}
                onChange={(e) => setTrackInput(e.target.value)}
                placeholder="EK123456789IN, EB126023474IN"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
              <Button onClick={() => runTracking()} disabled={trackingLoading}>
                {trackingLoading ? "..." : "Track"}
              </Button>
            </div>
            {trackingResult != null && (
              <pre className="max-h-96 overflow-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">
                {JSON.stringify(trackingResult, null, 2)}
              </pre>
            )}
            <a
              href="https://www.indiapost.gov.in/_layouts/15/dop.portal.tracking/trackconsignment.aspx"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F80088] hover:underline"
            >
              Open official India Post Track Consignment portal <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </SurfaceCard>

          <SurfaceCard className="p-5 space-y-4">
            <SectionHeader
              title="PIN Code Post Office Search"
              subtitle="Validate serviceability and fetch official Post Office IDs."
            />
            <div className="flex gap-2">
              <input
                value={lookupPin}
                onChange={(e) => setLookupPin(e.target.value)}
                placeholder="628801"
                maxLength={6}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <Button onClick={() => lookupPincode(lookupPin)} disabled={pinLoading}>
                {pinLoading ? "..." : "Search"}
              </Button>
            </div>
            {pinResults.length > 0 && (
              <div className="max-h-96 overflow-auto space-y-2">
                {pinResults.map((row, idx) => (
                  <div key={idx} className="rounded-lg border border-rule bg-panel/60 p-3 text-xs">
                    <div className="font-semibold text-ink">
                      {String(row.office_name || row.officename || "Post Office")}
                    </div>
                    <div className="text-muted mt-0.5">
                      ID: {String(row.office_id || "—")} · Type:{" "}
                      {String(row.office_type || "—")} · {String(row.district || row.city || "")}{" "}
                      {String(row.state || "")}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>
        </div>
      )}

      {/* TAB 4: CONNECTION & SENDER */}
      {tab === "config" && (
        <SurfaceCard className="p-5 space-y-6">
          <SectionHeader
            title="India Post API Credentials"
            subtitle="Credentials are encrypted with AES-256-GCM on the server and never exposed to browsers."
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Environment
              </label>
              <select
                value={environment}
                onChange={(e) => {
                  const val = e.target.value as "sandbox" | "production";
                  setEnvironment(val);
                  setBaseUrl(val === "production" ? PRODUCTION_URL : SANDBOX_URL);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="production">Production (app.indiapost.gov.in)</option>
                <option value="sandbox">Sandbox (test.cept.gov.in)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Base URL
              </label>
              <input
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Username
              </label>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="India Post API Username"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Password {config.has_password ? `(Saved: ${config.password_masked})` : ""}
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={config.has_password ? "Leave blank to keep saved" : "Enter API password"}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Customer ID (custom_id / bulk_customer_id)
              </label>
              <input
                value={customId}
                onChange={(e) => setCustomId(e.target.value)}
                placeholder="e.g. 3000064781"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Contract ID
              </label>
              <input
                value={contractId}
                onChange={(e) => setContractId(e.target.value)}
                placeholder="e.g. 41585456"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div className="border-t border-slate-100 pt-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Default Sender &amp; Dispatch Office (K. Chinnadurai &amp; Co.)
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Sender Name</label>
                <input
                  value={sender.sender_name}
                  onChange={(e) => setSender({ ...sender, sender_name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Sender Mobile</label>
                <input
                  value={sender.sender_mobile_no}
                  onChange={(e) => setSender({ ...sender, sender_mobile_no: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Source Office ID</label>
                <input
                  value={sender.source_office_id}
                  onChange={(e) => setSender({ ...sender, source_office_id: e.target.value })}
                  placeholder="From PIN lookup"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600">Address Line 1</label>
                <input
                  value={sender.sender_add_line_1}
                  onChange={(e) => setSender({ ...sender, sender_add_line_1: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Address Line 2</label>
                <input
                  value={sender.sender_add_line_2}
                  onChange={(e) => setSender({ ...sender, sender_add_line_2: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">City</label>
                <input
                  value={sender.sender_city}
                  onChange={(e) => setSender({ ...sender, sender_city: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">State</label>
                <input
                  value={sender.sender_state}
                  onChange={(e) => setSender({ ...sender, sender_state: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Sender PIN Code</label>
                <input
                  value={sender.sender_pincode}
                  onChange={(e) =>
                    setSender({
                      ...sender,
                      sender_pincode: e.target.value,
                      drop_off_pincode: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Default Service</label>
                <select
                  value={defaultArticleType}
                  onChange={(e) => setDefaultArticleType(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="SP_INLAND_PARCEL">Speed Post Parcel</option>
                  <option value="BUSINESS_PARCEL">Business Parcel</option>
                  <option value="REGISTER_PARCEL">Registered Parcel</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Mode</label>
                <select
                  value={sender.pickup_or_dropoff}
                  onChange={(e) =>
                    setSender({
                      ...sender,
                      pickup_or_dropoff: e.target.value as "DROPOFF" | "PICKUP",
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="DROPOFF">Drop-off</option>
                  <option value="PICKUP">Pickup</option>
                </select>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <input
                  value={defaultWeight}
                  onChange={(e) => setDefaultWeight(e.target.value)}
                  title="Weight (g)"
                  placeholder="g"
                  className="rounded-lg border border-slate-300 px-2 py-2 text-xs"
                />
                <input
                  value={defaultLength}
                  onChange={(e) => setDefaultLength(e.target.value)}
                  title="Length (cm)"
                  placeholder="L"
                  className="rounded-lg border border-slate-300 px-2 py-2 text-xs"
                />
                <input
                  value={defaultBreadth}
                  onChange={(e) => setDefaultBreadth(e.target.value)}
                  title="Breadth (cm)"
                  placeholder="W"
                  className="rounded-lg border border-slate-300 px-2 py-2 text-xs"
                />
                <input
                  value={defaultHeight}
                  onChange={(e) => setDefaultHeight(e.target.value)}
                  title="Height (cm)"
                  placeholder="H"
                  className="rounded-lg border border-slate-300 px-2 py-2 text-xs"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button onClick={saveConfig} disabled={savingConfig || !canManage}>
              <ShieldCheck className="h-4 w-4 mr-1.5" />
              {savingConfig ? "Saving..." : "Save Configuration"}
            </Button>
            <Button
              variant="secondary"
              onClick={testConnection}
              disabled={testingConn || !canManage}
            >
              <Plug className="h-4 w-4 mr-1.5" />
              {testingConn ? "Testing..." : "Test Login & Wallet Balance"}
            </Button>
          </div>

          {walletInfo && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-4 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-800 mb-1">
                <Wallet className="h-4 w-4" /> Contract Wallet Balance
              </div>
              <pre className="overflow-auto text-slate-800">
                {JSON.stringify(walletInfo, null, 2)}
              </pre>
            </div>
          )}
        </SurfaceCard>
      )}
    </PageTransition>
  );
}
