"use client";

import dynamic from "next/dynamic";

const KiliMap = dynamic(() => import("@/components/KiliMap"), {
  ssr: false,
  loading: () => <div className="map-loading">Loading terrain</div>,
});

export default function KiliMapLoader() {
  return <KiliMap />;
}
