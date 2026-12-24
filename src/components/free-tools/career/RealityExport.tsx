"use client";

import { useMemo } from "react";
import { realityModel, type RealityView } from "@/lib/free-tools/career-reality";
import { ExportButtons } from "../ExportButtons";
import { ToastProvider } from "../feedback";

const today = () => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date());

export function RealityExport({ views }: { views: RealityView[] }) {
  const model = useMemo(() => realityModel(views, today()), [views]);
  return (
    <ToastProvider>
      <ExportButtons getModel={() => model} fileTitle={`Career reality check ${views.map((v) => v.title).join(" vs ")}`} />
    </ToastProvider>
  );
}
