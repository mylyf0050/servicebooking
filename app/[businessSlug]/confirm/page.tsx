import { Suspense } from "react";
import { ConfirmClient } from "./ConfirmClient";

export default async function ConfirmPage({
  params,
}: {
  params: Promise<{ businessSlug: string }>;
}) {
  const { businessSlug } = await params;
  return (
    <Suspense fallback={null}>
      <ConfirmClient businessSlug={businessSlug} />
    </Suspense>
  );
}
