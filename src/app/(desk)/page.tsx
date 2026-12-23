import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  Clock,
  CreditCard,
  ListOrdered,
  Package,
  PackageX,
  RefreshCw,
  ShoppingBag,
  Truck,
} from "lucide-react";
import {
  getCurrentSession,
  getIntegrationsAndSettings,
  listOrdersForSession,
} from "@/lib/data-repository";
import {
  getMaskedIndiaPostConfig,
  listIndiaPostShipments,
} from "@/lib/integrations/indiapost-store";

export const dynamic = "force-dynamic";

function formatInr(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 0,
  })}`;
}

export default async function OverviewPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const [orders, integrations] = await Promise.all([
    listOrdersForSession(session),
    getIntegrationsAndSettings(session).catch(() => null),
  ]);

  const indiaPostConfig = getMaskedIndiaPostConfig();
  const shipments = listIndiaPostShipments();

  const totalOrders = orders.length;
  const unfulfilledCount = orders.filter(
    (o) => (o.shopify_fulfillment_status || "").toLowerCase() === "unfulfilled"
  ).length;
  const paymentPendingCount = orders.filter(
    (o) => (o.shopify_payment_status || "").toLowerCase() === "pending"
  ).length;
  const overdueCount = orders.filter(
    (o) =>
      o.due_at &&
      new Date(o.due_at).getTime() < Date.now() &&
      (o.shopify_fulfillment_status || "").toLowerCase() !== "fulfilled"
  ).length;
  const recentOrders = orders.slice(0, 8);
  const recentShipments = shipments.slice(0, 6);

  const shopifyConnected = Boolean(
    integrations?.shopifyStore?.shop_domain &&
      (integrations?.shopifyStore?.has_admin_token ||
        integrations?.shopifyStore?.has_client_secret)
  );

  const stats = [
    {
      label: "Total Orders",
      value: totalOrders,
      href: "/orders",
      icon: ListOrdered,
      iconClass: "bg-blue-50 text-blue-700",
    },
    {
      label: "Unfulfilled",
      value: unfulfilledCount,
      href: "/orders/unfulfilled",
      icon: PackageX,
      iconClass: "bg-amber-50 text-amber-700",
    },
    {
      label: "Payment Pending",
      value: paymentPendingCount,
      href: "/orders/payment-pending",
      icon: CreditCard,
      iconClass: "bg-orange-50 text-orange-700",
    },
    {
      label: "Overdue SLA",
      value: overdueCount,
      href: "/orders/overdue",
      icon: Clock,
      iconClass: "bg-rose-50 text-rose-700",
    },
    {
      label: "India Post Shipments",
      value: shipments.length,
      href: "/integrations/indiapost",
      icon: Truck,
      iconClass: "bg-pink-50 text-[#ce0570]",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-pink-50 px-3 py-1 text-xs font-semibold text-[#ce0570]">
            K. Chinnadurai &amp; Co.
          </div>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            Shopify Order &amp; Dispatch Overview
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Manage Shopify orders, generate India Post shipping labels, and push tracking updates back automatically.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/integrations/shopify"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
          >
            <RefreshCw className="h-4 w-4 text-emerald-600" />
            {shopifyConnected ? "Sync Shopify" : "Connect Shopify"}
          </Link>
          <Link
            href="/integrations/indiapost"
            className="inline-flex items-center gap-2 rounded-xl bg-[#ce0570] px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#b00460] transition"
          >
            <Truck className="h-4 w-4" />
            Book India Post Parcel
          </Link>
        </div>
      </div>

      {/* Integration Status Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Link
          href="/integrations/shopify"
          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-xs hover:border-slate-300 transition"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900">
                Shopify Store
              </div>
              <div className="text-xs text-slate-500">
                {shopifyConnected
                  ? integrations?.shopifyStore?.shop_domain
                  : "Not connected yet — click to add store credentials"}
              </div>
            </div>
          </div>
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
              shopifyConnected
                ? "bg-emerald-50 text-emerald-700"
                : "bg-amber-50 text-amber-700"
            }`}
          >
            {shopifyConnected ? "Connected" : "Setup"}
          </span>
        </Link>

        <Link
          href="/integrations/indiapost"
          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-xs hover:border-slate-300 transition"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-pink-50 text-[#ce0570]">
              <Package className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900">
                India Post API
              </div>
              <div className="text-xs text-slate-500">
                {indiaPostConfig.is_configured
                  ? `Customer ${indiaPostConfig.custom_id} · ${indiaPostConfig.environment.toUpperCase()}`
                  : "Click to configure India Post credentials"}
              </div>
            </div>
          </div>
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
              indiaPostConfig.is_configured
                ? "bg-emerald-50 text-emerald-700"
                : "bg-amber-50 text-amber-700"
            }`}
          >
            {indiaPostConfig.is_configured ? "Ready" : "Setup"}
          </span>
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <Link
              key={s.label}
              href={s.href}
              className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:border-slate-300 transition"
            >
              <div className="flex items-center justify-between">
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-xl ${s.iconClass}`}
                >
                  <Icon className="h-4.5 w-4.5" />
                </div>
                <ArrowRight className="h-4 w-4 text-slate-300 group-hover:text-slate-600 transition" />
              </div>
              <div className="mt-4 text-2xl font-bold tabular-nums text-slate-900">
                {s.value}
              </div>
              <div className="mt-0.5 text-xs font-medium text-slate-500">
                {s.label}
              </div>
            </Link>
          );
        })}
      </div>

      {/* Tables */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Recent Orders */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Recent Shopify Orders
              </h3>
              <p className="text-xs text-slate-500">
                Latest synced orders ready for packing &amp; India Post dispatch
              </p>
            </div>
            <Link
              href="/orders"
              className="text-xs font-semibold text-[#ce0570] hover:underline"
            >
              View all →
            </Link>
          </div>

          {recentOrders.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-6 py-12 text-center">
              <ShoppingBag className="mx-auto h-8 w-8 text-slate-300" />
              <div className="mt-3 text-sm font-semibold text-slate-800">
                No Shopify orders synced yet
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Connect your Shopify store to pull orders into your dispatch desk.
              </p>
              <Link
                href="/integrations/shopify"
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Connect Shopify Store
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2.5 pr-4">Order</th>
                    <th className="py-2.5 pr-4">Customer</th>
                    <th className="py-2.5 pr-4">Payment</th>
                    <th className="py-2.5 pr-4">Fulfillment</th>
                    <th className="py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentOrders.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-4 font-semibold text-slate-900">
                        {o.shopify_order_number}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="font-medium text-slate-800">
                          {o.customer_name || "Customer"}
                        </div>
                        <div className="text-xs text-slate-500">
                          {o.shipping_address?.city || o.shipping_address?.province || "—"}
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium capitalize text-slate-700">
                          {o.shopify_payment_status || "—"}
                        </span>
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                            o.shopify_fulfillment_status === "fulfilled"
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {o.shopify_fulfillment_status || "unfulfilled"}
                        </span>
                      </td>
                      <td className="py-3 text-right font-semibold tabular-nums text-slate-900">
                        {formatInr(o.total_amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Recent India Post Shipments */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                India Post Dispatches
              </h3>
              <p className="text-xs text-slate-500">Recent booked barcodes</p>
            </div>
            <Link
              href="/integrations/indiapost"
              className="text-xs font-semibold text-[#ce0570] hover:underline"
            >
              Open →
            </Link>
          </div>

          {recentShipments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-5 py-10 text-center">
              <Truck className="mx-auto h-7 w-7 text-slate-300" />
              <div className="mt-2.5 text-sm font-semibold text-slate-800">
                No parcels booked yet
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Your India Post barcodes and PDF labels will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {recentShipments.map((s) => (
                <div
                  key={s.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-slate-900">
                      {s.barcode_no}
                    </span>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                      {s.tracking_status || "Booked"}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-slate-600">
                    {s.receiver_name} · {s.receiver_city} ({s.receiver_pincode})
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
