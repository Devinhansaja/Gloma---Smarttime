import Link from "next/link";
import { supplierContext } from "@/server/auth/current";
import { categoryOptions } from "@/server/catalog/views";
import ProductEditor from "@/components/admin/ProductEditor";
import { PageHead } from "@/components/admin/ui";

export const metadata = { title: "Add product" };

export default async function NewProduct() {
  const { org, db } = await supplierContext();
  return (
    <>
      <PageHead kicker="Products" title="Add a product" lead={<>It is saved as a draft. Add photos next, then submit it for review. Have many products? <Link href="/supplier/products/import" style={{ textDecoration: "underline" }}>Import a CSV file</Link>.</>} />
      <div className="p-card"><ProductEditor organizationId={org.id} categories={await categoryOptions(db)} /></div>
    </>
  );
}
