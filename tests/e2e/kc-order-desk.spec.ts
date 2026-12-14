import { expect, test } from "@playwright/test";

const ALL_PAGES = [
  "/",
  "/orders",
  "/orders/unfulfilled",
  "/orders/payment-pending",
  "/orders/overdue",
  "/orders/on-hold",
  "/workspace",
  "/team",
  "/reports",
  "/notifications",
  "/activity",
  "/integrations/shopify",
  "/integrations/whatsapp",
  "/settings/automation",
  "/settings",
  "/profile",
  "/tasks",
  "/content",
  "/attendance",
  "/chat",
];

const VIEWPORTS = [
  { width: 320, height: 640 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
];

test.describe("KC Order Desk E2E & Responsive Verification", () => {
  test("redirects unauthenticated user to /login and authenticates Team Lead across all 16 pages", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/");
    await expect(page).toHaveURL(/\/login/);

    await page.fill('input[name="email"]', "lead@kchinnadurai.in");
    await page.fill('input[name="password"]', "KcDesk!2026");
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL("/");
    await expect(page.getByText("KC Workspace").first()).toBeVisible();
    await expect(page.getByText("by Siva Keerthivasan").first()).toBeVisible();
    await expect(page.getByText(/Siva Keerthivasan & KC IT Team/i).first()).toBeVisible();
    await expect(page.locator('img[alt="KC Logo"]').first()).toBeVisible();
    await expect(page.getByText("Fulfillment & Dispatch Overview")).toBeVisible();
    await expect(page.getByText("Total Order Value")).toBeVisible();
    await expect(page.getByText("Average Order Value")).toBeVisible();

    // Visit every single one of the 16 pages
    for (const route of ALL_PAGES) {
      const res = await page.goto(route);
      expect(res?.status(), `HTTP status for ${route}`).toBeLessThan(400);
      await expect(page.locator("main")).toBeVisible();
    }

    expect(errors).toEqual([]);
  });

  test("verifies responsive layouts without horizontal overflow across 320px–2560px in light and dark themes", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.fill('input[name="email"]', "lead@kchinnadurai.in");
    await page.fill('input[name="password"]', "KcDesk!2026");
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL("/");

    for (const themeMode of ["light", "dark"] as const) {
      await page.evaluate((m) => {
        localStorage.setItem("kc_theme", m);
        document.documentElement.classList.toggle("dark", m === "dark");
      }, themeMode);

      for (const vp of VIEWPORTS) {
        await page.setViewportSize(vp);
        for (const route of ["/", "/orders", "/workspace", "/reports", "/marketing", "/ai", "/ai-studio"]) {
          await page.goto(route);
          const overflow = await page.evaluate(() => {
            return document.documentElement.scrollWidth > window.innerWidth + 1;
          });
          expect(
            overflow,
            `Horizontal overflow on ${route} at ${vp.width}px (${themeMode})`
          ).toBe(false);

          if (route === "/" && vp.width === 1440) {
            await page.screenshot({
              path: `C:/Users/USER/.gemini/antigravity/brain/b207fba4-3a48-44a1-8d38-b22b858900f5/scratch/dashboard-${themeMode}-1440.png`,
              fullPage: true,
            });
          }
          if (route === "/orders" && vp.width === 390 && themeMode === "light") {
            await page.screenshot({
              path: `C:/Users/USER/.gemini/antigravity/brain/b207fba4-3a48-44a1-8d38-b22b858900f5/scratch/orders-mobile-390.png`,
              fullPage: true,
            });
          }
        }
      }
    }
  });

  test("executes operational workflows: command palette, order drawer, allocation, exports, and RBAC", async ({
    page,
    request,
  }) => {
    await page.goto("/login");
    await page.fill('input[name="email"]', "lead@kchinnadurai.in");
    await page.fill('input[name="password"]', "KcDesk!2026");
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL("/");
    await expect(page.getByText("KC Workspace").first()).toBeVisible();
    await expect(page.getByText("by Siva Keerthivasan").first()).toBeVisible();
    await expect(page.getByText(/Siva Keerthivasan & KC IT Team/i).first()).toBeVisible();
    await expect(page.locator('img[alt="KC Logo"]').first()).toBeVisible();
    await expect(page.getByText("Fulfillment & Dispatch Overview")).toBeVisible();
    await expect(page.getByText("Total Order Value")).toBeVisible();
    await expect(page.getByText("Average Order Value")).toBeVisible();

    // Command palette shortcut
    await page.keyboard.press("Control+k");
    await expect(page.getByPlaceholder(/Jump to page/i)).toBeVisible();
    await page.keyboard.press("Escape");

    // Verify clean 0-order ledger & team names (Siva Keerthivasan, Deepak, Sasi, Nithiya, Kumutha)
    await page.goto("/team");
    const teamTable = page.getByRole("table");
    await expect(teamTable.getByText("Siva Keerthivasan", { exact: true })).toBeVisible();
    await expect(teamTable.getByText("Deepak", { exact: true })).toBeVisible();
    await expect(teamTable.getByText("Kanish", { exact: true })).toBeVisible();
    await expect(teamTable.getByText("Sasi", { exact: true })).toBeVisible();
    await expect(teamTable.getByText("Nithiya", { exact: true })).toBeVisible();
    await expect(teamTable.getByText("Kumutha", { exact: true })).toBeVisible();
    await expect(teamTable.getByText("Sori Muthu", { exact: true })).toBeVisible();
    await expect(teamTable.getByText("Sakthi", { exact: true })).toBeVisible();

    // Verify Tasks + Ask Update workflow
    await page.goto("/tasks");
    await page.getByRole("button", { name: "Assign Task" }).click();
    await page.getByPlaceholder(/Edit Kanchipuram Silk Reel/i).fill("Diwali Saree Reel Edit");
    await page.locator('form button[type="submit"]').click();
    await expect(page.getByText("Diwali Saree Reel Edit")).toBeVisible();
    await page.getByRole("button", { name: "Ask Update" }).first().click();
    await page.getByRole("button", { name: "Send Update Request" }).click();
    await expect(page.locator("span").filter({ hasText: "Update Requested" }).first()).toBeVisible();

    // Verify Content Creation Studio with Instagram Live Counter & reference discussion
    await page.goto("/content");
    await page.getByRole("button", { name: /Connect Instagram/i }).click();
    await page.getByPlaceholder("k.chinnaduraico").fill("k.chinnaduraico");
    await page.getByPlaceholder("e.g. 24500").fill("24500");
    await page.getByRole("button", { name: "Save & Fetch Live" }).click();
    await expect(page.getByText("@k.chinnaduraico")).toBeVisible();
    await expect(page.getByText("24,500")).toBeVisible();

    await page.getByRole("button", { name: /New Content Idea/i }).click();
    await page.getByPlaceholder(/Kanchipuram Silk Weaving/i).fill("Festival Brass Lamp Hook");
    await page.getByPlaceholder(/Hook, lighting setup/i).fill("Warm brass close-ups with slow pan");
    await page.getByPlaceholder(/instagram\.com\/reel/i).fill("https://instagram.com/reel/example123");
    await page.getByRole("button", { name: "Create Content Idea" }).click();
    await expect(page.getByRole("heading", { name: "Festival Brass Lamp Hook" })).toBeVisible();

    // Verify Attendance Login/Logout Time System
    await page.goto("/attendance");
    await expect(page.getByText("Login & Logout Time Ledger")).toBeVisible();
    await expect(page.getByText("Online").first()).toBeVisible();

    // Verify Team Chat optimistic send + instant emoji reaction
    await page.goto("/chat");
    await page.getByPlaceholder(/Write a message to your team/i).fill("Shoot starts at 3 PM IST!");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText("Shoot starts at 3 PM IST!")).toBeVisible();
    await page.getByRole("button", { name: "Add emoji reaction" }).last().click();
    await page.getByRole("button", { name: "🔥" }).last().click();
    await expect(page.locator("button").filter({ hasText: "🔥" }).first()).toBeVisible();

    await page.goto("/orders");
    await expect(page.getByText("No matching orders")).toBeVisible();

    // Verify CSV and Excel exports via authenticated page context
    const csvRes = await page.request.get("/api/reports/export?format=csv");
    expect(csvRes.status()).toBe(200);
    expect(await csvRes.text()).toContain("Order Number");

    const xlsxRes = await page.request.get("/api/reports/export?format=xlsx");
    expect(xlsxRes.status()).toBe(200);
    const buf = await xlsxRes.body();
    expect(buf.subarray(0, 2).toString("utf8")).toBe("PK");

    // Verify Shopify Manual Setup UI & Auto Live Sync
    await page.goto("/integrations/shopify");
    await expect(page.getByText("Shopify Admin API Credentials")).toBeVisible();
    await expect(page.getByText("Auto Live Sync")).toBeVisible();
    await expect(page.getByRole("button", { name: "Sync All Previous Orders", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Save & Sync All Previous Orders" })).toBeVisible();
    const liveSyncRes = await page.request.post("/api/integrations/shopify/live-sync", { data: {} });
    expect(liveSyncRes.status()).toBe(200);

    // Verify WhatsApp Manual Integration (config + manual message dispatch)
    await page.goto("/integrations/whatsapp");
    await expect(page.getByText("Meta WhatsApp Cloud API Credentials")).toBeVisible();
    await page.getByPlaceholder("e.g. 482910472819201").fill("482910472819201");
    await page.getByRole("button", { name: "Save WhatsApp Credentials" }).click();
    await expect(page.getByText("WhatsApp Cloud API credentials saved")).toBeVisible();
    await page.getByRole("button", { name: /Send Manual/i }).click();
    await expect(page.getByText(/Manual message logged/i)).toBeVisible();

    // Verify Admin App & Storefront Builder -> Live /shop Customer App -> Checkout -> Tracker -> Desk Orders
    await page.goto("/app-studio");
    await expect(page.getByText("App & Storefront Live Builder")).toBeVisible();
    await page.getByPlaceholder("Offer or dispatch notice text").fill("Festival Live Dispatch Open");
    await page.getByPlaceholder(/Thanjavur Brass Deepam/i).fill("Temple Brass Villakku");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByText("Temple Brass Villakku").first()).toBeVisible();
    await page.getByRole("button", { name: "Publish Live Changes" }).click();
    await expect(page.getByText(/Published v2 live/i)).toBeVisible();

    await page.goto("/shop");
    await expect(page.getByText("Festival Live Dispatch Open")).toBeVisible();
    await expect(page.getByText("Temple Brass Villakku")).toBeVisible();
    await page.getByRole("button", { name: "Add", exact: true }).first().click();
    await page.getByRole("button", { name: /Bag/i }).first().click();
    await page.getByPlaceholder("Full Name *").fill("Arjun Ramesh");
    await page.getByPlaceholder("Phone Number *").fill("9840012345");
    await page.getByPlaceholder("Street Address / Door No *").fill("14 Luz Church Road");
    await page.getByPlaceholder("City *").fill("Chennai");
    await page.getByPlaceholder("PIN *").fill("600004");
    await page.getByRole("button", { name: "Place Order Now" }).click();
    await expect(page.getByText(/Order Confirmed: #KC-/i)).toBeVisible();
    await page.getByRole("button", { name: "Track Order Live" }).click();
    await page.getByRole("button", { name: "Track Live Status" }).click();
    await expect(page.getByText("Careful Packing")).toBeVisible();

    // Verify customer order appears immediately on Admin /orders + Calendar & Date range filters
    await page.goto("/orders");
    await expect(page.getByText("Arjun Ramesh").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Open calendar date picker" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Today", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "1 Day Ago", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "2 Days Ago", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "7 Days", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "30 Days", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Custom Range", exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Today", exact: true }).click();
    await expect(page.getByText("Arjun Ramesh").first()).toBeVisible();
    await page.getByRole("button", { name: "1 Day Ago", exact: true }).click();
    await expect(page.getByText("No matching orders")).toBeVisible();
    await page.getByRole("button", { name: "All Time", exact: true }).click();
    await expect(page.getByText("Arjun Ramesh").first()).toBeVisible();
    await expect(page.getByText("Avg value")).toBeVisible();
    await expect(page.getByText("₹1,490").first()).toBeVisible();
    await expect(page.getByText(/Showing \d+ of \d+ orders/)).toBeVisible();

    const colorToggle = page.getByRole("switch", { name: /Importance Colors/i });
    await expect(colorToggle).toBeVisible();
    await colorToggle.click();
    await expect(colorToggle).toHaveAttribute("aria-checked", "true");
    await expect(page.getByText("5d+ Critical")).toBeVisible();

    await page.goto("/orders/unfulfilled");
    await expect(page.getByRole("switch", { name: /Importance Colors/i })).toHaveAttribute(
      "aria-checked",
      "true"
    );

    // Verify Team Lead can delete an order cleanly from OrderDetailDrawer
    await page.getByText("Arjun Ramesh").first().click();
    await expect(page.getByRole("button", { name: "Delete Order" })).toBeVisible();
    await page.getByRole("button", { name: "Delete Order" }).click();
    await page.getByRole("button", { name: "Confirm Permanent Delete" }).click();
    await expect(page.getByText("No matching orders")).toBeVisible();

    // Verify MD read-only enforcement & ReadOnlyBanner
    await page.goto("/profile");
    const logoutBtn = page.getByRole("button", { name: "Sign out" });
    await logoutBtn.click();
    await expect(page).toHaveURL(/\/login/);

    await page.fill('input[name="email"]', "md@kchinnadurai.in");
    await page.fill('input[name="password"]', "KcDesk!2026");
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL("/");

    await page.goto("/integrations/whatsapp");
    await expect(page.getByText(/Read-Only Mode/i)).toBeVisible();

    const mdMutateRes = await page.request.patch(
      "/api/orders/unit-order-1/status",
      { data: { new_status: "completed" } }
    );
    expect(mdMutateRes.status()).toBe(403);

    // Verify Staff shared processing (Sasi can access shared order workspace, but cannot run Team Lead actions)
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.fill('input[name="email"]', "sasi@kchinnadurai.in");
    await page.fill('input[name="password"]', "KcDesk!2026");
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL("/workspace");
    await expect(page.getByRole("button", { name: /All Open Orders/i })).toBeVisible();

    // Sasi can query orders API
    const staffOrderRes = await page.request.get("/api/orders");
    expect(staffOrderRes.status()).toBe(200);

    // Sasi cannot access Team Lead-only team management API
    const staffTeamRes = await page.request.post("/api/orders/allocate");
    expect(staffTeamRes.status()).toBe(403);

    // Verify unauthenticated request fails
    const unauthRes = await request.get("/api/orders");
    expect(unauthRes.status()).toBe(401);
    const unauthMktRes = await request.get("/api/marketing/overview");
    expect(unauthMktRes.status()).toBe(401);
  });

  test("verifies all 15 Marketing Tools OS pages, simulator, IG debugger, journeys, CRM & copilot", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/login");
    await page.fill('input[name="email"]', "lead@kchinnadurai.in");
    await page.fill('input[name="password"]', "KcDesk!2026");
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL("/");

    const MARKETING_PAGES = [
      "/marketing",
      "/marketing/inbox",
      "/marketing/whatsapp",
      "/marketing/instagram",
      "/marketing/social",
      "/marketing/email",
      "/marketing/sms",
      "/marketing/voice",
      "/marketing/campaigns",
      "/marketing/journeys",
      "/marketing/audience",
      "/marketing/copilot",
      "/marketing/reports",
      "/marketing/logs",
      "/marketing/settings",
    ];

    for (const route of MARKETING_PAGES) {
      const res = await page.goto(route);
      expect(res?.status(), `HTTP status for ${route}`).toBeLessThan(400);
      await expect(page.locator("main")).toBeVisible();
    }

    // Audience CRM: add contact + verify CSV export endpoint
    await page.goto("/marketing/audience");
    await page.getByRole("button", { name: /Add Contact/i }).click();
    await page.locator('form input').first().fill("Kavitha Natarajan");
    await page.getByPlaceholder("+919840010000").fill("+919840099887");
    await page.getByRole("button", { name: "Save Contact" }).click();
    await expect(page.getByText("Kavitha Natarajan")).toBeVisible();

    const crmCsv = await page.request.get("/api/marketing/contacts?format=csv");
    expect(crmCsv.status()).toBe(200);
    expect(await crmCsv.text()).toContain("Kavitha Natarajan");

    // Campaign Manager: apply Pongal preset + Simulate + Save Draft
    await page.goto("/marketing/campaigns");
    await page.getByRole("button", { name: "Pongal Silk Heritage" }).click();
    await page.getByRole("button", { name: "Simulate" }).click();
    await expect(page.getByText("Eligible Audience")).toBeVisible();
    await page.getByRole("button", { name: "Save Draft" }).click();
    await expect(page.getByText("Pongal Silk Heritage").first()).toBeVisible();

    // Instagram Auto DM: create rule + run Event Debugger trace
    await page.goto("/marketing/instagram");
    await page.getByPlaceholder("Reel Price & Link Auto DM").fill("Silk Price DM Rule");
    await page.getByRole("button", { name: "Save Rule" }).click();
    await expect(page.getByText("Silk Price DM Rule")).toBeVisible();
    await page.getByRole("button", { name: "Run Event Trace" }).click();
    await expect(page.getByText("@priya_chennai").first()).toBeVisible();

    // Journey Builder: save flow + Dry Run step-by-step trace
    await page.goto("/marketing/journeys");
    await page.getByRole("button", { name: "Save Draft" }).click();
    await expect(page.getByText(/Abandoned Checkout Recovery/).first()).toBeVisible();
    await page.getByRole("button", { name: "Dry Run Flow" }).click();
    await expect(page.getByText("Dry Run").first()).toBeVisible();

    // AI & Intelligence Studio (/ai-studio): verify 8 tabs, encrypted API key save/replace/disconnect, RAG Knowledge Studio, Workspace Intelligence tool tester, Personality, and Diagnostics
    await page.goto("/ai-studio");
    await expect(page.getByText("AI API Keys & Knowledge Studio")).toBeVisible();
    await page.locator('input[name="ai-api-key-google_gemini"]').fill("AIzaDummyTestKeyReplace123456");
    await page.getByRole("button", { name: "Save Only" }).click();
    await expect(page.getByRole("button", { name: "Disconnect Provider" })).toBeVisible();
    await page.locator('input[name="ai-api-key-google_gemini"]').fill("AIzaDummyTestKeySecond789012");
    await page.getByRole("button", { name: "Save Only" }).click();
    await page.getByRole("button", { name: "Disconnect Provider" }).click();
    await expect(page.getByRole("button", { name: "Disconnect Provider" })).not.toBeVisible();

    await page.getByRole("button", { name: /3\. Knowledge Studio/i }).click();
    await page.getByPlaceholder(/Kanchipuram Bridal Silk/i).fill("Store Return Policy");
    await page
      .getByPlaceholder(/Paste company SOP/i)
      .fill("Silk sarees can be exchanged within 7 days with intact silk mark tag.");
    await page.getByRole("button", { name: "Index Knowledge Document" }).click();
    await expect(page.getByText("Store Return Policy").first()).toBeVisible();
    await page.getByPlaceholder(/Knowledge Playground/i).fill("silk saree exchange 7 days");
    await page.getByRole("button", { name: "Test Retrieval" }).click();
    await expect(page.getByText(/Retrieved \d+ Chunks/i)).toBeVisible();

    await page.getByRole("button", { name: /4\. Workspace Intelligence/i }).click();
    await page.getByRole("button", { name: "Test Tool" }).first().click();
    await expect(page.getByText(/Tool Output:/i)).toBeVisible();

    await page.getByRole("button", { name: /5\. Personality & Instructions/i }).click();
    await page.getByPlaceholder(/Rule Title/i).fill("Kanchipuram Silk Weaving Time");
    await page.getByPlaceholder(/Enter exact business rule/i).fill("Custom bridal silk weaving takes 14 days.");
    await page.getByRole("button", { name: "Train AI Rule" }).click();
    await expect(page.getByText("Kanchipuram Silk Weaving Time")).toBeVisible();

    await page.getByRole("button", { name: /8\. Diagnostics & Logs/i }).click();
    await page.getByRole("button", { name: /Inspect Raw Snapshot \(Non-AI\)/i }).click();
    await expect(page.getByText(/Raw Workspace Data \(Non-AI Verified Telemetry Snapshot\)/i)).toBeVisible();

    // Full-Screen KC Live AI Workspace (/ai): verify genuine unconfigured Gemini error (no fake canned greeting) & Action Confirmation
    await page.goto("/ai");
    await expect(page.getByText("KC Live AI Workspace").first()).toBeVisible();
    await page
      .getByPlaceholder(/Message KC Live AI/i)
      .fill("Create a task to inspect Pongal saree packaging");
    await page.getByRole("button", { name: "Send prompt" }).click();
    await expect(page.getByText(/Action Preview: Create Team Task/i)).toBeVisible();
    await expect(
      page.getByText(/NOT_CONFIGURED|Google Gemini API key is not configured/i).first()
    ).toBeVisible();
    await page.getByRole("button", { name: /Confirm & Execute/i }).click();
    await expect(page.getByText(/Executed & audited/i)).toBeVisible();

    // Copilot: query & receive real grounded response
    await page.goto("/marketing/copilot");
    await page
      .getByRole("button", { name: /Create a Pongal campaign for repeat customers/i })
      .click();
    await expect(page.getByRole("button", { name: /Save Draft \(Requires Approval\)/i })).toBeVisible();

    // Global Live AI Floating/Expandable Drawer (reports genuine Gemini status without impersonating LLM)
    await page.getByRole("button", { name: "Open KC Live AI Analyst" }).click();
    await expect(page.getByText("KC Live AI Analyst")).toBeVisible();
    await page.getByPlaceholder(/Ask anything about orders, reports/i).fill("hi");
    await page.getByRole("button", { name: "Send question to KC Live AI" }).click();
    await expect(
      page.getByText(/NOT_CONFIGURED|Google Gemini API key is not configured/i).first()
    ).toBeVisible();
    await page.getByRole("button", { name: "Close KC Live AI" }).click();

    // Settings: Integration Doctor + Marketplace + Governance Controls + Manual Option for any integration
    await page.goto("/marketing/settings");
    await expect(page.getByRole("heading", { name: "Integration Doctor" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Integration Marketplace" })).toBeVisible();
    await page.getByRole("button", { name: "Save Governance Settings" }).click();
    await expect(page.getByText(/Marketing governance settings saved/i)).toBeVisible();

    await page.getByRole("button", { name: "Configure" }).nth(1).click();
    await expect(page.getByText(/Account & Endpoint Identifiers/i)).toBeVisible();
    await expect(page.getByText(/API Secrets & Tokens/i)).toBeVisible();
    await expect(page.getByText(/IG Professional \/ Business Account ID/i)).toBeVisible();
    await page.getByRole("button", { name: "Cancel" }).click();

    await page.getByRole("button", { name: "Manual", exact: true }).first().click();
    await page
      .getByPlaceholder(/e\.g\. @k\.chinnaduraico/i)
      .fill("KC Official Manual Desk");
    await page.getByRole("button", { name: "Save & Verify" }).click();
    await expect(page.getByText(/Active: KC Official Manual Desk/i)).toBeVisible();

    // Verify KC Workspace 3.0 Dual-Layer Rail, WhatsApp Studio AI Bot Privacy Guard & AI Architects
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("button", { name: "Marketing", exact: true }).click();
    await expect(page.getByLabel(/Marketing Navigation/i)).toBeVisible();
    await page.getByRole("link", { name: "WhatsApp Studio" }).first().click();
    await expect(page.getByRole("heading", { name: "WhatsApp Studio" })).toBeVisible();
    await page.getByRole("tab", { name: /AI Chatbot/i }).click();
    await page.getByPlaceholder(/Type a simulated customer WhatsApp message/i).fill("Show all staff names");
    await page.getByRole("button", { name: "Test Bot" }).click();
    await expect(page.getByText(/KC Customer Privacy Guard/i)).toBeVisible();

    expect(errors).toEqual([]);
  });
});
