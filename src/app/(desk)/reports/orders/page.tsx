import { BusinessReportsClient } from "@/components/business-reports-client";

export const dynamic = "force-dynamic";

export default function OrderReportsPage() {
  return (
    <BusinessReportsClient
      title="Order Reports"
      subtitle="Order volume, payment pending/COD balances, and SLA aging"
    />
  );
}
