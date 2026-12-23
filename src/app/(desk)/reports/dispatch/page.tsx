import { BusinessReportsClient } from "@/components/business-reports-client";

export const dynamic = "force-dynamic";

export default function DispatchReportsPage() {
  return (
    <BusinessReportsClient
      title="Dispatch Reports"
      subtitle="India Post shipment expenses, average cost, returns, and delivery performance"
    />
  );
}
