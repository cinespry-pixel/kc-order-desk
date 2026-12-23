import crypto from "crypto";
import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { getIstBusinessDate } from "@/lib/timezone";
import type { Order } from "@/lib/types";

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

export async function POST(request: Request) {
  const auth = await requireApiSession(["team_lead", "ecommerce_manager", "managing_director"]);
  if (!auth.ok) return auth.response;

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  if (!file || !(file instanceof File)) {
    return jsonError("Please upload a Shopify Orders CSV file.", 400);
  }

  const text = await file.text();
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return jsonError("CSV file appears to be empty.", 400);
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const col = (row: string[], name: string) => {
    const idx = headers.indexOf(name.toLowerCase());
    return idx >= 0 ? row[idx] || "" : "";
  };

  const orderMap = new Map<string, Order>();

  for (let i = 1; i < lines.length; i++) {
    const row = parseCsvLine(lines[i]);
    const name = col(row, "Name");
    if (!name) continue;

    const existing = orderMap.get(name);
    const lineItemName = col(row, "Lineitem name");
    const lineItemQty = Number(col(row, "Lineitem quantity") || 1);
    const lineItemPrice = Number(col(row, "Lineitem price") || 0);

    if (existing) {
      if (lineItemName && Array.isArray(existing.items)) {
        existing.items.push({
          id: crypto.randomUUID(),
          title: lineItemName,
          quantity: lineItemQty,
          price: lineItemPrice,
          sku: col(row, "Lineitem sku") || null,
          variant_title: null,
        } as unknown as NonNullable<Order["items"]>[number]);
      }
      continue;
    }

    const createdRaw = col(row, "Created at");
    const createdAt = createdRaw && !Number.isNaN(Date.parse(createdRaw))
      ? new Date(createdRaw).toISOString()
      : new Date().toISOString();
    const total = Number(col(row, "Total") || 0);
    const payStatus = (col(row, "Financial Status") || "pending").toLowerCase();
    const fulStatus = (col(row, "Fulfillment Status") || "unfulfilled").toLowerCase();

    const order: Order = {
      id: crypto.randomUUID(),
      shopify_order_id: `csv_${name.replace(/[^a-zA-Z0-9]/g, "")}`,
      shopify_order_gid: `gid://shopify/Order/csv_${name.replace(/[^a-zA-Z0-9]/g, "")}`,
      shopify_order_number: name,
      shopify_created_at: createdAt,
      shopify_updated_at: createdAt,
      business_date_ist: getIstBusinessDate(new Date(createdAt)),
      customer_name: col(row, "Shipping Name") || col(row, "Billing Name") || "Customer",
      customer_email: col(row, "Email") || null,
      customer_phone: col(row, "Shipping Phone") || col(row, "Phone") || col(row, "Billing Phone") || null,
      currency_code: col(row, "Currency") || "INR",
      subtotal_amount: Number(col(row, "Subtotal") || total),
      total_amount: total,
      discount_amount: Number(col(row, "Discount Amount") || 0),
      shipping_amount: Number(col(row, "Shipping") || 0),
      shopify_payment_status: payStatus === "paid" ? "paid" : payStatus === "refunded" ? "refunded" : "pending",
      shopify_fulfillment_status:
        fulStatus === "fulfilled"
          ? "fulfilled"
          : fulStatus === "partial"
          ? "partially_fulfilled"
          : "unfulfilled",
      internal_status: fulStatus === "fulfilled" ? "completed" : "pending",
      priority: "normal",
      assigned_staff_id: null,
      assigned_staff_name: null,
      assigned_at: null,
      due_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      completed_at: fulStatus === "fulfilled" ? createdAt : null,
      cancelled_at: null,
      on_hold_reason: null,
      line_items_summary: lineItemName || "",
      item_count: lineItemQty || 1,
      shipping_method: col(row, "Shipping Method") || null,
      shipping_address: {
        address1: col(row, "Shipping Address1"),
        address2: col(row, "Shipping Address2"),
        city: col(row, "Shipping City"),
        province: col(row, "Shipping Province Name") || col(row, "Shipping Province"),
        zip: col(row, "Shipping Zip").replace(/^'/, ""),
        country: col(row, "Shipping Country") || "India",
        phone: col(row, "Shipping Phone") || col(row, "Phone"),
      },
      tracking_number: null,
      tracking_company: null,
      tracking_url: null,
      tags: col(row, "Tags")
        ? col(row, "Tags").split(",").map((t) => t.trim()).filter(Boolean)
        : [],
      notes: col(row, "Notes") || null,
      items: lineItemName
        ? [
            {
              id: crypto.randomUUID(),
              title: lineItemName,
              quantity: lineItemQty,
              price: lineItemPrice,
              sku: col(row, "Lineitem sku") || null,
              variant_title: null,
            },
          ]
        : [],
    } as unknown as Order;

    orderMap.set(name, order);
  }

  if (auth.session.isDevFixture) {
    const dev = await import("@/lib/dev-fixtures");
    const state = dev.readDevState();
    const byNum = new Map(state.orders.map((o) => [o.shopify_order_number, o]));
    let added = 0;
    for (const o of orderMap.values()) {
      if (!byNum.has(o.shopify_order_number)) {
        state.orders.unshift(o);
        added++;
      }
    }
    dev.writeDevState(state);
    return NextResponse.json({ imported: added, total_in_csv: orderMap.size });
  }

  return jsonError("CSV import is currently enabled in local order desk mode.", 400);
}
